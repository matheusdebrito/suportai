# Estado persistente de desenvolvimento — SuportAI

**Fonte única de status ativo.** Ordem e dependências: [roadmap oficial](../roadmap-harness.md); detalhes e critérios: [tarefas SA](ROADMAP-HARNESS.md). Evidência histórica: [implementation-progress.md](../../implementation-progress.md) e [relatório de estabilização](../relatorio-estabilizacao-pr84.md). Estados e handoff: [protocolo](../harness-desenvolvimento.md).

## Checkpoint de retomada

- PR #84 aberto; branch `natural-support-responses`. SHA base funcional da auditoria `66a318dbae9791aeaa7b33084b574976a82dacb6`; SHA documental verificado antes desta consolidação `108787c7b80fdef7e4346d4fa13c47032a6dd42d`. Conferir HEAD atual e CI antes de retomar; o checkpoint não tenta antecipar o hash do próprio commit.
- CI da base funcional [46430344615](https://github.com/matheusdebrito/suportai/actions/runs/46430344615): 471 registrados, 465 aprovados, 6 ignorados, 0 falhas; E2E 3/3; [auditoria de dependências](https://github.com/matheusdebrito/suportai/actions/runs/46430344710) aprovada. CI [46544349862](https://github.com/matheusdebrito/suportai/actions/runs/46544349862) e [auditoria de dependências 46544349669](https://github.com/matheusdebrito/suportai/actions/runs/46544349669) aprovados em 108787c; contagem dessa execução não reextraída.
- Revisão simulada de continuidade: [validação documental](VALIDACAO-HARNESS-DESENVOLVIMENTO.md), 20 perguntas com fonte. Trabalho desta sessão: consolidação documental; nenhuma alteração funcional, migration, dependência, chamada paga, merge ou deploy. CI do novo commit deve ser consultado após push. Validação local não executada nesta sessão.
- Macrofase atual **SA00**. SA00.1 e baseline SA00.2 concluídas com evidência do candidato congelado `3e6087650f226a5808b0186775f80fa207376085`: [manifesto](BASELINE-SA00.json) e [relatório](BASELINE-SA00.md). Missão atual: SA01.1, SA02.1 e SA03.1, respeitando as caracterizações por contrato. Configuração efetiva implantada não verificada; não ler/imprimir chaves.
- SA00.2: CI do candidato congelado aprovado (471 testes, 465 pass, 6 skips opt-in, E2E 3/3), validação nova por SA00.4. SA00.3 depende de autorização de custo; SA00.5 aceita evidência determinística parcial, não conclusão semântica.
- Última evidência real localizada: b7ace04, 31 turnos, 7/10 episódios limpos, 10 checks primários e 4 complementares reprovados; desafio de entailment 10/10; RAG ampliado não executado. Não é resultado do HEAD. BRA-03, H-T020, fase H5 e T025 do MVP continuam abertos; nenhuma homologação real.
- Autorização pendente: chamadas pagas, migrations novas, uso de dados internos, produção, merge/deploy. Para tarefas futuras, confirmar escopo/autorizações do usuário; este arquivo não as concede.

## Tarefas e rastreabilidade

Status abaixo reflete apenas evidência disponível. Critérios, componentes e riscos de cada ID: [detalhamento](ROADMAP-HARNESS.md); dependências: [fila](../roadmap-harness.md). Nenhum achado A01–A24 foi encerrado por esta entrega documental.

| ID | Achados | Estado | Evidência ou próxima ação |
|---|---|---|---|
| SA00.1 | A01 | Concluída | BASELINE-SA00.json e BASELINE-SA00.md; configuração implantada não verificada |
| SA00.2 | A01 | Concluída | CI 46546644365: baseline em DB descartável, 465 pass, 6 opt-in skip; caracterização nova em SA00.4 |
| SA00.3 | A01 | Bloqueada | Três rodadas reais comparáveis; autorização de custo e ambiente |
| SA00.4 | A01–A24 | Concluída | 25 labels separados, 10 testes novos aprovados no CI 46549246558 (e8b69e3); holdout humano reservado |
| SA00.5 | A01–A24 | Em andamento | Primeiras causas A02/A03/A05/A04/A18 em CARACTERIZACAO-SA00.md; real pendente |
| SA01.1 | A02/A24 | Validada deterministicamente | CI 46552396819 aprovado em bcf8248; integração adicional de persistência e falha do driver aguarda CI do HEAD |
| SA01.2 | A04 | Pendente | Medir diversidade/recall autorizado |
| SA01.3 | A15/A16/A18 | Pendente | Caracterizar informação estruturada e truncamento |
| SA01.4 | A14 | Pendente | Verificar identidade/dimensão/reindexação |
| SA02.1 | A03 | Implementada, aguardando validação | Mapeamento de falhas técnicas, timeout, reparo e orçamento; regressões de rota/memória e CI pendentes |
| SA02.2 | A18 | Pendente | Avaliar ficha simultânea e objetivo |
| SA02.3 | A19/A20 | Pendente | Categorizar rejeições, medir reparo/abstenção |
| SA02.4 | A01/A19 | Pendente | Avaliar consultas e fontes concorrentes/complementares |
| SA03.1 | A05/A12 | Implementada, aguardando validação | Staging/commit atômico e replay exato; teste de integração passou em 9d7fad (CI global falhou em fixture SA02, corrigida em 2845346); UI com chave estável e recuperação, CI cumulativo pendente |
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

CI 46549246558 em e8b69e3 aprovado: 481 testes, 475 pass, 6 opt-in skip, E2E 3/3, todos os 10 novos testes SA00 aprovados; auditoria 46549246591 aprovada. SA00.4 entrega labels, holdout reservado e caracterização, sem declarar SA00.5/SA00.3 concluídas. Consultar [CARACTERIZACAO-SA00.md](CARACTERIZACAO-SA00.md). SA01.1 validada no CI 46552396819 (bcf8248). CI SA02.1 46552519045 falhou em um teste histórico porque o provedor fake esgotou as respostas na tentativa de reparo; o teste de resposta inválida agora oferece duas respostas inválidas (mesma asserção), e o novo teste de falha no reparo exige unavailable. Confirmar CI cumulativo de SA02.1/SA03.1; corrigir regressões. A12 já resolvido pela migration 009 (unicidade por conversa); novas prévias usam ID determinístico versionado e transação de resposta. Legado continua acessível exclusivamente pelo histórico autorizado, sem associação inferida. Não executar migration nova. Não marcar melhoria comportamental como concluída sem rodadas reais.

Decisões documentais desta sessão: roadmap oficial mantém detalhes SA delegados (sem fila concorrente), PROGRESSO é estado único; histórico preservado com aviso; H-T020 explicitamente reaberta conforme revisão de 26/11; procedimento de testes incrementais prevalece sobre instrução histórica de testar no final. Limite de duas tentativas sem evidência nova é convenção de desenvolvimento; não altera orçamento do produto.
