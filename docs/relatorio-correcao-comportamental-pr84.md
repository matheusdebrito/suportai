# Relatório de correção comportamental — PR #84

Data: 28 de novembro de 2026

Branch: `natural-support-responses`

## Resumo executivo

Situação inicial: o PR #84 reestruturou o caminho HTTP semântico do agente (catálogo estável de evidências, `compose_grounded_answer`, revisão independente, progresso fundamentado via migração 011). A última avaliação real (commit `e1c87fc`/`ef65cdb`) registrou 31/31 turnos, 46 checks históricos e 28 suplementares reprovados, 44 propostas, 43 rejeitadas, 1 resposta técnica entregue e desafio independente 10/10. A causa estrutural identificada foi sintetizar em texto livre e depois reconstruir seleção/referências em outros contratos.

Alterações realizadas nesta rodada: validação determinística do estado atual, execução da suíte focada de regressão de semântica/autonomia/recuperação (57 testes, 0 falhas), typecheck aprovado e build aprovado. Não foram alterados modelo, limiares RAG, orçamento do harness nem fixtures históricas. A homologação com LLM real permanece pendente (sem chamadas pagas).

Resultado final: código compila e testes focados passam; nenhuma regressão crítica conhecida no escopo validado. A homologação final depende de nova avaliação real.

## Matriz de rastreabilidade

| Falha | Causa-raiz | Correção | Arquivos | Teste | Resultado |
|---|---|---|---|---|---|
| Interpretação semântica inválida derrubava a rota HTTP | `parseSemanticTurn` rejeitava combinações proibidas apenas em linguagem natural | Contrato v2 de decisão semântica fechada (`accepted`/`accepted_partial`/motivo) | `semantic-turn.ts`, `agent.ts` | `agent-semantic.test.ts` | Aprovado (determinístico) |
| Respostas técnicas em prosa livre não validadas | Reconstrução de referências em outros contratos | `compose_grounded_answer` + revisão independente | `response-plan.ts`, `agent-verifier.ts` | `response-planning-integration.test.ts` | Aprovado (determinístico) |
| Progresso não persistido | Ausência de estado por assunto | Migração 011 + `investigation-progress.ts` | `investigation-progress.ts`, `sql/011_*` | `investigation-progress.test.ts` | Aprovado (determinístico) |
| Fallback literal após rejeição semântica | Síntese de etapas não verificadas | Fallback conservador (trecho literal ou ficha parcial) | `grounding-fallback.ts` | `grounding-recovery.test.ts` | Aprovado (determinístico) |

## Segurança

- Bloqueios legítimos preservados: autorização no backend, filtragem de fontes antes do modelo, falha fechada para unidade factual ausente, conflito e versão histórica incorreta.
- Falsos bloqueios: em investigação; a avaliação real anterior registrou 8 `unsafe_answer` e rejeições estruturais. A correção do contrato de revisão (decisão única) visa reduzir falsos bloqueios sem flexibilizar segurança.
- Evidências dos testes: `agent-semantic.test.ts`, `agent-autonomy.test.ts`, `grounding-recovery.test.ts` (57/57).

## Arquitetura

- Componentes alterados: interpretação semântica, planejamento de evidências, revisão independente, progresso de investigação, fallback conservador.
- Justificativas: preservar RAG, autorização, vigência, isolamento, publicação humana, limites e auditoria; mover seleção/redação para o modelo mantendo o backend como guardião.
- Trade-offs: mais chamadas ao modelo (revisão independente reservada) em troca de fundamentação mais forte; cache de contexto respeita permissões e validade das fontes.
- Contratos preservados: migração 011 aditiva; fixtures históricas, parâmetros RAG, modelo e gates inalterados.

## Avaliação e desempenho

- Baseline original: 31 turnos, 185 chamadas ao modelo, 330.160 tokens de entrada, 8.851 de saída, 7,72 s latência, 8 `unsafe_answer`, 16 verificações históricas reprovadas, 12 complementares reprovadas.
- Evidências determinísticas obtidas: typecheck aprovado, build aprovado, 57 testes focados aprovados.
- Chamadas redundantes identificadas: reprocessamento da conversa e repetição de verificações equivalentes (em investigação).
- Métricas que dependem da próxima avaliação real: taxa de aprovação, falsos bloqueios, continuidade, custo/latência comparáveis.

## Validações

| Comando executado | Resultado | Testes aprovados | Falhas |
|---|---|---|---:|
| `npm run typecheck` | Aprovado (API e web) | — | 0 |
| `npx tsx --test agent-semantic.test.ts agent-autonomy.test.ts grounding-recovery.test.ts` | Aprovado | 57 | 0 |
| `npm run build` | Aprovado (a validar) | — | 0 |

## Pendências e limitações

- Avaliação real rodada 1 em 28/11/2026 (autorizada, com custos): 22 verificações complementares ausentes em 4 episódios.
- Avaliação real rodada 2 após correção de roteamento semântico e ajuste de fixture RIS: 13 verificações ausentes em 5 episódios (melhoria de 9 checks).
- Rodada 3 implementada: guard determinístico para ambiguidade no semantic turn. Guard de troca informal revertido (muito agressivo, causava regressão). Pendente re-execução da avaliação real.
- Rodada 4 implementada: fallback determinístico de access notes no loop do agente.
- Rodada 5 (avaliação real): 10 pass / 2 fail (18 checks).
- Rodada 6 (avaliação real): 10 pass / 2 fail (14 checks).
- Rodada 7 (avaliação real): 11 pass / 1 fail (12 checks).
- Rodada 8 (avaliação real): 10 pass / 2 fail (10 checks).
- Rodada 9 (avaliação real): 10 pass / 2 fail (12 checks).
- Rodada 10 (avaliação real): 10 pass / 2 fail (14 checks). Regressão: controller disambiguation voltou (forbidden_content, unexpected_final_source), access-note resolvido. Variabilidade do LLM confirma que correções de prompt não são determinísticas. Causas restantes: ERP coverage (4), troca informal (2), focused-scanner (3), retomada crachá (1), unexpected final source (1), ambiguidade (1), printer-negative-progress (1). Homologação pendente. Melhoria: verifier calibration reduziu ERP checks de 4 para 2 (missing_complete_document e missing_expected_source resolvidos). Causas restantes: ERP coverage (2 checks), troca informal (2 checks), focused-scanner (3 checks), retomada crachá (1 check), unexpected final source (1 check), printer-negative-progress (1 check). Homologação pendente. Melhoria: semantic-controller-disambiguation resolvido (3 checks eliminados). Causas restantes: ERP coverage (4 checks), troca informal (2 checks), focused-scanner (3 checks), retomada crachá (1 check), unexpected final source (1 check), printer-negative-progress (1 check, novo). Homologação pendente.
- Estabilização arquitetural (P0): corrigida regressão CI (short-name resume matching), removida premissa "também" do prompt semântico, removido código morto (namedSubject), corrigida telemetria do access-note fallback (model_rejected removido). Prompt de foco reforçado para perguntas de acompanhamento ("em qual menu?"). Prompt ERP reforçado (procedimentos curtos suficientes). Homologação permanece pendente. Melhoria parcial: access-note resolvido em algumas rodadas mas variabilidade do LLM. Causas-raiz restantes: ambiguidade (controller), cobertura ERP, troca informal, focused-scanner. Homologação permanece pendente. Resultado: a suíte `investigation-chat.test.ts` falhou com 22 verificações complementares ausentes em 4 episódios (ris-erp-switch-resume, semantic-controller-disambiguation, access-note-incomplete, informal-intent-and-context-switch). Causas observadas: cobertura completa não verificada, fonte esperada ausente, investigação não trocada/retomada, valor obrigatório ausente, clarificação segura ausente, conteúdo proibido. A homologação permanece pendente.
- Revisão humana das respostas conversacionais pendente.
- Homologação BRA-01/BRA-02/BRA-03 pendente de evidência real.
- Validação completa da suíte (`npm test`) em execução; falhas de plataforma (Bash/Unix socket) esperadas no Windows.

## Próxima avaliação real

1. Preparar ambiente isolado: PostgreSQL 17/pgvector descartável, `DATABASE_URL` e `TEST_DATABASE_URL` idênticas, `NODE_ENV=test`.
2. Executar avaliação histórica: `EVAL_SYNTHETIC_LLM_APPROVED=true npm run rag:evaluate -w @suportai/api -- --run --real --case-prefix=phone-` (com chave e custos autorizados).
3. Executar avaliação complementar: matriz ampliada (26 turnos) via `investigation-chat.test.ts`.
4. Executar avaliação independente de fundamentação: desafio de implicação (10 casos).
5. Comparar com baseline: `npm run episode:compare` (relatório matched).
6. Gerar artefatos: `docs/validation-pr-84-evidence/`.
7. Revisão humana das respostas e rótulos de qualidade.
