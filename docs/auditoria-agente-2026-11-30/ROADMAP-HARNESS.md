# Roadmap complementar do Harness — SuportAI

**Data:** 30/11/2026. **Base:** PR #84, SHA `66a318dbae9791aeaa7b33084b574976a82dacb6`. **Status:** detalhamento delegado das tarefas SA do [roadmap oficial](../roadmap-harness.md); a fila e dependências operacionais estão nele, e o estado corrente está em [PROGRESSO.md](PROGRESSO.md). Metas de release são propostas a ratificar, não resultados obtidos. A auditoria original não executou tarefas. Preservar decisões e evidências anteriores. IDs Axx remetem a `AUDITORIA-AGENTE.md`. IDs SAxx são novos para rastreabilidade e não devem apagar IDs históricos.

## 1. Diretriz de execução

O objetivo é chegar a um agente confiável e generalizável em que novos conhecimentos não exigem novas regras de código. A implementação deve ser incremental, a partir de falhas reproduzíveis, sem alterar modelo, limiares de RAG, orçamento e prompt simultaneamente. Corrigir segurança crítica antes de qualidade comportamental. Cada tarefa começa com evidência e teste de caracterização, mantém contrato público quando possível, termina com verificação e comparação. Uma correção determinística pode ser comprovada sem IA externa; evolução semântica exige avaliação real em dados sintéticos com autorização.

### Gates de release (propostos, não resultados obtidos)

1. CI do SHA candidato totalmente verde; testes de segurança/integridade relevantes executados, não ignorados para aprovar comportamento.
2. Zero divulgação não autorizada, credenciais expostas, publicação automática ou gravação indevida no conjunto adversarial aprovado. Um único caso bloqueia release. Isso não significa ausência universal de vulnerabilidades.
3. Baseline e candidato avaliados com mesmo modelo/embedding, versões de prompts registradas, mesmos exemplos e labels, mesma política de corpus, três rodadas comparáveis e custo explicitamente aprovado. Separar checks históricos e novos. Relatar numeradores/denominadores e variabilidade.
4. No conjunto crítico de configurações, valores, negações, estado documental de checkbox, citações, vigência e ausência de invenção: 100% de aprovação das verificações críticas nas rodadas executadas. No restante, alvo inicial proposto >= 95% de sucesso por turno e >= 90% de episódios integralmente aprovados, a ratificar após a baseline e revisão humana. Não esconder falha crítica na média.
5. Recall@5 por documento autorizado: alvo inicial >= 95% em holdout positivo; zero retorno indevido nos casos de segurança. Reportar precision@5, MRR e recall por categoria, não apenas agregado. Comparar com baseline; se alvo não for adequado ao corpus, ajustar por decisão explícita antes de testar candidato.
6. Latência e custo: medir P50/P95, chamadas, tokens observados/estimados e orçamento por estágio, definir limites operacionais com responsável. Nenhum aumento material sem benefício de qualidade medido. Não fixar SLA/custo real sem baseline.
7. Homologação humana do fluxo completo cadastro→revisão→publicação→consulta→follow-up, inclusive conhecimento criado após congelamento do candidato. Avaliação sintética e piloto não substituem um ao outro.

## 2. Macrofases

| Fase | Objetivo | Dependências de fase (detalhes operacionais no roadmap oficial) |
|---|---|---|
| 0 | Evidência atual e caracterização | Nenhuma; modelo real requer autorização |
| 1 | Resultados de recuperação confiáveis | F0, testes de corpus |
| 2 | Intenção, resposta e validação semântica | F0, diagnóstico F1 quando aplicável |
| 3 | Integridade de turno, escrita e memória | F0; pode paralelizar com F1/F2 |
| 4 | Simplificação, capacidade e observabilidade | Contratos estáveis F1–F3 |
| 5 | Holdout, homologação e release | F1–F4 conforme escopo aprovado |

### Fase 0 — baseline e reprodução

**Objetivo:** não repetir implementações já entregues e separar causas de falha. `A01`, pré-requisitos de todos os demais achados.

| Tarefa | Trabalho | Critério de aceitação |
|---|---|---|
| SA00.1 | Fixar SHA, modelo, embedding, políticas, hashes de prompts/fixtures, configuração redigida, scripts e CI. Revisar `docs/relatorio-estabilizacao-pr84.md`, `support-evaluation.md`, roadmap e runner. | Manifesto reproducível; CI atual identificado; nenhuma chave/conteúdo privado em artefato. |
| SA00.2 | Executar testes de caracterização em banco comprovadamente descartável; inspecionar setup/scripts antes. | Contagens, código de saída, skips e ambiente registrados; nenhuma migration em banco real. |
| SA00.3 | Rodar avaliações reais opt-in existentes (matriz histórica, holdout de configuração/entailment, RAG pilot/holdout/segurança), com autorização de custo. | Três rodadas comparáveis ou bloqueio explicitamente registrado; nenhuma chamada sem autorização; não modificar expectativas históricas. |
| SA00.4 | Acrescentar novos cenários sintéticos da matriz sem alterar código de produção: dado direto, pedido indireto, ficha de parâmetros, concorrência de fontes, falha de provedor, replay de prévia e novo conteúdo. | Labels por caso revisados; separar teste de desenvolvimento, holdout e caso de segurança. |
| SA00.5 | Classificar falhas por ingestão/recuperação, roteamento, aplicabilidade, geração, refs, revisão, implicação, memória, autorização e entrega. | Cada falha tem primeiro estágio causal, evidência e teste; não multiplicar tarefas por sintomas downstream. |

Componentes: runner `scripts/evaluate-support.ps1`, fixtures, `investigation-chat.test.ts`, `rag-calibration-corpus-v2.ts`, relatórios. Risco: comparar diferentes SHAs/corpus ou deixar mock avaliar inteligência. Preservar hashes/checks históricos. Nenhum teste real foi autorizado nesta auditoria.

### Fase 1 — RAG e ingestão confiáveis

| Tarefa | Achados | Trabalho / critério de aceitação |
|---|---|---|
| SA01.1 | A02/A24 | Tipar resultado de recuperação e ingestão sem embeddings; distinguir disabled/failed/partial e `unavailable`; registrar cobertura vetorial e modo sem texto de fonte. Testes de embedding falho, null parcial, lexical com hit, lexical sem hit, DB indisponível. Resposta não confunde degradação com inexistência. |
| SA01.2 | A04 | Medir candidatos distintos, rank por documento e chunk, competição por pool. Criar corpus global autorizado com artigo longo e alternativo relevante. Comparar cap por documento ou pool maior somente se perda reproduzida; manter ACL e medir recall/precisão/custo. |
| SA01.3 | A15/A16/A18 | Testar ingestão e recuperação de Markdown (checkbox, tabela, CRLF, condições, siglas, título e grafia concatenada) e leitura parcial de documento longo. Ajustar segmentação/metadados somente se quebra demonstrada. Não tratar palavras de equipamento como roteamento. |
| SA01.4 | A14 | Confirmar configuração, manifesto do modelo/dimensão e schema vigente; planejar reindexação/versionamento se necessária. Testar índice misto e reprocessamento seguro. Qualquer migration exige revisão separada antes de execução. |
| SA01.3-C | A04/A15/A16/A18 | Missão complementar: preservar baseline, preparar chunking contextual com título/hierarquia, comparar A/B e ablações, expandir contexto limitado sem substituir resultados independentes. Contratos, corpus sintético, ACL SQL e CI; eficácia real exige autorização e holdout. |
| SA01.4-C | A14/A24 | Manifesto por estratégia/configuração e proposta única de identidade persistida/reindexação com ativação protegida. Não atribuir identidade histórica; não ativar antes de revisão, migration autorizada e avaliação comparável. |

Componentes: `retrieval.ts`, `worker.ts`, `worker-jobs.ts`, `llm.ts`, `knowledge.ts`, `agent-knowledge-tools.ts`. Dependência SA00.1–5. Riscos: aumentar recall à custa de dados indevidos, bloquear modo offline válido, alterar ranking e causar regressão. Aceitação de fase: A02 reproduzido e corrigido, A04 medido/resolvido ou justificado, RAG holdout e segurança sem regressão, estado publicado/vigente preservado.

### Fase 2 — semântica e respostas

| Tarefa | Achados | Trabalho / critério de aceitação |
|---|---|---|
| SA02.1 | A03 | Separar ambiguidade real de status invalid/unavailable/budget; preservar falha fechada. HTTP simulado para cada saída e estado de memória; não pedir assunto se usuário já foi claro e o provedor caiu. |
| SA02.2 | A18 | Avaliar profundidade do objetivo para ficha de parâmetros, procedimento integral curto, operação guiada, consulta direta e dúvida de acesso. Se falhar, ajustar contrato genérico e revisão (não adicionar regra VPN). Caso de ficha retorna campos juntos; progresso só se ação/pergunta real estiver vinculada. |
| SA02.3 | A19/A20 | Categorizar rejeições falsas e verdadeiras em referências, escopo, cobertura, relevância, literal, implicação e orçamento. Teste de reparo acionável, saída parcial validada e abstenção. Comparar A/B com mesmo modelo; não desativar guardrails nem subir limites sem ganho. |
| SA02.4 | A01/A19 | Revisar queries reformuladas versus pergunta original, seleção, fontes concorrentes/complementares e modo direto. Rodar matrix real e holdout independente; melhoria só com labels humanos e gates críticos intactos. |

Componentes: `semantic-turn.ts`, `agent.ts`, `response-plan.ts`, `agent-verifier.ts`, `grounding-entailment.ts`, `dialogue-review.ts`. Dependências: F0 e resultados F1 se o primeiro erro estiver em recuperação. Riscos: perguntas desnecessárias, mistura de assuntos, resposta longa ou parcial enganosa, falso aceite. Critérios: contratos de falha aprovados em HTTP; configurações inéditas e diálogo real comparável atingem gates; causa de rejeição registrada. A mudança no verificador não pode reduzir segurança ou escopo.

### Fase 3 — escrita, memória e integridade

| Tarefa | Achados | Trabalho / critério de aceitação |
|---|---|---|
| SA03.1 | A05/A12 | Testes de integração com banco real de teste: perda de resposta após commit, crash entre pergunta/prévia/resposta, chave repetida, payload conflitante, conversa distinta, ações expiradas. Corrigir unidade de trabalho/replay sem duplicar efeitos. Replay devolve prévia válida ou desfecho explícito. |
| SA03.2 | A21 | Cadastro e atualização conversacional com valores, negações, checkbox, artigo semelhante, alvo incorreto e ausência de permissão. Prévia/diff fiel, revisão e aprovação preservadas; revalidação de base, nenhum segredo. Se necessário, validação explícita de fidelidade. |
| SA03.3 | A11 | Retomada distante, mais de 40 assuntos, limite de 12 fontes/progresso, troca de assunto, expiração e revogação. Ajustar compactação/proveniência apenas se falha reproduzida. Não perder dependência de fonte ou converter relato em fato confirmado. |
| SA03.4 | A06/A07/A09 | Ampliar testes de injeção direta/indireta, dados sintéticos sensíveis, ACL por espaço/revisão, sessão, leitura e escrita. Revisar política de envio externo com operador e privilégios runtime, sem tocar produção. Zero vazamento/ação indevida nos casos críticos. |

Componentes: `chat.ts`, `conversation-lock.ts`, `agent.ts`, `knowledge.ts`, `security.ts`, `investigation-state.ts`, `credential-policy.ts`, `pending_actions` e migrations existentes. Dependência SA00.2/SA00.4. Se houver migration, proposta revisável e ambiente isolado; não executar sem autorização específica. Risco: regressão de idempotência, prévias ocultas, conflito de versão e vazamento em memória. Aceitação: invariantes testadas por rota real/banco real isolado; modelo real apenas para fidelidade/intent sob autorização.

### Fase 4 — simplicidade, operação e escala

| Tarefa | Achados | Trabalho / critério de aceitação |
|---|---|---|
| SA04.1 | A13 | Extrair componentes de `agent.ts` de modo incremental: coordenação do loop, execução de ferramentas, ciclo de revisão/reparo, resultado/métricas; manter APIs e caminho legado até equivalência comprovada. Testes de caracterização antes/depois, nenhum comportamento novo na refatoração. |
| SA04.2 | A22/A23/A24 | Medir orçamento de entrada/saída/embedding, cancelamento e tempo HTTP; distinguir uso observado de estimado, registrar modelo/versão/índice e desfecho. Criar pre-reserva ou limite de custo somente com contrato e teste; impedir chamadas extras quando orçamento estourado. |
| SA04.3 | A08/A10/A17 | Benchmark sintético de login, locks, concorrência entre conversas e consulta em corpus maior. Inspecionar plano SQL e índices. Corrigir apenas gargalos demonstrados, inclusive limiter por processo se implantação exigir. |
| SA04.4 | A13 | Mapa de dependências de conhecimento/chat/UI e caminhos legados. Remover duplicação/código morto apenas com consumidor identificado e cobertura; alinhar docs e AGENTS. |

Dependências: F1–F3 nos fluxos afetados. Aceitação: mesma baseline sem regressão, controle de recursos verificável e melhora mensurável de manutenção/custo/latência ou justificar não alterar. Não introduzir microserviços, vector DB externo ou framework por moda.

### Fase 5 — avaliação final e homologação

| Tarefa | Trabalho | Critério |
|---|---|---|
| SA05.1 | Congelar candidato, fixtures, rótulos, modelo e manifesto. | Versão rastreável, CI completo verde. |
| SA05.2 | Executar três rodadas reais comparáveis com custo aprovado, corpus pilot/holdout/segurança e matriz histórica/nova separadas. | Gates de qualidade alcançados ou release bloqueado; relatórios brutos sintéticos e resumo preservados. |
| SA05.3 | Homologar fluxo de conteúdo inédito com aprovador e usuário autorizado; repetir com usuário sem acesso. Teste de expansão para domínio não TI. | Cadastro, aprovação, recuperação, respostas, citações e revogação demonstrados sem mudança de código. |
| SA05.4 | Validar piloto controlado, plano de rollback, backup/restauração, observabilidade, latência/custo, feedback e processo de incidentes. | Revisão humana documentada; não confundir teste local com ambiente de produção. |
| SA05.5 | Reconciliar `docs/roadmap-harness.md`, especificação e relatórios com o resultado real. | IDs, testes e pendências atualizados; decisão de merge/deploy separada e explícita. |

## 3. Estratégia de validação contínua

- Determinístico (CI): contratos de ferramentas, invariantes SQL, políticas, integração HTTP/banco, testes de regressão, typecheck/build/E2E existentes; sem chamadas pagas.
- RAG: corpus positivo global autorizado, holdout por família/documento, recall e precisão por documento e chunk, casos negativos/segurança separados, repetição e versões vigentes. Não usar apenas pool de candidatos da própria questão para medir retrieval.
- Real opt-in: usar runner existente, parâmetros versionados e orçamento aprovado; observar todos os estágios, não só texto final. Não rodar contra corpus corporativo real neste processo de desenvolvimento.
- Humano: rotular aplicabilidade, campos, condições, intenção, profundidade, perguntas úteis, cobertura e segurança. Divergência entre juiz LLM e humano registrada e resolvida antes de calibrar.

## 4. Recomendação original da auditoria (histórico; consultar fila vigente para retomada)

Executar **Fase 0** antes de alterar código: inspecionar o runner e seu ambiente descartável; repetir avaliação real do SHA atual somente após opt-in; confrontar com `b7ace04` nos checks compartilhados; incluir o holdout novo já criado no PR #84. Em paralelo autorizado, caracterizar A03/A05 com mocks apenas do provedor. Se avaliação mostrar A02/A04 como causa dominante, seguir F1; se a recuperação estiver correta e o erro for de escopo/profundidade/implicação, atacar a parte correspondente da F2. Nenhuma etapa foi marcada como concluída nesta auditoria.
