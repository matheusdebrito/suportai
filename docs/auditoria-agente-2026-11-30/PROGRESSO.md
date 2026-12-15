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

## Correção determinística — ficha de acesso no caminho planejado (11/12/2026)

- **Sintoma reproduzido:** em "preciso gerar um voucher wifi", o turno terminou em "Não consegui concluir uma orientação validada nesta consulta", sem fonte, embora o artigo publicado `Gerar voucher wifi` tenha sido recuperado (`retrievalDiagnostics` híbrido, 1 resultado) e o usuário tivesse leitura no espaço restrito.
- **Primeira causa:** o artigo é uma ficha de acesso (IP/login/senha, sem etapas). Em `agent.ts`, o caminho HTTP planejado (`requirePlannedReply`) excluía `accessNoteGroundingFallback`; duas propostas foram rejeitadas localmente (`invalid_question` e `unsupported_literal`, `verifierChecks=0`) e `fallbackReply` caiu na mensagem genérica.
- **Mudança:** `tryFallback` do caminho semântico tenta o fallback determinístico de ficha de acesso antes do guard de rejeição, usando `contextualQuery` e, se necessário, `fallbackQuery`. O auto-guard existente permanece: catálogo inteiro access-only, mesmo IP, sem histórico/conflito, sem expor login/senha, sem inventar etapas.
- **Evidência determinística:** `response-planning-integration.test.ts` cobre plano rejeitado + catálogo access-only (endereço + lacuna, `literalFallbacks=1`, excerpt só do IP). Suíte local com `NODE_ENV=test` e `DATABASE_URL` do Compose: 490 testes, 472 aprovados, 8 skips opt-in, 10 falhas exclusivamente de ambiente Windows (7 socket Unix do parser PDF e 3 de scripts Bash); `npm run typecheck` aprovado. CI do candidato será conferido após o push.
- **Limites:** não conclui SA02.2/SA00.5 nem homologação real; o artigo `Gerar voucher wifi` continua sem as etapas do procedimento, o que precisa ser corrigido no conhecimento publicado. Nenhuma migration, dependência, chamada paga adicional, merge ou deploy.

## Página administrativa de usuários e departamentos (11/12/2026)

- **Entrega:** branch `feat/admin-users-page`, empilhada sobre `natural-support-responses` (PR #84). Separação de escopo para não misturar a correção de resposta com a reformulação administrativa.
- **Backend:** `GET /admin/users` aceita `query`, `role`, `page` e `pageSize` (1–100; UI 10/25/50/100), com total e ordem estável por e-mail; novo `GET /admin/users/:id/permissions` retorna o grant bruto e o `effective` por espaço/perfil do alvo. Sem migration.
- **Frontend:** página extraída para `apps/web/src/users-page.tsx` (tabela compacta, busca com debounce, filtro de perfil, paginação, ações no menu `⋯`, diálogos de novo usuário/código temporário/perfil/departamentos/permissões). `departments-settings.tsx` redesigna a lista da aba Configurações com paginação no cliente e menu de ações; `ui.tsx` encapsula Radix Dialog/DropdownMenu já presente no `package.json`; CSS escopado em `styles.css`.
- **Permissões:** o diálogo mostra o modo atual por espaço — compartilhado inicia em "Leitura automática"; restrito inicia em "Sem acesso" — e salva apenas as linhas alteradas. O aviso de encerramento de sessões permanece explícito.
- **Evidência determinística:** `integration.test.ts` cobre paginação/ordenação/busca/filtro/limites/403 e o endpoint de permissões (compartilhado, restrito e aprovação); executado em PostgreSQL 17 descartável com pgvector (container local na porta 55434), 1/1 aprovado. E2E em banco descartável e IA externa desabilitada: 4/4 aprovados (fluxo completo, editorial com worker real, responsivo e paginação/ações). `npm run typecheck` e `npm run build -w @suportai/web` aprovados. CI pendente de push.
- **Limites:** não há exclusão de usuários; alterações de departamento/permissão invalidam as sessões do alvo (avisado no diálogo); o novo E2E cria 11 contas no banco descartável; nenhuma migração, dependência nova, chamada paga, merge ou deploy.

## Conhecimento publicado e rascunhos em lista (11/12/2026)

- **Entrega:** branch `feat/knowledge-page`, empilhada sobre `feat/admin-users-page`.
- **Backend:** `GET /knowledge/documents` aceita `query`, `spaceId`, `page` e `pageSize` (1–100) e devolve `documents` com `space_id`, `space_name`, `version_number` e `updated_at`, além de `total/page/pageSize`. Mantém ACL, somente versão vigente publicada, exclusão de arquivados e não envia conteúdo na lista; parâmetros inválidos retornam 400.
- **Frontend:** `knowledge-page.tsx` com `PublishedKnowledge` (tabela, busca por título, filtro por espaço, paginação no servidor, menu de ações e atualização por `refreshKey`) e `MyDrafts` (tabela, paginação no cliente e menu). O formulário foi movido para o diálogo "Novo conhecimento"; o painel de duplicidade ficou dentro dele. Conteúdo publicado e rascunho abrem em modais; erros aparecem dentro do modal quando ele está aberto. Ações publicadas: Ver conteúdo, Criar revisão do artigo, Enviar nova versão do PDF e Arquivar documento; rascunhos: Ver texto, Enviar para revisão, Preparar correção, Enviar PDF corrigido e Reprocessar.
- **Evidência determinística:** `integration.test.ts` cobre paginação, busca, filtro de espaço, ACL, ausência de conteúdo na lista, campos novos e 400; executado em PostgreSQL 17 descartável (porta 55436), 1/1 aprovado. E2E em banco descartável com IA externa desabilitada: 4/4 (fluxo completo, editorial com publicação/duplicidade/revisões/correção/arquivamento/restauração, responsivo e lista de usuários). `npm run typecheck` e `npm run build -w @suportai/web` aprovados. Verificação visual manual das listas e modais.
- **Limites:** filtro por espaço (não por departamento); sem exclusão de conhecimento; rascunhos paginados no cliente dentro do limite atual de 100; sem migration, dependência nova, chamada paga, merge ou deploy.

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

## Robustez de completions e parâmetros de chat — PR #86 (11/12/2026)

- **Branch:** `feat/agent-model-robustness`, base `main`. Extrai do #85 (fechado como referência) apenas as partes que não dependem da troca de modelo.
- **Mudança:** `chatModelParameters`/`configuredChatModel` centralizam o contrato de Chat Completions; o default permanece `gpt-4.1-mini` e `gpt-6-luna` fica opt-in por `OPENAI_CHAT_MODEL`. `completionFailure` rejeita resposta vazia, recusada ou interrompida em revisões JSON; `chatModel` passa a constar em `AgentMetrics`; os oito call sites de chat usam o helper.
- **Evidência:** `npm run typecheck` e `npm run build` aprovados; `llm.test.ts` 10/10; `agent.test.ts`, `agent-evaluation.test.ts` e `integration.test.ts` 20/20 em PostgreSQL 17 descartável; suíte completa local com 500 testes, 478 aprovados, 10 skips e 12 falhas exclusivamente de ambiente (sockets Unix/Bash no Windows e dois testes de agente sem `DATABASE_URL`, que passam com banco descartável). CI do PR #86: `validate` aprovado.
- **Limites:** sem troca do modelo padrão, prompts, thresholds, ACL, RAG, embeddings, schema, dependência ou chamada paga. Harness financeiro/avaliação e contratos de grounding ficam para PRs seguintes; a troca de default exige A/B autorizado de três rodadas comparáveis.

## Teto financeiro de avaliação e guard de provedor — PR #87 (11/12/2026)

- **Branch:** `feat/eval-spend-guard`, base `main`. Extrai do #85 o harness financeiro, sem troca de modelo.
- **Ledger:** `apps/api/src/eval-spend-ledger.ts` mantém um teto acumulado fora do repositório, com tarifas verificadas (`gpt-4.1-mini`, `gpt-6-luna`, `text-embedding-3-small`), reserva conservadora antes do envio, reconciliação pelo `usage`, reservas de falha/timeout, checksum, âncora contra exclusão e trava entre processos. CLI em `eval-spend-cli.ts` (`--init-mission`, `--status`, `--seed-pre-mission`).
- **Guard:** opt-in em `EVAL_SPEND_GUARD`; envolve o cliente de chat/embeddings em `llm.ts` e o provedor do runner em `rag-evaluation.ts`. Os oito call sites declaram a operação via `evalCall`. Sem a variável, produção mantém o comportamento atual.
- **Runner:** `scripts/evaluate-support.ps1` aceita `-SpendMission`, `-SpendLimitNanoUsd` e `-SpendLedger`, inicializa o ledger e exporta `EVAL_SPEND_*`; sem os parâmetros, avisa que o guard está desligado.
- **Documentação:** `docs/avaliacao-financeira.md`, com configuração, CLI, tarifas, semântica de reserva/reconciliação e limites; link no protocolo de avaliação.
- **Evidência:** `npm run typecheck` e `npm run build` aprovados; `eval-spend-ledger.test.ts` 12/12; foco `llm`/agente/integração 158/158 em PostgreSQL 17 descartável; suíte completa 537 testes, 520 aprovados, 6 skips e 11 falhas (10 exclusivamente de ambiente Windows e 1 flake concorrente do `integration.test.ts` por título semelhante criado por outro teste no mesmo banco; o arquivo isolado passa). CI do PR pendente.
- **Limites:** guard opt-in; tarifas verificadas em 01/12/2026; nenhuma chamada paga; o default do modelo continua `gpt-4.1-mini`; o A/B real de três rodadas continua exigindo autorização de custo.

## Fechamento guiado e vínculo de progresso — PR #88 (11/12/2026)

- **Branch:** `feat/guided-progress-contract`, base `main`. Extrai do #85 a regra determinística de fechamento guiado e vínculo de progresso, sem troca de modelo ou de prompts.
- **Mudança:** `resolveResponsePlanDetailed` aceita `{guided, progressRequired}`. Um plano guiado suficiente sem pergunta final recebe a pergunta neutra "Conseguiu concluir esta etapa?"; uma pergunta final malformada (curta/longa, `;`/`!`, mais de um `?`, sem `?` final) é substituída pela neutra; um `progress.next` ausente ou inválido é reconstruído com as unidades atuais e a pergunta final. A revisão independente continua obrigatória: nada é aprovado automaticamente.
- **Integração:** `agent.ts` passa as opções nos dois pontos de resolução (inicial e após leitura integral); a fixture de `investigation-chat.test.ts` foi atualizada para revisar todas as unidades do plano guiado (u1/u2).
- **Evidência:** `npm run typecheck` e `npm run build` aprovados; suíte completa em PostgreSQL 17 descartável: 539 testes, 523 aprovados, 6 skips e 10 falhas exclusivamente de ambiente Windows (sockets Unix/Bash). CI do PR pendente.
- **Limites:** sem mudança de modelo, prompt, thresholds, ACL, RAG, embeddings, schema ou dependência; sem chamadas pagas. A A/B real de três rodadas continua pendente de autorização.


## KI01 — Diagnóstico de conhecimento informal (missão complementar)

- Base: `main` em `e632a09cc77ee51e9422f9114cc70d90e6b3081d` (merge #90). Escopo solicitado: preparar reprodução/diagnóstico independente, não corrigir o agente. Referência: [protocolo KI01](../avaliacao-conhecimento-informal.md).
- Corpus congelado piloto/holdout, testes offline e opt-in HTTP com criação/revisão/publicação sintética, helpers reais de ingestão e guard financeiro; captura das propostas e revisão. Nova opção `-KnowledgeOnly`, sem alterar gates históricos. Sem alteração em produção, modelo, prompts, ranking, migrations ou dependências.
- Evidência local limitada: teste de integridade do corpus executado com Node 24 em cópia temporária com imports TypeScript ajustados (`1 pass`, `1 skip` real por opt-in). Checkout local completo, typecheck, PowerShell, Docker, CI do candidato e fluxo real não verificados nesta preparação; acesso git direto indisponível. Verificar CI do PR e executar localmente com Antigravity antes de usar resultados.
- Estado: preparação implementada, avaliação real/diagnóstico e revisão semântica pendentes; a rodada piloto exige autorização do provedor, modelo e teto acumulado. Não marcar SA00.3/5, SA02 ou SA05 concluídas. Não usar o holdout para ajustar a solução; não iniciar correções sem decisão posterior.
