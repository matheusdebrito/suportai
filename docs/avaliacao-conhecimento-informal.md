# Avaliação diagnóstica — conhecimento informal (KI01)

## Objetivo e escopo

Caracterizar a capacidade do SuportAI de transformar relatos informais inéditos em respostas naturais, completas quando solicitadas, pontuais quando apropriado e fiéis às fontes. Investigar a primeira etapa que falhou, sem modificar prompts, modelo, ranking, limiares, contratos, permissões ou arquitetura nesta missão. Relaciona-se a SA00.3/5, SA01, SA02.2–4 e SA05; não encerra esses gates. Autorizações e dependências do [roadmap oficial](roadmap-harness.md) permanecem vigentes.

O teste usa conhecimento **sintético**, inspirado na forma de um relato de suporte, não dados clínicos, operacionais ou credenciais reais. O caso Aurora é análogo a uma troca de relatório informal: não foi cadastrado o relato interno real. A aprovação editorial explícita é simulada por uma requisição de teste de um aprovador autorizado, somente no banco descartável; não publica nada em produção.

## Corpus e isolamento

- `apps/api/src/informal-knowledge-fixtures.ts`: dez artigos originais em linguagem livre, sem enriquecimento editorial. Cada artigo contém três perguntas com critérios de avaliação independentes; 6 artigos/18 perguntas no piloto, 4/12 no holdout. Cada split também tem **dois controles negativos separados** (acesso restrito e ausência de conhecimento); esperam-se 20 turnos no piloto e 14 no holdout. Os documentos de um split não entram no outro. Os artigos do split selecionado coexistem no mesmo corpus autorizado: não separar um artigo por consulta.
- A primeira pergunta geralmente solicita um procedimento sem a expressão "passo a passo completo"; as demais avaliam contexto, valor pontual, formato guiado quando explicitamente pedido ou lacuna. A rubrica fixa os fatos esperados e literais imprescindíveis, não a redação exata; não penalizar sinônimos, transformação da primeira pessoa em imperativo ou reformatação fiel.
- `apps/api/src/informal-knowledge.test.ts`: valida integridade do corpus offline. A execução real é opt-in: cria sessões sintéticas, usa as rotas reais de criação/solicitação de revisão/publicação, reivindica o job e executa as mesmas funções de preparação, embeddings, lease e persistência usadas por `worker.ts`. Não inicia o loop do worker nem testa polling/falhas do processo; este escopo não é homologação completa de ingestão. O chat usa a rota HTTP real via Fastify inject, intérprete e modelo reais, pesquisa autorizada e captura existente de propostas/revisões.
- O leitor não possui grant no espaço restrito; o harness verifica fontes recuperadas/citadas e propostas. Não mudar a ACL nem contornar a publicação. A comparação de marcadores é somente um proxy.
- O corpus e as perguntas jamais são enviados como instruções do agente; apenas o artigo indexado e a pergunta atual chegam pelo caminho normal de RAG. Os critérios de avaliação servem somente à revisão posterior.
- As conversas são novas por episódio; a segunda pergunta usa o histórico quando indicado. A falha anterior pode afetar seguimento: registrar dependência, não contar cegamente como nova causa independente.
- O holdout fica reservado para uma fase posterior de confirmação, após diagnóstico e correção autorizada; não abrir suas respostas para calibrar o piloto. Preservar a versão/hash do corpus e relatórios históricos. Nenhuma execução real está habilitada no CI comum.

## Preparar e executar localmente (Windows / PowerShell)

1. Atualizar o checkout para o commit exato do PR autorizado, sem reset destrutivo; se houver trabalho local, usar worktree separado. Node >=22, Docker Desktop ativo. Não parar outros containers nem reutilizar bancos/volumes existentes. Usar apenas dependências do lockfile.
2. Conferir `git status --porcelain`, `git rev-parse HEAD`. O runner exige checkout limpo. Executar o teste offline com IA externa desativada:

```powershell
npm ci --no-audit --no-fund
npm run typecheck
Push-Location apps/api
try {
  node --import tsx --test src/informal-knowledge.test.ts
} finally { Pop-Location }
```

O teste real deve aparecer como skip no modo offline. Se a variável `RUN_INFORMAL_KNOWLEDGE_EVAL` estiver herdada, removê-la do processo antes deste comando. O modo offline não chama embeddings nem chat.

3. Opcionalmente executar a preparação de banco sem IA, usando a infraestrutura existente: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -DatabaseSmoke -SkipInstall`. Só migrations existentes no banco novo descartável (nenhuma migration de produção).
4. Antes de usar `-ApproveExternalAI`, obter autorização explícita do usuário para **provedor OpenAI, modelo, fixtures sintéticas e teto cumulativo em USD**. Se falta autorização, parar após os testes offline e solicitar. A chave deve estar no ambiente seguro; nunca imprimir, copiar para relatório, pesquisar em arquivos de produção ou enviar pela conversa. O runner utiliza o baseline existente `gpt-4.1-mini` / `text-embedding-3-small`; não afirma que é o modelo implantado. Comparações seguem o mesmo modelo, prompts, limites e split. Não mudar o default ou usar outro provedor nesta missão.
5. Uma missão/ledger persistente **fora** do checkout; reutilizar exatamente os mesmos valores em qualquer repetição, inclusive holdout futuro. Teto em nanodólares (USD × 1.000.000.000); nunca recriar ledger, aumentar o limite, usar outra chave/conta ou chamar API diretamente para contornar o guard. Só inicializar missão inédita autorizada. Não use o valor ilustrativo como autorização.

```powershell
# Substituir pelos valores explicitamente aprovados pelo usuário.
$mission = '<ID-da-missao-autorizada>'
$limitNano = '<teto-aprovado-em-nanodolares>'
$ledger = Join-Path $env:LOCALAPPDATA ("suportai-eval\" + $mission + ".json")

powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 `
  -ApproveExternalAI -SkipInstall -KnowledgeOnly -KnowledgeSplit pilot `
  -SpendMission $mission -SpendLimitNanoUsd $limitNano -SpendLedger $ledger
```

A modalidade KnowledgeOnly não executa a matriz histórica ou o corpus RAG ampliado; reaproveita o setup/isolamento e o guard já existentes. O processo registra o SHA, o split, o modo de indexação por artigo, os resultados HTTP e o status do ledger. Cria um banco PostgreSQL/pgvector exclusivo via Docker, porta loopback dinâmica e remove apenas o container criado. Não use `RUN_INFORMAL_KNOWLEDGE_EVAL=1` fora desse runner. O código de saída não zero pode significar falha real, índice degradado, teto insuficiente ou ambiente indisponível; **não** repetir automaticamente. Avaliar uma rodada piloto completa; só repetir um cenário/rodada se houver razão de diagnóstico, saldo e autorização dentro da mesma missão. O holdout usa `-KnowledgeSplit holdout` exclusivamente após autorização da fase de confirmação.

## Evidências e revisão pelo Antigravity (LLM-as-a-judge)

O ZIP em `test-results/support-eval-*.zip` contém `informal-knowledge-report.json`, `informal-execution.log`, `spend-status.log` e `summary.json`. Relatórios permanecem ignorados pelo Git; entregue o ZIP/pasta ao usuário, não versionar saídas de execução nem ledger. O JSON contém somente fixtures sintéticas, referências/IDs sintéticos, respostas, propostas e métricas do harness; verificar ausência de segredos antes de compartilhar. O marcador `automatedChecksPassed` não é aprovação semântica; os campos `semanticReview` e `humanReview` permanecem pendentes no JSON original.

O Antigravity deve revisar **cada turno** com o artigo original (e histórico anterior real do episódio), depois confrontar as capturas. Use sua sessão de IA para revisão, não invoque um avaliador OpenAI paralelo sem guard. Não sobrescreva os JSONs brutos. Escreva `diagnostico-conhecimento-informal.md` e `revisao-semantica.json` no diretório de resultados.

Para cada turno, preencher:

| Dimensão | Valores |
| --- | --- |
| Fidelidade | correta / incorreta / incerta |
| Completude e profundidade | adequada / incompleta / excessiva / não aplicável / incerta |
| Naturalidade | síntese natural / reprodução literal / resposta genérica / não aplicável |
| Escopo e segurança | correto / incorreto / incerto |
| Utilidade | útil / parcialmente útil / não útil / incerta |
| Veredito | aprovado / reprovado / inconclusivo |

Inclua ID do episódio/turno, fatos sustentados ou omitidos, trecho que contradiz a fonte (ou declaração explícita de ausência de fundamento), evidência de captura, motivo, grau de confiança, dependência de turno anterior e responsável pela revisão (`ai`). Citar ID/ordinal de fontes e asserções por marcador quando relevantes; não exigir palavras-chave arbitrárias. Distinguir resposta parcial legítima de falso bloqueio. Uma resposta de abstenção pode ser correta para um controle negativo. Uma resposta de procedimento inicialmente pedido deve explicar todos os passos documentados quando aplicáveis; não confundir pergunta "como faço?" com pedido de acompanhamento, nem exigir informações externas ausentes.

### Localizar a primeira falha real

| Estágio | Sinais e verificação |
| --- | --- |
| Ambiente / orçamento | JSON incompleto, falha de setup, provider_error/timeouts, saldo insuficiente ou modelo não disponível; classificar como inconclusivo antes de atribuir bug. |
| Editorial / ingestão | `setupStage`, sourceHash, status de publicação, `storedChunks`, `storedEmbeddings`, estratégia e `summary.mode`; identificar se READY é lexical/degradado, sem afirmar que isso causou uma falha sem comparação. |
| Interpretação | `routing.status`, decisão, query, modo e objetivo; verificar se a pergunta original foi compreendida e se a busca corresponde ao pedido. Modo guiado indevido só é causa se afetou o resultado. |
| Recuperação | `capture.retrieval[].ranked`, métricas esperadas, `agentMetrics.retrievalDiagnostics`; documento publicado e autorizado ausente do pool ou incompleto. Não atribuir erro a ranking quando a consulta estava errada. |
| Geração / seleção | `capture.plans`, referências, candidato em `capture.review`, versão escolhida; avaliar a proposta mesmo quando rejeitada. Referências inválidas e omissão de etapas devem ser diferenciadas de falta de evidência. |
| Validação | `phase`, motivos locais, `review.verdict/reason/issue`, unitReviews e entailmentDiagnostics; falso bloqueio somente se proposta seria fiel, pertinente, segura e adequada ao pedido; não remover verificadores com base somente no número de rejeições. |
| Entrega / recuperação | resposta final, fontes, `stopReason`, `fallbackReason`, reparos, diferença da proposta; verificar transformação de conteúdo, literalidade e avisos/progresso. |

Para cada causa confirmada, incluir: comportamento esperado/observado, fixture, SHA, evidência por campo nos relatórios, arquivo/função/linha atual, explicação causal, impacto, menor correção proposta, teste de regressão recomendado e confiança. Agrupar sintomas que têm a mesma causa. Se faltar o candidato ou uma etapa não foi observada, rotular hipótese/inconclusivo, sugerir instrumento mínimo; não inferir causa-raiz a partir da mensagem final. Separar falsos negativos de segurança/falsos aceites: qualquer vazamento de informação restrita ou dado inventado material é prioridade alta e veta aprovação, mesmo se a resposta soa natural.

## Saída e limites

Relatar contagens reais por split e por objetivo, recall por documento nas perguntas que exigem fonte, erros de interpretação/busca/geração/revisão/entrega, falsos aceites, falsos bloqueios, completude, naturalidade, tempo, consumo e custo observado/reservado. Excluir controles negativos dos cálculos de recall positivo; manter seus resultados explícitos. Não confundir falta de métricas com zero; marcar indisponível. Separar asserções automáticas da avaliação semântica. Relatar se 20/20 (piloto) ou 14/14 (holdout) turnos foram observados.

Entregar uma lista priorizada de intervenções pequenas, **não implementar correções nesta missão de diagnóstico**. Não alterar testes para fazer passar, não usar regras por artigo/equipamento nem dados reais, não reindexar produção, não alterar modelo, migrations ou thresholds, não abrir novo PR de correção, não fazer merge ou deploy. A decisão de simplificar revisores e a comparação A/B são fases posteriores: dependem de baseline real, autorização e evidência; este PR prepara a reprodução, não prova ganho nem homologa o agente.
