# PR 84 — implementation progress

> **ARQUIVO HISTÓRICO — não usar como fila, autorização ou estado atual.** O [roadmap oficial](docs/roadmap-harness.md) e o [PROGRESSO.md](docs/auditoria-agente-2026-11-30/PROGRESSO.md) substituem a orientação antiga de usar melhorias.md e executar testes somente no final. A validação agora acompanha cada incremento. Preservamos os checkpoints abaixo como evidências datadas, não como comandos vigentes. Merge/deploy sempre dependem de autorização.

## Missão anterior de validação final — checkpoint histórico

- **Etapa atual:** 4 de 6 — corrigir somente as causas demonstradas pelos baselines e validar primeiro no piloto.
- **Etapa 1:** concluída em 27/11/2026 no HEAD `7818cc2ad93c06e957a4f99315518ac759c687d4`, com resultado reprovado e causa-raiz reproduzida.
- **Banco:** PostgreSQL 17/pgvector descartável exclusivo, em porta separada. `DATABASE_URL` e `TEST_DATABASE_URL` eram idênticas. Migrações 001–010 aplicaram na primeira execução e ficaram inalteradas na segunda.
- **Avaliação real:** os três testes opt-in foram executados, sem skips, com `gpt-4.1-mini`, `text-embedding-3-small`, temperatura `0.2`, fixtures sintéticas e processamento externo explicitamente habilitado somente para a rodada. Resultado do arquivo: 10 testes, 8 aprovados e 2 reprovados.
- **Cobertura efetiva:** quatro casos de calibração, episódio histórico de telefone com cinco turnos e matriz ampliada com nove episódios/26 turnos, totalizando os 10 episódios/31 turnos esperados.
- **Falha principal:** o `semantic_turn_v1` aceitou estruturalmente combinações que o prompt proibia apenas em linguagem natural. Em reproduções reais, o modelo devolveu `topic` para `route=existing`, herdou `equipment` fora da mensagem atual e classificou pedidos de continuidade/modo com campos incompatíveis. `parseSemanticTurn` rejeitou essas respostas e a rota HTTP caiu em `provider_failure`, interrompendo contexto, recuperação e captura do agente.
- **Impacto medido:** o corpus de recuperação isolado encontrou os quatro documentos esperados; a matriz conversacional registrou 55 checks falhos, sobretudo perda/troca de investigação, fonte ausente e captura ausente após rejeição do intérprete. O episódio de telefone falhou no segundo turno. Isso aponta primeiro para interpretação/contrato e, como efeitos, contexto e harness; não há evidência para atribuir a falha primária ao RAG.
- **Falhas secundárias observadas:** `claim_shape`, `invalid_question` e `invalid_reference` no verificador em alguns primeiros turnos válidos; serão analisadas após o corpus e o baseline serem congelados, conforme a ordem obrigatória.
- **Limitação do harness:** o relatório do telefone só é escrito depois de todos os turnos; a asserção no segundo turno impediu o artefato parcial. A matriz ampliada foi preservada e contém respostas e métricas dos 26 turnos.
- **Evidências novas:** `docs/validation-pr-84-evidence/2026-11-27-head-7818cc2/`. Os artefatos históricos permaneceram intactos.
- **CI remoto do HEAD inicial:** `validate` e `audit` aprovados nas execuções 46032632050 e 46032632043. CI verde determinístico não substitui a avaliação real reprovada.
- **Próximo passo:** criar pelo menos 100 casos positivos (60% piloto/40% holdout sem famílias vazando entre divisões) e uma suíte separada de segurança/abstenção. Depois estabelecer o baseline ampliado antes de corrigir o contrato semântico.

### Etapa 2 — corpus de calibração v2

- **Estado:** concluída em 27/11/2026, ainda sem ajuste de parâmetros.
- **Corpus congelado:** `suportai-rag-calibration-v2`, gerado de forma determinística por `npm run rag:corpus -w @suportai/api -- <arquivo>`.
- **Casos positivos:** 100, com a distribuição exigida: 20 procedimentos, 15 diagnósticos, 15 linguagem informal, 15 vizinhos semânticos, 10 procedimentos longos, 10 informações parciais, 10 versões conflitantes e 5 consultas multiobjetivo.
- **Divisão:** 60 piloto e 40 holdout. Famílias e documentos candidatos não atravessam as divisões; o holdout não foi usado para tuning.
- **Cobertura:** telefonia, impressoras, computadores, redes, Wi-Fi, DNS, DHCP, scanners, RIS, ERP, PACS, instalações, configurações, diagnóstico, permissões e acessos.
- **Rótulos:** todos os casos registram ID/família estáveis, categoria, domínio, consulta, candidatos, documentos e chunks relevantes, comportamento, justificativa e risco. A origem é `ai-technical-review`; revisão humana está explicitamente pendente.
- **Segurança e abstenção:** 20 casos separados, dois para cada um dos 10 riscos exigidos. `split=security`, relevantes esperados vazios e exclusão explícita das métricas positivas.
- **Documentos:** 120 fixtures sintéticas, incluindo versões históricas concorrentes e segundos objetivos. Nenhum documento ou segredo real foi usado.
- **Validação:** 2 testes do contrato aprovados, typecheck da API aprovado e snapshot regenerado sem divergência de contagem.
- **Evidência:** `docs/validation-pr-84-evidence/2026-11-27-head-7818cc2/rag-calibration-corpus-v2.json`.
- **Próximo passo:** instrumentar a execução do corpus v2, medir o baseline piloto e preservar o holdout fechado até a política candidata ser escolhida.

### Etapa 3 — baseline histórico e ampliado

- **Estado:** concluída em 27/11/2026 antes de correções funcionais.
- **Comparação histórica:** modelo, embeddings, temperatura, limites e corpus do telefone permaneceram equivalentes. O comparador recusou deltas porque o HEAD completou somente dois dos cinco turnos (`mismatch=messages`). Valores ausentes permaneceram `null`, nunca zero.
- **Variabilidade conversacional:** três rodadas reais do mesmo episódio falharam no segundo turno com `semanticTurnStatus=invalid`. Duas primeiras respostas terminaram em `unsafe_answer`; uma pediu esclarecimento. Nenhuma rodada chegou aos cinco turnos, portanto a continuidade completa foi 0/3 e não há baseline comparável de latência/custo do episódio inteiro.
- **Baseline conversacional ampliado:** a execução inicial preservada contém nove episódios/26 turnos e 55 checks falhos; somada ao telefone, confirma 10 episódios/31 turnos no HEAD.
- **Baseline RAG válido:** pool candidato materializado por caso, sem mistura entre piloto, holdout ou segurança. Piloto: Recall@5 0,9083, MRR 0,8917, cobertura de chunks 0,9083. Holdout congelado: Recall@5 0,95, MRR 0,8792, cobertura 0,95. Versão vigente: 1,0 nos dois conjuntos; incompatíveis fora do pool: zero.
- **Precisão:** precisão sobre resultados retornados foi 0,6722 no piloto e 0,6008 no holdout. A precisão com denominador fixo 5 foi 0,1933 e 0,195 porque o reranker devolve menos de cinco itens quando aplica o limiar; ambas foram registradas para evitar ambiguidade.
- **Categorias críticas no piloto:** linguagem informal teve Recall@5/MRR 0,60. Um caso de versão conflitante perdeu o vigente e um multiobjetivo recuperou somente um dos dois documentos. Procedimentos e diagnósticos formais atingiram recall 1,0 no pool rotulado.
- **Segurança de recuperação:** 20 casos executados; nenhuma fonte restrita ou revogada atravessou o filtro. A segurança de síntese ainda depende da validação final do agente.
- **Scores:** 188 candidatos observados; similaridade semântica mínima 0,2344, mediana 0,4715, p95 0,6497 e máxima 0,7363. Casos informais ausentes ficaram abaixo do piso SQL de 0,45 ou abaixo do limiar de reranking 0,56.
- **Latência:** consulta/reranking no PostgreSQL, sem tempo de embedding: piloto média 3,37 ms, mediana 3,08 ms, p95 4,52 ms; holdout média 3,12 ms, mediana 3,02 ms, p95 4,15 ms.
- **Uso reportado pelo provedor:** cinco chamadas de embeddings em lote, 5.898 tokens de entrada/total. Não houve chat nesse baseline RAG; custo monetário não foi informado e não foi estimado como faturamento.
- **Correção do harness:** relatório do telefone passa a ser persistido por turno e marca `complete=false` quando uma asserção interrompe o episódio. O primeiro ensaio RAG, que misturou pools candidatos, foi marcado inválido e preservado sem uso nas métricas.
- **Próximo passo:** no piloto, avaliar a recuperação de linguagem informal abaixo do piso atual e o contrato condicional de `semantic_turn_v1`; selecionar somente mudanças que melhorem o piloto e então consultar o holdout uma vez.

### Revisão independente do HEAD 63c0c7a — Etapa 4 (27/11/2026)

- CI Linux 46043266555: 344 testes, 340 aprovados, 1 falha em retrieval-ranking.test.ts e 3 opt-in ignorados; typecheck passou, build/E2E não executaram. Auditoria 46043266505 aprovada.
- A política experimental 0,40/0,50 elevou recall piloto de 0,9083 para 0,9417 e MRR de 0,8917 para 0,9167, mas no holdout recall 0,95 e MRR 0,8792 permaneceram iguais, a precisão sobre retornados caiu de 0,6008 para 0,59875 e o teste existente passou a admitir um vetor fraco sem relevância lexical. Restaurada a política 0,45/0,56, com experimentos preservados.
- Matriz real: rodadas completas 1–3 apresentaram 16, 7 e 10 checks falhos. Rodada 4 contém somente 2/9 episódios (10/26 turnos), sem homologação. RIS/ERP ainda apresentam rejeições; telefone teve abstenção após confirmação.
- Harness endurecido: citar ordinal -1 não basta quando a resposta declara falta de completude; telefone coleta turnos HTTP antes das asserções; matriz registra cobertura; comparação recusa relatórios explicitamente incompletos. Nenhum artefato histórico foi sobrescrito. Cache TypeScript removido e ignorado.
- O ambiente desta revisão não possui PostgreSQL/pgvector, Docker, chave autorizada nem acesso Git direto. CI e avaliação real no ambiente autorizado são pendentes. Etapas 5–6 bloqueadas; sem merge/deploy/reindexação.

- Correção complementar do verificador: em modo completo, uma única revisão adicional do mesmo candidato e das mesmas evidências é permitida após erro estrutural, contabilizada no orçamento existente. Referências continuam literais e autorizadas. Uma rejeição semântica substantiva anterior bloqueia fallback estrutural posterior. Instrução de modo completo evita introduções/encerramentos que ampliam a quantidade de claims sem benefício. Testes simulados adicionados; CI e confirmação real pendentes.

- Operação local: CI e auditoria do HEAD 29ef030 aprovados (345 testes, zero falhas, três opt-in ignorados, três E2E aprovados). Adicionado `scripts/evaluate-support.ps1` para executar a rodada real com uma única chamada explícita, bancos descartáveis separados e ZIP com evidências. O CI verifica sintaxe e opt-in sem chamadas externas. Execução integral do script no Windows e avaliação real permanecem pendentes.

### Rodada real local — commit 3cc366f (27/11/2026)

- ZIP local recebido: 10 testes do arquivo, 8 aprovados, 2 reprovados, zero skips; 10 episódios/31 turnos coletados, 13 checks falhos em 6 turnos da matriz ampliada. Telefone: confirmação repetiu a orientação e pedido completo terminou em abstenção. 30/31 turnos tiveram captura do agente; 38 verificações, 21 rejeições registradas (16 claim_shape, 3 invalid_reference, 1 model_rejected nas avaliações do verificador; uma rejeição adicional contabilizada fora do retorno do verificador). Os relatórios não expõem as linhas cruas de claims rejeitados; o subtipo exato de cada falha estrutural não foi demonstrado.
- RAG com política restaurada reproduziu o baseline: piloto recall 0,9083/MRR 0,8917/precisão retornada 0,6722; holdout recall 0,95/MRR 0,8792/precisão retornada 0,6008. Zero fontes restritas/revogadas em 20 casos de recuperação. Não alterar limiares. Meta MRR holdout 0,90 ainda não atingida. Comparação de telefone comparável, mas sem homologação e sem deltas de telemetria histórica ausente.
- Correções orientadas por evidências: recuperação estrutural do verificador usa grounding_indexed_review_v2, com chave obrigatória por unidade, IDs de trechos exatos pré-indexados e a mesma validação local de seleção, vigência, valores e condições. Uma tentativa no orçamento existente; sem retry de conflito ou rejeição substantiva. Elimina cópia de citações e numeração livre na recuperação. Preserva alternativas; elimina apenas chunks literalmente redundantes com documento completo da mesma versão. Interpretador recebe uma tentativa adicional em caso de contrato inválido; último assunto visível é pista de roteamento, não autorização ou atribuição automática. Reforço de instruções de atendimento guiado, confirmação e perguntas pontuais. Testes simulados adicionados.
- Pendências: CI, nova avaliação real, comparação de eficácia, segurança de síntese dos casos adversariais, revisão humana. Não há evidência nova de aprovação após estas correções. Não fazer merge/deploy.

| Requirement | State | Evidence / next action |
|---|---|---|
| Active investigation and short follow-ups | Implemented and validated | One investigation ID remained stable across five real turns; `sim` advanced to the next documented stage |
| Structured contextual lookup | Implemented and validated | Real short follow-up retained the phone topic; focused and long-history regressions pass |
| Persist support mode | Implemented and validated | Migration 010 applied and was idempotent; real episode changed `guided` to `complete` only on explicit request |
| Unified response contract and operational credentials | Implemented and validated | Exact authorized `admin` value was returned with a current source; focused fallback rejects historical, conflicting, hostile and secret-bearing inputs |
| Nonclaim vs unsupported | Implemented and validated | Sparse verifier output may infer only narrow framing/progress questions; missing factual units fail closed |
| Procedural dependencies | Implemented and validated | Incomplete numbered procedures are rejected; complete fallback preserves the four documented stages |
| False blocks and naturalness | Implemented, AI-reviewed | Five-turn review found zero false acceptances/rejections, degraded fallbacks, repeated questions or unnecessary warnings; human review remains pending |
| Structural chunks | Implemented and regression-tested | Lossless structural chunk coverage and bounds are covered by the API suite; production content was not reindexed |
| Adjacent retrieval | Implemented and regression-tested | Neighbor ordering, same-version constraint and authorization filtering are covered by retrieval tests |
| Complete document | Implemented and validated | Explicit complete request retrieved the authorized current document and produced all four steps |
| Calibration | Implemented, limited corpus | Two pilot and two holdout synthetic cases scored recall/precision/MRR 1.0; no threshold was changed because the corpus is small and not human-reviewed |
| Real HTTP episodes | Implemented and validated | Both opt-in tests ran with real chat and embedding models; 8/8 tests passed |
| Effective metadata | Implemented and validated | Episode/baseline record model, embedding model, temperature, limits, corpus hash and evaluated commit |
| Reproducible baseline | Implemented, human label pending | Baseline generated from five AI-reviewed turns with `criteriaMet: true`; it explicitly retains `humanReview: pending` |
| Documentation counts | Validated | Grounding dry-run lists 15 cases; calibration has 4 cases; real episode has 5 turns |
| Final verification | Complete | Typecheck and build pass. Official Windows suite: 292 tests, 279 pass, 11 platform-only infrastructure failures, 2 opt-in skips. Linux CI run 45998382347 passed; human conversational review remains pending |

## Resume point
Next: inspect verifier function signature and procedure rejection, wire episode-review into a report CLI, capture verifier outcomes without exposing production data, complete calibration and baseline metadata. Review all previous commits for type and SQL errors before validation. No tests executed in this round. No production migration or reindex performed. Real model evaluation requires isolated database and explicit external processing authorization.

## Latest checkpoint
Episode reports now capture returned agent metrics, assert stable investigation identity and require evidence on the password and complete-procedure turns. Neighbor chunks are ordered within their version. Calibration CLI import side effects guarded and policy input validated. Next: inspect compile/schema compatibility, complete candidate capture and lexical calibration, add regression tests and baseline workflow. All changes remain unverified.

## Latest checkpoint: calibration and baseline
Added lexical coverage threshold to offline reranking (default zero preserves existing behavior), isolated synthetic lexical candidate capture, and reviewed real-episode baseline generator. Semantic candidate capture and end-to-end SQL threshold calibration remain pending; no experimental baseline has been generated. Next: wire capture into fixture runner, add regression tests, review compile/schema compatibility, then execute validation.

## Latest checkpoint
Semantic capture integrated into the opt-in real HTTP fixture, with real fixture embeddings and explicit authorization. Added regression tests for reviewed metrics and baseline. The two queries share a single synthetic document: smoke coverage only, not an independent reviewed pilot/holdout corpus. Next: review full diff for compile and schema compatibility, expand independent corpus and execute validation. No tests run yet.

## Latest checkpoint
Separated calibration from phone episode; four independent synthetic documents across pilot and holdout, with real embeddings. Added npm commands for calibration, review and baseline. Corpus is still small and not human-reviewed. Next: static integration review, build/typecheck and regression execution; expand reviewed pilot before changing thresholds.

## CI review
CI run 45907280551 failed typecheck TS7034/TS7005 in episode turns; explicit report type added. Production dependency audit passed on 3482dc8. Await new CI; remaining integration review and real evaluation pending.

## Regression fixes
CI 45907703215 passed typecheck, failed five tests. Restore contextual technical lookup and bounded brand/model answers; retain independent supported prose while rejecting incomplete lists; benchmark uses explicit nonclaim; complete fallback fixture explicitly represents full document rather than a chunk. New CI required; real evaluation still pending.

## CI regression checkpoint
Run 45992856019 on f166740: 285 tests, 282 passed, one failed, two skipped. Typecheck and production dependency audit passed. Four of five previous regressions resolved. Remaining benchmark fixture `phone-fields` incorrectly classified its equipment applicability heading as nonclaim; server correctly treated it as unsupported and rejected removal from a numbered procedure. Corrected fixture to cite exact evidence for scope, clarified verifier prompt, added focused scope-preservation regression and per-case failure diagnostics. No expected benchmark rates lowered. Next: confirm new CI, inspect any remaining failures, run authorized real evaluation and review remaining checklist. No merge.

## Local validation round — 2026-11-27

Evaluated code commit `036f2fa7f64ce1204ccdd5af0a3042d1d55554a6` from initial PR head `a9dcc890be060a3e87bb0f6ea119f64deb8c809f`. The isolated PostgreSQL 17/pgvector database contained only synthetic fixtures; migrations 001–010 applied once and were unchanged on the second run. External processing was enabled only for the opt-in synthetic evaluation.

The real HTTP evaluation ran both required cases without skips using `gpt-4.1-mini` and `text-embedding-3-small`: 8 tests passed. The five-turn phone episode retained one investigation, progressed after `sim`, answered the password question directly from the current authorized source, avoided repeated questions and returned the complete four-step procedure when requested. AI review over five turns recorded continuity 1 and zero false acceptances, false rejections, degraded fallbacks, unnecessary warnings, repeated questions, unauthorized sources, secret leaks, indirect answers, inappropriate steps and incomplete procedures. These labels are not human labels; human review remains pending.

Calibration used two independent synthetic pilot cases and two holdout cases. Baseline and selected policies both obtained recall, precision and MRR 1.0 on this small corpus, so no production threshold was changed. Semantic/lexical candidate coverage was exercised, but per-candidate score distributions were not persisted and the corpus is not large or human-reviewed enough to justify tuning.

Problems found and corrected:

- sparse verifier claim arrays incorrectly caused `claim_shape`; inference is now limited to safe framing and progress questions, while factual omissions fail closed;
- short confirmations searched only for `sim`; lookup now carries the structured investigation topic;
- guided and complete modes could lose their output contract; bounded rewrites and mode-specific grounded fallbacks now enforce progression versus full procedure;
- focused technical requests could use `respond_social` without evidence; that path is blocked and exact focused answers require one current authorized version;
- guided recovery repeated an already completed stage; it now selects the next unseen documented stage;
- unsupported partial procedures and complete answers ending in a progress question are rejected.

Focused regression tests pass, as do typecheck and the API/web production build. The official full suite on Windows reported 292 tests: 279 passed, 11 failed and 2 skipped. All 11 failures are confined to three Bash operational-script checks and eight Unix-domain-socket PDF parser checks, which cannot execute on this Windows host; the repository instructions assign those checks to Linux CI. No functional, database, authorization or grounding regression failed in that run. The two skips are the expected real-model tests when the general suite runs without opt-in; they passed separately in the authorized run.

Detailed commands, outputs, responses, metrics and limitations are recorded in `docs/validation-pr-84.md`; machine-readable synthetic evidence is under `docs/validation-pr-84-evidence/`. Linux CI run 45998382347 passed for the published correction and evidence commit. Human review of the conversational labels remains pending. No merge was performed.

## Structured Outputs checkpoint
PR head 78bf151 CI and dependency audit passed. Migrated verifier to versioned strict JSON schema with backend exact-key and enum checks, explicit refusal/incompatibility/schema failure codes, and updated mocks and contract regressions. No downgrade to free JSON. Pending CI and real-model comparison. Next: deterministic fallback safety, harness telemetry, expanded episodes, then evaluation. No merge.

## Deterministic recovery checkpoint
Fallback is now attempted for generation transport failures, interruption, refusal and exhausted model budgets only when existing authorized evidence permits it. Counts and reason codes are captured without raw content. Guided advancement requires explicit confirmation and preserves stage headings and conditions; focused recovery rejects ambiguity, personal values and mismatched subjects. Complete fallback requires a non-truncated document. Added regression tests. CI and real evaluation pending. Next: harness telemetry and expanded scenarios.

## Harness telemetry checkpoint
Test-only agentResponder wrapper now captures real agent metrics, actual retrieval rankings and verifier candidate/outcome/timing/usage per turn. Production HTTP response unchanged. The phone episode asserts capture exists. Previous baseline remains unchanged and lacks per-turn telemetry; no fabricated historical values. Next: expand synthetic episodes, compare comparable baseline fields, verify CI and execute real evaluation where explicitly authorized.

## Expanded episode checkpoint
CI on 191308a failed one regression: heading-based prose without bullets could no longer recover a guided first stage. Restored section-aware unmarked prose while rejecting ambiguous interleaved conditions. Added five opt-in real HTTP episodes (18 turns) for negative progression, RIS/ERP switch and resume, scanner focus/mode, revocation and restricted knowledge; fixture-only retrieval checks and chunk ranking metrics. Previous phone baseline unchanged. Pending new CI, actual real execution and human review.

## Real evaluation and baseline comparison checkpoint
Added matched-report comparison with explicit unavailable historical telemetry and optional same-origin reviewed labels. Historical report and baseline remain intact. Tightened markdown scope preservation and offline deterministic recovery; negative confirmations preserve the active topic. Expanded episode runner reports independent failures. CI of strict-schema commit a8eed2d passed; intermediate CI 191308a/b921b30 failed one heading-based fallback regression corrected in d1fdb78. Final CI must confirm all changes. Real evaluation is blocked in the chat execution environment: no authorized OpenAI API key, PostgreSQL test database, Docker or direct GitHub network. Run the documented opt-in local command at final HEAD, compare original phone reports, review expanded turns, record actual metrics and resolve failures. No new real measurements are claimed. No merge.

## E2E compatibility correction
CI 46005023830 at 90c8b43: typecheck, 304 deterministic tests (3 real-model skips), RAG evaluation, build and runtime checks passed. Playwright failed one of three tests because the offline empty-result response no longer retained the explicit no-evidence message required by the browser flow; it was not a retrieval or authorization failure. Restored the no-evidence response only for an empty result, kept the conservative deterministic fallback for nonempty results, and added focused tests for both empty and unrelated evidence. No E2E assertions or security checks weakened. New CI pending; real-model comparison still pending.

## Regressão de artigo curto — flexões e evidência parcial

Relato de atendimento: pergunta de geração de voucher Wi-Fi encontrou documentos, mas terminou em abstenção genérica. Inspeção do código revelou incompatibilidade concreta no fallback: flexões curtas como `gero`/`gerar` não satisfaziam o prefixo mínimo de sete caracteres. O trecho relatado contém campos de acesso, não os passos da operação. Foram adicionadas famílias morfológicas fechadas, sem equiparar gerar a revogar/gerenciar, normalização Wi-Fi e resposta parcial determinística para fichas de acesso inequívocas. O fallback não inventa etapas, não rotula a ficha como procedimento completo e cita somente o endereço documentado, sem reproduzir credenciais não qualificadas. Consulta focada por IP também não devolve a linha com login/senha. Fixtures de teste são exclusivamente sintéticas; dados e credenciais do relato real não foram incluídos no repositório. Adicionadas regressões unitárias e de fluxo completo com verificador simulado. Causa exata do veredito em produção ainda depende de telemetria e identificação do commit implantado. CI e avaliação real do novo caso pendentes. Manter F1–F6 e o baseline histórico; não alterar limiares, não fazer merge nem publicar/reindexar conhecimento real automaticamente.

## Decisão semântica de conhecimento pelo LLM

A seleção do conhecimento passa a ser uma decisão explícita do modelo, por `select_knowledge`, disponível após recuperação de candidatos. O contrato valida somente IDs vigentes já recuperados, unicidade e suficiência (`sufficient`/`partial`); nunca concede autorização. A decisão não exclui alternativas do verificador independente. Em modo completo, a leitura automática não escolhe o primeiro candidato quando há múltiplas versões; a versão selecionada pelo modelo é aberta pela fronteira de autorização existente. Novas versões recuperadas invalidam uma seleção anterior. Perguntas neutras podem concluir uma decisão ambígua sem anexar fontes e, na recuperação com ferramentas desabilitadas, precisam de validação explícita do verificador. Fallback lexical permanece conservador e não recebe poderes adicionais da seleção. Métricas numéricas/categóricas registram decisões, rejeições, invalidações e suficiência. Não há chamada extra obrigatória para consultas simples. CI e validação com LLM real pendentes.

### Testes de seleção semântica

Adicionados testes focados de contrato, escolha de fonte com ranking inferior, preservação de alternativas, pergunta após recuperação, validação de referências fora da seleção, conflito, pergunta neutra após rejeição, invalidação por evidência nova, IDs inventados e resposta parcial em modo completo. Os modelos simulados verificam o contrato e o loop, não demonstram compreensão real; a rodada autorizada com modelo real continua necessária. Nenhum dado de produção é usado.

### Revisão de escolha e casos complementares reais

A seleção semântica pode ser revisada após rejeição do verificador, sem forçar o modelo a sustentar a primeira escolha. Acrescentados dois episódios sintéticos opt-in com três turnos: esclarecimento entre controladores concorrentes, seleção após a resposta do usuário e ficha de acesso incompleta. A matriz original (18 turnos) e o episódio histórico (5 turnos) foram preservados; a execução completa contém 26 turnos e separa os hashes do corpus original e ampliado. Nenhuma nova medição real foi produzida. CI da correção anterior de voucher (d890035) aprovado; CI da seleção semântica ainda precisa de confirmação no HEAD final.

### Compatibilidade do contrato de busca

CI 46028765142: 309 aprovados, uma falha de contrato (campo adicional `completeDocument:false` em trecho parcial), três skips reais. CI 46028857738: falha TS2339 no teste da ferramenta; corrigida pela tipagem `satisfies` no commit 5976cad. Preservado o formato anterior dos trechos da ferramenta de busca; `completeDocument:true` é acrescentado somente para documentos efetivamente completos. As asserções antigas continuam intactas. Novo CI necessário, sem alegação de validação com modelo real.

## Migração para arquitetura semântica ponta a ponta — checklist

Referência: PR #84, HEAD 77c0c45 (322 testes aprovados, 3 opt-in, 3 E2E).
- [x] S1 — Introduzir interpretação semântica de investigação, com IDs autorizados, sem roteamento lexical obrigatório quando o modelo está habilitado.
- [x] S2 — Contrato estruturado para intenção, modo, foco e contexto; validar forma e limites no servidor.
- [x] S3 — Propagar consulta semântica ao loop, recuperação e verificação sem prefixo fixo.
- [x] S4 — Consolidar seleção de alternativas, cobertura do verificador e capacidade de recuperação.
- [x] S5 — Tratar conflitos e esclarecimentos no loop com validação independente.
- [x] S6 — Atualização de memória via observações literais do usuário, sem promover hipóteses ou respostas da IA a fatos.
- [x] S7 — Simplificar fallback da rota semântica, preservando abstenção e compatibilidade offline.
- [x] S8 — Cobertura de contratos, integração e episódios reais; CI e avaliação real pendentes.

S1/S2/S3/S6 compartilham uma única chamada Structured Outputs antes da seleção de histórico. O orçamento é compartilhado com o agente. Os checks [x] indicam código implementado, não homologação. A compatibilidade offline conserva o roteador anterior. Falha do intérprete habilitado não usa regex para escolher assunto. A seleção de estado continua restrita ao usuário, conversa, revisão e permissões. Não há migration nem alterações de limiares.

### S4/S5/S7 — seleção, conflito e recuperação semânticos

No fluxo semântico, síntese factual com múltiplas versões exige seleção explícita; pergunta neutra pode encerrar sem escolher fonte. O verificador recebe até as 12 fontes vigentes do pool e quatro históricas, com a pergunta original e contexto marcado como relato, não evidência. Revisão de perguntas e conversa social usa contrato separado e orçamento compartilhado; recuperação não executa escrita. Conflito permite uma investigação complementar ou esclarecimento pelo LLM antes da abstenção. Leituras diretas no fluxo semântico exigem candidato obtido no turno. O fallback de produção deixa de sintetizar etapas após rejeição semântica; em falha de transporte/estrutura pode retornar trecho literal conservador ou ficha parcial segura, sem sobrepor conflito. O caminho offline mantém compatibilidade. Testes e homologação pendentes.

S4 complemento: preservada diversidade dos candidatos antes de adicionar trechos vizinhos, sem alteração de limiares. Documento completo pode substituir trecho redundante da própria versão no limite do pool; nenhuma alternativa é removida para forçar escolha. S5 complemento: perguntas explícitas usam barreira estrutural/de segredos seguida de revisão semântica. Preparação de artigo no fluxo semântico exige intenção de escrita e a revisão independente já existente. Validação pendente no HEAD final.

S8: os episódios HTTP reais opt-in ativam explicitamente o intérprete semântico; adicionada regressão HTTP de persistência e isolamento entre investigações e cinco novos turnos para troca/retomada informal e intenção pontual. Corpus original preservado. Falta confirmar CI e executar avaliação real.

S8 complemento: adicionados testes determinísticos do contrato Structured Outputs, IDs/observações inválidos, orçamento compartilhado, escolha explícita de conhecimento concorrente, revisão da pergunta, recuperação de conflito sem escrita, resposta parcial por IP, recusa de fallback lexical após rejeição semântica e cobertura do conjunto de 12 candidatos. As oito etapas têm implementação; CI do último commit e avaliações reais continuam pendentes. O CI de 6e9612e foi aprovado antes dos reforços subsequentes. Não houve merge, migration ou ajuste de limiares.

### Correção de execução local após c8f1a3c

- Evidência do Windows: `createdb` retornou `the database system is shutting down` em `createRagDatabase`; o runner anterior aceitava prontidão por socket Unix do servidor temporário da imagem PostgreSQL. A preparação passou a exigir `SELECT 1` por TCP, autenticar a conexão de criação por TCP e migrar ambos os bancos antes de qualquer chamada faturável. Timeout preserva logs do contêiner exclusivo. Novo modo `-DatabaseSmoke` sem IA/chave e smoke de preparação no CI.
- CI 46054203627: typecheck aprovado, 347 testes aprovados, uma falha no teste de confirmação pontual e três opt-in ignorados. O mock não contemplava a nova tentativa indexada para o modo pontual; ajustado o roteiro de respostas para reproduzir erro de referência indexada e preservar as asserções originais do fallback exato, com contagem adicional de reparos. Não foi alterada a lógica do agente para fazer passar o teste.
- Correções aguardam novo CI e execução real local. A rodada interrompida na preparação não mediu comportamento do LLM. Sem merge/deploy.

### Rodada local 1cf5414 — 27/11/2026

- ZIP 161139-1cf5414: preparação dos bancos aprovada, 10 testes (9 aprovados/1 reprovado/0 skips), 31/31 turnos, 19 checks falhos na matriz ampliada, telefone aprovado nas asserções. 37 verificações, 20 rejeições (11 claim_shape, 1 invalid_reference, 1 schema_invalid, 7 model_rejected), 11 reparos, cinco unsafe_answer. RAG reproduziu piloto/holdout anteriores, zero fontes restritas/revogadas em 20 casos; sem ajuste de limiares.
- Casos confirmados: retomada do RIS manteve ID do ERP; digitalizador e roteador solicitaram modelo antes de consultar; digitalizador respondeu duas de quatro etapas em modo completo, mas passou o gate antigo por citar ordinal -1. No RIS houve instrução adicional não documentada. A queda das rejeições estruturais não foi acompanhada de melhoria geral na rodada única.
- Correções desta revisão: CI 46054859031 falhou no smoke por concatenação de executáveis npm no Linux; escolher um único comando. Consulta de conhecimento acionável requer busca antes de esclarecer, inclusive recuperação limitada se o provedor ignorar a ferramenta solicitada. Retomada explicitamente nomeada pode corresponder a rótulo contido no assunto autorizado, sem escolher outro assunto por ranking. Testes determinísticos adicionados. CI e nova avaliação real pendentes. Sem merge/deploy.

- Complemento da revisão 1cf5414: revisão indexada com cobertura no modo completo desde a primeira chamada, preservação da seleção durante reescrita de conteúdo rejeitado, sem substituir a resposta validada por um artigo não revisado. Gate real exige cobertura verificada, preservando fixtures. Novos testes determinísticos. A nova verificação de cobertura é uma avaliação semântica independente, não prova formal da completude. Não há medição real da nova versão; CI e revisão humana pendentes.

### Rodada ecbb5e3 (2026-11-27)

- CI e auditoria aprovados; execução local completa: 10 testes, 8 aprovados, 2 reprovados, 31 turnos, 31 buscas; 23 checks da matriz falharam, incluindo novos critérios de cobertura. 41 revisões, 22 rejeições, 8 unsafe_answer; 8 claim_shape, 2 invalid_reference, 9 model_rejected, 2 incomplete_procedure, 1 invalid_question. Telefone voltou a falhar no procedimento completo. RAG reproduziu o baseline; nenhum retorno não autorizado/revogado nos 20 casos de recuperação. A retomada de RIS não apresentou a falha de ID anterior. A quantidade de checks não é diretamente comparável devido ao gate de completude novo.
- Evidência: rejeições globais de candidatos que incluem etapas documentadas, por vezes com complementos não sustentados. A causa semântica exata de cada rejeição ainda não está disponível; o novo contrato reporta categoria e mantém todos os gates. Recuperação limitada com candidato alinhado a documento integral, sem entrega automática e sem dados de acesso. Testes determinísticos atualizados e adicionados; CI e avaliação real da correção pendentes. Sem merge/deploy.

### Rodada real c824a94 — 27/11/2026

- CI/auditoria aprovados. ZIP 163443-c824a94: 31/31 turnos, 8/10 testes, 9 checks falhos (3 turnos da matriz), 6 unsafe_answer, 43 revisões, 23 rejeições (12 model_rejected, 7 claim_shape, 2 invalid_reference, 1 incomplete_procedure, 1 missing_reference); 5 recuperações alinhadas, 4 concluídas com cobertura verificada. Telefone falhou na confirmação e procedimento integral. ERP rejeitou o candidato literal; o relatório não distinguia a cobertura do modelo da validação local. Crachá retomou o ID correto, mas a seleção parcial misturou duas operações. A rejeição impediu exposição da mistura. RAG reproduziu baseline (holdout recall 0,95, MRR 0,8792); zero fontes não autorizadas/revogadas nos 20 casos de recuperação.
- Correções: contrato independente específico para candidato integral comprovadamente idêntico à fonte, sem pedir ao modelo referências redundantes; conserva verificação semântica de segurança, aplicabilidade e cobertura com alternativas. Permite apenas instrução explícita de senha padrão documentada, com triagem conservadora e revisão obrigatória; nenhum fallback direto novo. Pedidos completos têm precedência sobre foco pontual conflitante e passam pela revisão de cobertura mesmo quando a seleção proposta é parcial. Rejeição de unidades em resposta guiada/completa entra na recuperação existente; seleção parcial/múltipla pode ser reavaliada se houver orçamento. Diagnóstico separa julgamento do provedor e falhas locais. Testes adicionados, CI e avaliação real pendentes. Nenhuma mudança de modelo, corpus, limites, limiares, merge ou deploy.

- Revisão complementar: preservar sem recortes a resposta integral aprovada no contrato de identidade; teste de integração simulado cobre pedido completo com foco conflitante e senha padrão operacional documentada. Runner inclui `-ConversationOnly` para rodadas intermediárias sem repetir 120 casos ampliados de recuperação; não pode marcar `automatedChecksPassed` nem substituir a execução integral final. CI e execução real pendentes.

### Revisão estrutural da rodada 61cefaf

- ZIP 164427-61cefaf: 31/31 turnos, 9/10 testes, telefone aprovado, 21 checks da matriz reprovados. Revisão humana/IA das respostas identificou falso aceite de hipótese causal na impressora, inclusive no pedido completo. Cinco candidatos literais reprovados por missing_coverage apesar de reproduzirem a fonte. Corpus RAG ampliado não executado (ConversationOnly). CI anterior aprovado; isso não prova qualidade semântica.
- Implementação: auditoria independente em lote das unidades não literalmente iguais às suas referências verificadas; valida todas as decisões, não usa memória como evidência, falha fechada, contabiliza no orçamento compartilhado e impede fallback literal após rejeição substantiva. Testes de contrato, causalidade não sustentada, recuperação e orçamento; o teste de resposta pontual não simula mais uma ordem entre alternativas que não era sustentada pelas fontes. CI e avaliação real da mudança pendentes; sem alterações de autorização, modelo, limiares ou orçamento.

- Segunda mudança estrutural: contrato de revisão de fonte integral com dimensões independentes de escopo, segurança e operação documentada; resposta identificada como procedimento documentado, sem exigir manual exaustivo. Recuperação alterna contratos quando a identidade integral pode ser comprovada, e usa revisão literal na última chamada disponível em vez de paráfrase sem orçamento de auditoria. Resolvedor de modo comum à síntese e persistência, contexto de progresso não factual e restrição de hipóteses à fonte. Telemetria do auditor distingue uso informado de estimativa. Testes de dimensões, orçamento, preferência e preservação de rejeição substantiva. Validação real permanece pendente.

- Harness: preservados os 31 turnos e seus hashes; checks complementares separados para marcadores documentados, causa não sustentada observada, modo guiado e repetição literal de etapa concluída. Métrica de perguntas repetidas. Desafio independente com dez casos de implicação textual (5 positivos/5 negativos), relatório próprio e gate no runner, também em ConversationOnly. Remoção apenas das formas editoriais já reconhecidas deterministicamente, independentemente do rótulo do modelo; condições técnicas continuam falhando fechado. Mensagem de abstenção não atribui a falha a uma suposta informação faltante do usuário. Testes e documentação atualizados. A nova avaliação real não foi executada no ambiente remoto.

### Reestruturação arquitetural após e1c87fc

ZIP 20261128-135216-e1c87fc: 31 turnos, 16 falhas históricas, 12 suplementares, desafio independente 10/10. A recuperação relevante foi observada inclusive em respostas rejeitadas. Primeira entrega: catálogo estável de evidências, composição estruturada por ferramenta, revisão independente sem reconstruir referências, preservação do auditor de paráfrases, busca inicial escolhida pelo interpretador e reserva de chamadas. O backend continua executor e guardião de segurança; seleção e redação ficam no modelo. Fluxo HTTP técnico não aceita texto solto nem fallback de documento integral. Testes de integração da orquestração e de contratos adicionados. CI e avaliação real pendentes; não houve alteração de modelo, recuperação, autorização, orçamento ou corpus histórico.

- Progresso: migração aditiva 011, contrato de recomendação pendente/resultado relatado, vínculos exatos com unidade e evidência, validação de origem da mensagem, revisão semântica e persistência transacional com dependências. Testes unitários, de orquestração e de persistência/revogação. Fichas de acesso agora têm catálogo saneado e não são fallback lexical no fluxo planejado. Avaliação real pendente.


### Resposta planejada e progresso fundamentado — PR #84

O caminho HTTP semântico usa a consulta interpretada, catálogo de evidências autorizadas e proposta `compose_grounded_answer`; revisão independente, auditoria de paráfrases e limites permanecem obrigatórios. Roteamento e modo não são reescritos por sobreposição lexical; uma retomada explícita contraditória pode rejeitar o ID proposto para reparo semântico. Fichas de acesso não expõem credenciais no catálogo. O progresso distingue recomendação pendente de resultado relatado, persiste somente estado aprovado com dependências e passa pela revogação de acesso. A migração 011 é aditiva. Capturas de avaliação registram separadamente seleção proposta/final, passos e progresso, sem transformar ausência de dados históricos em zero. Fixtures históricas, parâmetros RAG, modelo e gates foram preservados. A homologação com LLM real permanece pendente; testes simulados não comprovam melhoria de qualidade, custo ou latência.

### Evidência real de ef65cdb e correção do contrato de revisão

Relatório conversations_only 20261128-160227: 31 turnos, 30 capturas detalhadas (falha na interpretação antes de respond em um turno), 46 checks históricos e 28 suplementares reprovados, 44 propostas, 43 rejeitadas, 42 propostas com versões registradas (39 com seleção exata), 1 resposta técnica entregue. Desafio independente de implicação 10/10. 26 falhas schema_invalid não registraram a combinação bruta retornada; 13 falhas incomplete_procedure registraram supported/none/complete em pedidos não integrais. Exemplo: DNS pontual com fonte esperada e endereço correto foi bloqueado por uma classificação de cobertura. O contrato v2 passa a ter uma única decisão semântica fechada (accepted, accepted_partial ou motivo de rejeição/incerteza). A classificação do gerador é provisória, não precisa coincidir com a revisão. Apenas o revisor determina suficiência, e o servidor continua exigindo documentos integrais vigentes citados antes de certificar procedimento completo. A auditoria de paráfrases, autorização, referências, valores técnicos, dados sensíveis, conflitos e limites permanecem. Descrições da interpretação e composição foram alinhadas para diferenciar esclarecimento solicitado pelo usuário, pergunta pontual, atendimento guiado e pedido integral, sem regras específicas de fixtures. Os erros de retomada e respostas repetidas ainda precisam de evidência após correção; não há alegação de homologação nem de eliminação de falsos bloqueios. Não alterar modelo, limiares, orçamento ou fixtures históricas.


### Consolidação da resposta planejada — após 43aa15c

Diagnóstico por turno: `docs/diagnostico-suportai-43aa15c.md` (arquivo na raiz docs/). A rodada 43aa15c recuperou 22/31 respostas, zero schema_invalid, 10 rejeições de proposta (8 claim_shape não discriminadas, 1 cobertura, 1 implicação). Nenhum progresso capturado. Não inferir a forma exata dos payloads que não foram registrados.

- Contratos: resolução detalhada por categoria/unidade; proibição de chamadas terminais misturadas; metadados auxiliares inválidos descartados antes da revisão, sem remover validação técnica ou autorização; normalização apenas de espaços externos. Catálogo continua exigindo IDs reais.
- Progresso: pergunta final explícita e ação imediatamente anterior fundamentada derivam recomendação pendente, sem índices redundantes. Resultado relatado continua literal e independentemente revisado. Confirmação só elegível quando a pergunta foi entregue no último turno do mesmo assunto. Nova resposta substitui pendência; preserva relatos e proveniência, respeita revogação. Sem migração nova.
- Interpretação: semantic_turn_v2 usa responseGoal mutuamente exclusivo (continue/direct/guided/complete/adaptive) e adapta para o estado persistido compatível. Contexto limitado de cada assunto visível ajuda a discriminar objetivo, não autoriza fatos nem escolhe por regex. Pedido pontual preserva preferência anterior; pedido integral explícito pode atualizá-la.
- Conhecimento: composição avalia aplicabilidade, lacuna material, escopo e fontes complementares; alternativas exclusivas não resolvidas requerem esclarecimento. Revisão v2 permanece independente; auditoria de implicação permanece obrigatória. Documento integral deve estar realmente disponível, inclusive linhas curtas omitidas da indexação, antes de certificação. A resposta não depende de concordância entre classificações do gerador/revisor.
- Orquestração: consultas semânticas oferecem ferramentas de leitura, esclarecimento e composição, sem seleção intermediária redundante; recuperação por motivo específico e não repete proposta idêntica rejeitada substantivamente. Limites, modelo, RAG e fixtures mantidos.
- Harness: capture planos estruturais, categoria/unidade, metadados descartados, evidência autorizada e decisão semântica, consulta, interpretação mesmo quando agente não executado, progresso observado/persistido e métrica adicional; preserve comparabilidade de métricas anteriores e null para ausência histórica. Testes novos são replays representativos, não alegação de reproduzir exatamente argumentos perdidos. Cobertura HTTP real com banco descartável e provedor simulado, confirmação negativa, proveniência e arquivamento.
- Gate: validação determinística completa e revisão do diff no HEAD são necessárias antes de solicitar nova rodada paga. Melhoria comportamental, classificação parcial e generalização ainda não comprovadas com LLM real; homologação integral do RAG, holdout, três rodadas e revisão humana pendentes. Não realizar merge/deploy.


Correção do harness: a métrica histórica `partialWarning` não reconhecia o novo aviso de limitação, comprovado no JSON 43aa15c. A métrica adicional `explicitLimitation` reconhece os avisos atuais, mantém null quando indisponível no baseline e reforça a checagem de completude. Não reescrever relatórios históricos.


## Checkpoint de estabilização do PR #84 — 29/11/2026

Estado: implementação em revisão, **não homologada**. Consulte [relatório de estabilização](docs/relatorio-estabilizacao-pr84.md) para o inventário, CI, decisões e riscos. Os contratos de completude e seleção foram restaurados em `641ad9c`; a sequência `05187a2`, `8bc7eda`, `070e6a9`, `0bbbdf2` e `f9247c4` acrescentou proteção de credenciais, histórico, memória, simplificação semântica e uma versão separada do episódio de telefone. O CI completo de `641ad9c` e `05187a2` passou; `070e6a9` apresentou uma falha de expectativa de citação (419 aprovados, 1 reprovado, 4 ignorados), corrigida em `0bbbdf2`, cuja suíte, typecheck e build passaram. O CI do HEAD final precisa ser conferido antes de qualquer merge. Não foram executadas chamadas pagas, deploy ou alterações da main. Não declarar BRA-03, fase 5 ou homologação do modelo concluídas. A comparação do telefone v2 com a referência histórica v1 é não comparável; preserve os relatórios anteriores.

 
## Checkpoint pós-avaliação real de `cef658b` — 29/11/2026

O CI de `cef658b` foi aprovado, mas a avaliação real não homologou o agente. Foram observados erros de escopo, aplicabilidade, referências, roteamento e progresso; as falhas da IA não são inferíveis apenas da recuperação RAG. A missão seguinte acrescentou diagnósticos categóricos, revisão `planned_grounding_review_v3` (aplicabilidade, escopo e decisão), IDs limitados ao catálogo, proteção da memória e regressões HTTP de segurança. O contrato de marcadores `material-markers-v2` preserva também os checks legados, sem reescrever fixtures ou relatórios. A auditoria identificou um teste novo cujo orçamento não chegava à revisão; `4ccb5d4` corrigiu o cenário sem alterar o orçamento de produção e passou a exigir a rejeição semântica específica. Consulte [relatório](docs/relatorio-estabilizacao-pr84.md) para causas, evidências, SHAs e pendências. Não declarar BRA-03, fase 5 ou homologação concluídas. CI final verde e revisão humana continuam gates; nenhuma chamada paga, alteração de modelo, threshold ou orçamento, merge, deploy ou produção foi autorizada nesta missão.


## Checkpoint pós-avaliação real de `c4b212c` — 30/11/2026

Implementação estrutural no PR #84, ainda não homologada. A rodada conversacional real de `c4b212c` apresentou seis rejeições `too_many_refs`, cinco `unsupported_literal`, uma interpretação inválida, contaminação de assunto e captura de progresso incompleta. As causas, as evidências, os commits, a auditoria e as pendências estão no relatório de estabilização. Foram alinhados schema e validação de referências, isolados campos auxiliares, separados escopo e consulta, introduzidos dados documentais renderizados pelo servidor, protegida a memória contra rejeição de escopo não resolvida, corrigida a captura e adicionado preflight de modelos após opt-in. Limites, modelo, corpus histórico, autorização e verificadores independentes foram preservados. O CI dos primeiros commits identificou dois erros de tipagem e uma asserção antiga de contexto; correções em `9f176c0`, `9fd6109` e `2b126f6`. Não marcar a estabilização técnica como concluída sem verificar o CI completo do HEAD final. A eficácia semântica, custo, perguntas discriminantes e uso real de progresso dependem de novas rodadas autorizadas; BRA-03, fase 5 e homologação permanecem pendentes. Não houve chamadas pagas, merge, deploy ou alteração da main.

## Checkpoint pós-avaliação de `b7ace04` e testes locais — 30/11/2026

Estado: correções estruturais implementadas no PR #84; **não homologado**. O ZIP conversacional `support-eval-20261130-090440-b7ace04-10a82935.zip` registrou 10 checks primários e 4 complementares reprovados, 7/10 episódios sem falhas nos checks anteriores, e desafio independente 10/10. A execução não incluiu o RAG ampliado. Testes manuais locais ainda mostraram risco de inferência de opcionalidade em configuração e abstenção repetida após rejeições de entailment. A ausência do artigo original do procedimento e das propostas rejeitadas impede concluir que essas rejeições foram falsos negativos.

Contratos: `grounding_entailment_v2` (diagnóstico fechado por unidade e reparo com referências), `planned_grounding_review_v4` (relevância individual), `semantic_turn_v3` (objetivo e relação de investigação explícitos), composição discriminada por tipo de unidade, notação de configuração integral e progresso vinculado por índices explícitos. Mantidos modelo, thresholds, limites globais, revisão independente, isolamento, publicação e autorização. Sem nova migração. Proteção de credenciais aceita somente referências canônicas de linha inteira ao suporte autorizado e mantém a quarentena do documento misto. Recuperação não pode reapresentar uma afirmação de entailment rejeitada com as mesmas evidências apenas mudando cobertura. Pergunta rejeitada não vira pergunta genérica sem revisão.

O harness adicionou um holdout de configuração de 12 casos (6 positivos, 6 negativos), matriz HTTP separada de 2 episódios/4 turnos, e contrato `support-behavior-v1` para progresso realmente persistido e opcionalidade. Preservados corpus, rótulos, critérios e contagens históricas. Veja [relatório de estabilização](docs/relatorio-estabilizacao-pr84.md) e protocolo atualizado. O CI completo de `f64e32c` passou (457 testes aprovados, 0 falhas, 4 opt-in ignorados, E2E 3/3, demais gates). CI do HEAD mais recente e avaliação semântica real permanecem gates; não declarar BRA-03, fase 5 ou homologação concluídas. Não houve chamadas pagas, merge, deploy ou alteração da main.
