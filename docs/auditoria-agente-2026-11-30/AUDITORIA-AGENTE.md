# Auditoria técnica do agente SuportAI

**Data:** 30/11/2026 — **Escopo:** revisão estática orientada a riscos, evidência histórica e CI remoto.  
**Repositório:** `matheusdebrito/suportai` — **Branch:** `natural-support-responses` — **Commit:** `66a318dbae9791aeaa7b33084b574976a82dacb6`.  
**PR:** [#84 — Improve natural support responses](https://github.com/matheusdebrito/suportai/pull/84), aberto, não mesclado. Base `main`: `27131b1d2d2d738580d9cd563966495f9aa9e7e6`.

## 1. Resumo executivo

O SuportAI é um agente de consulta e gestão editorial de conhecimento com orquestração semântica, recuperação híbrida, ferramentas restritas, estado por investigação e revisão de evidências. A arquitetura já contém a maioria das capacidades necessárias ao piloto de TI. Não é necessário substituí-la por um framework multiagente. O problema é confiabilidade ponta a ponta: descobrir onde se perde a intenção, a fonte, o significado, a continuidade ou a resposta validada. O contrato editorial (rascunho, indexação, revisão, publicação humana) e as barreiras de autorização são ativos do projeto.

**Parecer:** aptidão funcional e comportamental do HEAD ainda não demonstrada para homologação integral. CI verde comprova os gates executados, mas não generalização com o modelo real. A evolução recomendada é medir, corrigir o mínimo por causa-raiz e validar conhecimentos inéditos. Não há evidência suficiente para declarar uma vulnerabilidade P0 explorada ou a aplicação segura em produção. Os bloqueios de homologação comportamental são P1; qualquer vazamento ou gravação não autorizada comprovada será P0.

### Cinco maiores riscos em ordem

| ID | Prioridade | Natureza | Risco e primeira ação |
|---|---|---|---|
| A01 | P1 | Lacuna de evidência atual | Não há execução real do HEAD localizada nos materiais examinados. Histórico de erros permanece relevante, mas não prova regressão atual. Rodar baseline comparável autorizada e holdout de configuração. |
| A02 | P1 | Confirmado no código; efeito no usuário a testar | Embeddings ausentes/falhos podem ser convertidos silenciosamente em indexação READY ou busca lexical; não se distingue degradação de ausência de conhecimento. Instrumentar e formalizar o resultado da recuperação. |
| A03 | P1 | Confirmado no código; frequência não medida | Falhas de interpretação por provedor, schema ou orçamento geram pergunta genérica ao usuário em vez de estado de indisponibilidade. Corrigir contrato de desfecho do roteador. |
| A04 | P1 | Risco estrutural, perda de recall não medida no HEAD | Pool de até 16 chunks antes de diversidade, sanitização e reranking; alternativas podem não chegar à revisão. Medir recall por documento e testar concorrência de fontes no mesmo corpus autorizado. |
| A05 | P1 | Defeito de contrato de replay confirmado; reprodução pendente | Turno persiste pergunta separadamente da resposta, prévia editorial é persistida em outra transação, replay bem-sucedido retorna `pendingActions: []`. Falha/reenvio pode perder prévia na resposta ou exigir nova mensagem. Testar invariantes e recuperação durável. |

Prioridades: P0 segurança/integridade crítica comprovada; P1 função essencial/release; P2 manutenção/desempenho/risco condicional; P3 otimização. Um risco não é automaticamente incidente ocorrido.

## 2. Evidência, fontes e limites

Os caminhos e linhas deste relatório referem-se ao SHA fixo. Para conferir qualquer arquivo, use a base `https://github.com/matheusdebrito/suportai/blob/66a318dbae9791aeaa7b33084b574976a82dacb6/` seguida do caminho e `#Lx-Ly`. Os caminhos abreviados `src/` e `sql/` neste relatório referem-se a `apps/api/src/` e `apps/api/sql/`, salvo indicação.

A árvore Git retornou 228 entradas, não truncadas (inclui diretórios). Foram consultados arquivos de arquitetura, chat, segurança, conhecimento, RAG, worker, contratos, orçamento, fixtures, testes, CI e relatórios. Não foi feita leitura exaustiva de cada arquivo ou de todo o histórico. Clone no ambiente da auditoria falhou por DNS; a inspeção ocorreu via GitHub em modo de leitura. Não há acesso ao banco implantado, ao `.env` efetivo, às dependências locais instaladas, à UI em execução nem aos relatórios ZIP privados do operador. Nenhuma execução de código do projeto, migration, instalação, chamada paga, escrita remota ou consulta a dados de produção foi realizada. Dados corporativos da solicitação não foram enviados a serviços externos de IA; os cenários propostos usam valores sintéticos.

Regras confirmadas em `AGENTS.md:5-12,25-45`: conhecimento publicado e autorizado, aprovação humana, vínculo administrativo de departamento não concede leitura por si só, revalidação de fontes, retenção de 30 dias por investigação. Preservar a especificação em `specs/001-agente-corporativo-conhecimento/` e o roadmap existente em `docs/roadmap-harness.md`. Os quatro documentos são entregues fora da árvore do repositório, para revisão e consolidação posterior, não como substituição automática dos existentes.

## 3. Etapa 1 — testes de integração e baseline

Stack: monorepo npm workspaces, TypeScript, Node 22 no CI, Fastify 5, React/Vite, PostgreSQL 17 com pgvector no CI, SDK OpenAI, Node Test Runner (`apps/api/package.json:5-38`; `package.json:4-16`; `.github/workflows/ci.yml:7-32`). Versões indicadas são restrições declaradas ou ambiente de CI, não versões de implantação.

### Resultados verificados do SHA atual

- [CI #46430344615](https://github.com/matheusdebrito/suportai/actions/runs/46430344615), job `141888109392`: concluído com sucesso. Log: 471 testes, 465 pass, 0 fail, 6 skipped, 0 cancelled/todo, duração da suíte 29,4 s. E2E 3 aprovados (19,5 s).
- Typecheck, duas migrations idempotentes no CI, smoke de preparação de banco do runner, `npm test`, RAG dry-run, build, validação de Compose e imagens, sandbox PDF, smoke local de CI, backup/restauração em bancos descartáveis: etapas concluídas com sucesso. Dependências: [audit #46430344710](https://github.com/matheusdebrito/suportai/actions/runs/46430344710), sucesso.
- `investigation-chat.test.ts:179-231,376-384`: seis casos de avaliação real ou calibração opt-in dependem de `RUN_REAL_EPISODES=1` (não confundir com validação do modelo real). O log registra modo dry-run para RAG. O isolamento em CI é demonstrado pela configuração de serviço PostgreSQL efêmero; a segurança de uma execução local depende do destino real, não só do nome de variável.
- Comandos definidos: `npm test`, `npm run typecheck`, `npm run e2e`, `npm run rag:evaluate -w @suportai/api`. Não foram executados nesta auditoria. `integration.test.ts:17-21` e `concurrency-telemetry.test.ts:15-21` exigem igualdade `DATABASE_URL`/`TEST_DATABASE_URL` e pulam se ausente; igualdade não demonstra sozinha que o banco é descartável. E2E inicia worker em modo development (`e2e/mvp.spec.ts:108-117`), portanto não executar indiscriminadamente.

| Fluxo | Evidência examinada | Cobertura / estado |
|---|---|---|
| Login e permissões | `integration.test.ts:17-24`; `concurrency-telemetry.test.ts:20-48`; `e2e/mvp.spec.ts:6-107` | HTTP real via inject e banco no CI; E2E navegador. |
| Publicação, PDF, fluxo editorial | `integration.test.ts:21-24,168-181,323,478`; `e2e/mvp.spec.ts:108-333` | Integração e worker real; modelo simulado onde indicado; qualidade semântica não inferida. |
| Idempotência, concorrência | `concurrency-telemetry.test.ts:50-80`; `investigation-chat.test.ts:733-824` | Integração com banco, responder simulado; crash após preparação/replay de prévia não confirmado. |
| Autorização, revogação e injeção | `investigation-chat.test.ts:534-732` | Casos HTTP de histórico, isolamento, revogação e conteúdo não confiável. Segurança adversarial geral ainda não verificada. |
| Roteamento e planos | `semantic-architecture.test.ts:47-273`; `response-plan.test.ts:16-308` | Contratos determinísticos/fornecedores simulados, não precisão do LLM. |
| Configuração literal | `response-plan.test.ts:277-308`; `episode-fixtures.ts:80-91`; `grounding-entailment-benchmark.ts:38-55` | Testes de notação e novo holdout real opt-in. |
| Generalização após cadastro de conhecimento inédito | Fixture de configuração + matriz real em `investigation-chat.test.ts:376-384` | Fluxo completo cadastro→revisão→indexação→consulta inédita, com modelo real, ainda não comprovado no HEAD. |
| Pagamento, checkout, assinatura | Nenhum fluxo no escopo funcional e árvore examinada | Não aplicável ao produto atual; não criar mecanismos de pagamento. |

### Histórico, não resultado do HEAD

`docs/relatorio-estabilizacao-pr84.md:121-156` relata rodada de `b7ace04`: 31 turnos, 7/10 episódios sem falhas, 10 checks primários e 4 complementares falhos, desafio de implicação 10/10; corpus RAG integral omitido nessa rodada. Também documenta resposta local que atribuiu opcionalidade não demonstrada a checkboxes e consultas com evidência recuperada mas síntese não aprovada. Registra correções posteriores de referência, notação, revisão por unidade, retomada, progresso e reparo. Não é prova de que o HEAD repete os erros, nem de que os resolveu com o LLM real. Outra rodada histórica de `cef658b` (linhas 31-38) registra recall@5 pilot 90,83%, holdout 92,50% e 20 casos de recuperação de segurança sem retorno indevido; condições e SHA diferentes impedem transferir os números para o HEAD. O corpus `rag-calibration-corpus-v2.ts:211-213` marca revisão humana pendente. **A01: gate atual bloqueado por falta de baseline real localizada.** Dependência: dados sintéticos, orçamento e aprovação externa; não reduzir critérios para passar CI.

## 4. Etapa 2 — confiança no cliente, autorização e segurança

| Achado | Estado / risco | Evidência | Correção ou validação |
|---|---|---|---|
| Autorização no backend | Controle presente | `security.ts:7-36`, `retrieval.ts:80-105,142-150`, `agent-knowledge-tools.ts:19-58` | Preservar filtro por usuário ativo, revisão de autorização, espaço e versão antes do modelo. |
| Publicação humana | Controle presente | `knowledge.ts:318-348` | Confirmação, aprovação, índice READY, vigência e transação. Testar revogação entre prévia e confirmação. |
| Revalidação de resposta e histórico | Controle presente | `chat.ts:28-46,82-127,296-340` | Manter validação de fonte, segredos, escopo e versão; diferenciar histórico de procedimento vigente. |
| A06 — verificação de segredos não exaustiva | P1 risco; não foi comprovado vazamento | `credential-policy.ts:1-16,57-90`, `worker.ts:26-36` | Regex protege formatos conhecidos, não é DLP completo. Testar credenciais sintéticas oblíquas, texto malformado e PDFs; preservar bloqueio, classificação e aprovação de dados enviados. |
| A07 — acesso de terceiros e transferência externa | P1 risco operacional | `llm.ts:4-13`, `AGENTS.md:34-45` | Chave mais opt-in é um gate, não aprovação por classe de dado. Revisar política de processamento e env efetivo, retenção do provedor e dados pessoais antes de expandir departamentos. |
| A08 — limitação de login em memória | P2 confirmado como desenho | `auth.ts:44-73` | Map por processo/IP com janela renovada; não é limite global, entradas não são limpas periodicamente no trecho. Concorrência e reinício podem enfraquecer limite. Medir carga e avaliar rate limit compartilhado/limpeza, se necessário. |
| A09 — privilégio do banco | Não verificado | `db.ts:2-14`, `sql/001_init.sql:42-114` | Banco acessado pelo backend, SQL de autorização explícito. Não inferir RLS/grants ativos, exposição pública, permissões do papel de runtime ou adequação de backups sem configuração real. |

Não há indicação de necessidade de senhas por artigo. O sistema não executa comandos na infraestrutura; o objetivo de orientar uma configuração não concede autorização VPN a um funcionário. Não tratar regex de segurança e validação de IDs como anti-padrão por princípio. A segurança deve continuar independente do modelo, e os dados do RAG não devem comandar ferramentas. OWASP 2026 LLM01/02/03 fundamenta o risco residual de prompt injection, divulgação e agência excessiva; documentação de referência ao final.

## 5. Etapa 3 — concorrência

| Fluxo / invariável | Evidência | Estado e risco |
|---|---|---|
| Um turno por conversa | `conversation-lock.ts:5-38`; `chat.ts:170-176,392-397` | Advisory lock de sessão no banco, não só memória; 409 quando ocupado. P2 A10: pool de locks max 4, timeout de conexão 1,5 s, mantido durante inferência. Medir fila, quinta conversa e saturação; não atribuir gargalo ocorrido sem teste. |
| Versão única por documento | `knowledge.ts:50-87,318-340`; `sql/001_init.sql:64-68` | Lock de documento + unique + comparação de base. Controle presente. |
| Trabalho de ingestão único por lease | `worker-jobs.ts:5-60,62-70`; `worker.ts:13-41` | SKIP LOCKED, lease token, renovação, commit atômico. Verificar falha/retentativa e compatibilidade com embedding degradado. |
| Estado da investigação | `investigation-state.ts:97-176`; `chat.ts:300-340` | Revisão otimista + lock e transação. Proteção presente. Limite de proveniência de 12 pode impedir avanço de snapshot (A11, P2) — teste de longa investigação e compactação segura. |
| Preparar prévia editorial e persistir turno | `agent.ts:998-1012`; `chat.ts:273-285,296-342`; `knowledge.ts:493-533` | A05: transações separadas; persistência da prévia pode sobreviver a falha de resposta. Validar recuperação em crash entre etapas; não há prova de prévia publicada sem confirmação. |

A integridade do turno deve ser definida como um resultado recuperável por operação, não como lock que por si só assegura entrega. Não manter transação aberta durante inferência. Locks existentes são úteis e não devem ser removidos sem teste.

## 6. Etapa 4 — idempotência e recuperação

| Achado | Evidência | Impacto e validação |
|---|---|---|
| A05 — replay perde ações pendentes | `chat.ts:177-210,273-279,338-357`; `agent.ts:1006-1012` | Replay de chave válida com resposta persistida devolve array vazio de ações. Recarregar conversa pode recuperar prévias via `chat.ts:114-127`, mas o contrato de resposta ao POST não é equivalente. Testar perda de resposta, replay e reload. |
| A05 — chave incompleta não retoma | `chat.ts:201-204,273-279` | Se a pergunta foi gravada e resposta não existe, o mesmo pedido recebe 409. É falha fechada legítima contra duplicação, mas recuperação de operação incompleta não é automática; definir estado/resultado e retomada segura. |
| Chave global | `sql/007_idempotency.sql:1-11`; `chat.ts:197-198` | Unique global, leitura escopada por conversa. P2 A12: colisão ou reutilização em outra conversa deve resultar em erro seguro/previsível, não erro genérico. Não afirmar exploração. |
| Confirmação de prévia | `knowledge.ts:499-533` | Lock e `result_version_id` impedem duplicar rascunho. Replay de rascunho já confirmado retorna IDs antes da checagem de edição; conteúdo não retornado. Testar revogação e avaliar contrato de retorno. |
| Pagamento/webhooks | Não aplicável ao SuportAI atual | Não introduzir gateways ou idempotência de pagamentos. |

## 7. Etapa 5 — separação de responsabilidades

Critério: contagem aproximada de linhas retornadas para candidatos próprios examinados, excluindo dependências, arquivos gerados e assets. Não é ranking exaustivo de todo o repositório (frontend completo não foi lido). Linhas isoladamente não determinam refatoração.

| Arquivo | Linhas aproximadas | Responsabilidades e risco |
|---|---:|---|
| `integration.test.ts` | 1324 | Fluxo integrado extenso, bom para invariantes; dividir por domínio somente se houver benefício de isolamento/diagnóstico. |
| `agent.ts` | 1048 | Orquestração, prompts, RAG, ferramentas, políticas, verificação, recuperação, telemetria e escrita de prévia. A13: alta superfície de mudança; primeiro candidato a extração incremental. |
| `investigation-chat.test.ts` | 824 | Cenários HTTP/real, fixtures, avaliações; preservar comparabilidade e gates. |
| `knowledge.ts` | 581 | Rotas, transações editoriais, chunking, deduplicação e publicação. Separar somente a partir de necessidade comprovada. |
| `semantic-architecture.test.ts` | 575 | Contratos semânticos e integração simulada. |
| `chat.ts` | 399 | Identidade, histórico, roteamento, idempotência, persistência, telemetria. A05 justifica separar unidade de trabalho/replay. |
| `agent-verifier.ts` | 387 | Revisões legadas e planejadas, verificação local, implicação. A13: risco de contratos divergentes. |

**Primeiro candidato:** `agent.ts`, especialmente transições entre plano, revisão, recuperação e execução de ferramenta (`61-210,248-357,421-536,858-1044`). Extrair contratos testáveis, e não duplicar regras. Não remover caminho legado enquanto consumidores e regressões não forem mapeados. A refatoração ampla não precede a baseline.

## 8. Auditoria específica do agente e RAG

### 8.1 Fluxo de mensagem observado

1. Fastify autentica e valida entrada; `chat.ts:155-232` valida mensagem (até 4000 caracteres), segredo, chave, proprietário, histórico autorizado; trava conversa.
2. `chat.ts:233-267` recupera até 40 assuntos visíveis, janela recente e contexto. `semantic-turn.ts:175-210` utiliza Structured Outputs (`semantic_turn_v3`), valida, repara uma vez dentro do orçamento; decide rota, objetivo, intenção, modo e query.
3. `agent.ts:61-107,248-273,329-356` usa orçamento compartilhado, executa consulta interpretada e disponibiliza ferramentas. Busca híbrida: SQL autorizado + FTS + vetor, rerank lexical/semântico determinístico.
4. `response-plan.ts:28-58,106-163` constrói catálogo de spans com IDs estáveis no turno e resolve plano de unidades (afirmação, instrução, comparação, pergunta, literal). Seleção não concede autorização.
5. `agent.ts:421-536`, `agent-verifier.ts:279-387`: validação local, revisão independente de aplicabilidade/escopo/cobertura/unidades e auditoria adicional de implicação quando necessária. Reparo limitado, sem contornar rejeição semântica.
6. `chat.ts:287-357` revalida segredos, usuário, fontes e progresso; grava resposta e telemetria. História e estado não são fontes técnicas oficiais.

### 8.2 Ingestão e recuperação — achados detalhados

| ID / prioridade | Evidência e causa | Impacto / comportamento desejado | Correção mínima, dependências, validação |
|---|---|---|---|
| A02 P1 | `worker.ts:29-38` captura falha de embedding e grava null; `worker-jobs.ts:37-45` marca READY; `retrieval.ts:129-134` captura falha de query embedding e segue lexical. | Busca textual degradada pode ser válida, mas usuário e operador não distinguem falha semântica de fonte inexistente. Risco de falso negativo em pergunta indireta. | Resultado tipado com modo hybrid/lexical-only, motivo e cobertura de vetores. Telemetria de ingestão/consulta, reprocessamento seletivo. Não bloquear publicação lexical por padrão sem política; testar falha parcial, total e modo desabilitado. |
| A04 P1 | `retrieval.ts:44-68,80-114,129-159`: SQL limita pool a min(3×limit,16) por chunk antes de filtrar conteúdo e favorecer diversidade. | Artigo longo pode ocupar candidatos; depois da deduplicação por versão, alternativa pertinente já pode estar fora do pool. Reranker não recupera o que não recebeu. | Medir recall de documento e chunk, diversidade e conflito; comparar pool autorizado por documento e cap de chunks por versão sem mudar limiar às cegas. Corpus global autorizado, distractors e fontes concorrentes. |
| A14 P2 | `llm.ts:10-13`, `sql/001_init.sql:69-78`: dimensão fixa 1536; schema examinado não registra modelo de embedding em cada vetor. | Se o modelo mudar e gerar mesma dimensão, vetores antigos e novos podem ser comparados em espaços distintos. Não há evidência de troca efetiva. | Manifesto de índice (modelo, dimensão, revisão de chunking), migração/reindexação planejada se mudança real. Não fazer alteração de modelo durante baseline. Verificar migrations restantes e configuração do ambiente. |
| A15 P2 | `knowledge.ts:17-49`, `worker.ts:28-30`, `agent-knowledge-tools.ts:36-38,58-64`, `response-plan.ts:32-54`: blocos por linha em chunks de 1100 chars, leitura integral limitada a 10 mil chars. | Documentos grandes permitidos (até 450 mil chars) não podem ser rotulados integrais por truncamento; trechos podem perder vínculo entre condição e valor. O código sinaliza truncamento corretamente. | Testar títulos, CRLF, tabelas, listas, condições separadas e documentos longos; recuperação por seção ou janela quando demonstrada necessidade. Nunca declarar completo o conteúdo truncado. |
| A16 P2 | `retrieval.ts:16-32,38-57,82-97` usa dicionário simple, termos exatos, listas de stop words e similaridade vetorial. | Grafia concatenada (ex. ForticlientVPN) e sinônimo indireto podem depender fortemente do embedding/reformulação. Não é falha demonstrada do exemplo. | Testes de português, grafia, siglas e consultas indiretas em modo lexical/híbrido; se necessário, aliases como metadados de conhecimento ou normalização geral. Não hardcode VPN. |
| A17 P2 | `retrieval.ts:80-105`: cálculo lexical/vetorial combinado após filtro, subconsulta de texto integral por candidato. | Escalabilidade com volume não demonstrada; presença de HNSW/GIN não garante uso do índice ou recall. | EXPLAIN ANALYZE exclusivamente em banco sintético, perfis de 1k/10k/100k chunks se representativos, P95 e recall; manter ACL antes de retorno de candidatos. |

Ingestão positiva: rascunho e job na mesma transação; versionamento, arquivo PDF, detecção de segredos, lease de worker e publicação após READY (`knowledge.ts:50-87,318-340`, `worker-jobs.ts:23-51`). A consulta recupera só versão vigente publicada e autorizada; comparação histórica é ferramenta separada. Não recomendar substituir banco ou modelo sem medir.

### 8.3 Intenção, contexto, respostas e verificação

| ID / prioridade | Evidência / problema | Solução e teste |
|---|---|---|
| A03 P1 | `semantic-turn.ts:175-210` distingue invalid/unavailable/budget; `chat.ts:260-286` converte todos em pergunta genérica de assunto com métrica `provider_failure`. Falha técnica não é ambiguidade do usuário. | Respostas e telemetria discriminadas: ambiguidade real → pergunta útil; provedor → indisponibilidade; schema → falha de interpretação/reparo; orçamento → limite. Não executar escolha de assunto via regex após falha. Teste HTTP para cada status, rota e persistência. |
| A18 P1 risco | `semantic-turn.ts:182`, `agent.ts:84-95`, `agent-verifier.ts:327`: pedido aberto de ajuda operacional tende a modo guiado; verificador rejeita passos futuros. | Ficha de parâmetros simultâneos não é procedimento sequencial. Avaliar se pergunta “como configuro?” recebe conjunto de dados útil, sem interrogatório artificial. Preferência dinâmica por objetivo e formato de evidência, não regra por equipamento. Teste com ficha inédita, procedimento de um passo e diagnóstico multi-etapas. |
| A19 P1 risco | `agent.ts:482-536`, `agent-verifier.ts:327-387`: revisão de escopo/unidades e entailment usam mesmo modelo configurado; segunda chamada separada não significa independência estatística. Reparo depende de orçamento. | Medir falsos bloqueios e aceitações por categoria com labels humanos, uso de orçamento, retorno parcial seguro. Preservar revisão de escopo e referências; não retirar verificador para melhorar taxa. Comparar arquitetura mais simples em A/B só após baseline. |
| A11 P2 | `chat.ts:231-251,307-318`; `conversation-memory.ts:17-48`; `investigation-state.ts:55-94,115-119`: janela global 60, roteamento 8, até 40 assuntos, memória derivada curta e fontes limitadas a 12. | Estado persistente melhora continuidade, mas investigação extensa pode ter origem textual fora da janela e exceder capacidade de proveniência. | Testar retomada distante, conflitos, exclusão e expiração, fonte revogada/atualizada e overflow. Compactar apenas com dependências rastreáveis, não converter hipótese em fato. |
| A13 P2 | `agent.ts:73-95,176-202,329-356,421-536,858-1044` contém caminho semântico planejado, legado/offline, regras e contratos coexistentes. | Manutenção e paridade comportamental difíceis; não é prova de que regex governa a rota online. | Extrair estados de execução e adaptadores; unificar desfechos e contratos após testes de caracterização. Preservar legado se necessário e explicitá-lo na telemetria. |
| A20 P2 | `response-plan.ts:113-160`: máx. 20 unidades, 3 refs/unidade, 3500 chars, 4 versões; `agent-verifier.ts:328-337` transmite catálogo e texto integral em revisão. | Limites válidos, mas cobertura de procedimentos longos e custo podem divergir; não afirmar integralidade acima da evidência. | Medir distribuição de tamanho e motivos de rejeição, decompor em etapas/documentos quando necessário, checar saturação por caso. |

**Configuração literal:** o HEAD já tem `structured-evidence.ts:1-26,34-73`, `response-plan.ts:121-150` e `response-plan.test.ts:277-308`. O parser identifica campo, checkbox e linha de tabela; o servidor pode renderizar exatamente a notação da evidência. Uma caixa vazia não demonstra que o ajuste esteja desativado na máquina, nem autoriza ativação ou prova opcionalidade. O valor de porta anotado não prova que ela está em uso. Essa nuance é importante para o caso do usuário. A política de resposta deve entregar o conjunto dos valores registrados e deixar claro o que não está documentado, inclusive instalação e concessão de acesso. Não há justificativa para alterar código especificamente para FortiClient.

### 8.4 Ferramentas e gestão de conhecimento

| Ferramenta | Contrato e proteção observados | Lacuna a validar |
|---|---|---|
| `search_knowledge` | Query não vazia <= 500 chars, bloqueio de segredos, orçamento/cache; `agent.ts:248-273` | A02/A04; modo de recuperação e erro tipado. |
| `get_knowledge_document` | ID válido, autorização, versão vigente; `agent.ts:926-937`, `agent-knowledge-tools.ts:19-38` | Truncamento, leitura de seção e atualidade. |
| `list_document_versions` | ID autorizado e histórico separado; `agent.ts:938-956` | Seleção de versão relevante, limites, confronto com vigente. |
| `select_knowledge` | Seleção de versões recuperadas, alternativas mantidas; `agent.ts:870-902` | Caminho legado; planejado atual usa catálogo/refs. Não duplicar escolha. |
| `compose_grounded_answer` | Plano estruturado e IDs emitidos pelo servidor, revisão; `response-plan.ts:77-163` | Falsos bloqueios/aceitações, não ignorar escopo. |
| `ask_clarification`, `respond_social` | Pergunta/social sujeitos a revisão, separação de respostas técnicas; `agent.ts:541-558,903-916` | Evitar clarificação por erro de provedor; não responder procedimento sem fonte. |
| `list_writable_spaces` | Consulta de espaços editáveis; `agent.ts:275-279,917-925` | Revalidação final e limites de lista. |
| `prepare_article` | Intenção editorial revisada, espaço editável, preview, controle de base e confirmação humana; `agent.ts:957-1012` | A05 e A21: fidelidade de conteúdo e seleção do alvo da atualização; não publicar automaticamente. |

**A21 (P2, risco editorial):** `agent.ts:964-995` revisa intenção e destino para artigo novo, valida comprimentos e segredos, porém no trecho analisado não há contrato independente de fidelidade do conteúdo ao relato do usuário nem exigência explícita de versão-alvo originada de uma escolha confirmada para atualização. A prévia e aprovação humana mitigam, mas uma proposta pode omitir/reformular parâmetros ou apontar artigo errado. Validar preservação exata de valores/negações, diff, escopo, alvo e conflito; se necessário, introduzir validação de mudança e confirmação específica. O limite de 4000 chars da mensagem (`chat.ts:159`) é menor que 10000 chars da proposta (`agent.ts:970`); entradas longas por conversa precisam de UX clara ou encaminhamento para cadastro de artigo/PDF, não truncamento silencioso.

### 8.5 Harness e observabilidade

Controles existentes: `agent-budget.ts:38-57,69-151` (defaults 8 passos, 5 buscas, 4 tools/etapa, 12 fontes, 60s, 1800 tokens de saída/call, 9000 de saída/turno e 40000 total), `agent-deadline.ts:12-25` (prazo de espera), `agent.ts:140-154` (métricas), `chat.ts:289-290,345-355` (logs categóricos e telemetria). Esses são valores padrão, não configuração efetiva do ambiente.

- **A22 P2:** `agent-budget.ts:92-114` calcula teto de saída a partir do saldo e contabiliza entrada após a chamada. Portanto 40 mil não é um hard cap de tokens de entrada+saída antes do envio. Embedding tem timeout/retry próprios (`llm.ts:7-13`); contabilização monetária e tokens de embedding no orçamento por turno não demonstrados. Limite de custo financeiro exato não verificado. Recomenda-se medir/reservar tokens de entrada, orçamento por tipo de chamada e custo observado/estimado separado.
- **A23 P2:** `agent-deadline.ts:17-25` usa `Promise.race`, não cancela operação subjacente; comentário reconhece. Leitura pode terminar após timeout e consumir banco/provedor. Adicionar cancelamento quando suportado, `statement_timeout` e teste de carga se necessário; não utilizar wrapper em escrita. Não confundir tempo do agente com latência HTTP end-to-end.
- **A24 P2:** logs categóricos são positivos para confidencialidade, mas diagnóstico de estágios incompleto se A02 ocorrer; guardar métricas de etapa, versão de prompt/modelo/índice, modo de recuperação, razão de erro, precisão, custo, latência e IDs opacos. Artefatos de avaliação sintética devem permitir reproduzir propostas/rejeições; produção deve evitar texto interno, senha e token.

## 9. Maturidade — rubrica interna, provisória

N0 inexistente; N1 rudimentar; N2 funcional limitado; N3 estruturado e validado em cenários conhecidos; N4 robusto/generalizável amplamente validado; N5 maduro monitorado e continuamente avaliado em produção. Os números abaixo são julgamento de arquitetura e evidência disponível, não métricas calculadas nem certificação.

| Pilar | Nível provisório | Justificativa e limite |
|---|---:|---|
| Arquitetura | 3 | Orquestração modular e CI; A13 coexistência de fluxos. |
| Compreensão semântica | 2 | Structured Outputs e simulações, histórico de erro informal, sem real atual. |
| Recuperação | 3 | Híbrida, ACL, corpus anterior; A02/A04. |
| Seleção de evidências | 2 | Contrato de refs robusto em testes, aplicabilidade real ainda pendente. |
| Raciocínio/investigação | 2 | Ferramentas, reparo e progresso; comportamento inédito não comprovado. |
| Tool calling | 3 | Contratos e limites, escrita contida; A05/A21. |
| Memória | 3 | Isolamento, retenção, revisão e testes HTTP; A11. |
| Context engineering | 3 | Janelas, assuntos, proveniência, catálogo; custos e limites não calibrados no HEAD. |
| Geração de respostas | 2 | Plano e revisão por unidade, qualidade real atual desconhecida. |
| Gestão de conhecimento | 3 | Rascunho, versão, indexação e aprovação; fidelidade conversacional a validar. |
| Segurança | 3 | Controles e testes conhecidos; implantação/ataques residuais não verificados. |
| Harness | 3 | Orçamento, gates, testes e corpus; limites monetários e avaliação real pendentes. |
| Observabilidade | 3 | Logs e métricas categóricas; A02/A24. |
| Testes | 3 | 465 passes + E2E, corpus real separado; lacunas E2E real e rótulos humanos. |
| Confiabilidade | 2 | Histórico de falhas e ausência de demonstração do HEAD real. |
| Generalização | 2 | Holdouts e vários domínios, teste de conteúdo totalmente novo ainda gate. |
| Escalabilidade | 2 | Pool e locks limitados; benchmark de carga/índice não disponível. |

Maturidade global sugerida: **N2–N3**. Estrutura de N3 em muitos componentes, inteligência ponta a ponta ainda não validada para declarar N4. Não calcular média artificial dos pilares.

## 10. Comparação com boas práticas e recomendação

| Prática | Avaliação do SuportAI | Ação |
|---|---|---|
| Agente único e ferramentas restritas | Compatível | Preservar; multiagentes não são requisito. |
| Structured Outputs com validação do servidor | Presente | Unificar contrato de falha semântica; testar modelos suportados. |
| RAG autorizado e grounded generation | Presente | A02/A04 e rastrear seleção; não confundir relevância com implicação. |
| Human-in-the-loop para gravação | Presente | A05/A21, garantir fidelidade e replay. |
| Separação de instruções e dados | Presente como mitigação | OWASP: injeção residual exige limites de acesso e testes adversariais; prompts não bastam. |
| Avaliação baseada em tarefas e rastros | Presente, incompleta | A01, baseline atual, holdout congelado, labels humanas e métricas por estágio. |
| Simplicidade e confiabilidade | Oportunidade | A13, refatorar com prova e evitar adicionar mais chamadas sem benefício medido. |

Referências externas consultadas em 30/11/2026: [Anthropic — Building effective agents](https://www.anthropic.com/research/building-effective-agents), [OpenAI — A practical guide to building agents](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/), [OpenAI — Evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices), [OWASP — Prompt Injection](https://genai.owasp.org/llm2026/llm012026-prompt-injection/), [Sensitive Information Disclosure](https://genai.owasp.org/llm2026/llm022026-sensitive-information-disclosure/) e [Excessive Agency](https://genai.owasp.org/llm2026/llm032026-excessive-agency/). Referências são orientações de engenharia, não prova de comportamento do repositório; nenhuma adoção de API de avaliação externa é necessária.

**Próxima ação:** executar a macrofase 0 do roadmap complementar, com foco em evidência atual. Entre os fluxos especializados de correção, começar por testes de integração (`integration-request-tests`) para caracterizar A03/A05 e separar integração real de simulação. Para RAG, usar o runner já existente com autorização e instrumentar A02/A04. Não iniciar refatoração ampla, troca de modelo ou merge por causa desta auditoria. Se os novos testes demonstrarem vazamento ou publicação indevida, interromper evolução comportamental e corrigir segurança primeiro.

**Não verificado:** estado implantado, configuração de modelo/embedding, população real do corpus, grants/RLS efetivos, todas as rotas e frontend, throughput/latência/custos reais do HEAD, eficácia de correções no modelo real e prova de ausência de vulnerabilidades. Nenhuma alteração foi feita no repositório. A auditoria é materialmente útil e rastreável, mas parcial nesses aspectos; não confundir com homologação completa.
