# SA00.4/SA00.5 — Caracterização complementar

**Base:** 3e60876, manifesto [BASELINE-SA00.json](BASELINE-SA00.json). Não houve alteração de código de produção nesta entrega.

- `apps/api/src/sa00-characterization-fixtures.ts`: 22 casos de desenvolvimento e 3 de segurança; expectativas explícitas da matriz (dado, pedido indireto, configuração, fontes concorrentes, criação/replay, falhas e domínio não TI). D12 holdout independente permanece reservado ao avaliador após congelamento; Q23-dev é apenas desenvolvimento. Corpus histórico não editado. Labels semânticos não são checks lexicais nem um resultado de avaliação real.
- `apps/api/src/sa00-characterization.test.ts`: 7 testes determinísticos, incluindo LF/CRLF, renderização exata, marcadores, candidatos já autorizados, tabela, domínio não TI, desfechos do interpretador e referência não emitida. A suite usa runner Node existente. Não testa escolha semântica de documentos com modelo real nem autorização SQL usando candidatos sintéticos.
- K08/K09, F01–F04, S01/S03 têm expectativas registradas, mas os testes específicos de integração/falha ainda precisam ser adicionados. O CI anterior comprova somente a cobertura histórica. Para SA00.4 concluir, validar os novos testes no SHA candidato e completar a caracterização de escrita/falha/ACL em banco isolado. Não alterar labels históricos.

## SA00.5 — Primeiras causas verificadas estaticamente

| Achado | Estágio inicial | Evidência de código no SHA congelado | Teste / próximo passo |
|---|---|---|---|
| A03/F05 | interpretação → adaptação HTTP | semantic-turn.ts retorna invalid/unavailable/budget separadamente; chat.ts transforma todos na mesma pergunta de assunto e stopReason provider_failure. Uma falha do provedor durante reparo também retorna invalid com reason provider_error. | Testes unitários caracterizam desfechos inferiores. Nova regressão HTTP deve exigir falha técnica explícita, nenhuma seleção lexical, nenhuma escrita de investigação, stopReason coerente com orçamento; não mudar ambiguidade real. |
| A02/F01–F03 | ingestão / recuperação | worker.ts captura falha e grava null; worker-jobs.ts marca READY; retrieval.ts captura falha de embedding e retorna resultado lexical sem diagnóstico. READY pode significar prontidão lexical válida, não cobertura vetorial. | Caracterizar modo disabled, falha total/parcial e hit/miss lexical; conservar ACL e modo offline legítimo. Não mudar ranking antes de medição. |
| A05/K08–K09 | persistência / entrega | chat.ts devolve pendingActions:[] no replay de resposta válida; mensagem sem resposta retorna 409. agent.ts prepara prévia em unidade separada. | Reproduzir perda de resposta, expiração e revogação em rota real/banco descartável. Sem duplicar efeitos. Não ampliar contrato de escrita sem testes. |
| A04/Q11 | recuperação de candidatos | retrieval.ts limita candidatos por chunk antes de sanitizar/rerank. Teste novo apenas prova preservação das alternativas quando ambas já chegam ao reranker. | Medir perda no pool SQL em corpus autorizado global; risco ainda não reproduzido. |
| A18/Q01–Q02 | profundidade/aplicabilidade | contrato atual favorece guided para ajuda operacional inicial; notação literal preservada na camada de composição. | Avaliação real comparável necessária para demonstrar falha de objetivo. Não hardcode VPN. |

Nenhuma eficácia semântica ou frequência de falha inferida desses testes. Não houve chamadas pagas, alterações de modelo, migrations ou deploy.

## Evidência incremental

- CI [46547607295](https://github.com/matheusdebrito/suportai/actions/runs/46547607295), SHA `0144929`: 478 testes, 472 aprovados (incluindo os 7 novos), 0 falhas, 6 opt-in ignorados; E2E 3/3. Auditoria de dependências [46547607426](https://github.com/matheusdebrito/suportai/actions/runs/46547607426) aprovada.
- Três novas caracterizações: F05 via rota/DB preserva memória e impede geração; K08/K09 usa fixture de turno persistido, prova replay, recuperação autorizada no histórico, expiração e ausência de duplicação; F01–F03/S01 usa artigos sintéticos com embedding NULL, busca lexical e exclusão de restrito. CI dessas novas provas pendente. Não prova falha do provedor de embeddings ou atomicidade da criação da prévia; não congela pergunta genérica/ausência de prévia como comportamento desejado. Casos F04 e S03 e injeção efetiva de falha permanecem para os contratos correspondentes.

- CI [46549246558](https://github.com/matheusdebrito/suportai/actions/runs/46549246558), SHA `e8b69e3`: 481 registrados, 475 aprovados, 6 opt-in skip, E2E 3/3. Todos os 10 testes complementares aprovados. A02 comprovado em código (catch silencioso) e caracterização de armazenamento lexical autorizado; SA01.1 injeta falha do provedor no caminho real de retrieval e distingue desfechos. SA00.4 conclui o corpus de desenvolvimento rotulado, não todas as avaliações reais; classificação causal continua aberta para semântica e outros achados.
