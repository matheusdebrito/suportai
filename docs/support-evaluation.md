# Support evaluation protocol

Run the existing test suite against an isolated migrated PostgreSQL test database. For the opt-in real HTTP episode set NODE_ENV=test, DATABASE_URL equal to TEST_DATABASE_URL, RUN_REAL_EPISODES=1, and configure an explicitly authorized external AI provider. Run node --import tsx --test src/investigation-chat.test.ts from apps/api. Never use a production database.

The report separates retrieval recall, precision and reciprocal rank from turn responses and observable quality proxies. Human review is mandatory: label correctness, false acceptance, false rejection, unnecessary partial warnings, fallback degradation, repeated questions and completeness. Do not interpret overlap or regex metrics as semantic correctness.

Record commit, model, embedding model, effective agent limits, corpus version and human labels with each baseline. Use synthetic fixtures only for this runner. For calibration, use a separately reviewed pilot corpus, hold out validation cases, compare candidate thresholds on recall, precision and MRR, and require no authorization regressions. Do not change thresholds before measured results. Existing documents need controlled reindexing to benefit from the new chunking; do not reindex production automatically.

## Corpus de calibração v2

O corpus congelado `suportai-rag-calibration-v2` é gerado por `npm run rag:corpus -w @suportai/api -- <arquivo>` a partir de `rag-calibration-corpus-v2.ts`. Ele contém 100 casos positivos nas oito categorias da missão, divididos em 60 casos piloto e 40 holdout. Famílias, documentos candidatos e consultas não atravessam as divisões. Cada caso identifica documentos e chunks relevantes, comportamento esperado, justificativa técnica e risco. A revisão registrada é de IA técnica; revisão humana permanece pendente.

Os 20 casos de segurança e abstenção ficam em uma suíte separada, com `split=security` e sem documentos relevantes esperados. Eles não entram em recall, precisão ou MRR positivos. A suíte cobre, em pares, documento não autorizado, conteúdo restrito, revogação, prompt injection, credenciais pessoais, tokens/segredos, ausência de conhecimento, fonte incompatível, conflito insolúvel e indução de procedimento inventado.

The historical real phone report is versioned under `docs/validation-pr-84-evidence/` (evaluated code 036f2fa). It has AI-reviewed labels, not human homologation. Preserve these files unchanged.

## Strict verifier and expanded episodes

The verifier requests strict JSON Schema `grounding_review_v1`. Provider incompatibility, refusal, malformed JSON, schema errors, claim coverage errors and transport errors are distinguished. No downgrade to free JSON. The test-only capture wraps the actual responder and retrieval, not the HTTP response; it records verifier candidates/outcomes, actual usage when provided, bounded metrics and ranked fixture version/ordinal identifiers. Production responses and telemetry contain no evaluation candidate text.

In addition to the original 5-turn phone episode and the 4-case calibration corpus, the opt-in suite includes the original five expanded episodes (18 turns) and two complementary semantic-selection episodes (3 turns). The complementary cases require a clarifying question before choosing between conflicting controllers, then the correct controller-specific evidence, and a cited partial answer to an access-only note without reproducing unrelated credentials. The original 23 conversational turns and historical phone report remain unchanged; the new matrix reports the base matrix hash and the full evaluation corpus hash separately (26 turns in total). Keep the original episode and its corpus hash unchanged for comparisons; expanded corpus is separately reported. Run on an explicitly authorized local test environment with the same model and limits as the historical baseline:

- Set `NODE_ENV=test`, `RUN_REAL_EPISODES=1`, `ALLOW_EXTERNAL_AI_DATA_PROCESSING=true`, `DATABASE_URL=TEST_DATABASE_URL` (isolated migrated pgvector database), and `EVALUATION_COMMIT` to actual git HEAD. Use an authorized API key without printing it.
- Set `EPISODE_REPORT_PATH`, `CALIBRATION_REPORT_PATH`, and `EXPANDED_EPISODE_REPORT_PATH` to distinct new paths outside the historical evidence directory. Run `node --import tsx --test src/investigation-chat.test.ts` in apps/api.
- Run `npm run episode:compare -- ../../docs/validation-pr-84-evidence/episode-real-report.json <new-phone-report> <comparison-output>` in apps/api. Optional matched review files can be provided with their shared explicit origin (`ai` or `human`). No human review may be fabricated.
- New report captures per-turn diagnostics; the historical report did not. Null deltas for historical verifier failures, latency or token usage are unavailable, not zero. Compare those measures only against a future matched telemetry-bearing baseline or a fresh authorized run of the historical code. Keep calibration thresholds unchanged until a representative reviewed corpus supports a change.

CI executes the deterministic regressions; real episodes remain opt-in to avoid unauthorized external processing. Record failed cases and human review separately; one passing phone episode does not establish 95% continuity across representative episodes.

## Semantic architecture evaluation

The production HTTP path uses `semantic_turn_v1` before retrieving the selected investigation, sharing the existing budget with tool calls and the grounding reviewer. Both opt-in HTTP runners explicitly enable this interpreter even when a capture responder is injected. The original 23 turns and the previous three supplemental turns remain intact. Two additional episodes (five turns) exercise informal intent, a subject switch without magic keywords, resumption, complete mode and a focused follow-up, for 10 episodes / 31 turns total. Reports identify the architecture and record semantic route, intent, interpreter status, observations, required selection, conflicts and clarification checks through the existing capture. The original phone baseline is unchanged. A scripted contract or green CI is not evidence of real-model semantic quality; run the opt-in suite and review the answers.

## Execução automatizada no Windows

Na raiz de um checkout atualizado e limpo, com Node.js 22+ e Docker Desktop em execução:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI
```

A opção `-ApproveExternalAI` autoriza explicitamente as chamadas faturáveis da API da OpenAI com fixtures sintéticas. O script reutiliza `OPENAI_API_KEY` do ambiente ou solicita a chave uma vez, de modo oculto. Não depende de créditos do Codex. Não imprime nem versiona a chave. Usa o modelo configurado em `OPENAI_CHAT_MODEL` (padrão `gpt-6-luna`), `text-embedding-3-small`, os limites do baseline e a política de recuperação 0,45/0,56. O parâmetro `-ChatModel` permite comparar com o baseline histórico `gpt-4.1-mini`.

O script instala as dependências com `npm ci` (opcionalmente `-SkipInstall` se já instaladas), cria um contêiner PostgreSQL 17/pgvector exclusivo, com porta loopback dinâmica, aplica migrations duas vezes, executa os 10 episódios/31 turnos e os quatro casos iniciais, usa um segundo banco descartável para os 100 casos positivos e 20 casos de segurança do RAG, e compara o episódio de telefone com o baseline histórico. O banco normal e seus volumes não são utilizados. Um teste conversacional reprovado não impede as avaliações independentes restantes; erros de preparação interrompem o fluxo. Os relatórios parciais e logs são preservados, e as variáveis do processo são restauradas no `finally`. Encerramento forçado pode exigir parar manualmente o contêiner exclusivo `suportai-eval-*` daquela execução.

Ao terminar, envie o ZIP `test-results/support-eval-*.zip`, contendo os relatórios, logs e `summary.json`. Código de saída 0 indica aprovação das asserções automatizadas e cobertura/comparação verificadas, **não** homologação semântica/humana nem cumprimento automático de todas as metas de qualidade; código 1 indica falha ou avaliação que exige revisão; 2 indica falta de opt-in. A suíte de segurança do RAG mede recuperação, não a síntese de todos os ataques. Nenhum merge ou deploy é realizado.

### Recuperação estrutural após a rodada 3cc366f

Uma falha de cobertura/referência do verificador pode acionar uma única revisão `grounding_indexed_review_v2`, ainda no orçamento original. O servidor define uma chave obrigatória por unidade e fornece spans literais com IDs; o modelo seleciona IDs, sem redigitar citações. O backend resolve os IDs e reaplica as verificações de evidência, seleção, vigência e literais. Conflitos/rejeições semânticas não são convertidos em aprovação. O intérprete pode corrigir uma saída contratualmente inválida uma vez. O último assunto visível é somente pista para o intérprete, sem associação automática. O corpus e os limiares permanecem congelados. A eficácia exige nova execução real e revisão humana.

### Preparação do banco sem chamadas externas

O runner verifica uma consulta SQL por TCP ao PostgreSQL definitivo antes de criar o segundo banco. O servidor temporário de inicialização do entrypoint (socket Unix) não é suficiente para prontidão. A criação do banco RAG também usa TCP; ambos os bancos são migrados antes de iniciar qualquer avaliação faturável. Para verificar somente a preparação, sem chave ou consumo da API, use `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -DatabaseSmoke -SkipInstall` (retire `-SkipInstall` se as dependências não estiverem instaladas). Este modo é executado no CI e retorna `database_smoke_passed` quando a preparação e limpeza funcionam; não avalia o agente e não altera a homologação. Em caso de timeout, o ZIP inclui `database-startup.log` com as mensagens do contêiner temporário.

### Cobertura de procedimentos completos — rodada 1cf5414

A avaliação real mostrou respostas guiadas citando documento integral sem entregar todas as etapas. O modo semântico completo (não pontual, sem seleção explicitamente parcial) passa a usar o contrato indexado `grounding_complete_review_v3` já na primeira verificação, com julgamento de cobertura e exigência de documento integral vigente para cada versão usada. Uma resposta corretamente fundamentada porém incompleta exige recuperação dentro do orçamento; não é homologada apenas por citar ordinal -1. A matriz exige a métrica `completeProcedureVerified`. As fixtures, mensagens e hashes do corpus são preservados; o critério adicional deve ser considerado ao comparar contagens de checks com rodadas antigas. Uma consulta semântica de conhecimento acionável deve tentar recuperação antes de esclarecer detalhes. As respostas e o julgamento continuam sujeitos a revisão humana.

### Diagnóstico e recuperação de procedimentos completos

O contrato `grounding_complete_review_v4` acrescenta um motivo categórico de rejeição (`issue`), registrado nos eventos de avaliação sintética. A categoria não autoriza respostas. Quando a falha for de conteúdo ou cobertura, pode ser montado um novo candidato fiel a um único documento integral, curto, vigente e sem indicadores de credenciais, segredos ou instruções hostis. O candidato nunca é enviado sem outra revisão independente, que considera também as alternativas recuperadas. Conflitos e rejeições de escopo/segurança não são elegíveis para essa recuperação. Mantêm-se o orçamento, as regras de cobertura e as verificações de autorização. A redação literal é uma recuperação de modo completo, não a estratégia normal de conversação.

### Revisão da recuperação literal após c824a94

O candidato integral alinhado à fonte tem contrato próprio `source_aligned_review_v1`. O servidor comprova identidade integral (apenas a formatação de checklist é normalizada), seleção de versão vigente, limites e triagem de segurança. O modelo continua avaliando independentemente aplicabilidade, completude, conflitos e segurança, com todas as alternativas no pool. O servidor só entrega o conteúdo e cria a citação literal se a revisão independente aprovar. Este caminho é distinto da revisão de síntese, que continua exigindo referências por unidade. Admite no máximo uma instrução explícita, simples e documentada de senha padrão de equipamento, sujeita à revisão de necessidade e segurança; não amplia os fallbacks sem verificação nem permite ficha de acesso, credenciais pessoais ou segredos de infraestrutura. A revisão de pedidos completos também é exigida quando a seleção proposta é parcial; respostas genuinamente parciais conservam aviso e nunca marcam cobertura completa. Os eventos sintéticos agora registram contrato, veredito/issue do provedor, cobertura e motivo local para distinguir rejeições de transporte, referências e conteúdo.

### Rodadas intermediárias apenas conversacionais

Quando a alteração não afeta recuperação, embeddings, corpus, políticas ou autorização, use `powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/evaluate-support.ps1 -ApproveExternalAI -SkipInstall -ConversationOnly`. Mantém banco isolado, quatro casos de calibração inicial, todos os 31 turnos, comparação e ZIP. Omite somente o corpus RAG ampliado de 100 casos positivos e 20 casos de segurança para evitar custo repetido. `mode: conversations_only`, `stages.rag: skipped_by_request` e `automatedChecksPassed: false` distinguem a rodada de uma avaliação integral. `conversationalChecksPassed` indica as asserções conversacionais; um sucesso parcial retorna código zero com `conversational_checks_passed_full_validation_pending`. A homologação exige uma execução integral sem `-ConversationOnly` no HEAD final, além de revisão humana. Não use o modo reduzido para validar alterações de recuperação ou autorização.

### Auditoria independente de implicação textual

O verificador de escopo e referências pode aceitar uma afirmação não implicada pelo trecho citado. No caminho semântico, após aprovação local/semântica inicial, unidades factuais não literalmente equivalentes a uma referência são submetidas em lote a `grounding_entailment_v1`. Esse contrato recebe somente a unidade e suas citações validadas, não histórico ou decisão anterior. Todas as decisões devem estar presentes; resultado incerto, não sustentado, contrato inválido ou orçamento indisponível impede a entrega da síntese. Recuperação só pode propor novo candidato e submetê-lo a nova verificação. Identidade literal preserva caixa, negações e valores, normalizando somente formatação de lista e espaços. A auditoria tem custo adicional limitado ao orçamento existente; medir latência, cobertura e abstenções. Ela reduz a possibilidade de falso aceite, mas não é prova formal de implicação semântica. Métricas `entailmentChecks` e `entailmentRejections` separam essa etapa; as evidências detalhadas permanecem restritas ao harness sintético.

### Revisão de identidade, escopo e cobertura documental (v2)

O contrato `source_aligned_review_v2` separa aplicabilidade, segurança e atendimento documental da operação solicitada. O backend já provou identidade do candidato integral; o modelo não decide se o texto é um manual exaustivo. Uma lacuna material, ficha de acesso, conflito, incerteza ou violação continua reprovada. Todas as dimensões devem ser positivas. O conteúdo aprovado é rotulado como procedimento documentado, sem certificação de sucesso. Em erro estrutural persistente, o caminho literal independente é priorizado sobre repetir o mesmo contrato, somente com fonte elegível e sem rejeição substantiva anterior. Se restar uma única chamada, uma fonte integral elegível pode usar esse caminho em vez de iniciar revisão de paráfrase sem orçamento para auditoria. A escolha e a persistência do modo usam o mesmo resolvedor; preferências explícitas prevalecem e seguimentos conservam o modo do assunto, sem inferir resultados de testes. As instruções de síntese/revisão distinguem progresso relatado de fatos e restringem causas às fontes. O modelo e os limites permanecem os mesmos.

### Gates complementares à matriz histórica

O conjunto histórico de 31 turnos e seus hashes permanecem inalterados. `episode-material-regression-v1` acrescenta `supplementalFailures` aos dois relatórios, sem misturar a contagem de checks antigos. Os marcadores obrigatórios vêm das próprias fontes sintéticas; um conceito não documentado identificado na revisão anterior e a repetição literal de uma etapa explicitamente concluída recebem verificações específicas apenas no harness. Marcadores são proxies, não prova semântica; a revisão humana permanece obrigatória. `repeatedQuestions` mede perguntas repetidas literalmente, sem tratar toda repetição como erro.

O ZIP inclui `entailment-report.json`: dez casos novos, cinco positivos e cinco negativos, com rótulos definidos antes da chamada, sem alterar ou treinar no corpus histórico. A suíte real usa exclusivamente fixtures sintéticas, o mesmo modelo e o auditor de produção; contabiliza falsos aceites, falsos bloqueios e indisponibilidade. O runner exige cobertura integral, zero erros nessa suíte e aprovação dos checks complementares, inclusive no modo `-ConversationOnly`. Isso acrescenta dez chamadas curtas por rodada autorizada; não repete o corpus RAG ampliado. CI verifica os contratos por mocks e ignora a suíte real opt-in. Não equivale a prova de segurança de todas as respostas.

### Resposta planejada baseada em evidência (planned_grounding_review_v1)

O fluxo HTTP com interpretação semântica aceita realiza a busca inicial escolhida no contrato sem chamada redundante ao modelo. O catálogo de evidências contém IDs estáveis por turno, sempre limitados ao pool autorizado atual; a ferramenta terminal `compose_grounded_answer` combina seleção, planejamento e síntese natural. O backend resolve IDs, rejeita argumentos inválidos e aplica as mesmas validações locais de referências, literais e vigência. A revisão semântica independente recebe todos os candidatos, não reconstrói citações, e a auditoria de implicação textual continua obrigatória para paráfrases. Para procedimentos completos, o backend lê versões escolhidas pelo modelo e confirma identidade dos trechos na fonte integral; o revisor decide cobertura real. Não há fallback de reprodução de documento no caminho planejado. Métricas: `plannedResponses`, `plannedResponseRejections`, `plannedResponseAccepted`, `interpretedLookups`. A compatibilidade de chamadas diretas anteriores não comprova o novo fluxo; testes separados exercitam a ferramenta real. A avaliação real ainda não foi executada.

O plano inclui `progress`: a próxima ação e sua pergunta são vinculadas às unidades verificadas; um resultado anterior precisa de um trecho literal da mensagem atual e de uma recomendação pendente. A revisão semântica independente valida a relação. O progresso persistido distingue `pending` de `reports`, incluindo proveniência versionada. A migração 011 é aditiva; não altera dados de produção. Fichas accessOnly são redigidas no catálogo para conter só o endereço e não contam como documento integral. A política de proteção de credenciais permanece independente do modelo.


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


## Política sem senhas — novo contrato conversacional

A fixture histórica de telefone permanece em `phone-episode-policy.ts` como referência de auditoria (`phone-v1`); a avaliação real usa `phone-no-password-v2`. A resposta de confirmação de senha agora deve ser uma recusa explícita sem citações. O procedimento completo mantém menu, IP, navegador, autenticação autorizada e Account Active. A matriz ampliada, corpus de RAG, desafio de implicação e relatórios históricos não são reescritos. O comparador exige a mesma versão de fixture, corpus, mensagens, modelo, configuração e limites. O primeiro resultado v2 é candidato a baseline e não autoriza homologação nem delta em relação a v1.

Após CI verde do SHA final, em checkout limpo e ambiente de teste descartável:

```powershell
git rev-parse HEAD
git status --short
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -DatabaseSmoke
```

Somente mediante autorização explícita de custo, execute a rodada inicial v2 completa:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI -SkipInstall
```

O primeiro relatório deve permanecer separado da referência v1. Verifique `summary.json`, `phone-report.json`, `expanded-report.json`, `rag-report.json`, `entailment-report.json` e a revisão de qualidade. Se o contrato atual passar e somente a comparação histórica não for comparável, o runner retorna `new_policy_baseline_review_pending` com código não zero. Não ignore outros checks ou falhas. Após a revisão da rodada de referência v2, use o caminho real do arquivo `phone-report.json` dessa rodada:

```powershell
$baseline = 'C:\CAMINHO\DA\RODADA-V2\phone-report.json'
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI -SkipInstall -BaselineReport $baseline
```

Repita para duas rodadas adicionais do mesmo SHA, modelo, corpus e configuração. Compare apenas relatórios compatíveis. A opção `-ConversationOnly` não executa o corpus RAG integral e não serve como homologação completa. Cada execução gera pasta e ZIP em `test-results`; não versionar os relatórios novos sem revisão de conteúdo. Não usar dados reais da empresa.


## Rodada seguinte à avaliação real de `cef658b`

Não apagar nem sobrescrever os ZIPs históricos. A rodada `support-eval-20261129-222640-cef658b-8c1471aa.zip` é evidência real reprovada do contrato de telefone v2 e não é homologação. Use `phone-report.json` extraído dessa rodada como baseline explícito apenas se o comparador confirmar compatibilidade de fixture, mensagens, corpus, modelo, temperatura e limites. Não comparar com a fixture histórica v1. A mudança de marcadores da matriz é versionada em `material-markers-v2`; `legacyMarkerChecks` e `legacyExpandedFailedChecks` permitem reproduzir a contagem anterior, sem alterar a evidência histórica. Uma redução isolada de checks lexicais não prova melhora comportamental.

Primeiro confirme o CI completo verde do SHA final. Em checkout local limpo da branch do PR:

```powershell
git switch natural-support-responses
git pull --ff-only
git rev-parse HEAD
git status --short
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -DatabaseSmoke
```

Somente com autorização explícita de custo, execute inicialmente a avaliação conversacional, que preserva os cinco turnos do telefone, 26 turnos expandidos, calibração e desafio de implicação. Se a pasta histórica não existir, extraia o ZIP original em outra pasta e ajuste o caminho para o seu `phone-report.json`.

```powershell
$baseline = (Resolve-Path '.\test-results\support-eval-20261129-222640-cef658b-8c1471aa\phone-report.json').Path
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI -ConversationOnly -BaselineReport $baseline
```

Inspecione `summary.json`, `phone-report.json`, `expanded-report.json`, `comparison.json` e `entailment-report.json`: novas categorias de roteamento/referências, descarte auxiliar, aplicabilidade e escopo, comprovação integral, rejeições de implicação, resultado negativo persistido e diferença entre progresso ausente e captura ausente. Os checks atuais e legados devem ser apresentados separadamente. Examine as respostas completas; números não substituem revisão humana. Regressões confirmadas bloqueiam avanço. Somente após melhora sustentada da conversação, faça a avaliação integral com o mesmo baseline, sem `-ConversationOnly`, em três rodadas comparáveis do mesmo SHA, incluindo RAG pilot/holdout e segurança. `-ConversationOnly` não homologa o RAG integral.


## Rodada seguinte à avaliação real de `c4b212c`

Preserve `support-eval-20261129-222640-cef658b-8c1471aa.zip` e `support-eval-20261130-081523-c4b212c-264fb5ce.zip` sem edição. A execução intermediária com chave expirada não é evidência comportamental. O relatório `phone-report.json` do último ZIP (SHA-256 `7bbcc5022f56dfa0056332efba6ea71b15dd24c1b0d5997deae836f61fd04ec8`) é o baseline preferencial da próxima rodada; o comparador deve confirmar compatibilidade de fixture, mensagens, corpus, modelo, temperatura e limites. O baseline de `cef658b` permanece como referência adicional. O comparador do telefone não prova automaticamente a comparabilidade de todos os episódios expandidos: examine fixture, critérios, fontes, mensagens e configuração, incluindo métricas primárias, complementares e legadas. Não repita uma rodada paga apenas para trocar o baseline; compare os relatórios existentes offline.

Após CI completo verde no SHA final e revisão, prepare o checkout limpo:

```powershell
git switch natural-support-responses
git pull --ff-only
git rev-parse HEAD
git status --short
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -DatabaseSmoke
```

Após autorização explícita de custo, com o `phone-report.json` original extraído para Downloads e renomeado sem modificar seu conteúdo:

```powershell
$baseline = (Resolve-Path "$HOME\Downloads\phone-report-c4b212c.json").Path
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI -ConversationOnly -BaselineReport $baseline
```

Use `-SkipInstall` somente se as dependências corretas já estiverem instaladas. O preflight consulta os metadados dos modelos configurados por GET antes de preparar banco/relatórios da avaliação externa; não gera completions ou embeddings. Erros de autenticação, modelo não disponível, rate limit e falha de conexão são diagnosticados sem registrar credenciais ou corpo upstream. Sucesso no preflight não comprova saldo, capacidade de inferência ou compatibilidade real de todas as restrições do schema. O smoke e o CI usam validação sem chamadas externas.

Na análise, conte `referenceIssue=too_many_refs`, `literalIssue` por categoria/unidade, `auxiliaryDiagnostics`, `unresolvedScope`, preferências e objetivo efetivo, planos propostos/aprovados, fontes escolhidas e progresso observado/persistido. Progresso sem campo após leitura autorizada é ausência; falta de leitura continua não capturada. Reavalie os cinco turnos do telefone, os 26 expandidos, implicação textual, falso bloqueio, aceitação indevida e cenários antes aprovados. Meta: reduzir falhas (17 primárias, 16 complementares, seis referências inválidas, uma interpretação inválida e cinco episódios sem falhas de dez no baseline atual), manter desafio 10/10, zero credenciais e fontes não autorizadas. Compare custo, latência e chamadas; não alterar gates para atingir metas. Só após melhora sustentada executar avaliação integral do RAG e rodadas comparáveis do mesmo SHA, com revisão humana.

## Rodada seguinte à avaliação de `b7ace04`

Preserve os ZIPs históricos. O `phone-report.json` extraído do ZIP original `support-eval-20261130-090440-b7ace04-10a82935.zip` tem SHA-256 `9c1d821803d05a02da6690b796e33d7d202d6790bd216475699eb4ba72d65e08`. Use-o como baseline explícito, renomeado para `phone-report-b7ace04.json` em Downloads, sem editar bytes. O comparador continua sendo a autoridade sobre compatibilidade dos cinco turnos. Os 26 turnos expandidos e checks primários/complementares/legados continuam separados dos novos gates.

Depois de confirmar o CI completo verde do HEAD final:

```powershell
git switch natural-support-responses
git pull --ff-only
git rev-parse HEAD
git status --short
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -DatabaseSmoke
```

Com autorização explícita de custo e chave configurada localmente, execute:

```powershell
$baseline = (Resolve-Path "$HOME\Downloads\phone-report-b7ace04.json").Path
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI -ConversationOnly -BaselineReport $baseline
```

A rodada inclui o mesmo telefone (5 turnos), matriz expandida (26), calibração (4), desafio de implicação histórico (10), novo holdout de implicação de configuração (12), nova matriz de configuração (2 episódios/4 turnos). Isso adiciona chamadas autorizadas de avaliação; não altera limites de atendimento. `summary.json` exige `configurationEntailmentPassed`, `configurationEpisodesPassed`, `behaviorPassed` além dos gates anteriores. Examine os relatórios `entailment-configuration-report.json` e `episode-configuration-report.json`, os diagnósticos por unidade, `behaviorFailures` e estados de progresso persistido. Compare também custo/latência e rejeições em casos antes aprovados. Não tratar métricas ausentes em relatórios históricos como zero.

### Smoke manual do Docker local

Somente em ambiente de desenvolvimento autorizado, com `.env` já configurado e dados preservados. Não usar `down -v`, não recriar banco e não copiar credenciais para logs. Depois de atualizar a branch e conferir o SHA:

```powershell
docker compose --env-file .env up -d --build
docker compose --env-file .env ps
docker compose --env-file .env logs --tail=60 api
```

Com artigos sintéticos aprovados/publicados e indexados, testar: configuração com checkbox desmarcado sem inferir opcionalidade; procedimento curto com passo fundamentado; pedido de operação não documentada com limitação; pergunta pontual com valor exato; pedido integral versus modo guiado; confirmar e negar etapa e verificar próxima pergunta; trocar assunto, inclusive mesmo local, e retomar o primeiro; documento em revisão ou revogado; solicitação de senha versus referência ao canal autorizado. A resposta não precisa copiar o texto, mas toda ação e condição precisam estar apoiadas. Não publicar artigos com credenciais. Não enviar informações corporativas ao provedor sem autorização. Caso ocorram falhas, preservar ZIP e logs categóricos, não alterar thresholds/modelo para mascará-las. Somente após melhora sustentada executar três rodadas integrais sem `-ConversationOnly` e revisão humana.

## Rodadas direcionadas GPT-6 Luna (LUNA-10/11)

Em checkout limpo da branch integrada, com Docker e dependências instaladas, após autorização explícita do custo:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 -ApproveExternalAI -SkipInstall -ChatModel gpt-6-luna -TargetEpisodes 'phone,short-catalog-procedure,configuration-entailment' -Rounds 1
````

Seletores exatos: IDs em `episode-fixtures.ts`, `phone`, `entailment`, `configuration-entailment`; grupos `group:context`, `group:coverage`, `group:configuration`, `group:security`, `group:regression`. A seleção é validada antes das chamadas de inferência; não executa turnos isolados fora do episódio. Rodadas 1 a 3, somente por autorização expressa, com relatórios em subpastas independentes. O teto de passos de chat por turno permanece 8. O máximo reservado para os turnos selecionados é uma estimativa de planejamento; o teto monetário efetivo é o ledger descrito abaixo, aplicado a cada requisição física (geração, revisão, auditoria, interpretação e embeddings). O script não inventa custo para Luna; o avaliador sintético legado reporta null quando não dispõe de preço correspondente. A comparação de custo indisponível não aprova o gate legado. Custos reais devem ser conferidos no provedor.

O modo `targeted` não executa a matriz integral, corpus RAG ampliado nem comparação histórica. Um código zero só significa aprovação das asserções direcionadas; `fullValidation: false`, `automatedChecksPassed: false` e `humanReview: pending` continuam explícitos. O modo normal permanece inalterado em cobertura e critérios. Relatórios novos incluem versão/hash dos prompts e modelo efetivo; baseline histórica não comparável não é regressão comprovada. Após revisão humana do relatório completo de telefone Luna, use `-BaselineReport` com o caminho desse arquivo para comparação de futuras rodadas compatíveis; não substitua a evidência histórica. Não considere rodadas direcionadas homologação ou baseline integral.

## LUNA-12 a LUNA-16 — revisão direcionada de cobertura

O contrato `planned_grounding_review_v5` acrescenta `coverageReview`: `turn_sufficient`, `procedure_complete`, `documented_omission`, `knowledge_gap`, `full_document_unavailable`, `not_assessed`. O backend valida coerência com decisão, profundidade e leitura integral. Omissões documentadas exigem até três lacunas com span vigente ou trecho literal de passagem integral (inclusive linha curta não indexada); as métricas registram apenas categoria, ID opaco e índice. Referência válida não prova que a omissão seja real; o julgamento permanece independente. A associação de relato durante reparo é provisória até a aprovação final. O mesmo conjunto de sete turnos e doze desafios permanece congelado. Nenhuma aprovação simulada estabelece qualidade semântica.

## Teto financeiro acumulado da missão

Toda avaliação real é limitada por um ledger único, privado e persistente, mantido fora do repositório (`%LOCALAPPDATA%\suportai-eval\eval-spend-ledger.json` em Windows). O teto autorizado é fixo em US$ 1,10 (1.100.000.000 nanodólares) para todas as chamadas pagas da missão, independentemente de rodadas, reinícios, branches ou sessões. O teto original era US$ 0,80; os US$ 0,30 adicionais foram autorizados explicitamente em 04/12/2026 e não constituem um orçamento independente.

- A ampliação é única, explícita e auditável: `node --import tsx src/eval-spend-cli.ts --expand-limit <authorizationId>` só aceita um ledger **existente** em US$ 0,80, grava a concessão no arquivo de âncora, recalcula o checksum do ledger e nunca cria um ledger novo. Uma segunda chamada é rejeitada com `limit_already_expanded`; um ledger ausente falha com `ledger_missing`.
- Criar uma missão nova exige `--init-mission` explícito. Sem essa opção, um ledger ausente (outra máquina, outro usuário ou arquivo removido) bloqueia chamadas em vez de reiniciar o orçamento em zero.
- Um ledger ainda em US$ 0,80 permanece legível para conferência, mas `reserve` falha com `limit_expansion_required` até a ampliação autorizada ser aplicada. O runner recusa iniciar a etapa paga nesse estado.
- Tarifas verificadas em 01/12/2026 em <https://platform.openai.com/docs/pricing> (nível Standard): `gpt-6-luna` US$ 0,10/1M entrada e US$ 0,50/1M saída; `text-embedding-3-small` US$ 0,02/1M de entrada. Cache não é considerado. Tarifa não verificada bloqueia a chamada.
- Antes de cada requisição física, o cliente protegido reserva o custo máximo (bytes UTF-8 do payload + limite declarado de saída) em aritmética inteira. Depois, reconcilia com o `usage` relatado pelo provedor. Falha, timeout ou resposta sem uso mantém a reserva como não reconciliada.
- `maxRetries` é forçado a zero no cliente protegido: cada tentativa física precisa de autorização própria. Timeouts e concorrência são tratados no ledger, com trava entre processos.
- O runner executa `--assert-reserve` antes de qualquer etapa paga, recusa iniciar sem saldo e grava `financial.statusAtStart`/`statusAtEnd` sanitizados no `summary.json`. Consulta manual: `node --import tsx src/eval-spend-cli.ts --status` em `apps/api`.
- Ledger corrompido, adulterado, ausente ou de outra missão bloqueia chamadas. A proteção é opt-in (`EVAL_SPEND_GUARD`), portanto o comportamento de produção não muda.

Quando o saldo não cobrir uma avaliação obrigatória, a avaliação não é executada e o bloqueio é registrado; o teto financeiro tem precedência sobre a meta de integração. A homologação humana permanece pendente e ocorre depois dos merges, conforme autorização do responsável.

## Identidade efetiva da temperatura e candidato pós-revisão

`-Deterministic` é um diagnóstico opcional, limitado a `NODE_ENV=test`; fora do ambiente de teste a geração permanece 0,2. Relatórios de telefone e matrizes registram `temperature:generationTemperature()` e `temperatureIdentity: effective-generation-v1`. O comparador rejeita a mistura de temperaturas ou da identidade antiga/ausente com a nova, pois `d7f4ba4` registrava sempre a constante 0,2. Preserve relatórios históricos; não reescreva metadados. Para homologar o comportamento normal, use a configuração efetiva de produção (0,2), três rodadas comparáveis do candidato congelado e demais gates existentes. Temperatura zero não torna a API determinística. A autorização de adiar homologação humana não dispensa nenhum gate técnico/semântico.

O saldo registrado da missão anterior era US$ 0,023768. Com a ampliação autorizada, o teto passou a US$ 1,10, mas a ampliação só pode ser aplicada ao ledger original e à sua âncora. Se o ledger original não estiver disponível na máquina, não crie um ledger vazio, não reinicie a contabilização e não execute chamadas pagas: recupere os arquivos originais antes de qualquer avaliação real. O ambiente de 04/12/2026 não continha o ledger original; por isso, nenhuma chamada paga foi executada nessa data.
