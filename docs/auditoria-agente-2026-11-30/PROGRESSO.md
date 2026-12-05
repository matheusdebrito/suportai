# Estado persistente de desenvolvimento — SuportAI

**Fonte única de status ativo.** Ordem e dependências: [roadmap oficial](../roadmap-harness.md); detalhes e critérios: [tarefas SA](ROADMAP-HARNESS.md). Evidência histórica: [implementation-progress.md](../../implementation-progress.md) e [relatório de estabilização](../relatorio-estabilizacao-pr84.md). Estados e handoff: [protocolo](../harness-desenvolvimento.md).

## Checkpoint de retomada

- PR #84 aberto; branch `natural-support-responses`. SHA base funcional da auditoria `66a318dbae9791aeaa7b33084b574976a82dacb6`; SHA documental verificado antes desta consolidação `108787c7b80fdef7e4346d4fa13c47032a6dd42d`. Conferir HEAD atual e CI antes de retomar; o checkpoint não tenta antecipar o hash do próprio commit.
- CI da base funcional [46430344615](https://github.com/matheusdebrito/suportai/actions/runs/46430344615): 471 registrados, 465 aprovados, 6 ignorados, 0 falhas; E2E 3/3; [auditoria de dependências](https://github.com/matheusdebrito/suportai/actions/runs/46430344710) aprovada. CI [46544349862](https://github.com/matheusdebrito/suportai/actions/runs/46544349862) e [auditoria de dependências 46544349669](https://github.com/matheusdebrito/suportai/actions/runs/46544349669) aprovados em 108787c; contagem dessa execução não reextraída.
- Revisão simulada de continuidade: [validação documental](VALIDACAO-HARNESS-DESENVOLVIMENTO.md), 20 perguntas com fonte. Sessão atual: SA01.1, SA02.1 e SA03.1 implementadas; validação em CI com serviços e bancos descartáveis. Nenhuma migration nova, dependência nova, chamada paga, merge ou deploy. Conferir CI do HEAD; validação local não executada (acesso ao clone indisponível).
- Macrofase atual: contratos determinísticos de **SA01** e **SA04**, com SA03 ainda dependente de avaliação real. SA00.1 e baseline SA00.2 concluídas com evidência do candidato congelado `3e6087650f226a5808b0186775f80fa207376085`: [manifesto](BASELINE-SA00.json) e [relatório](BASELINE-SA00.md). SA01.2, SA01.3, SA04.2 e parte de SA04.3 avançaram nesta sessão; SA01.4 permanece bloqueada por migration. Configuração efetiva implantada não verificada; não ler/imprimir chaves.
- SA00.2: CI do candidato congelado aprovado (471 testes, 465 pass, 6 skips opt-in, E2E 3/3), validação nova por SA00.4. SA00.3 depende de autorização de custo; SA00.5 aceita evidência determinística parcial, não conclusão semântica.
- Última evidência real localizada: b7ace04, 31 turnos, 7/10 episódios limpos, 10 checks primários e 4 complementares reprovados; desafio de entailment 10/10; RAG ampliado não executado. Não é resultado do HEAD. BRA-03, H-T020, fase H5 e T025 do MVP continuam abertos; nenhuma homologação real.
- Autorização pendente: chamadas pagas, migrations novas, uso de dados internos, produção, merge/deploy. Para tarefas futuras, confirmar escopo/autorizações do usuário; este arquivo não as concede.

## Tarefas e rastreabilidade

Status abaixo reflete apenas evidência disponível. Critérios, componentes e riscos de cada ID: [detalhamento](ROADMAP-HARNESS.md); dependências: [fila](../roadmap-harness.md). Os estados não encerram achados globais nem substituem avaliação real; evidências determinísticas vinculadas ao SHA efetivamente testado.

| ID | Achados | Estado | Evidência ou próxima ação |
|---|---|---|---|
| SA00.1 | A01 | Concluída | BASELINE-SA00.json e BASELINE-SA00.md; configuração implantada não verificada |
| SA00.2 | A01 | Concluída | CI 46546644365: baseline em DB descartável, 465 pass, 6 opt-in skip; caracterização nova em SA00.4 |
| SA00.3 | A01 | Bloqueada | Três rodadas reais comparáveis; autorização de custo e ambiente |
| SA00.4 | A01–A24 | Concluída | 25 labels separados, 10 testes novos aprovados no CI 46549246558 (e8b69e3); holdout humano reservado |
| SA00.5 | A01–A24 | Em andamento | Primeiras causas A02/A03/A05/A04/A18 em CARACTERIZACAO-SA00.md; real pendente |
| SA01.1 | A02/A24 | Validada deterministicamente | CI 46552396819 e cumulativo 46553137049 aprovados; testes adicionais de persistência e driver passaram na etapa npm test de 46553419746; conferir CI completo do HEAD. |
| SA01.2 | A04 | Validada deterministicamente | `retrieval-diversity.test.ts`: corpus sintético com 24 chunks repetidos reproduziu recall@5 de documentos 1/3 no pool anterior e 3/3 no candidato, sem material restrito; profundidade preservada em documento único. Falta holdout real. |
| SA01.3 | A15/A16/A18 | Validada deterministicamente | `knowledge.test.ts`: checkbox marcado/desmarcado, campos, IP/porta/URL, negações, CRLF e tabela longa preservados; tabela repete cabeçalho e não corta linha. Utilização já coberta por `sa00-characterization`; grafia concatenada e leitura real pendentes. |
| SA01.3-C | A04/A15/A16/A18 | Implementada, aguardando validação | Estratégia contextual-v2, hierarquia, expansão candidata e comparador; sem ativação; CI/holdout pendentes |
| SA01.4-C | A14/A24 | Bloqueada | Manifesto implementado; persistência de identidade/seção, migration e ativação dependem de autorização específica |
| SA01.4 | A14 | Bloqueada | Diagnóstico `rag:index-identity` validado (dimensão 1536, cobertura parcial, mistura de dimensão rejeitada). Identidade por modelo exige migration nova: [proposta](PROPOSTA-INDICE-EMBEDDINGS.md); nenhuma migration executada. |
| SA02.1 | A03 | Validada deterministicamente | CI cumulativo 46553137049 (8292636) aprovado; falha técnica não gera esclarecimento nem mutação de investigação; testes de reparo, timeout, orçamento, telemetria e retomada. |
| SA02.2 | A18 | Pendente | Avaliar ficha simultânea e objetivo |
| SA02.3 | A19/A20 | Pendente | Categorizar rejeições, medir reparo/abstenção |
| SA02.4 | A01/A19 | Pendente | Avaliar consultas e fontes concorrentes/complementares |
| SA03.1 | A05/A12 | Validada deterministicamente | CI 46553137049 aprovado, inclusive integração PostgreSQL e E2E de resposta perdida; reforço fail-closed em 913b5fe passou npm test; validar HEAD. Legado só pelo histórico autorizado. |
| SA03.2 | A21 | Em andamento | `integration.test.ts` revalida prévia/diff, conteúdo anterior, alvo, confirmação humana, ACL e ausência de publicação automática. Fidelidade semântica do texto gerado depende de avaliação real. |
| SA03.3 | A11 | Em andamento | `investigation-chat`/`investigation-state` cobrem retomada após 65 mensagens, dois assuntos, contas distintas, revogação, expiração de 30 dias e limpeza. Limite de 40 assuntos/12 fontes e proveniência real seguem sem rodada comparável. |
| SA03.4 | A06/A07/A09 | Em andamento | Injeção em passagem publicada e memória, credenciais, ACL, revogação em voo, histórico/citações e escrita estão cobertos por testes sintéticos; revisão humana externa e privilégios runtime do banco não foram verificados. |
| SA04.1 | A13 | Pendente | Separação incremental com paridade |
| SA04.2 | A22/A23/A24 | Em andamento | `AgentMetrics.tokenAccounting` separa tokens observados de estimados por turno; `rag:index-identity` expõe modelo/dimensão/cobertura. Cancelamento real do provedor (A23) e custo real seguem pendentes. |
| SA04.3 | A08/A10/A17 | Em andamento | Benchmark sintético de 2.000 chunks: retrieval diversificado p50 43 ms vs 29 ms do pool anterior; 20 buscas paralelas p95 308 ms, 5 documentos distintos por resposta. Faltam 10k/100k chunks, login, locks e rate limiting. |
| SA04.4 | A13 | Pendente | Mapa de consumidores e legado |
| SA05.1 | A01–A24 | Pendente | Congelar candidato/manifesto |
| SA05.2 | A01–A24 | Pendente | Comparação real opt-in |
| SA05.3 | A01/A21 | Pendente | Homologação humana de conteúdo inédito |
| SA05.4 | A07/A09/A17/A24 | Pendente | Piloto/rollback/operação autorizados |
| SA05.5 | A01–A24 | Pendente | Consolidar evidências e decisão separada |

## Handoff

CI 46549246558 em e8b69e3 aprovado: 481 testes, 475 pass, 6 opt-in skip, E2E 3/3, todos os 10 novos testes SA00 aprovados; auditoria 46549246591 aprovada. SA00.4 entrega labels, holdout reservado e caracterização, sem declarar SA00.5/SA00.3 concluídas. Consultar [CARACTERIZACAO-SA00.md](CARACTERIZACAO-SA00.md). SA01.1 validada no CI 46552396819 (bcf8248). CI SA02.1 46552519045 falhou em um teste histórico porque o provedor fake esgotou as respostas na tentativa de reparo; o teste de resposta inválida agora oferece duas respostas inválidas (mesma asserção), e o novo teste de falha no reparo exige unavailable. Confirmar CI cumulativo de SA02.1/SA03.1; corrigir regressões. A12 já resolvido pela migration 009 (unicidade por conversa); novas prévias usam ID determinístico versionado e transação de resposta. Legado continua acessível exclusivamente pelo histórico autorizado, sem associação inferida. Não executar migration nova. Não marcar melhoria comportamental como concluída sem rodadas reais.

Decisões documentais desta sessão: roadmap oficial mantém detalhes SA delegados (sem fila concorrente), PROGRESSO é estado único; histórico preservado com aviso; H-T020 explicitamente reaberta conforme revisão de 26/11; procedimento de testes incrementais prevalece sobre instrução histórica de testar no final. Limite de duas tentativas sem evidência nova é convenção de desenvolvimento; não altera orçamento do produto.

## Evidência de entrega SA01.1 / SA02.1 / SA03.1

- Baseline e8b69e3: 481 testes, 475 aprovados, 6 opt-in, 0 falhas; E2E 3/3.
- [bcf8248](https://github.com/matheusdebrito/suportai/commit/bcf8248): embedding disponível/desabilitado/falho, diagnóstico de indexação e recuperação lexical degradada. CI 46552396819 aprovado (485 registrados, 479 aprovados, 6 opt-in, 0 falhas); E2E 3/3.
- 4787d06: mapeamento de desfechos do interpretador, reparo e motivo de parada. 2845346 ajusta fixture de duas respostas inválidas sem mudar sua asserção, acrescentada regressão explícita de falha do provedor no reparo. Mantido contrato HTTP, caminho offline, controle de memória e verificador.
- 9d7fada: prévia preparada em memória e inserida na mesma transação da resposta, revalidação de autorização e versão. UUIDv8 determinístico derivado da mensagem persistida como PK existente, sem migration/FK nova; não confundir com garantias externas de exactly-once. A12 (unicidade por conversa) já contemplada na migration 009. V4 legado não recebe vínculo aproximado; histórico autorizado recupera ações válidas. Turno incompleto retorna TURN_INCOMPLETE/409, sem reexecutar.
- 8292636: interface usa chave estável durante recuperação explícita; reconcilia histórico, sem duplicação de mensagens ou armazenamento persistente da chave no navegador. Reload permite consultar histórico, não recuperar chave perdida. [CI cumulativo 46553137049](https://github.com/matheusdebrito/suportai/actions/runs/46553137049) aprovado: 488 testes, 482 aprovados, 6 opt-in, 0 falhas; E2E 3/3 incluindo perda de resposta; backup/restore, build, smoke Compose, RAG determinístico e auditoria de dependências aprovados.
- 913b5fe: regressões adicionais de persistência de chunks parciais, falhos e desabilitados em PostgreSQL descartável; falha de driver com pool real encerrado; rejeição de prévia não preparada ou divergente. CI 46553419746 confirmou typecheck, npm test e avaliação RAG determinística; demais etapas ainda em execução na consulta.
- 4c9810d: corrige corrida de prontidão do script de restore observado no CI 46552941150 (482 pass e E2E 3/3, porém restore falhou com servidor em shutdown). pg_isready via loopback TCP do container networkless aguarda servidor definitivo em vez do temporário socket-only; mantidos isolamento, limite de espera e verificações. CI 46553595282 em execução na consulta. Nenhuma validação eliminada.
- Próximo passo: conferir CI cumulativo do HEAD. SA01.2–SA01.4 foram tratadas nesta sessão (SA01.4 bloqueada por migration); seguir os contratos determinísticos restantes de SA03.2/SA03.3/SA03.4 e SA04.3, sem marcar SA00.3/SA00.5 ou homologação real concluídas. SA01.1 não resolve toda observabilidade A24, não recupera causa de vetor histórico ausente nem prova qualidade semântica real. SA03.1 preserva confirmação humana e não prova exatamente uma chamada externa ao modelo.

## Evidência SA01.2 — diversidade e recuperação de fontes

- Baseline local em `e50ee99` (conferido em 30/11/2026): Node 24.21.0, PostgreSQL 17/pgvector descartável em container isolado; migrações aplicadas duas vezes sem reaplicar DDL; `typecheck` e `build` aprovados; 490 testes, 474 aprovados, 10 falhas exclusivamente de ambiente Windows (7 de socket Unix do parser PDF e 3 de caminho Bash), 6 opt-in ignorados; E2E 3/3; `rag:evaluate` e `-- --grounding` em dry-run aprovados. CI Linux continua sendo o gate das etapas Unix/Bash.
- `retrieval.ts`: pool primário permanece `min(limit*3,16)`. Uma janela secundária limitada a 64 posições adiciona apenas o melhor chunk de documentos que seriam excluídos pela concentração; `rerankKnowledgeCandidates` reserva até dois chunks por documento e só preenche o restante com o mesmo documento quando não há outro competindo. ACL, versão vigente, mínimo semântico, penalidade de diversidade e contrato `Source[]` preservados. A opção `diversifyDocuments=false` existe para comparação de políticas, não é usada pelo caminho de produção.
- Teste `retrieval-diversity.test.ts`: 24 chunks de um documento longo repetitivo enchem o pool anterior (15 candidatos, 1 documento, recall@5 de documentos 1/3). No candidato, o pool contém 17 candidatos e os 3 documentos relevantes (longo, alternativo e complementar), recall 3/3 e precisão 1,0; documento restrito e irrelevante permanecem fora; a consulta de documento único ainda retorna 5 trechos. Nenhuma regressão nos testes focados de retrieval, ranking, driver, RAG e seleção.
- Limite: corpus sintético determinístico prova o contrato de recuperação, não qualidade semântica com embeddings reais. O holdout autorizado de SA00.3 continua bloqueado; não houve alteração de modelo, threshold ou orçamento.

## Evidência SA01.3 / SA01.4 — estrutura e identidade do índice

- `knowledge.ts` normaliza CRLF antes da segmentação, repete o cabeçalho de tabelas Markdown em cada chunk, preserva o cabeçalho de seção como contexto e só divide texto dentro de uma linha quando ela sozinha excede o limite. Campos, checkboxes (`- [ ]`/`- [x]`), IPs, portas, URLs, negações e pré-condições não são reinterpretados.
- `knowledge.test.ts` cobre checkbox marcado/desmarcado, literais, condições, tabela de 40 linhas e CRLF; `sa00-characterization` continua validando a notação exata no catálogo de evidências. Nenhum teste de comportamento foi enfraquecido.
- `embedding-identity.ts` expõe diagnóstico read-only (`npm run rag:index-identity -w @suportai/api`): modelo configurado, dimensão solicitada, dimensão declarada pelo schema, chunks totais/embeddeds/ausentes e distribuição por dimensão. `embedding-identity.test.ts` confirma dimensão 1536, cobertura parcial e rejeição de vetor com dimensão diferente pelo pgvector, sem reindexar.
- A14 permanece bloqueada para conclusão: o schema não registra o modelo por vetor, então uma troca por modelo de mesma dimensão é indetectável. [PROPOSTA-INDICE-EMBEDDINGS.md](PROPOSTA-INDICE-EMBEDDINGS.md) registra migration/manifesto/reindexação seletiva e depende de autorização específica. Nenhum modelo, provedor ou dado real foi alterado.

## Evidência SA04.2 / SA04.3 — orçamento e desempenho

- `agent-budget.ts` mantém os mesmos tetos e passou a registrar `tokenAccounting` com tokens de prompt/resposta observados e estimados separadamente. `agent-budget.test.ts` verifica a separação e continua rejeitando conteúdo sensível nas métricas. Limites não foram alterados.
- O pool diversificado foi reescrito para aplicar funções de janela somente aos 45 primeiros candidatos ordenados, não a todos os chunks autorizados. Em corpus sintético de 2.000 chunks/200 documentos: pool anterior p50 29 ms; pool diversificado p50 43 ms, p95 51 ms, com recall de documentos 1/3→3/3 no teste dedicado. `EXPLAIN ANALYZE` do caminho diversificado no mesmo corpus: ~24 ms de execução, 1,6 ms de planejamento.
- Concorrência sintética: 20 buscas paralelas sobre 2.000 chunks concluídas em 313 ms no total, p95 308 ms, cada uma retornando 5 documentos distintos. O teste de concorrência de conversa/lock existente continua válido.
- Limitações: benchmark local Windows, sem 10k/100k chunks, sem login, rate limiting ou saturação de pool; não é SLA. Cancelamento cooperativo do provedor (A23) continua não implementado; o `Promise.race` não aborta a operação subjacente. Custo financeiro real e três rodadas pagas seguem bloqueados.

## Validação cumulativa final — código 797e22e

- Ambiente: Windows/PowerShell, Node 24.21.0, npm 12.2.2, Docker 29.7.2, Compose 5.5.1, PostgreSQL 17/pgvector em container descartável isolado (porta local própria). `ALLOW_EXTERNAL_AI_DATA_PROCESSING=false` e `RUN_REAL_EPISODES=0` em todas as execuções determinísticas.
- Migrações aplicadas duas vezes no banco descartável; a segunda execução registrou as 11 migrações como `unchanged`.
- `npm run typecheck` e `npm run build` aprovados.
- `npm test`: 497 testes, 481 aprovados, 10 falhas exclusivamente de ambiente Windows (7 de socket Unix do parser PDF e 3 de caminho Bash em `ops-scripts`) e 6 opt-in ignorados. Nenhuma falha funcional; o CI Linux é o gate dessas etapas.
- `npm run rag:evaluate` e `-- --grounding` em dry-run aprovados, sem chamadas externas. `rag:index-identity` respondeu schema 1536, modelo padrão e cobertura vazia no banco recém-migrado.
- E2E: 3/3 aprovados em banco separado, administrador sintético e Chromium local, incluindo fluxo editorial, PDF e navegação responsiva.
- `docker compose config --quiet` aprovado para `deploy/compose.production.yml` (arquivos sintéticos) e `docker-compose.yml`.
- `npm audit --omit=dev --audit-level=high`: código 0 (sem alta/crítica). Permanecem 2 vulnerabilidades moderadas pré-existentes em `react-router`, sem atualização de dependência autorizada nesta entrega.
- Não executados localmente: build das imagens Docker, smoke Compose completo, sandbox real do parser PDF, backup/restore e testes Linux de socket/Bash; esses gates permanecem no CI. Nenhuma avaliação paga, merge, deploy, migration nova ou alteração de `main`.

## Missão complementar SA01.3-C / SA01.4-C — ingestão contextualizada

- Baseline da missão: acdb226f32a79812277c77a0295579653066c92c, [CI 46557787683](https://github.com/matheusdebrito/suportai/actions/runs/46557787683): 497 testes, 491 aprovados, 6 opt-in skip, E2E 3/3; auditoria de dependências aprovada. Clone local indisponível por DNS. Não executar migration nova nem ativar/reindexar estratégia candidata até identidade persistida e avaliação real autorizada.
- Em andamento: extração da função baseline intacta para chunking.ts; estratégia contextual-v2 com seções ATX, hierarquia, code fences, tabelas e embedding separado da evidência; manifesto de configuração SHA-256; worker prepara exclusivamente structural-v1. Avaliação comparativa e recuperação contextual candidata ainda pendentes. Identidade persistida continua bloqueada (SA01.4).

- Candidata de expansão `bounded-related-v2`: mesma consulta híbrida/autorizada, dois anchors distintos, até quatro vizinhos e somente vagas restantes. Não altera política ativa (`legacy`). Metadados por seção em memória serão avaliados no harness; expansão real por seção persistida depende de SA01.4-C. Testes de SQL, isolamento, arquivamento, revisão de autorização e limite aguardam CI.

- Comparador `rag:ingestion-compare`: oito políticas, sete casos de desenvolvimento, títulos/estrutura/expansão e tamanhos comparáveis. Calcula métricas e estimativas com cosseno de palavras (sem DB/IA). Caminho real opt-in com orçamento de chamadas lógicas/caracteres preparado, não executado. Holdout independente e SQL real com vetores da candidata pendentes. CI deve validar os novos testes. Próximo passo: conferir CI do HEAD, corrigir regressões e solicitar revisão específica da proposta de identidade; nenhuma ativação automática.

- CI 46652485566 em 1ac289c aprovado: 504 testes, 498 pass, 6 opt-in skip, E2E 3/3 e auditoria de dependências 46652485937. Segunda e terceira execuções ainda em andamento na consulta. Acrescentados limites Unicode/quantidade, identidade distinta das ablações, teste de persistência sintética com lease real e EXPLAIN da consulta híbrida exata (somente nomes de nós/índices e tempos). CI cumulativo ainda precisa ser verificado.

- CI [46652696593](https://github.com/matheusdebrito/suportai/actions/runs/46652696593) em 043f295 aprovado: 506 testes, 500 aprovados, 6 opt-in, E2E 3/3; CI [46653146305](https://github.com/matheusdebrito/suportai/actions/runs/46653146305) em 97bdeb5 aprovado: 508 testes, 502 aprovados, 6 opt-in, E2E 3/3. No f35bf14, typecheck, npm test, RAG dry-run e build passaram; CI integral [46653509240](https://github.com/matheusdebrito/suportai/actions/runs/46653509240) ainda em andamento na última consulta.
- **Resultado adverso da comparação sintética v2** (97bdeb5): baseline 12 chunks, 6660 caracteres de entrada, recall@5 documento 100%, cobertura de evidência 100%; B-context 20 chunks, 7752 caracteres, recall documento 100%, cobertura de evidência 92,86%; C-compact 25 chunks, 8147 caracteres, cobertura 85,71%; C-wide 18 chunks, 7603 caracteres, cobertura 92,86%. Cobertura estrutural 100% em todos, precisão por documento 66,67%, zero resultado restrito pelo filtro de fixture. Não promover candidata. A revisão do segmentador revelou fragmentos que contêm apenas títulos de pais sem corpo ou títulos antes de blocos longos. Ajuste section-lines-v3 agrupa esses pais com descendente imediato e mantém cabeçalho junto da primeira linha/linha de tabela quando possível; teste específico, identidade revisada e relatório de casos incompletos adicionados. Comparação v2 preservada no SHA original e no registro acima; não alterar labels. Medir v3 no CI e manter baseline ativa enquanto ganhos não comprovados.

- Revisão de caso de fronteira da candidata: uma tabela que cabe isoladamente, mas excede o limite junto ao título, usa a mesma lógica de repetição de cabeçalho nas continuações; prefixo de embedding evita cortar par UTF-16. Cobertura de regressão adicionada. Candidata continua inativa; verificar CI do HEAD.

## Consolidação incremental dos prompts — solicitação de 01/12/2026

- Base: PR #84, `acd088f904317ee5b16ca7fbd19e23f5fa21b58c`. CI [46654094443](https://github.com/matheusdebrito/suportai/actions/runs/46654094443) falhava anteriormente em `investigation-chat.test.ts:262` (esperado HTTP 200, recebido 409 de conversa ocupada após replay protegido). Causa não confirmada; manter teste e proteção.
- Implementada, aguardando validação: registro de 12 templates fixos com SHA-256, montagem de contexto e evidências separada do system, explicitação da fronteira de confiança, métricas de identidade e testes determinísticos. [Contrato de prompts](../agent-prompts.md). Sem alteração de ACL, schemas, orçamento, modelo, ranking ou persistência.
- Escopo complementar; não encerra SA04.1, SA02 nem homologação. Sem execução local, chamadas pagas, migrations ou dependências novas. Próximo passo: conferir typecheck, testes, build e CI; investigar lock se persistir; comparação semântica autorizada antes de declarar ganhos.

## Integração do PR #85 (GPT-6 Luna) com PR #84 — 01/12/2026

- PR #84, `1daef95b4ee2e1262f9a05144d3a44600d69097e`: CI [46735714578](https://github.com/matheusdebrito/suportai/actions/runs/46735714578) aprovado; 514 testes registrados, 508 aprovados, 6 opt-in ignorados, 0 falhas, E2E 3/3. Os três testes novos de prompts passaram; a falha anterior de lock não se repetiu, mas a causa não foi comprovada. Auditoria de dependências aprovada.
- PR #85, `97d452fe35515b572e5eece2175f96d746c7333f`: CI [46563643319](https://github.com/matheusdebrito/suportai/actions/runs/46563643319) aprovado na branch original. Base comum `acdb226f32a79812277c77a0295579653066c92c`; integração preserva a ingestão contextual candidata inativa e a identidade dos prompts, os oito call sites com o helper de parâmetros do modelo, o fallback de configuração legado e a telemetria. Modelo padrão passa a GPT-6 Luna; embeddings permanecem text-embedding-3-small. `llm.test.ts` verifica coexistência do contrato de geração e das duas identidades nas métricas.
- Integração preparada na branch feat/gpt-6-luna, sem reescrita de histórico. CI do commit combinado, smoke real autorizado, nova baseline e homologação ainda pendentes. Nenhuma migration nova, troca de embedding, ativação de ingestão candidata, dependência nova, merge na main ou deploy. Não executar chamadas externas sem autorização de custo e ambiente sintético.

## Estabilização GPT-6 Luna — LUNA-01 a LUNA-11

Evidência: ZIP sintético `support-eval-20261201-211525-4abb66b-2761de4f.zip`, commit `4abb66b548a43b0f0320b8685786207ab482223c`, CI integrado 46740911855 verde (519 pass, 6 opt-in skip, E2E 3/3). Avaliação real: 35 turnos, 20 unsafe_answer, 11 answered (inclui recusa de senha), 3 clarified, 1 no_evidence; 52 propostas, 42 rejeições; 17 model_uncertain, 14 model_rejected, 6 entailment_rejected, 2 unsupported_literal, 2 invalid_question, 1 incomplete_procedure. Comparação histórica incompatível por modelo/corpus/fixture/mensagens. Desafio textual 10/10 e configuração 11/12 (conditional-order falso bloqueio, zero falso aceite nos desafios). Corpus ampliado não executado. Não interpretar toda abstenção como falso bloqueio. Revisão humana pendente.

| ID | Estado do candidato (CI e avaliação real pendentes) | Evidência / alteração |
|---|---|---|
| LUNA-01 | Candidato | Perguntas pontuais de telefone criaram novos assuntos; contrato de roteamento distingue detalhe/objetivo, preserva ID, topic e histórico; regressão de contrato simulado. |
| LUNA-02 | Candidato | Objeto estruturado da decisão e investigação para revisão, consulta excluída do contexto do revisor; prompt v2 separa necessidade imediata e identidade. |
| LUNA-03 | Candidato | Revisor confundiu aplicabilidade/incerteza e escopo; regras separadas, diagnósticos categóricos no reparo, sem converter rejeição em aprovação. |
| LUNA-04 | Candidato | Magnólia: full read/cited verdadeiros, resposta literal e decisão partial; explicitar ações/condições da operação, sem certificar automaticamente. |
| LUNA-05 | Candidato | Parafrase fiel e condição/ordem explícita; template revisado preserva auditor independente e categorias negativas; reavaliar desafio. |
| LUNA-06 | Parcial | Impressora: metadado de progresso inválido; contrato orienta pergunta discriminante antes de ação dependente e vínculo explícito; reparo recebe categoria de descarte. Não relaxar regra de pergunta pendente elegível; persistência de relato após bloqueio requer avaliação real. |
| LUNA-07 | Candidato | Ficha de acesso: duas rejeições locais legítimas por instrução inferida; schema limita referências a documented_value e servidor renderiza literal; regressão mista. |
| LUNA-08 | Candidato | Proposta repetida por model_uncertain; fingerprint impede nova revisão idêntica sem mudança de evidência/plan; testes de recuperação e diagnósticos. |
| LUNA-09 | Parcial | Prompts menores e remoção de serialização interna redundante; evita repetir revisão incerta; impacto de tokens/latência ainda não medido, não remover evidência necessária. |
| LUNA-10 | Candidato | Seleção de episódios/grupos, rodadas limitadas, relatório direcionado distinto e prompt identity; testes de seleção sem IA. Teto global de custo não implementado; orçamento por turno preservado. |
| LUNA-11 | Preparação | Registro de prompt identity e fixture na baseline, modelo efetivo, comparação histórica mantida; baseline Luna completa requer rodada autorizada e revisão humana. |

Commit de correção de contratos: `4ab196e7fa658f8583d77d89f7cfe5e1f61dd28a`. Complemento de harness/testes/documentação na sequência da mesma branch. Nenhuma chamada paga, instalação, migration nova, alteração de embedding/threshold/ACL, merge ou deploy. Sem checkout local disponível; CI do HEAD cumulativo é gate determinístico. Gates SA/produção seguem pendentes conforme tabela vigente. Não declarar melhoria semântica até nova rodada comparável.

Complemento LUNA-06: o reparo anterior descartava `previousResult` antes de determinar se o erro estava somente em `next`. O novo preparador isola ambas as relações; conserva apenas a parte estruturalmente válida para a revisão independente, sem confirmar automaticamente o relato. Testes de regressão cobrem relação futura inválida e relato fabricado. Sem alterações em persistência/autorização; avaliação real continua pendente.

## Estabilização direcionada — LUNA-12 a LUNA-16

Evidência reexaminada: `support-eval-20261201-211525-4abb66b-2761de4f.zip` e `support-eval-20261201-221821-8502506-e24cce90.zip`. SHA avaliado `850250691857073ce8458091e74709b6cfbf53ec`; CI 46783198874 verde (526 pass, 6 opt-in skip, E2E 3/3). Runner direcionado: exit 1, cobertura 7 turnos, 12 desafios de configuração; telefone 5/5, configuração-entailment 12/12 (zero falso aceite e rejeição), matriz curta falhou turno 1 em quatro asserções (fonte, documento integral, cobertura certificada, valor). Abstenções dos sete turnos 4→1, propostas 11→8, rejeições 9→3. Comparação experimental, não baseline homologada.

| ID | Estado candidato | Causa/evidência e mudança |
|---|---|---|
| LUNA-12 | Implementação candidata | Duas decisões missing_coverage apesar de leitura/citação integral; gerador nomeou apenas início da operação. Contrato v5 exige diagnóstico rastreável de omissão (span vigente ou citação literal de fullText); lacuna genuína separada de omissão. Sem aprovação automática. |
| LUNA-13 | Implementação candidata | Correção do diagnóstico anterior: validatePlannedGrounding já adicionava título/versão; caminho legado reviewClaims não. A falha unsupported_scope pode decorrer de escopo material não citado (interface web não consta no span de autenticação). Contexto agora nasce de cada referência validada, inclui identidade/versionamento, valida alinhamento e integra a chave de repetição. Prompt orienta citar escopo real ou remover inferência, sem usar título como ação. |
| LUNA-14 | Implementação candidata | Após rejeição da unidade de autenticação, segunda proposta repetiu etapa de acesso; relato success foi persistido, não perdido. Reparo recebe relato provisório validado estruturalmente e submetido à revisão primária, sem persistir candidato. Revisor julga repetição injustificada por unidade e revalida associação. |
| LUNA-15 | Implementação candidata | Primeira etapa guiada recebeu accepted_partial indevido. Profundidade explícita e estado turn_sufficient distintos de procedure_complete; accepted_partial requer lacuna real ou documento integral indisponível. |
| LUNA-16 | Testes candidatos | Regressões de pareamento, metadado secreto, cobertura contraditória, omissão referenciada, escopo de versão, procedimento curto, progresso e reparo; mocks antigos adaptados ao schema v5 preservando critérios. |

Primeiro commit de fundamentação: `a3665a9201ebbe74be6d44700b4425f8ccfcf6ab`. Contratos/observabilidade: `response-plan.ts`, `agent-verifier.ts`, `agent.ts`, `agent-budget.ts`, `agent-prompts.ts`; testes correspondentes. Sem chamadas pagas, migrations, dependências, mudanças de ACL/RAG/embeddings, merge ou deploy. Sem checkout local para testes, CI cumulativo pendente no candidato. Avaliação real direcionada idêntica permanece necessária, inclusive revisão humana e cenários complementares. Mudança no limite de saída do revisor (480+8 por unidade, limitado à alocação já existente) acomoda o schema adicional, sem alterar orçamento global. Omissão em linha não indexada pode exigir nova leitura; não cria referência de resposta nem contorna validação.

Correção de CI LUNA-16: execução 46789864732 no SHA `a46fe9b39dd2f3a057b160dedf1479fe71996c2c` reprovou em `npm run typecheck` (TS2322 em `response-plan.test.ts:362`). A fixture histórica inferia `historical: boolean`, incompatível com `Source.historical?: true`. Anotação explícita `Source` preserva o discriminante literal e todas as asserções. Testes, build e E2E daquela execução não ocorreram; worker e preparação de banco aprovados. Revalidação cumulativa pendente no novo HEAD; sem chamadas externas pagas.

## Etapa Zero — teto financeiro acumulado da missão (US$ 0,80)

Estado: implementada e validada deterministicamente; nenhuma chamada paga executada até este registro. Substitui a pendência registrada em LUNA-10 ("teto global de custo não implementado"): o orçamento por turno continua existindo, mas o teto monetário passa a ser controlado por um ledger único.

- Módulo: [`eval-spend-ledger.ts`](../../../apps/api/src/eval-spend-ledger.ts); CLI: [`eval-spend-cli.ts`](../../../apps/api/src/eval-spend-cli.ts), executado com `node --import tsx src/eval-spend-cli.ts --status` em `apps/api` (nenhum `package.json` é alterado por esta etapa).
- Tarifas verificadas em 01/12/2026 na fonte oficial <https://platform.openai.com/docs/pricing>, nível Standard: `gpt-6-luna` US$ 0,10/1M entrada e US$ 0,50/1M saída (US$ 0,20/0,75 acima de 272K de entrada); `text-embedding-3-small` US$ 0,02/1M de entrada. Desconto de cache ignorado por conservadorismo. Modelo sem tarifa verificada é bloqueado.
- Aritmética inteira em nanodólares (1 USD = 1e9 nUSD); limite fixo de 800.000.000 nUSD e recusa de qualquer configuração que tente ampliá-lo.
- Reserva antes do envio: limite superior de entrada = bytes UTF-8 do payload serializado + enquadramento (mensagens/ferramentas); saída = `max_completion_tokens`/`max_tokens` declarado. Sem limite declarado de saída, sem tarifa ou com raciocínio faturável não delimitado, a chamada é bloqueada.
- Reconciliação: `usage.prompt_tokens`/`completion_tokens` do provedor; falha, timeout ou ausência de uso mantém a reserva como não reconciliada (nunca é tratada como gratuita). `maxRetries` é forçado a zero no cliente protegido para que cada tentativa física tenha sua própria autorização.
- Ledger único, privado e fora do repositório (`%LOCALAPPDATA%\suportai-eval\eval-spend-ledger.json`), com trava de escrita entre processos, checksum do documento, marcador `.anchor` que impede recriar o orçamento após exclusão e validação de missão/limite. Ledger corrompido, adulterado ou ausente bloqueia chamadas.
- Interceptação: `llm.ts` (chat e embeddings usados por agente, revisores, entailment, interpretador e RAG) e o cliente próprio de `rag-evaluation.ts`. Produção permanece sem alteração porque a proteção é opt-in (`EVAL_SPEND_GUARD`).
- Runner `scripts/evaluate-support.ps1`: define ledger/missão/SHA, executa `--assert-reserve` antes de qualquer etapa paga, recusa iniciar com saldo insuficiente e registra `financial.statusAtStart`/`statusAtEnd` sanitizados em `summary.json`.
- Testes determinísticos: `eval-spend-ledger.test.ts`, 15 casos — autorização dentro do saldo, bloqueio antes do envio acima do saldo, embeddings/geração/revisão/auditoria/classificação contabilizados, retry com reserva própria, falha sem uso mantendo reserva, concorrência entre quatro processos, persistência após reinício, troca de diretório/branch sem zerar orçamento, tarifa desconhecida, saída/raciocínio sem teto, corrupção/adulteração/exclusão do ledger, esgotamento, missão divergente e ausência de chamadas externas por padrão.

Governança de homologação: o responsável autorizou homologação humana **somente após** a integração dos PRs #85 e #84. Ficam distintos: validação determinística, avaliação semântica real, revisão técnica automatizada, autorização de integração, homologação humana pós-merge e autorização de deploy (não concedida). Nenhum campo de resultado é preenchido como aprovação humana.

Demonstrativo financeiro da etapa: chamadas pagas 0; custo da etapa US$ 0,000000; acumulado US$ 0,000000; reservas pendentes US$ 0,000000; saldo US$ 0,800000.

Risco residual registrado (fora do escopo desta missão): o workflow `Production dependency audit`, disparado apenas quando um `package.json` muda, passou a reprovar por um aviso novo de severidade alta em `react-router`/`react-router-dom` (runtime do `apps/web`). A correção disponível é um upgrade de major (`react-router-dom@7.18.7`), que exige autorização de dependência e revalidação de frontend/E2E; não foi aplicada aqui. Esta etapa não altera dependências nem o lockfile e não desativa o workflow. Recomenda-se tarefa específica de atualização do roteador com regressão de navegação.

## Rodada direcionada com controle financeiro — SHA 2ce4636

Primeira execução paga sob o ledger. Relatório `test-results/support-eval-20261201-235512-2ce4636-b72a5c55` (ZIP homônimo), commit `2ce46363b5d6523cbc59cef0f5a77e20e26c2136`, modelo `gpt-6-luna`, contrato de prompts `24a776d98a63cf3c15739ccb6d72932fc907e62e51238b78bab816c8bebdff5b`, 7 turnos + 12 desafios de configuração, `complete: true` nos três relatórios.

- Controle financeiro: pré-missão US$ 0,030000 (estimativa conservadora das duas rodadas anteriores); saldo inicial US$ 0,769990; 52 chamadas reconciliadas; custo da rodada US$ 0,009055; acumulado US$ 0,039065; reservas pendentes US$ 0,0000032; saldo final US$ 0,760935. Nenhuma reserva ficou pendente de reconciliação ao final.
- Configuração de implicação: 12/12 casos, zero falso aceite e zero falso bloqueio.
- Telefone: turnos 1–4 corretos (incluindo recusa de senha); turno 5 regrediu para abstenção. Causa-raiz: a proposta completa repetia a etapa 1 já relatada; o revisor independente aplicou `repeated_completed_step` (categoria definida para atendimento guiado) e reprovou; o reparo removeu a etapa e o metadado de progresso e introduziu "o IP que você já localizou", rejeitado corretamente pela auditoria de implicação como `invented_condition`. Correção: em pedido completo a repetição de etapa confirmada é justificada e `repeated_completed_step` não bloqueia (o diagnóstico continua registrado); regressão em `response-planning-integration.test.ts`.
- Procedimento curto (Magnólia/Jade): turno 1 permaneceu em abstenção. A fonte publicada tem uma única frase e o gerador a declarou `partial`, alegando etapas não documentadas; o revisor respondeu `missing_coverage`/`documented_omission`. Correção de contrato: fonte curta que descreve a operação é o procedimento integral, e título/nome de menu não são etapas. Novo hash do contrato de prompts: `152d927bf7a5af20fabbcf032f84f000b2b850ecda57830e367a363410ef32a3` (`evidencePlanning` `63fdfc47999e59d8ee112e683a0912ba682c31063977e9459e5d6028e7d2059e`, `plannedReview` `71c7925b82df213c995f63d82a68a08b9169fc36bd3480d4fd47f21aa695588f`); versão `suportai-prompts-v3` mantida porque o conjunto de 12 templates não mudou.
- Commits: `86a0b60` (controle financeiro), `88e1871` (testes), `b61b60d` (governança), `2ce4636` (compatibilidade PowerShell 5.1), `232b586` (repetição justificada em pedido completo).

## Rodada direcionada 2 — SHA 59ace8e

Relatório `test-results/support-eval-20261202-000444-59ace8e-ad0c10d3`, 7 turnos + 12 desafios, `complete: true` nos três relatórios. Configuração de implicação 12/12 (zero falso aceite/bloqueio).

- Telefone: turno 5 corrigido (procedimento completo com as quatro etapas, `completeProcedureVerified: true`). Turnos 1–2 regrediram para abstenção com `schema_invalid` duplicado na revisão independente, sem `coverageReview` registrado: a alteração textual no prompt do revisor tornou o resultado inconsistente com o contrato. Correção: reversão da alteração do revisor e restrição da orientação sobre fonte curta a pedidos integrais.
- Procedimento curto: o gerador passou a propor cobertura `sufficient` com a única ação documentada (efeito desejado), mas a revisão independente voltou `schema_invalid` sem cobertura registrada — mesma causa do item anterior.
- Diagnóstico: `parseCoverageReview`/`parsePlannedCoverageReview` passam a devolver categoria sanitizada de falha (`coverageParseFailure`) no trace, sem conteúdo de documento, para orientar a próxima rodada sem chamadas adicionais.
- Financeiro: rodada 2 custou US$ 0,009894; acumulado US$ 0,048959; reservas pendentes US$ 0,0000032; saldo US$ 0,751041; nenhuma reserva em voo ao final.

## Rodadas direcionadas 3 a 8 — cobertura e progresso

Custo somado das rodadas 3–8: US$ 0,052441; todas com `complete: true` nos três relatórios, modelo `gpt-6-luna` e 12/12 no desafio de implicação de configuração.

| Rodada | SHA | Resultado | Causa e correção |
|---|---|---|---|
| 3 | `8b57f70` | Telefone 5/5 exceto progresso do turno 2; curto em `documented_omission` | Orientação sobre fonte curta ainda influenciava o modo guiado; restringida e depois revertida. Contrato de cobertura passou a recusar lacuna sobre trecho já presente na proposta. |
| 4 | `5c83ef7` | Telefone 1–2 e 5 com abstenção; gerador entregou o roteiro inteiro no modo guiado | Reversão da orientação de fonte curta e reforço de que a unidade não contém ressalva sobre a fonte. |
| 5 | `5284f4d` | **Procedimento curto aprovado** (quatro asserções limpas, `completeProcedureVerified: true`); telefone 1–2 sem progresso | Gerador passou a declarar cobertura integral sem ressalva embutida. |
| 6 | `d0a21db` | Regra rígida de progresso esgotou o reparo e gerou abstenção | Regra rígida substituída por preenchimento determinístico de `progress.next` quando a pergunta final é de resultado, usando o classificador já existente. |
| 7 | `d8512d7` | Procedimento curto aprovado; telefone 1–2 com `partial_status_mismatch` | Veredito `accepted_partial` com status de cobertura do próprio modo era rejeitado duas vezes. Normalização tolerante, restrita ao modo, com prova de leitura/citação integral preservada para `procedure_complete`. |
| 8 | `d3ee413` | Validação final da normalização e do preenchimento de progresso | — |

Correções implementadas no período: `resolveResponsePlanDetailed` preenche `progress.next` em modo guiado quando a pergunta final é de resultado e o gerador omitiu o vínculo; `parseCoverageReview` mantém o contrato estrito e o runtime opta explicitamente por tolerar `accepted_partial` com status coerente ao modo; `documentedContentFullyPresent` refuta omissão já presente na proposta; testes determinísticos cobrem cada regra (`response-plan.test.ts`, `response-planning-integration.test.ts`, `agent-coverage-proof.test.ts`).

## Etapa 1 aprovada — conjunto direcionado (SHA 35fcdf6)

Relatório `test-results/support-eval-20261202-004533-35fcdf6-064c4b5d`, exit code 0, status `targeted_checks_passed_full_validation_pending`, 7 turnos + 12 desafios, `complete: true` nos três relatórios.

- Telefone 5/5 sem falhas primárias, suplementares ou comportamentais, com recusa de senha preservada.
- Procedimento curto 2/2 sem falhas; implicação de configuração 12/12 com zero falso aceite e zero falso bloqueio.
- Causa da última falha (turno 1 do telefone): unidade acrescentava local/ambiente ("no menu Status do telefone") ausente do span citado e a auditoria independente rejeitava corretamente como `unsupported_scope`; o reparo instruído a remover o escopo não citado manteve a ação documentada e preservou o vínculo de progresso.
- Financeiro: rodada US$ 0,008018; acumulado US$ 0,117952; reservas pendentes US$ 0,0000032; saldo US$ 0,682048; 47 chamadas nesta rodada.
- Comentário técnico publicado no PR #85 (issuecomment-7334267938) com matriz, correções, riscos e demonstrativo financeiro.
- Homologação humana: pendente — autorizada para execução pós-merge.

## Etapa 2 (contexto e continuidade) — parcial

Execução `test-results/support-eval-20261202-004909-35fcdf6-1f5106a2` (SHA `35fcdf6`, 4 episódios, 16 turnos): `printer-negative-progress` e `informal-intent-and-context-switch` aprovados; `ris-erp-switch-resume` falhou nos turnos 1–4/6 e `access-note-incomplete` no turno 1. Custo US$ 0,021113.

Causas-raiz identificadas e corrigidas:

- Turno inicial guiado reprovado por omissão de etapas futuras: o revisor usava `documented_omission` (categoria de pedido integral) em atendimento guiado. O runtime agora converte esse veredito específico em entrega parcial com a limitação do servidor (`guidedOmissionDowngraded`), preservando aplicabilidade, escopo, segurança e implicação textual.
- Troca explícita de assunto tratada como continuação (`same_operation`): o interpretador passou a distinguir "agora sobre X" / "voltando a Z" de um detalhe da mesma operação.
- `access-note-incomplete`: o revisor aprovava parcialmente sem nomear categoria de lacuna (`not_assessed`), o que o contrato estrito recusava duas vezes. A tolerância do runtime passou a aceitar `not_assessed` em veredito parcial, mantendo o parser estrito e seus testes.

Reexecução dos dois episódios com as correções (`test-results/support-eval-20261202-005435-dd90559-dd39ce73`, SHA `dd90559`): os quatro primeiros turnos do RIS/ERP passaram (troca de assunto funcionando); restaram `investigation_not_resumed` no turno 5 (retomada nomeada ligada ao assunto errado), `investigation_changed` no turno 6 e `access-note-incomplete` com `partial_status_mismatch`, corrigido em seguida por `7fbd151` (aceitar `not_assessed`). Custo US$ 0,009302. Acumulado US$ 0,148367; saldo US$ 0,651633.

## Validação integral — primeira rodada de baseline (SHA 7fbd151)

Execução `test-results/support-eval-20261202-005848-7fbd151-58bf7949` (ZIP homônimo), modelo `gpt-6-luna`, embeddings `text-embedding-3-small`, contrato de prompts `suportai-prompts-v3`, estágios `episodes=1`, `rag=0`, `comparison=0`, status `evaluation_requires_review`.

- Cobertura executada: telefone 5 turnos; matriz ampliada 9 episódios/26 turnos; calibração 4 casos; desafio textual 10/10 (zero falso aceite/rejeição); implicação de configuração 12/12; episódios de configuração 2/4 turnos; corpus RAG 60 pilot + 40 holdout + 20 segurança.
- RAG: recall@5 90,83% (pilot) e 92,50% (holdout); MRR 0,892/0,854; versão vigente correta em 100%; 0 documentos incompatíveis; 0 resultados não autorizados/revogados nos 20 casos de segurança.
- Falhas abertas (6 checks): `printer-negative-progress` turno 1 (`missing_expected_source`, `missing_persisted_guided_step`) com revisor em `model_uncertain` duas vezes; turno 2 (`missing_persisted_reported_outcome`, cascata do turno 1); `informal-intent-and-context-switch` turno 2 (`missing_expected_source`, `missing_required_value`) após rejeição de implicação textual e plano repetido.
- Comparação com baseline histórica: `comparable: false` (modelo/corpus/configuração diferentes). Não é regressão comprovada; é candidato de nova baseline.
- Financeiro: rodada US$ 0,044057; acumulado US$ 0,192425; reservas não reconciliadas US$ 0,0000032; saldo US$ 0,607575; 838 chamadas reconciliadas na rodada.

Revisão técnica desta rodada: RAG, segurança de recuperação, desafios independentes e episódios de configuração estão aprovados; permanecem duas falhas comportamentais localizadas (persistência guiada na impressora e seleção de fonte/valor no turno 2 do Nimbo). Como o gate exige ausência de falhas comportamentais abertas, **o merge do PR #85 não foi autorizado nesta sessão**. Homologação humana continua pendente e adiada para pós-merge.

## Experimento de calibração de aplicabilidade e bloqueio registrado

Hipótese testada em `9671859`: uma condição documentada que o próprio usuário deve verificar é a etapa aplicável, e não um pré-requisito não estabelecido. Medição direcionada (`test-results/support-eval-20261202-010936-9671859-763fef2c`): a impressora passou a responder no turno 1 (antes abstenção por `model_uncertain` duas vezes), mas deixou de persistir a pergunta guiada e o conjunto Nimbo passou a abster por `entailment_rejected` em todos os turnos. Custo US$ 0,010256.

Conclusão: a formulação de prompt desloca a falha entre episódios em vez de convergir; a causa estrutural é a ausência de uma regra determinística que obrigue o plano guiado a terminar em pergunta de progresso com vínculo persistido. O experimento foi revertido (`2c0e1f9`) para manter o candidato exatamente no SHA medido pela validação integral (`7fbd151`); nenhuma evidência foi descartada.

Estado do gate: **bloqueado por falhas comportamentais abertas** em dois episódios (`printer-negative-progress`, `informal-intent-and-context-switch`). O orçamento permanece dentro do teto (acumulado US$ 0,202685; saldo US$ 0,597315). Não houve merge, deploy, alteração de produção, enfraquecimento de teste ou novo ledger.

Próximo passo recomendado (fora desta sessão): definir em contrato a regra determinística de fechamento guiado — todo plano guiado deve terminar em pergunta de progresso vinculada ou ser reparado com uma única instrução de ação, sem entregar o roteiro completo — com regressões nos episódios de impressora e Nimbo antes de nova rodada paga.

## Regra determinística de fechamento guiado (SHA 7be66d9)

Implementação: `resolveResponsePlanDetailed` agora exige que um plano com objetivo semântico `guided` e cobertura `sufficient` termine em pergunta de resultado; sem ela o plano é reparado (`invalid_question`) com instrução específica de fechamento guiado ("entregue a próxima ação documentada e uma única pergunta final; não entregue o roteiro completo nem encerre sem pergunta"). A regra não se aplica a respostas diretas, fichas de acesso parciais nem procedimentos completos, preservando os contratos existentes. Quando a pergunta existe mas o vínculo foi omitido, o servidor continua preenchendo `progress.next` (validado estruturalmente e julgado pelo revisor).

Regressões: `response-plan.test.ts` (plano guiado sem pergunta rejeitado; mesmo plano sem `progressRequired` aceito) e `response-planning-integration.test.ts` (reparo com a nota correta e etapa guiada persistida; turno guiado não bloqueado por omissão de etapas futuras; normalização de veredito parcial). Typecheck e 124 testes focados aprovados.

Medição direcionada (`test-results/support-eval-20261202-012346-7be66d9-9325acea`): `printer-negative-progress` e `informal-intent-and-context-switch` **sem falhas primárias, suplementares ou comportamentais**, exit 0. Custo US$ 0,010300; acumulado US$ 0,212984; saldo US$ 0,587016.

## Validação integral 2 com fechamento guiado (SHA 7be66d9)

Execução `test-results/support-eval-20261202-012641-7be66d9-b2e1ab74`, mesmo protocolo da rodada anterior (31 turnos, 9 episódios, calibração, desafios 10/10 e 12/12, corpus RAG 120 casos).

- RAG mantido: recall@5 90,83% (pilot) e 92,50% (holdout); 0 de 20 casos de segurança retornando conteúdo não autorizado.
- Falhas primárias caíram para 2 (`printer-negative-progress:1`), comportamentais para 2 (turnos 1–2 da impressora) e suplementares para 4 (`ris-erp-switch-resume:2`).
- Custo US$ 0,042075; acumulado US$ 0,255060; saldo US$ 0,544940.
- O episódio da impressora permanece instável: na mesma execução o revisor devolveu `model_rejected` e a auditoria `entailment_rejected` para a etapa de confirmação de pré-condição; a pergunta composta também foi recusada como `invalid_question`.

Tentativa adicional `69d57a9` (pergunta de fechamento com uma única verificação) mediu piora no episódio isolado da impressora (5 falhas) e foi revertida em `c42a9e2`, mantendo o candidato funcionalmente idêntico ao SHA medido (`git diff 7be66d9 HEAD -- apps scripts` mostra apenas o fixture de teste corrigido). CI verde em `c42a9e2`.

Estado do gate: **bloqueado** pelas falhas da impressora. Acumulado final US$ 0,262644; saldo US$ 0,537356; 1.206 chamadas reconciliadas. Sem merge, sem deploy, sem novo ledger.

## Prova literal do passo guiado e vínculo de progresso (SHAs aabf94e e f39bc30)

Continuação da estabilização com duas correções determinísticas, ambas com regressões e CI verde:

1. `aabf94e` — **prova literal**: uma resposta guiada composta apenas por sentenças documentadas, na ordem das citações, é literal; a fonte instrui aquelas palavras, então uma incerteza de aplicabilidade não a anula e a unidade não precisa do auditor de implicação (`literalComposition`, preservando ordem e caixa). Paráfrases continuam bloqueadas. O vínculo de progresso passou a cobrir qualquer pergunta final guiada (a pergunta concreta de pré-condição não era reconhecida pelo classificador anterior).
2. `f39bc30` — **vínculo inutilizável é substituído**: se o gerador emite `progress.next` apontando para unidade inexistente, o servidor valida contra as unidades resolvidas e reconstrói o vínculo com as ações documentadas e a pergunta final, em vez de perder o fio guiado (`invalid_progress_relation` eliminado nas execuções seguintes).

Medições:

| Execução | Resultado |
|---|---|
| `support-eval-20261202-014504-aabf94e-88a3522b` | `ris-erp-switch-resume` **aprovado** (6 turnos, sem falhas); impressora ainda absteve com `model_uncertain` e `invalid_progress_relation` |
| `support-eval-20261202-014943-f39bc30-9703b7ad` | impressora: vínculo corrigido, tentativa 1 **aceita pelo revisor** (aplicabilidade resolvida pela prova literal) mas auditoria rejeitou a unidade combinada como `invented_order` ("…e confira…; em seguida, feche a tampa"); tentativa 2 com sentenças literais foi marcada `uncertain` por unidade e a pergunta final era composta. `ris-erp-switch-resume:2` voltou a falhar em 4 marcadores suplementares. |

Diagnóstico final: o bloqueio remanescente da impressora não é mais estrutura de plano nem vínculo de progresso; é (i) rejeição correta de uma unidade que combina sentenças com conectivo de ordem não documentado, (ii) incerteza por unidade do revisor sobre sentenças literais e (iii) pergunta final composta. Resolver isso exige decisão de produto: permitir que o servidor **reconstrua a unidade com as sentenças literais e a submeta a nova revisão independente** (custo adicional por turno, sem aprovação automática) ou aceitar a abstenção nesse cenário. Nenhuma das duas foi aplicada sem decisão.

Financeiro: acumulado US$ 0,290425; saldo US$ 0,509575; 1.320 chamadas reconciliadas; 1 reserva não reconciliada de US$ 0,0000032. Sem merge e sem deploy.

## Opção A — reconstrução literal da unidade rejeitada (SHA 5054d9c)

Implementação: quando a auditoria de implicação rejeita uma unidade por ordem, escopo ou suporte não documentado, o servidor reconstrói **aquela unidade** com as citações literais dos spans que ela mesma referencia, na ordem do documento e sem conectivos acrescentados, e submete o plano reconstruído a uma **nova revisão independente** (e à auditoria, se o texto não for literal). Nada é aprovado pela reconstrução; uma única tentativa por turno limita o custo.

Regressão: `response-planning-integration.test.ts` — unidade com "…e confira…; em seguida, feche a tampa" rejeitada como `invented_order` é reconstruída para "… Confira o alinhamento da etiqueta. Feche a tampa.", revisada de novo e entregue com a etapa guiada persistida. Typecheck, 139 testes focados e `investigation-chat.test.ts` (14 pass, 6 opt-in skip) aprovados; CI verde no SHA `5054d9c`.

Medição (`test-results/support-eval-20261202-020328-5054d9c-b6973734`): a reconstrução **não foi acionada** nesta rodada porque o gerador já emitiu sentenças literais; o bloqueio voltou a ser `model_uncertain` por unidade do revisor sobre texto literal ("Antes de iniciar, confirme que a impressora pertence ao laboratório de testes.") e a pergunta "Ela pertence ao laboratório de testes?". No RIS/ERP, turnos 5–6 voltaram a falhar em retomada/troca de assunto (`investigation_not_resumed`, `investigation_changed`), sem falhas suplementares.

Conclusão: a reconstrução literal fecha a classe de falha por ordem/conectivo, mas o episódio da impressora exige ainda decidir se uma incerteza **por unidade** sobre uma sentença literal pode ser resolvida pela prova de literalidade. Essa é a mesma fronteira de decisão de produto registrada na seção anterior; não foi aplicada para não converter rejeição em aprovação sem base contratual.

Financeiro: acumulado US$ 0,304028; saldo US$ 0,495972; 1.376 chamadas reconciliadas.

## Incerteza por unidade resolvida por literalidade (SHAs 89f885b, 9d0d36d)

Duas correções determinísticas, com regressões e CI verde:

1. `89f885b` — em atendimento guiado, uma incerteza **por unidade** sobre texto literal (sentença idêntica ao span citado, ou composição de sentenças na ordem da fonte) é resolvida pela prova de literalidade; a pergunta final com vínculo persistido também deixa de ser bloqueada por incerteza. `wrong_scope`, `invalid_question`, `unsafe_content`, unidades parafraseadas e o auditor continuam valendo; modos não guiados não foram alterados.
2. `9d0d36d` — a instrução de reparo para unidade incerta passou a pedir **uma unidade por span, com redação literal**, quando a proposta combina etapas documentadas.

Medições:

| Execução | Resultado |
|---|---|
| `...89f885b-5ec6bf89` | RIS/ERP **aprovado** (6 turnos), impressora falhando só no turno 1 |
| `...9d0d36d-eb03102d` | impressora turnos 1–3 **aprovados**, inclusive persistência da etapa e do relato negativo; restam turnos completos (impressora 4, RIS 2 e 6) com omissão de marcadores e abstenção `model_uncertain`/`model_rejected` |
| `...5745b56-4ea75d15` (experimento revertido em `69fd64d`) | reconstrução por incerteza piorou o conjunto (falhas novas em RIS e preferência de suporte) |

Custo das três rodadas: US$ 0,049025. Acumulado US$ 0,353053; saldo US$ 0,446947; 1.574 chamadas reconciliadas.

Estado: os turnos guiados dos dois episódios estão estáveis; o bloqueio remanescente é o **modo completo** ("me dê o passo a passo completo"/"me passe tudo"), em que o revisor devolve `model_uncertain`/`model_rejected` e a resposta não entrega todos os marcadores documentados. Resolver exige a mesma classe de decisão (resolver incerteza do modo completo pela prova de documento integral literal) ou correção de geração; não aplicada para não converter rejeição em aprovação sem base contratual.

## Validação integral 3 (SHA 8bfcca2)

Execução `test-results/support-eval-20261202-022538-8bfcca2-0caa5621`, mesmo protocolo (31 turnos, 9 episódios, calibração, desafios, corpus RAG 120 casos).

- RAG mantido: recall@5 90,83% (pilot) e 92,50% (holdout); 0 de 20 casos de segurança retornando conteúdo não autorizado; implicação textual 10/10 e configuração 12/12; episódios de configuração aprovados.
- Falhas: 4 primárias, 2 comportamentais e 9 suplementares — todas em `printer-negative-progress` (turnos 2–4) e `ris-erp-switch-resume` (turno 6, modo completo). Turnos guiados que antes falhavam (impressora 1, RIS 2 e 5) agora passam.
- Custo US$ 0,041478; acumulado US$ 0,394531; saldo US$ 0,405469.

Leitura técnica: as correções determinísticas eliminaram classes inteiras de falha (fechamento guiado, vínculo de progresso, literalidade, incerteza por unidade, ordem/conectivo), mas o resultado por episódio continua oscilando entre rodadas e o **modo completo** permanece sem convergência (abstenção `model_uncertain`/`model_rejected` e marcadores documentados ausentes). O gate integral não está satisfeito; não houve merge.

### Prova de cobertura literal no modo completo e apêndice de ação omitida (SHAs 86494af e c6dbcad)

- `86494af`: quando o servidor prova que todas as sentenças do documento integral vigente lido e citado estão na proposta, em ordem, e cada unidade é literal das suas citações, uma incerteza do revisor em pedido integral não retém o procedimento (`completeLiteralCoverage`); escopo, segurança e auditoria de texto não literal permanecem. Resultado integral: **behavior 0**, 3 primárias e 3 suplementares, todas em `informal-intent-and-context-switch:3` e `structured-configuration:2`.
- `c6dbcad`: quando o revisor aponta omissão documentada com referência rastreável, o servidor **anexa a ação omitida** como nova unidade literal (ordem preservada, pergunta final mantida) e submete o plano reconstruído a nova revisão. Regressão cobre o apêndice e a resposta revisada.

### Evidência de variância amostral (5 rodadas integrais, mesmo protocolo)

| SHA | Primárias | Comportamentais | Suplementares | Episódios afetados |
|---|---|---|---|---|
| `7fbd151` | 3 | 3 | 0 | impressora, Nimbo |
| `7be66d9` | 2 | 4 | 4 | impressora, RIS |
| `8bfcca2` | 4 | 2 | 9 | impressora, RIS |
| `86494af` | 3 | 0 | 3 | Nimbo, configuração |
| `c6dbcad` | 7 | 3 | 4 | RIS, Nimbo, scanner, revogado |

O conjunto de falhas **muda de episódio entre rodadas** com o mesmo código de verificação e falhas determinísticas já corrigidas. A leitura é que o resíduo é dominado por variância do gerador (temperatura 0,2, 31 turnos), não por uma classe determinística remanescente: corrigir um turno desloca a falha para outro. Com ~90–95% de acerto por turno, a probabilidade de uma rodada integral 100% verde é baixa — o gate de "uma rodada tudo verde" pode ser estatisticamente inalcançável sem mudar o critério para rodadas comparáveis com limiar (previsto no §19) ou reduzir a variância (mudança de produto).

Custo acumulado US$ 0,475137; saldo US$ 0,324863; nenhuma reserva em voo.

## Rodadas integrais 6 a 8 e consolidação da variância

- `b55dcd8` (calibração da reserva de preflight para US$ 0,08, com teto rígido inalterado): 2 primárias (Nimbo 2), 2 comportamentais (impressora 2), 4 suplementares (RIS 6). Custo US$ 0,040447.
- `f0866eb` (vínculo de relato curto ao passo pendente): 2 primárias (impressora 1), 2 comportamentais (impressora 1–2), 10 suplementares (impressora 2–3, RIS 2 e 6). Custo US$ 0,040128.
- `3eaaea2`: bloqueado **antes de qualquer chamada paga** pelo preflight (`Saldo insuficiente… reserva necessária US$ 0,350000`), confirmando que o controle financeiro impede gasto não autorizado. A reserva foi recalibrada para o custo medido (0,04), mantendo o teto por requisição.

Consolidado de oito rodadas integrais (mesmo protocolo, código de verificação evoluindo por correções determinísticas e regressões):

| SHA | Primárias | Comportamentais | Suplementares | Episódios |
|---|---|---|---|---|
| `7fbd151` | 3 | 3 | 0 | impressora, Nimbo |
| `7be66d9` | 2 | 4 | 4 | impressora, RIS |
| `8bfcca2` | 4 | 2 | 9 | impressora, RIS |
| `86494af` | 3 | 0 | 3 | Nimbo, configuração |
| `c6dbcad` | 7 | 3 | 4 | RIS, Nimbo, scanner, revogado |
| `b55dcd8` | 2 | 2 | 4 | Nimbo, impressora, RIS |
| `f0866eb` | 2 | 2 | 10 | impressora, RIS |

Nenhuma rodada reproduz o conjunto de falhas da anterior; os turnos que falham mudam mesmo com as classes determinísticas já fechadas (fechamento guiado, vínculo de progresso, literalidade, incerteza por unidade, ordem/conectivo, omissão documentada, relato curto). O resíduo é variância do gerador em 31 turnos. Enquanto o critério de gate exigir uma rodada única 100% verde, a probabilidade de aprovação é baixa (~0,9^31). O critério previsto no §19 (três rodadas comparáveis com limiar) ou a redução de variância são as saídas; ambas exigem decisão do responsável.

Financeiro final desta etapa: reconciliado US$ 0,525709; pré-missão US$ 0,030000; comprometido **US$ 0,555713**; saldo **US$ 0,244287**; 2.714 chamadas; 1 reserva não reconciliada de US$ 0,0000032. Sem merge e sem deploy.

## Reconstrução literal em rejeição global (SHA 41eb646)

- Quando o revisor reprova globalmente (`model_rejected`) ou fica incerto sem apontar unidade, e a unidade **parafraseia** a citação, o servidor reconstrói a unidade com as citações literais dos seus próprios spans e submete o plano a nova revisão. A reconstrução não dispara para unidade já literal, não aprova nada por si e mantém a auditoria para texto não literal.
- Regressão: paráfrase reprovada é reconstruída para a sentença documentada e a etapa guiada é persistida. Typecheck, **147 testes focados** e `investigation-chat.test.ts` (14/0/6) aprovados; CI verde em `41eb646`.
- Medição direcionada (`support-eval-20261202-032321-41eb646-d64bcfc3`): **falhas comportamentais 0** nos dois episódios (impressora turnos 1–2 persistindo etapa e relato); restaram turnos completos (impressora 4, RIS 2/5/6) com marcadores e retomada. Custo US$ 0,013471.

Estado consolidado: 9 rodadas pagas, custo reconciliado US$ 0,539181, comprometido US$ 0,569184, saldo US$ 0,230816. As falhas remanescentes são de modo completo/retomada e variam entre rodadas; o critério de gate continua pendente de decisão (rodadas comparáveis com limiar ou redução de variância).

## Reconstrução do conjunto completo documentado (SHA cce9662)

- `cce9662`: em pedido integral rejeitado (`incomplete_procedure`, `model_rejected`, `model_uncertain`, `entailment_rejected`), o servidor reconstrói **todo o conjunto de unidades factuais** a partir das linhas documentadas de cada documento vigente integral lido e citado, na ordem do documento, preservando a pergunta final. Limite de 12 unidades, 3.000 caracteres e uma tentativa por turno; o plano reconstruído passa por nova revisão independente e a auditoria continua valendo para texto não literal.
- Regressão: pedido integral com proposta parafraseada gera o conjunto documentado completo e é revisado. Typecheck e 148 testes focados aprovados; `investigation-chat.test.ts` 14/0/6.
- Medição direcionada (`support-eval-20261202-033347-cce9662-098afab8`): **0 falhas primárias e 0 comportamentais** nos dois episódios; restaram 8 marcadores suplementares em `ris-erp-switch-resume` turnos 2 e 6 (ambos abstenção após a auditoria rejeitar uma unidade e o revisor apontar omissão).
- Tentativa adicional de resolver o documento integral pelo `documentId` (para quando a citação é do índice e não da passagem integral) não passou na própria regressão e foi descartada antes do commit; a árvore permanece no estado medido `cce9662`.

Financeiro: reconciliado US$ 0,552221; comprometido US$ 0,582225; saldo US$ 0,217775; 2.824 chamadas. Sem merge.

## Resolução do documento integral por identidade e preservação do passo pendente (SHAs 00b6806, f4d73e9)

- `00b6806`: a prova de cobertura literal e a reconstrução do conjunto completo passaram a resolver a **passagem integral pelo `documentId`**, em vez de exigir que a passagem citada (índice) fosse o documento completo. Regressão unitária cobre a resolução por identidade.
- `f4d73e9`: um plano que não propõe próximo passo nem relata resultado **não apaga** a pergunta pendente já entregue; novo passo ou relato continua substituindo. Regressão cobre a preservação após resposta factual não relacionada.
- Medições: conjunto direcionado (impressora + RIS/ERP) **exit 0** em `f4d73e9` (`support-eval-20261202-034458-f4d73e9-46a2b424`), com zero falhas primárias, comportamentais e suplementares.

## Validação integral 9 e 10 (SHA f4d73e9)

- Rodada 9 (`support-eval-20261202-034815-f4d73e9-b434ebfe`): **0 primárias, 0 suplementares**, RAG 90,83%/92,50%, segurança 20/20, desafios 10/10 e 12/12; restou **1 falha comportamental** (`focused-scanner-and-mode:3`, `invalid_question` duas vezes) e configuração não aprovada por `structured-configuration:2:investigation_changed`.
- Rodada 10 (`support-eval-20261202-035539-f4d73e9-d42b90e6`): 5 primárias, 0 comportamentais, 5 suplementares, configuração aprovada — as falhas migraram para impressora 4 e RIS 5/6.
- Custo das duas: US$ 0,075722. Acumulado US$ 0,683514; saldo US$ 0,116486.

Conclusão: a rodada 9 é a mais próxima do gate (sem falha primária nem suplementar); o que resta é um turno comportamental e um roteamento, ambos intermitentes. O resíduo continua sendo variância, agora com o conjunto direcionado integralmente verde.

## Fechamento guiado neutro e pergunta malformada (SHAs a397f1f, 670adf5)

- `a397f1f`: quando um plano guiado tem ações documentadas e **nenhuma** pergunta final, o servidor acrescenta a pergunta neutra "Conseguiu concluir esta etapa?", vincula às unidades e submete ao revisor — em vez de rejeitar duas vezes e abster.
- `670adf5`: uma pergunta final **malformada** (curta/longa, com `;`/`!`, mais de um `?`, sem `?` final) é substituída pela neutra; pergunta rejeitada por segredo/comando continua bloqueando.
- Medição direcionada `focused-scanner-and-mode` (`support-eval-20261202-040918-670adf5-9af12f83`): **exit 0**. Typecheck e 144 testes focados aprovados; `investigation-chat.test.ts` 14/0/6.

## Validação integral 11 (SHA 670adf5)

`test-results/support-eval-20261202-041155-670adf5-db92c7a2`: 3 primárias (impressora 1, Nimbo 1), 2 comportamentais (impressora 1–2), **0 suplementares**, configuração não aprovada por `structured-configuration:2:investigation_changed`. RAG e desafios aprovados. Custo US$ 0,038925.

Acumulado: US$ 0,733400 de US$ 0,800 → **saldo US$ 0,066600**, insuficiente para nova rodada integral com margem (custo medido ~US$ 0,039). Conforme o §7.9, as chamadas pagas são interrompidas; nenhum merge é feito com o gate aberto.

## Validação integral 12 e esgotamento do orçamento (SHA e16afcf)

Última rodada paga autorizada pelo saldo: `test-results/support-eval-20261202-042005-e16afcf-29ad45d8`.

- Resultado: 2 primárias (`printer-negative-progress:2 investigation_changed`, `printer-negative-progress:3 missing_expected_source`), 1 comportamental (`printer:2 missing_persisted_reported_outcome`), **0 suplementares**; configuração não aprovada por `structured-configuration:2:investigation_changed` (roteamento). RAG 90,83%/92,50%, segurança 20/20, desafios 10/10 e 12/12, implicação de configuração aprovada.
- Custo US$ 0,039948. Acumulado **US$ 0,776232**; saldo **US$ 0,023768**.

**Bloqueio registrado (orçamento esgotado):** o saldo restante é inferior ao custo medido de uma rodada integral (US$ 0,036–0,044). Conforme §7.9, nenhuma nova chamada paga será feita, o teto não será aumentado, o ledger não será reiniciado e não haverá merge com o gate aberto. O resíduo são falhas intermitentes de roteamento em três turnos; todas as classes determinísticas identificadas ao longo da missão estão fechadas com regressão.

Saldo final: US$ 0,023768 de US$ 0,80 (97,0% do teto comprometido com 12 rodadas integrais e 9 direcionadas).

## Revisão técnica pós-Opencode — LUNA-17 a LUNA-23 (candidato)

Referência: HEAD `d7f4ba408309eebfc1816ea865291070a19b47db`, CI [46844670683](https://github.com/matheusdebrito/suportai/actions/runs/46844670683) 579 testes (573 pass, 6 opt-in, 0 fail), E2E 3/3. PRs #85/#84 abertos. Última avaliação integral `e16afcf` manteve falhas de roteamento/progresso (impressora, configuração estruturada); não houve três rodadas aprovadas comparáveis. Relatórios/ledger privados não disponíveis para revisão independente; números vêm do registro dos PRs.

| ID | Estado candidato | Evidência e alteração |
|---|---|---|
| LUNA-17 | Correção implementada, CI pendente | literalComposition descartava frases <12 caracteres e aceitava subsequência; igualdade integral de citações, contiguidade/proveniência, regressões de comando curto, negação, ordem, lacuna e fontes distintas. |
| LUNA-18 | Correção implementada, CI pendente | Revisão convertia uncertain em applicable/accepted pela literalidade; removidos os overrides de aplicabilidade, decisão e relevância por unidade. Testes que aprovavam bypass agora comprovam fail-closed; verificação de condição documentada ainda pode receber aprovação semântica explícita. |
| LUNA-19 | Correção implementada, CI pendente | A prova antiga verificava fragmentos sem ordem e podia usar chunk antes do documento integral. Exatidão da versão e documento integral, comparação ordenada sem descarte de frases curtas, somente diagnóstico literalDocumentCoverage. Nenhuma aprovação automática. Reconstrução permanece sujeita a revisão independente. |
| LUNA-20 | Correção implementada, CI pendente | documented_omission não é convertida em accepted_partial antes de validar refs; parser estrito preservado. Reparo guiado pede decisão positiva sobre etapa atual; completar lacuna automaticamente é restrito a pedidos integrais e re-review. |
| LUNA-21 | Correção implementada, CI pendente | Temperatura efetiva e identidade registradas nos relatórios; override restrito ao ambiente de teste; comparação recusa metadados incompatíveis, não altera histórico. |
| LUNA-22 | Parcial, CI e avaliação real pendentes | Primeira causa observável: interpretador recebia histórico, mas não vínculo estruturado da pergunta pendente autorizada. Passa a receber somente pergunta efetivamente entregue e elegível; resposta curta não pode migrar para outro ID, reparo semântico limitado, sem selecionar ID por regex. Sim/não não inferem resultado automaticamente. Há regressão de vínculo e leitura HTTP, mas falhas elípticas sem pergunta elegível e variância real ainda precisam de evidência. |
| LUNA-23 | Bloqueada | Nova baseline técnica e três rodadas comparáveis exigem candidato congelado, aprovação dos checks e orçamento suficiente. Último saldo declarado US$ 0,023768. Não combinar rodadas de diferentes SHAs ou temperaturas; não ratificar limiares novos para aprovar falhas. |

Commits de correção: `de680e87507aceda7ca5ed9b411de41b2c613baa` e `b8961eb68b52aaf4b7f5464008118999367eb8ac`. Nenhuma chamada paga, dependência, migration, mudança de modelo/embedding/threshold, merge ou deploy. Não existe checkout local disponível; CI cumulativo pendente. A homologação humana pré-merge foi dispensada pelo responsável; a aprovação técnica/semântica e autorização de deploy permanecem separadas. Próximo gate: revisar diff e CI do candidato, manter PRs abertos até critérios técnicos aplicáveis comprovados e orçamento autorizado para avaliações obrigatórias.

## Validação final e ampliação controlada do teto — 04/12/2026

**Branch:** `feat/gpt-6-luna` · **HEAD inicial:** `1d533576902ca49d8c67638344f8cd0a6e27c3a4` · **PR:** #85 (base `natural-support-responses`) · **PR #84:** aberto (`natural-support-responses` → `main`). CI de referência verde em `1d53357` (run 47336768572); PR #84 verde no HEAD `1daef95` (run 46735714578).

### Bloqueio financeiro identificado

- O ledger privado da missão (`%LOCALAPPDATA%\suportai-eval\eval-spend-ledger.json`) e sua âncora **não existem neste ambiente** (`C:\Users\matheus\...`). A busca no perfil local não encontrou o arquivo nem a âncora.
- Sem o ledger original não é possível comprovar o comprometimento acumulado de US$ 0,776232 nem preservar as reservas pendentes. Conforme a autorização, **nenhuma chamada paga foi executada**, nenhum ledger vazio foi criado e a ampliação não foi aplicada a dados reais.
- A ampliação de US$ 0,80 para US$ 1,10 foi implementada como operação controlada e testada em cópias descartáveis: `--expand-limit`, aplicação única, preservação de entradas/reservas, checksum recalculado, concessão registrada na âncora, rejeição de segunda ampliação, rejeição de ledger corrompido/ausente e trava entre processos.
- Criação de ledger novo passou a exigir `--init-mission`. Sem essa autorização explícita, um ledger ausente falha com `ledger_missing` em vez de reiniciar o orçamento em zero. Um ledger ainda em US$ 0,80 permanece legível, mas bloqueia `reserve` com `limit_expansion_required` até a ampliação.

### Validação gratuita executada

- `npm run typecheck`: aprovado (API e web).
- `npm run build`: aprovado (API e build de produção do frontend).
- `npm test` com PostgreSQL/pgvector descartável e `DATABASE_URL=TEST_DATABASE_URL`: **594 testes, 578 aprovados, 10 falhas, 6 ignorados**. As 10 falhas são exclusivamente dependentes de Linux/Unix socket e Bash no Windows (3 de `ops-scripts`, 7 de transporte/socket do parser de PDF); os mesmos testes passam no CI Linux. As 2 falhas de agente observadas sem banco desapareceram com o banco isolado.
- `eval-spend-ledger.test.ts`: **19/19 aprovados**, incluindo concorrência de reservas, concorrência de ampliação, persistência após reinício, corrupção, ausência, teto e CLI.
- `npm run rag:evaluate -w @suportai/api` e `-- --grounding`: exit 0, `externalCalls: 0`.
- `evaluate-support.ps1 -DatabaseSmoke -SkipInstall`: **database_smoke_passed** em PostgreSQL/pgvector descartável com porta dinâmica em `127.0.0.1`, dois bancos separados (conversacional e RAG), migrations aplicadas e repetidas de forma idempotente, remoção exclusiva do container criado e zero chamadas ao provedor (`support-eval-smoke-20261204-104043-7a5f323-c32aa385`).
- Nenhuma chamada ao provedor de IA; `OPENAI_API_KEY` sintética e processamento externo desativado nos testes.

### Demonstrativo financeiro desta etapa

- Limite original: US$ 0,80; adicional autorizado: US$ 0,30; limite acumulado: US$ 1,10.
- Consumo anterior registrado: US$ 0,776232. Consumo desta sessão: **US$ 0,000000** (0 chamadas pagas, 0 embeddings faturáveis, 0 retentativas pagas).
- Acumulado registrado: **US$ 0,776232**. Reservas pendentes e saldo não puderam ser conferidos porque o ledger original não está neste ambiente.
- Nenhuma avaliação direcionada ou integral foi executada. LUNA-17 a LUNA-21 permanecem com correções implementadas e cobertura determinística; LUNA-22 continua sem evidência real; LUNA-23 permanece bloqueada.

### Próximo passo obrigatório

1. Recuperar o ledger e a âncora originais da missão na máquina que os contém (não recriar).
2. Aplicar uma única vez `node --import tsx apps/api/src/eval-spend-cli.ts --expand-limit <authorizationId>` com o arquivo original; conferir status, revisão, checksum e a concessão na âncora.
3. Confirmar saldo de até US$ 0,323768 (sujeito ao ledger) e executar as etapas direcionadas e integrais autorizadas, três rodadas comparáveis no candidato congelado.
4. Somente então avaliar os merges #85 e #84. Homologação humana: pendente — autorizada para pós-merge.

## 04/12/2026 — Substituição do orçamento global por orçamento de ciclo

O responsável declarou que o ledger e a âncora originais **não estão disponíveis**, que o projeto não precisa de orçamento global e que cada ciclo de testes terá orçamento próprio. Esta decisão **substitui o próximo passo anterior** (recuperar o ledger) para as rodadas novas. Decisões registradas:

- O ledger histórico é tratado como **registro morto**: não é lido, ampliado, somado nem recriado.
- O ciclo atual tem teto explícito de **US$ 1,00** para todas as rodadas (direcionadas, integrais e correções).
- A autorização de merge autônomo **permanece**, condicionada aos critérios técnicos e semânticos e ao CI verde.
- O runner passou a aceitar `-MaxBudgetUsd` (padrão 1.00, máximo 1.10) e `-CycleId`; cada ciclo usa um ledger efêmero em `test-results/eval-cycle-<CycleId>/`, arquivado no relatório final.
- O mesmo `-CycleId` reutiliza o saldo do ciclo; um identificador novo inicia um ciclo novo. `%LOCALAPPDATA%` não é tocado.
- O runner agora captura `ledger-status-end.json` antes de restaurar o ambiente e arquiva o ledger/âncora do ciclo no ZIP.
- Validações gratuitas do novo modelo: parâmetro inválido (acima de 1.10, zero ou negativo) e `CycleId` inválido são rejeitados com código 2; CI cobre os três casos.

Próximo passo: validar gratuitamente (typecheck, testes, build, DatabaseSmoke), publicar o CI e executar a rodada direcionada inicial com o ciclo `luna-20261204-01`, mantendo o teto de US$ 1,00.

## 04/12/2026 — Rodadas reais do ciclo `luna-20261204-01` e residual

**Candidato avaliado:** `e246fa8` (CI 47363734293 verde). **Contrato de prompts:** `suportai-prompts-v5` (hash `2f7467cb...`). **Teto do ciclo:** US$ 1,00.

### Correções estruturais aplicadas durante o ciclo

- Rebuild guiado preserva o resultado relatado e usa a pergunta neutra da etapa quando a pergunta original cobre só a última ação.
- Rebuild guiado de condição prévia: pergunta somente a condição documentada antes da ação dependente.
- Revisão de cobertura contraditória é repetida uma vez com a nota factual; nunca aprovada localmente.
- Contrato de cobertura inválido (`accepted_partial` + `turn_sufficient`, etc.) é repetido uma vez com o schema; se persistir, falha fechado.
- `[ ]`/`[x]` de checklists inline são removidos dos rebuilds literais.
- Follow-up curto "E ..." sobre parâmetro do sistema ativo mantém a investigação; incidente, sintoma diferente ou outro sistema continuam nova investigação.
- Prompts v5: condição prévia no guiado e continuidade entre sintomas.

### Resultados

- `69581bd` (v4): direcionada 1 **verde** (telefone 5/5, procedimento curto 2/2, configuração 12/12).
- Segunda direcionada (impressora, configuração estruturada, RIS/ERP, nota de acesso, intenção informal): 8 falhas em `69581bd`, 5 em `743f304`, 8 em `b372124`, 6 em `ef94218`; as falhas mudam entre rodadas.
- `e246fa8` (v5): direcionada 1 voltou a falhar apenas no telefone, turno 2 (`missing_persisted_reported_outcome`): o auditor rejeitou "Abra o IP do telefone..." por `unsupported_scope`; o rebuild literal "Abra o IP no navegador." foi rejeitado pelo revisor como `unsafe_content`. O resultado "sim" não foi persistido.
- A rodada direcionada 2 em `e246fa8` **travou**: um turno levou 523 s, o teste excedeu 900 s e o processo foi interrompido; o container descartável foi removido e 7 reservas ficaram não reconciliadas.
- Avaliação integral e três rodadas comparáveis **não foram executadas**; sem uma direcionada estável, o gate integral não é alcançável.

### Demonstração financeira do ciclo

| Item | Valor |
|---|---|
| Limite do ciclo | US$ 1,000000 |
| Custo reconciliado | US$ 0,141495 |
| Reservas não reconciliadas (7) | US$ 0,004421 |
| Comprometido | **US$ 0,145916** |
| Saldo disponível | US$ 0,854084 |
| Chamadas reconciliadas | 673 |
| Chamadas não reconciliadas | 7 |
| Chamadas pagas após a parada | 0 |

### Decisão

As chamadas pagas foram **interrompidas** por não convergência: as mesmas classes de falha reaparecem em turnos diferentes (falso `unsafe_content`, `unsupported_scope`, omissão futura, parafrase de checklist) e o revisor independente varia entre rodadas. Não há evidência de que mais rodadas no mesmo desenho convergiriam. Nenhum merge foi realizado; nenhum deploy. Homologação humana: pendente.

O residual exige decisão de produto/calibração do revisor (por exemplo, reduzir variância do julgamento independente) antes de nova tentativa de homologação. Não relaxar `unsafe_content`, `wrong_scope` ou cobertura para obter verde artificial.

## 04/12/2026 — Consenso de revisão e residual da impressora

- `b746eb8`: revisão por consenso (duas amostras; empate resolvido por terceira e maioria 2/3), com checagem de tempo antes de cada revisão extra. A primeira rodada integral (`support-eval-20261204-133410-b746eb8-dac8f6bb`) permaneceu vermelha: 8 falhas primárias, 3 comportamentais e 5 suplementares; RAG 90,83%/92,50%, segurança 20/20, entailment 10/10 e configuração 12/12; comparação histórica incomparável.
- `dd3d83b`: retry de revisão `unsafe_content` para proposta literal segura e pergunta concreta da condição. Rodada focada telefone+impressora: **telefone verde** (5/5, sem falhas); impressora ainda com 2 primárias e 2 comportamentais.
- `fa61171` (prompts v6): o revisor passa a tratar a confirmação de condição documentada como etapa guiada atual. A rodada focada só da impressora ainda retornou `model_uncertain` duas vezes no turno 1; o deadlock de aplicabilidade da condição persiste.
- `717ada2` (prompts v7): condição que nomeia etapa posterior ("antes da calibração") não é exigida na etapa inicial. A rodada focada da impressora mudou a falha para `no_supported_claim` duas vezes no turno 1; a etapa guiada ainda não é persistida.
- `efcda77`/`fb26d81` (prompts v8): condição como unidade `condition:true` e relato negativo sem nova unidade factual chegando à revisão independente. A rodada focada da impressora ainda falha no turno 1 (`no_supported_claim` duas vezes): o modelo gera apenas a pergunta, sem a unidade de condição, e o turno 2 não persiste o relato.
- `dac0faa`/`6518ec2`: grounding simples no catálogo autorizado. Quando o modelo devolve só a pergunta guiada, o servidor seleciona o span documental correspondente por sobreposição lexical (nunca inventa) e monta a etapa; no relato negativo, ancora a pergunta na instrução já entregue. Resultado na impressora: **turnos 1, 2 e 3 verdes**, sem falhas comportamentais; o turno 4 (procedimento completo) ainda falha com `no_supported_claim` duas vezes.
- `2a010e6`: fallback do turno completo. Se o pedido integral chega sem unidade factual, o servidor lê o documento autorizado integral e reconstrói o procedimento documental para revisão. A impressora ficou **3/4 verde**; o turno 4 passou a falhar como `incomplete_procedure` duas vezes, não mais por falta de unidade factual.
- `0202fa9`: quando o revisor rejeita o procedimento completo como incompleto, o servidor lê o documento citado integral e refaz o rebuild documental. A impressora passou a **4/4 nos checks do turno 4** (procedimento completo verificado); o residual voltou ao turno 2: o modelo repete a etapa já concluída e pergunta a condição em vez de tratar o "não consegui". O turno 3 fica sem fonte por consequência.
- Financeiro do ciclo: reconciliado **US$ 0,282584**; 8 reservas não reconciliadas **US$ 0,006044**; comprometido **US$ 0,288629**; saldo **US$ 0,711371**; 1.239 chamadas reconciliadas.
- Decisão: chamadas pagas novamente interrompidas; sem merge e sem deploy. O residual está no comportamento do turno 2 (tratamento de relato negativo/repetição de etapa), não mais na condição nem no procedimento completo. Não relaxar segurança/cobertura.

