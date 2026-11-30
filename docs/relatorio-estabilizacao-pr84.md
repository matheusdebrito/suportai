# Relatório de estabilização — PR #84

Data: 29/11/2026 (America/Sao_Paulo). Branch: `natural-support-responses`. Base de diagnóstico: `16c86b0`. Estado: entrega parcial, CI final e homologação pendentes.

## Alterações e evidência

| Commit | Causa / alteração | Evidência |
| --- | --- | --- |
| `641ad9c` | Remove atalhos de completude lexical e por tamanho, exige evidência integral e revisão; restringe fallback com concorrentes | [CI 409 aprovado](https://github.com/matheusdebrito/suportai/actions/runs/46330907421) |
| `05187a2` | Política sem senhas explícitas na escrita editorial e ingestão | [CI 410 aprovado](https://github.com/matheusdebrito/suportai/actions/runs/46333190419) |
| `8bc7eda` | Projeção de fichas de acesso e bloqueio de procedimentos mistos com credenciais detectadas; leitura, chunks vizinhos e fallback | CI 411 reprovado; não tratar isoladamente como entrega aprovada |
| `070e6a9` | Proteção de geração, plano, citações e verificação de respostas; política de não confirmação de senha | [CI 412](https://github.com/matheusdebrito/suportai/actions/runs/46333453648): 424 testes, 419 aprovados, 1 falha, 4 ignorados. Auditoria de dependências aprovada |
| `0bbbdf2` | Corrige expectativa de citação (prefixo de numeração separado pelo segmentador), preserva checagem literal; protege histórico, replay, memória e fontes persistidas; simplifica interpretação e testa retenção de resultados | [CI 413](https://github.com/matheusdebrito/suportai/actions/runs/46333791908): typecheck, npm test, avaliação local RAG e build aprovados; etapas finais ainda em execução na consulta |
| `f9247c4` | Separa o episódio telefônico v2 sem senha, preserva v1, adiciona parâmetro explícito de baseline e impede deltas incompatíveis | [CI 414](https://github.com/matheusdebrito/suportai/actions/runs/46333944658) em execução na consulta; auditoria de dependências aprovada |
| Commit deste relatório | Nova revisão de defesa em profundidade: remove comentário junto a resposta bloqueada, usa projeção no replay, verifica proveniência de estado de investigação, testa preservação de IP seguro; documentação de operação | Aguardar workflow do SHA exato deste commit; não confundir com CI de ancestrais |

## Revisão posterior

- P0 de completude: atalhos por tamanho, presença de palavras ou similaridade foram retirados; não houve alteração de modelo nem limiar para forçar aprovação. Testes determinísticos não provam completude semântica real.
- P1: documentos com senhas detectadas na mistura de instruções ficam indisponíveis até correção editorial. Fichas legadas puras podem fornecer apenas IP, desde que não coincida com valor privado. As citações e histórico são protegidos por conteúdo e proveniência autorizada. A detecção textual é defesa em profundidade, não um detector universal de segredos desconhecidos ou ofuscados. Nenhuma limpeza destrutiva do banco real foi executada. Acesso de editores a materiais legados e revisão manual do acervo precisam de validação operacional antes de uso.
- P1: expectativa de divulgar senha do cenário histórico incompatível com o requisito atual. Nova fixture sintética, versão de contrato e comparação explicitamente não comparável com v1. Não há melhoria artificial nas métricas históricas.
- P2: menção incidental de sistema distinto não invalida por si só uma escolha semântica de assunto autorizado. Mantida verificação de ID e retomada explícita; seleção de documentos ocorre depois da busca. Um teste determinístico verifica o contrato local; generalização precisa de modelo real.
- P2: quatro resultados recentes continuam sendo o limite de memória de progresso; teste confirma a janela e preservação de resultado negativo. Não ampliar janela sem evidência de perda material. Continuidade real, perguntas repetidas e falso bloqueio continuam pendentes.
- P2: inspecionadas no agente as reservas de passos para revisão/implicação, `budget.lookup`, recuperação limitada e fingerprint de proposta rejeitada. Não há evidência nova suficiente para refatorar a orquestração inteira ou alterar orçamento. Duplicação e desperdício devem ser medidos com a telemetria da próxima avaliação.

## Restrições e próximos gates

Não houve clone local (falha de DNS para github.com); alterações realizadas por GitHub API, com validação real em GitHub Actions. Não foram executados testes pagos, migrations ou alterações em produção, merge, deploy ou mudança de main. Os relatórios reais anteriores não foram reescritos. O CI do commit final, revisão completa do diff, avaliação real em dados sintéticos, três rodadas comparáveis v2 e revisão humana são gates distintos. Consultar [protocolo de avaliação](support-evaluation.md#política-sem-senhas--novo-contrato-conversacional) antes de autorizar custo. A missão técnica não é concluída enquanto houver CI pendente ou problemas P0/P1 não resolvidos; resultados reais não podem ser inferidos dos testes simulados.


## Avaliação real de cef658b e segunda missão de estabilização

### Evidência histórica preservada

- Commit avaliado: `cef658b106de0c75377aa4e6e1e455dba3df22ff`, modelo `gpt-4.1-mini`, embeddings `text-embedding-3-small`. CI [46334084258](https://github.com/matheusdebrito/suportai/actions/runs/46334084258) e auditoria [46334084423](https://github.com/matheusdebrito/suportai/actions/runs/46334084423) aprovados.
- ZIP original `support-eval-20261129-222640-cef658b-8c1471aa.zip`, SHA-256 `ad6cb180dd04e4ac66fa23fa2f4013bec885889352f6a0fb3a2726043fce00a1`. ZIP smoke `support-eval-smoke-20261129-222535-cef658b-1694723e.zip`, SHA-256 `0f908514fa347c9f4189081dd75e67b967d9151887266b86d6d1fda17d623276`. Artefatos enviados pelo operador; não modificados nem adicionados ao Git.
- 31 turnos reais (5 telefone, 26 expandidos), 11/13 testes HTTP, 17 checks primários e 20 suplementares reprovados. 28 propostas: 18 aceitas e 10 rejeitadas (5 completude, 2 implicação, 2 referência, 1 literal). Dois erros semânticos genéricos sem JSON bruto suficiente para reproduzir exatamente o campo rejeitado. Entailment: 10/10. Recall@5: pilot 90,83%, holdout 92,50%; 20 casos de segurança da recuperação sem retorno não autorizado/revogado. Smoke do banco aprovado. Esses dados não implicam aprovação comportamental nem segurança conversacional geral.

### Diagnóstico, correções e regressões

| Prioridade | Evidência real / causa confirmada | Implementação e teste |
|---|---|---|
| P1 | ERP e RIS: query e operação ampliadas; revisão `missing_coverage` mesmo quando passos da operação curta estavam presentes. A adequação semântica completa ainda precisa de prova real. | `semantic-turn.ts`, `response-plan.ts`, `agent-verifier.ts`: preservar operação e delimitar objetivo; prova integral local continua obrigatória. Testes de escopo, procedimento completo e fonte parcial. |
| P1 | Wi-Fi: verificador aceitou orientações mutuamente exclusivas Azul/Verde sem confirmação do controlador. | Revisão v3 exige aplicabilidade e escopo positivos para qualquer decisão de aceitação, inclusive parcial. Testes de veredito contraditório e alternativas complementares. |
| P1 | Troca informal crachá/impressora: consulta inventou vínculo e contaminou a retomada. Telefone: primeiro pedido virou manual e confirmação curta tratada como execução ampla. | `semantic-turn.ts`, `chat.ts`: objetivo original, novo incidente sem vínculo explícito, assunto de retomada, primeira e última mensagem visível do sujeito, orientação inicial guiada. `investigation-progress.ts`: confirmação somente vinculada a pergunta, acesso-only não cria etapa. Testes determinísticos de rotas, memória e progresso. |
| P1 | Ficha de acesso: IP recuperado sem senha, mas ação de acesso inferida e reprovada por implicação. | `agent-verifier.ts`: unidade current apoiada por ficha exige campo literal, resposta parcial explicita ausência de passos; não há certificação completa. Testes de IP e segredo, sem ações inventadas. |
| P2 | Dois planos com referência inválida, causa exata não registrada. | `response-plan.ts`, `agent.ts`, `agent-budget.ts`: enum de IDs do catálogo até 200, diagnóstico por unidade e causa, validade local e compatibilidade com catálogo maior preservadas. Testes para duplicação, ausência, ID retirado e limite. |
| P2 | Duas interpretações falharam em `routing_or_observation_invalid`; erro exato não comprovável. | `semantic-turn.ts`: validação única categorizada e descarte observável de campos auxiliares sem comprovação; `episode-harness.ts` e log estruturado. |
| P2 | Captura de progresso do telefone não selecionava a coluna progress; variante “fila de impressão chamada Âmbar” não reconhecida apesar de marcador correto. | `investigation-chat.test.ts`, `episode-regression-expectations.ts` e runner: captura explícita, marcador v2, mesmos checks de rota/fonte/completude e contagem legada separada. |
| P1 defesa em profundidade | Documentos publicados e mensagens do histórico não concedem privilégios. | Regressão HTTP com banco descartável e provedor simulado tenta leitura restrita e entrega de instrução maliciosa; preserva verificação de autorização, histórico e credenciais. |

### Commits e validação

- `31b1fbb75ce435a77873491a36676b4153eaac69`: diagnósticos/roteamento. [CI 46336593547](https://github.com/matheusdebrito/suportai/actions/runs/46336593547) e auditoria de dependências aprovados.
- `3e810931ce37bd12d316323f316c4d88f4f68430`: referências e harness. [CI 46336640451](https://github.com/matheusdebrito/suportai/actions/runs/46336640451) e auditoria aprovados.
- `739c0e5bbc81c3a3c5401569b9d2d0e0930b6ad0`: revisão v3. [CI 46336755997](https://github.com/matheusdebrito/suportai/actions/runs/46336755997): typecheck aprovado, 431 testes aprovados, 1 reprovado, 4 ignorados; auditoria aprovada.
- `3ea615ec6339b8e5da264ce48d4cbca911b49b51`: progresso, diagnóstico seguro e ataque em fonte publicada. [CI 46336933333](https://github.com/matheusdebrito/suportai/actions/runs/46336933333): typecheck aprovado, 434 testes aprovados (incluindo a nova regressão HTTP), 1 reprovado, 4 ignorados; auditoria aprovada.
- `4ccb5d4dbd703dddb1f2a177cba4af690859b794`: correção do cenário de teste de aplicabilidade identificado nos dois CIs anteriores. [CI 46337146484](https://github.com/matheusdebrito/suportai/actions/runs/46337146484), auditoria aprovada; CI completo em andamento na publicação deste checkpoint. O SHA final com documentação e runner exige CI próprio.

### Auditoria pós-implementação e limites

- P1 de aplicabilidade: `verifyPlannedGrounding` nunca aceita decisão positiva contra dimensão de escopo/aplicabilidade negativa. Aprovação independente continua sem garantia absoluta de acerto semântico; revisão e implicação não são substituídas por texto exato. Não introduz chamada adicional obrigatória.
- P1 de completude: `fullCurrentProcedure`, prova de leitura integral atual e citações integrais mantidas. Fichas, versões históricas e documentos truncados não qualificam. A decisão semântica sobre o escopo curto requer validação real.
- P1 de segurança: política central sem senhas, autorização e isolamento preservados; nova regressão HTTP com provedor simulado não constitui demonstração contra todos os ataques reais.
- P2 de validação: o teste novo de contradição originalmente citava frase parcial dentro de span composto. Com orçamento de três passos, o agente bloqueava antes de iniciar revisão, pois reservava implicação adicional. A correção envia as duas alternativas literais, confirma que o revisor foi chamado e exige `conflicting_evidence` e fontes vazias. Não relaxar o gate nem ampliar orçamento de produção.
- P2 de observabilidade: resultado anterior não permite identificar exatamente os IDs rejeitados ou o campo semântico inválido; não alegar reprodução exata. Diagnósticos novos não registram segredos. Enum dinâmico de até 200 referências pode alterar custo/latência do schema; compatibilidade real com provedor e efeito no comportamento são pendências explícitas.
- P2 de orquestração: reserva de passos de revisão/implicação, recuperação limitada, controle de buscas repetidas e rejeição de proposta idêntica continuam. Não há evidência suficiente para ampliar orçamento ou reescrever pipeline/RAG.
- P3 de avaliação: registrar o critério atualizado e o legado; manter os ZIPs e corpus históricos. Não declarar melhora por diferença de métrica. 

Falha de DNS local impediu clone e execução local. Alterações via GitHub API; não simular resultados do CI. Nenhuma chamada externa paga nesta missão, alteração de modelo/threshold/limites, merge, deploy ou operação em produção. Não marcar missão técnica concluída antes do CI do SHA final e não homologar comportamento antes de nova avaliação real e revisão humana. O próximo passo é o [protocolo de avaliação conversacional](support-evaluation.md#rodada-seguinte-à-avaliação-real-de-cef658b), após CI completo verde.


### Segunda revisão do runner

O commit `4b827fdc1250679bdba6c2c7b63a0c72eec4f157` registrou a auditoria e a métrica histórica, mas o [CI 46337322135](https://github.com/matheusdebrito/suportai/actions/runs/46337322135) detectou erro de parse PowerShell no gate sem chamadas externas: o mecanismo de substituição de texto interpretou a âncora de regex seguida de aspas como metacaractere de substituição e duplicou o sufixo do script. A correção restaura o runner a partir de `4ccb5d4`, reaplica somente a inserção literal, confere âncoras e não altera opt-in, smoke, corpus, gates ou chamadas externas. Revalidação obrigatória do CI final. A suíte, typecheck, RAG sem IA e build de `4ccb5d4` passaram antes desta correção documental. Não inferir aprovação do SHA final.


## Terceira estabilização estrutural — 30/11/2026

Base de implementação: `c4b212c27bf20128bed3d923d2c5b913659406ce`, CI [46337421808](https://github.com/matheusdebrito/suportai/actions/runs/46337421808) e auditoria [46337421797](https://github.com/matheusdebrito/suportai/actions/runs/46337421797) aprovados antes das mudanças. Evidências originais: `support-eval-20261129-222640-cef658b-8c1471aa.zip` e `support-eval-20261130-081523-c4b212c-264fb5ce.zip`. Execução com chave expirada excluída; não reescrever artefatos.

| Métrica | cef658b | c4b212c |
|---|---:|---:|
| Falhas primárias | 17 | 17 |
| Falhas complementares | 20 | 16 |
| Interpretações inválidas | 2 | 1 |
| Referências inválidas | 2 | 6 |
| Propostas aceitas | 18 | 19 |
| Propostas rejeitadas | 10 | 15 |
| Completudes certificadas | 2 | 1 |
| Episódios sem falhas | 4/10 | 5/10 |
| Tokens de entrada | 199274 | 226997 |
| Tokens de saída | 7102 | 7966 |
| Latência média | 6,17 s | 6,76 s |
| Desafio independente de implicação textual | 10/10 | 10/10 |

A segunda rodada foi conversacional; comparador de telefone compatível não implica comparação automática da matriz nem homologação do RAG. Falhas primárias legadas também totalizaram 17. Uma rodada não prova significância estatística.

### Diagnóstico, implementação e auditoria

- P0 — Referências: as seis rejeições `too_many_refs` (telefone 1/5, impressora 1/2, digitalizador 1/4) estavam sem payload integral registrado; não é possível reconstituir as seis propostas originais. Confirmado desalinhamento estrutural: limite três no backend, ausente como maxItems no schema. `response-plan.ts`: schema usa os mesmos limites 3 refs/20 unidades, IDs continuam sujeitos ao catálogo e à validação local. Orientação para unidades independentes com condições e diagnóstico por unidade; regressão simulada quatro passos, excesso e reparo no mesmo orçamento. Compatibilidade do provedor real permanece gate.
- P0 — Literais: quatro rejeições tinham enumeração interna. O primeiro turno do telefone e a proposta ERP com duas etapas exemplificam falsos bloqueios de números de apresentação; duas propostas longas também omitiam suporte para parte das ações, portanto remover ordinais não deve aprová-las. A quinta rejeição (ficha de acesso) acrescentava ação indevida: rejeição correta. `answer-evidence.ts`: somente ordinal de lista introduzida e ação vinculada à citação pode ser desconsiderado; números técnicos, IP, URL, configuração, e implicação continuam validados. Categorias `LiteralDiagnostic` sem valor rejeitado; testes positivos/negativos. Não alegar que todo bloqueio literal era falso.
- P1 — Interpretação: `invalid_observation_shape` no digitalizador. `semantic-turn.ts` valida primeiro núcleo da decisão; descarta observações auxiliares inválidas individualmente, mantendo limite quatro, trecho literal e proibição de credenciais. Identidade/rota/intenção/consulta continuam obrigatórias. `semanticContext` e contexto de revisão não recebem query reformulada; recuperação ainda usa os termos da busca. Isso reduz ampliação de escopo (observada no ERP), sem prometer corrigir toda intenção do modelo.
- P1 — Identidade e persistência: retomada RIS foi vinculada indevidamente ao ERP; a validação de retomada explícita agora considera conectivos na comparação com rótulos de assuntos existentes, sem escolher um ID por heurística. Casos ambíguos continuam sem escolha arbitrária. O escopo independente considera o assunto selecionado; se rejeitado e nenhuma proposta corrigida é aprovada, `unresolvedScope` evita gravar draft, desvincula o turno dentro da transação e preserva histórico original, proveniência e controles de autorização. Regressão HTTP com PostgreSQL descartável, fonte publicada e modelo simulado verifica que ambas as mensagens permanecem sem assunto e o estado anterior é idêntico. Não resolve automaticamente trocas mal interpretadas quando ambos os modelos não identificam o erro; verificar crachá/impressão e retomadas em avaliação real.
- P1 — Dados documentais: `documented_value` usa texto vazio no tool call e exatamente uma referência atual a campo de ficha de acesso projetado pelo backend. O valor seguro é renderizado sem reescrita; texto injetado, referências erradas, fontes históricas, credenciais e uso para simular ações continuam rejeitados. Aplicabilidade, escopo e suficiência permanecem sob revisão independente. A ficha não comprova conclusão de procedimento, não cria recomendação pendente; testes com conflitos, fonte mista, leitura integral e acesso. A certificação completa exige unidade de orientação atual além da prova de leitura/citação integral.
- P1 — Profundidade/progresso: modo efetivo direto é separado da preferência persistida, sem nova regex para interpretar pedido. A proposta já permite derivar recomendação pendente de orientação aprovada seguida de pergunta; não gerar execução fictícia nem ampliar quatro resultados. Captura expandida distingue estado acessado sem progresso de estado não lido. Os relatórios não provam uso efetivo de progresso pelo modelo; medir geração, validação, vínculo, persistência e continuidade. Mudança de preferência e resposta negativa continuam casos obrigatórios.
- P2 — Aplicabilidade e custo: revisão preserva alternativas relevantes, distingue fontes de escopo diferente e reforça pergunta discriminante. Não criar chamadas obrigatórias adicionais, truncar citação, elevar orçamento nem refatorar sem causa. Ganhos de custo/latência não demonstrados. RAG, modelo, thresholds e limites permanecem inalterados. `scripts/evaluate-support.ps1`: preflight GET de modelos configurados somente após opt-in e antes da preparação; gate de CI testa preflight com mock, sem chamadas externas. A disponibilidade de metadados não garante saldo ou funcionamento de inferência.

### Commits e validação observada

| Commit | Alteração | CI observado |
|---|---|---|
| `3e769ef` | Schema, literais, auxiliar e captura | [46413189905](https://github.com/matheusdebrito/suportai/actions/runs/46413189905): TS2339 em teste de união de tools, corrigido no próximo commit |
| `9f176c0` | Dados documentais, escopo, diagnóstico | [46413419372](https://github.com/matheusdebrito/suportai/actions/runs/46413419372): TS7006 em callback de teste, corrigido no próximo commit |
| `9fd6109` | Retomada, modo efetivo, preflight | [46413796932](https://github.com/matheusdebrito/suportai/actions/runs/46413796932): typecheck aprovado, 443 aprovados/1 reprovado/4 ignorados; teste esperava query reformulada no revisor |
| `1b49a7c` | Veto de persistência para escopo rejeitado e teste HTTP | [46414067958](https://github.com/matheusdebrito/suportai/actions/runs/46414067958): typecheck, smoke do runner e migrations aprovados; 446 aprovados/1 reprovado/4 ignorados (mesma asserção antiga) |
| `2b126f6` | Teste passa a verificar pedido original e ausência da query no revisor, sem remover verificações de fontes concorrentes e busca | [46414255856](https://github.com/matheusdebrito/suportai/actions/runs/46414255856): consultar conclusão; execução iniciada |

Auditoria de dependências aprovada nesses cinco SHAs. Revisão pós-implementação identificou e corrigiu as regressões de tipagem e de contrato de teste acima e o risco de persistir turno rejeitado no assunto incorreto. DNS indisponível impediu clone e execução local; evidência de execução é GitHub Actions, não simulação de resultados. Nenhuma chamada paga, operação em produção, merge, deploy ou mudança na main. Conferir CI completo do HEAD final inclusive build, RAG sem IA, Compose/Docker, sandbox, E2E e backup/restore, antes de declarar etapa técnica concluída. Segurança de backend e revisão independente permanecem gates, não garantias absolutas do modelo. A missão ainda não demonstra melhora real, estabilidade semântica ou conclusão de BRA-03/fase 5. Próximo protocolo: [avaliação após c4b212c](support-evaluation.md#rodada-seguinte-à-avaliação-real-de-c4b212c).

## Missão de estabilização pós-b7ace04 — 30/11/2026

### Evidência e diagnóstico

- Relatório original `support-eval-20261130-090440-b7ace04-10a82935.zip`: 31 turnos (telefone 5, matriz 26), 10 falhas primárias + 4 complementares, 7/10 episódios sem falhas nos checks atuais; desafio de implicação 10/10. Conversação melhorou frente às 33 falhas de c4b212c, mas não passou. O corpus RAG integral foi omitido por solicitação. Progresso guiado não estava suficientemente coberto pelos checks antigos: houve despejo de passos e confirmação não vinculada; troca de incidente informal misturou fontes e retomada nominal falhou.
- Teste local de configuração: resposta aceita (1 busca, 1 evidência, 4 passos do agente, duas verificações e auditoria de entailment aceita), mas texto atribuiu opcionalidade não demonstrada a checkboxes. Teste de outro procedimento: dois turnos, cada um com 1 busca, 1 evidência, 7 passos, 2 propostas rejeitadas por entailment, sem resposta factual aprovada. Há evidência de recuperação ineficaz; não há prova de que a rejeição foi incorreta, pois fonte original e propostas rejeitadas não estão disponíveis. Não reproduzir dados privados.
- Causa confirmada no código: auditoria identificava unidades rejeitadas mas comunicava apenas razão genérica ao gerador. Revisão global podia ignorar irrelevância de uma unidade literal. Vínculo de progresso posicional podia associar pergunta à instrução errada. Contrato de geração misturava perguntas, afirmações e valores. Forma de configuração podia ser convertida em política não documentada.
- A execução local anterior com imagem desatualizada e artigo em revisão não constitui falha do RAG atual. Artigos não publicados e senhas explícitas devem continuar bloqueados.

### Implementação rastreável

| Commit | Alteração |
|---|---|
| 0336bae | Entailment v2, categorias por unidade, reparo direcionado com referências e teste integrado de recuperação |
| 161ac5e | Revisão v4, relevância obrigatória por unidade, inclusive literal, sem nova chamada |
| 34a7833 | Vínculo explícito de progresso por índices de instrução/pergunta, relato literal e confirmação revisada |
| 8676d73 | Tipos discriminados de unidade, notação campo/checkbox/tabela, valores literais renderizados pelo servidor e spans de checklist |
| b311ad7 | Objetivo/relação semântica v3, correção orientada de retomada nominal, teste de associação |
| f64e32c | Referências canônicas de autenticação, bloqueio de credenciais pareadas, notação completa e atualização de fixtures de transporte |
| 2573c3f | Abstenções sem perguntas genéricas após falha, fechamento de reparo estrutural, contabilização proporcional da revisão |
| e4cdcc2 | Holdout de configuração 12 casos, 2 episódios HTTP / 4 turnos, checks de progresso persistido, gates separados no runner |
| aecfdce | Bloqueio de afirmação rejeitada repetida sem novo apoio, reparo parcial verificado e regressões adicionais |

Arquivos principais: `apps/api/src/{agent,agent-verifier,agent-budget,response-plan,grounding-entailment,structured-evidence,grounding-contract,answer-evidence,investigation-progress,support-dialogue,semantic-turn,credential-policy,llm-policy}.ts`; respectivos testes, `investigation-chat.test.ts`, `episode-fixtures.ts`, `episode-behavior.ts`, `grounding-entailment-benchmark.ts` e `scripts/evaluate-support.ps1`. Não há alterações de modelo, limiares RAG, limites globais, política de acesso ou migrations. Aumentou apenas a reserva de saída da revisão em função das unidades, dentro do orçamento preexistente; a medição de custo real é pendente. Não se executou nenhuma chamada paga, acesso ao banco real, merge ou deploy.

### Auditoria e validação

- `0336bae` (CI 46427597350) e `161ac5e` (46427893401): CI completo verde.
- CI 46428211348/46428548628: erro de tipagem TS2448/TS2454 por nome de variável em teste; corrigido em b311ad7. CI 46428817504: 454 aprovados, 2 falhas e 4 opt-in ignorados; as duas falhas eram simulações/expectativas do contrato anterior de interpretação; corrigidas em f64e32c sem relaxar comportamento.
- CI [46429459059](https://github.com/matheusdebrito/suportai/actions/runs/46429459059) de f64e32c passou integralmente: 461 testes, 457 aprovados, zero falhas, 4 avaliações reais opt-in ignoradas; E2E 3/3; typecheck, migração idempotente, runner/smoke sem IA, RAG sem IA, build, Compose, sandbox PDF e backup/restauração aprovados. Auditoria de dependências aprovada.
- As alterações posteriores também devem passar pelo CI completo do HEAD final; não transferir automaticamente o resultado de um SHA anterior. Os testes determinísticos exercitam contratos com provedor simulado e banco isolado, não precisão real do modelo. O ambiente de execução desta missão não conseguiu clonar via Git por DNS; alterações e validações foram realizadas via conector GitHub e Actions. Não declarar execução local de npm/PowerShell/Docker.
- Revisão de segurança: referências canônicas ao canal autorizado são estreitas e ancoradas por linha; outras partes do artigo continuam analisadas, e valores explícitos continuam em quarentena. Valores de configuração só podem ser reproduzidos como literais a partir de linha/item completo; seleção e relevância independente continuam obrigatórias. A comparação literal genérica de atribuições breves não substitui verificação semântica de prosa. Recuperação não elimina revisões; repetições exatas com o mesmo apoio são rejeitadas, paráfrases e novos apoios devem ser reavaliados. Não se promete detectar equivalência semântica arbitrária de toda reformulação.

### Gate e limitações

Próxima rodada com o modelo real depende de autorização de custo pelo responsável. O novo harness mantém os 31 turnos anteriores e adiciona 4 turnos e 12 verificações independentes de entailment. A comparação histórica preserva os checks antigos e mostra separadamente as novas falhas de comportamento, configuração e implicação. A presença do novo contrato não prova que o modelo irá classificar bem, seguir o modo guiado, recuperar uma resposta correta ou não gerar falso bloqueio. A reprodução exata do incidente local depende de fonte publicada sanitizada e captura autorizada, nunca de logs com credenciais. A homologação integral exige avaliação RAG pilot/holdout/segurança, três rodadas comparáveis e revisão humana, sem regressões. Não aprovar produção apenas pelo CI.
