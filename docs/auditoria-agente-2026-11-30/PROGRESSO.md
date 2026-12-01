# Estado persistente de desenvolvimento — SuportAI

**Fonte única de status ativo.** Ordem e dependências: [roadmap oficial](../roadmap-harness.md); detalhes e critérios: [tarefas SA](ROADMAP-HARNESS.md). Evidência histórica: [implementation-progress.md](../../implementation-progress.md) e [relatório de estabilização](../relatorio-estabilizacao-pr84.md). Estados e handoff: [protocolo](../harness-desenvolvimento.md).

## Checkpoint de retomada

- PR #84 aberto; branch `natural-support-responses`. SHA base funcional da auditoria `66a318dbae9791aeaa7b33084b574976a82dacb6`; SHA documental verificado antes desta consolidação `108787c7b80fdef7e4346d4fa13c47032a6dd42d`. Conferir HEAD atual e CI antes de retomar; o checkpoint não tenta antecipar o hash do próprio commit.
- CI da base funcional [46430344615](https://github.com/matheusdebrito/suportai/actions/runs/46430344615): 471 registrados, 465 aprovados, 6 ignorados, 0 falhas; E2E 3/3; [auditoria de dependências](https://github.com/matheusdebrito/suportai/actions/runs/46430344710) aprovada. CI [46544349862](https://github.com/matheusdebrito/suportai/actions/runs/46544349862) e [auditoria de dependências 46544349669](https://github.com/matheusdebrito/suportai/actions/runs/46544349669) aprovados em 108787c; contagem dessa execução não reextraída.
- Revisão simulada de continuidade: [validação documental](VALIDACAO-HARNESS-DESENVOLVIMENTO.md), 20 perguntas com fonte. Trabalho desta sessão: consolidação documental; nenhuma alteração funcional, migration, dependência, chamada paga, merge ou deploy. CI do novo commit deve ser consultado após push. Validação local não executada nesta sessão.
- Macrofase atual **SA00**. Tarefa em andamento **SA00.1** (manifesto); próxima ação concreta: registrar hashes/versionamento dos prompts, schemas, fixtures, modelo/embedding e configuração redigida; confirmar CI do candidato. Configuração efetiva do ambiente implantado não verificada. Não ler/imprimir chaves.
- SA00.2: repetir caracterização em ambiente descartável autorizado ou usar CI para os testes que ele cobre. SA00.4 pode avançar após SA00.1 sem aguardar chamadas pagas. SA00.3 depende de autorização de custo; SA00.5 aceita evidência determinística parcial, não conclusão semântica.
- Última evidência real localizada: b7ace04, 31 turnos, 7/10 episódios limpos, 10 checks primários e 4 complementares reprovados; desafio de entailment 10/10; RAG ampliado não executado. Não é resultado do HEAD. BRA-03, H-T020, fase H5 e T025 do MVP continuam abertos; nenhuma homologação real.
- Autorização pendente: chamadas pagas, migrations novas, uso de dados internos, produção, merge/deploy. Para tarefas futuras, confirmar escopo/autorizações do usuário; este arquivo não as concede.

## Tarefas e rastreabilidade

Status abaixo reflete apenas evidência disponível. Critérios, componentes e riscos de cada ID: [detalhamento](ROADMAP-HARNESS.md); dependências: [fila](../roadmap-harness.md). Nenhum achado A01–A24 foi encerrado por esta entrega documental.

| ID | Achados | Estado | Evidência ou próxima ação |
|---|---|---|---|
| SA00.1 | A01 | Em andamento | Fixado SHA/CI; manifesto de hashes/config redigida pendente |
| SA00.2 | A01 | Em andamento | Baseline CI verificada; caracterização nova e ambiente local pendentes |
| SA00.3 | A01 | Bloqueada | Três rodadas reais comparáveis; autorização de custo e ambiente |
| SA00.4 | A01–A24 | Pendente | Transformar matriz em fixtures/labels separados, sem mudança funcional |
| SA00.5 | A01–A24 | Pendente | Classificar primeiro estágio causal; evidência semântica depende de rodada real |
| SA01.1 | A02/A24 | Pendente | Caracterizar ingestão e busca degradadas |
| SA01.2 | A04 | Pendente | Medir diversidade/recall autorizado |
| SA01.3 | A15/A16/A18 | Pendente | Caracterizar informação estruturada e truncamento |
| SA01.4 | A14 | Pendente | Verificar identidade/dimensão/reindexação |
| SA02.1 | A03 | Pendente | Caracterizar HTTP por desfecho técnico |
| SA02.2 | A18 | Pendente | Avaliar ficha simultânea e objetivo |
| SA02.3 | A19/A20 | Pendente | Categorizar rejeições, medir reparo/abstenção |
| SA02.4 | A01/A19 | Pendente | Avaliar consultas e fontes concorrentes/complementares |
| SA03.1 | A05/A12 | Pendente | Caracterizar replay e efeito duplicado em banco descartável |
| SA03.2 | A21 | Pendente | Prévia/diff e alvo fiel |
| SA03.3 | A11 | Pendente | Continuidade, expiração e proveniência |
| SA03.4 | A06/A07/A09 | Pendente | Segurança, revisão externa e grants runtime |
| SA04.1 | A13 | Pendente | Separação incremental com paridade |
| SA04.2 | A22/A23/A24 | Pendente | Medir custo/orçamento e cancelamento |
| SA04.3 | A08/A10/A17 | Pendente | Benchmark sintético e gargalo comprovado |
| SA04.4 | A13 | Pendente | Mapa de consumidores e legado |
| SA05.1 | A01–A24 | Pendente | Congelar candidato/manifesto |
| SA05.2 | A01–A24 | Pendente | Comparação real opt-in |
| SA05.3 | A01/A21 | Pendente | Homologação humana de conteúdo inédito |
| SA05.4 | A07/A09/A17/A24 | Pendente | Piloto/rollback/operação autorizados |
| SA05.5 | A01–A24 | Pendente | Consolidar evidências e decisão separada |

## Handoff

Antes de alterar código, consultar AGENTS, fila e a tarefa SA00.1; verificar o SHA/CI do commit de consolidação. Se a configuração efetiva não puder ser consultada com segurança, registrar a lacuna e produzir manifesto da configuração versionada. Não repetir correções já entregues no PR; usar os relatórios e os testes para caracterização. Próximo checkpoint: atualizar tabela e anexar referência ao manifesto/CI, sem marcar melhoria comportamental como concluída.

Decisões documentais desta sessão: roadmap oficial mantém detalhes SA delegados (sem fila concorrente), PROGRESSO é estado único; histórico preservado com aviso; H-T020 explicitamente reaberta conforme revisão de 26/11; procedimento de testes incrementais prevalece sobre instrução histórica de testar no final. Limite de duas tentativas sem evidência nova é convenção de desenvolvimento; não altera orçamento do produto.
