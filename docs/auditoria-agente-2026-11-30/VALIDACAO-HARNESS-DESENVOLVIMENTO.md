# Validação documental do Harness de desenvolvimento

**Escopo:** revisão estática e walkthrough simulado, não teste independente de outros modelos. PR #84, base `108787c`, candidato da consolidação `a0c65e0725df6782c0f6b9648d1c95237c97c089`. O código permanece inalterado. A validação não conclui SA00 nem comprova a qualidade comportamental do agente.

## Diagnóstico e resolução

| Problema | Tratamento |
|---|---|
| AGENTS referenciava a evolução SA indiretamente | Entrada explícita, sequência de leitura, hierarquia, autorização e retomada |
| implementation-progress.md instruía testar no final e seguir melhorias.md | Ambos identificados como históricos; testes incrementais e fonte de estado única |
| Dois roadmaps com status concorrentes | Fila/dependências oficiais no roadmap original; definição SA delegada sem coluna de status |
| H-T020 marcado concluído apesar da revisão de evidências de 26/11 | Reaberto explicitamente; decisões e histórico preservados |
| Plano original dizia nenhuma implementação iniciada | Datado como histórico; seção 2 da arquitetura é mapa observado no SHA auditado, alvo separado |
| clarifications.md citado, mas ausente da árvore | Lacuna registrada, decisões incorporadas à spec preservadas; nenhuma reconstrução presumida |
| Estado parcial sem cada ID, gates/handoff dispersos | 26 IDs no estado, protocolo compacto por risco, limites e retomada verificável |

## Verificação objetiva

- Diff de `108787c...a0c65e0`: 11 arquivos, todos Markdown. Antes disso, comparação de árvore `66a318d...108787c` mostrou apenas documentação. Não reexecutamos o produto.
- Verificação automatizada pontual em leitura dos arquivos: 26 IDs SA no roadmap oficial, 26 no detalhamento e 26 no estado, sem IDs ausentes ou duplicados no estado; A01–A24 presentes na auditoria e mapeados no estado.
- 29 arquivos Markdown inspecionados quanto a destinos relativos em links inline Markdown; 133 ocorrências nos arquivos alterados e 3 nos restantes, nenhum destino ausente. Cercas de código dos arquivos alterados verificadas quanto à paridade. Limites: não é linter Markdown completo, não valida todas as âncoras, HTML, destinos externos ou referências textuais avulsas. O arquivo de clarificações ausente foi tratado explicitamente.
- Comandos verificados em package.json raiz/API/Web, scripts/evaluate-support.ps1 e workflows CI/auditoria. As flags do runner foram inspecionadas, incluindo rejeição de execução sem opt-in e separação de smoke e IA real. Não executamos comandos locais ou chamadas pagas.
- CI anterior: 108787c aprovado. Na consulta do candidato a0c65e0: Production dependency audit [46546529143](https://github.com/matheusdebrito/suportai/actions/runs/46546529143) = completed / success; CI [46546529049](https://github.com/matheusdebrito/suportai/actions/runs/46546529049) = in_progress. Conferir CI do HEAD após o commit deste registro. Não herdar aprovação de outro SHA.

## Walkthrough de retomada sem contexto do chat

Fontes abaixo pertencem à árvore candidata. Revisão simulada pelo próprio responsável pela documentação; respostas sustentadas pela leitura, não prova de obediência de qualquer modelo.

| # | Pergunta | Resposta sustentada | Fonte |
|---|---|---|---|
| 1 | Objetivo? | Consultar e propor novos conhecimentos internos em linguagem natural, generalizar sem código por artigo, piloto TI | [AGENTS](../../AGENTS.md), [spec](../../specs/001-agente-corporativo-conhecimento/spec.md) |
| 2 | Requisitos? | REQ/AC e DEC da spec: conta ativa, ACL, fontes publicadas, fluxo editorial humano, login/admin | [spec](../../specs/001-agente-corporativo-conhecimento/spec.md) §§3,6–8 |
| 3 | Arquitetura atual? | React/Vite, Fastify, PostgreSQL/pgvector, interpretação semântica, RAG híbrido, composição e revisão, memória e worker; confirmar no código atual | [arquitetura](ARQUITETURA-AGENTE.md) §2 |
| 4 | Corrigir RAG? | retrieval.ts, llm.ts, worker.ts/worker-jobs.ts, knowledge.ts, agent-knowledge-tools.ts; confirmar A02/A04 | [tarefas SA](ROADMAP-HARNESS.md) fase 1 |
| 5 | Macrofase? | SA00 | [estado](PROGRESSO.md) |
| 6 | Próxima tarefa? | Retomar SA00.1: manifesto redigido e hashes; depois SA00.2/4 conforme dependências | [estado](PROGRESSO.md) e [fila](../roadmap-harness.md) |
| 7 | Dependências? | Fila por ID; SA00.3 requer opt-in; contratos determinísticos podem avançar sem declarar melhoria real | [fila](../roadmap-harness.md) |
| 8 | Testes? | Conforme risco: focado, typecheck/test/build, HTTP/DB, E2E, avaliação sintética real autorizada | [protocolo](../harness-desenvolvimento.md) §3 |
| 9 | Tarefa concluída? | Critérios aplicáveis, diff, evidência e CI candidato; não apenas código ou mock | [protocolo](../harness-desenvolvimento.md) §2 |
| 10 | CI falhou? | Ler primeiro erro do SHA correto, corrigir causa, repetir checks; não afrouxar | [protocolo](../harness-desenvolvimento.md) §2 |
| 11 | Handoff? | Ler AGENTS, reconciliar estado/HEAD/diff/CI; retomar tarefa elegível; registrar próximo passo | [protocolo](../harness-desenvolvimento.md) §2 |
| 12 | Merge? | Não sem autorização explícita | [AGENTS](../../AGENTS.md) |
| 13 | Migration? | Nova migration exige revisão e autorização; ambiente descartável; nenhuma em produção sem autorização específica | [AGENTS](../../AGENTS.md), [protocolo](../harness-desenvolvimento.md) §3 |
| 14 | Chamadas pagas? | Não sem aprovação de provedor/custo e dados sintéticos; flag não concede autorização | [protocolo](../harness-desenvolvimento.md) §3 |
| 15 | Progresso? | Atualizar único PROGRESSO.md por ID, evidência, SHA, testes, bloqueios, próximo passo | [estado](PROGRESSO.md), [protocolo](../harness-desenvolvimento.md) §2 |
| 16 | Contradição? | Precedência explícita, localizar decisão aprovada; bloquear parte afetada sem alterar unilateralmente regra | [AGENTS](../../AGENTS.md), [protocolo](../harness-desenvolvimento.md) §1 |
| 17 | Segurança? | ACL backend, revalidação, fontes autorizadas, injeção/segredos, confirmação, integração e adversariais | [AGENTS](../../AGENTS.md), [protocolo](../harness-desenvolvimento.md) §§3–4 |
| 18 | Conhecimento inédito? | Separar interpretação do modelo e garantias determinísticas; testar estruturas e domínios inéditos, não hardcode | [arquitetura](ARQUITETURA-AGENTE.md), [matriz](MATRIZ-AVALIACAO-AGENTE.md) |
| 19 | Avaliações pendentes? | SA00.3, SA05, BRA-03/H-T020 e T025; real/humana não comprovadas no HEAD | [estado](PROGRESSO.md), [verificação MVP](../../specs/001-agente-corporativo-conhecimento/verification.md) |
| 20 | Fatos vs propostas? | CI por SHA, arquitetura observada e relatórios datados são evidência delimitada; contratos alvo e metas 95/90/100 são propostas | [arquitetura](ARQUITETURA-AGENTE.md), [tarefas SA](ROADMAP-HARNESS.md), [protocolo](../harness-desenvolvimento.md) |

**Parecer:** 20 perguntas com fonte e resposta encontráveis no walkthrough; sem dependência de histórico de conversa. Limites: não houve avaliação independente por outros modelos, lint completo, teste funcional novo, avaliação real ou verificação de configuração/proteção de produção. As lacunas de SA00 permanecem. Propostas de enforcement estão no protocolo §4; nenhuma alteração em scripts/workflows autorizada nesta entrega.

## Próxima etapa

Retomar SA00.1, não repetir esta consolidação. Conferir HEAD/CI e aplicar o protocolo. A aprovação do Harness documental não significa homologação do agente de produto.
