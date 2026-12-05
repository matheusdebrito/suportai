# Contrato de prompts do SuportAI

Extração incremental dos templates fixos para `apps/api/src/agent-prompts.ts`. Preserva os textos especializados anteriores, com explicitação da fronteira de confiança na geração.

| Responsabilidade | Templates |
|---|---|
| Interpretação, consulta e observações para memória | semanticInterpreter |
| Investigação, seleção e geração | generation, adaptiveSupport, plannedSupport |
| Composição fundamentada | evidencePlanning |
| Revisão de evidências | groundingReview, groundingRecovery, sourceAlignedReview, plannedReview |
| Entailment textual | entailment |
| Segurança de perguntas e mensagens sociais | dialogueReview |
| Intenção editorial | editorialIntent |

A memória continua subordinada à validação semântica e ao backend. Não há uma nova chamada por responsabilidade.

## Montagem e versionamento

`buildInitialAgentMessages` recebe políticas do servidor e contextos previamente autorizados e sanitizados. Preserva a ordem e a janela de oito mensagens. Memória, interpretação, investigação, histórico e objetivo não entram no system. `withAuthorizedEvidenceCatalog` acrescenta a política fixa de composição ao system e envia o catálogo autorizado como JSON de dados. O loop continua podendo consultar ferramentas dentro dos limites vigentes. A montagem não concede acesso nem substitui filtros, revalidação ou proteção de credenciais.

`promptManifest()` gera SHA-256 de cada um dos 12 templates e do manifesto ordenado. `PROMPT_CONTRACT_IDENTITY` acompanha as métricas do agente sem conteúdo de conversas. A identidade cobre templates fixos, não toda a execução, schemas de ferramentas ou configuração do modelo. Políticas dinâmicas e instruções de reparo permanecem nos respectivos componentes. Revisar versão ao alterar comportamento.

## Validação

- `node --import tsx --test apps/api/src/agent-prompts.test.ts` na raiz com dependências existentes.
- `npm run typecheck`, `npm test`, `npm run build` e CI.
- Preservar regressões de interpretação, recuperação, grounding, memória, prévias e segurança.
- Comparação real somente com autorização, corpus sintético, baseline, modelo e orçamento controlados.

Sem alteração de provedor, modelo, thresholds, top-k, estratégia de ingestão, migrations ou permissões.

## Revisão v2 (Luna)

A identidade fixa passa a `suportai-prompts-v2`. Os quatro templates de interpretação, planejamento, revisão e implicação foram reorganizados por responsabilidade, sem novos passos de modelo. O contexto da revisão contém objetos separados de decisão e investigação, sem transformar a consulta reformulada em requisito. O catálogo continua sujeito à autorização; a ferramenta de composição restringe referências de ficha de acesso a valores literais quando o catálogo tem até 200 IDs. A validação local e independente continua obrigatória. A qualidade semântica depende de nova avaliação real.

## Revisão v3 — LUNA-12 a LUNA-15

O contrato fixo passa a `suportai-prompts-v3`; continuam 12 templates. A composição nomeia a operação inteira pedida e cita contexto material explicitamente, sem inferir ações a partir de títulos. A revisão independente usa `planned_grounding_review_v5`, com profundidade do turno explícita, cobertura categórica e lacunas documentadas rastreáveis. Decisões contraditórias/referências inválidas são rejeitadas; nenhum resultado negativo vira aprovação automática. A auditoria recebe pares ordenados de citação e contexto identificador nos caminhos planejado e legado. Relato provisório durante reparo não é estado persistido nem evidência técnica; a nova proposta exige revisão integral. Nenhuma chamada de modelo adicional.

## Revisão v4 — separação de prova textual e decisão semântica

`suportai-prompts-v4` mantém os 12 templates. A revisão de código em `d7f4ba4` identificou que literalidade e presença de fragmentos estavam sendo usadas para converter incerteza/omissão em aprovação. O contrato v5 de revisão permanece estrito: aplicabilidade, escopo, cobertura, segurança e relevância precisam de decisão positiva independente. A prova literal inteira e em ordem é somente diagnóstico; composição literal exige todas as citações contíguas na mesma passagem, sem ignorar frases curtas. Reconstruções são novas propostas sujeitas à revisão, não aprovação. A interpretação recebe somente a pergunta pendente elegível da investigação ativa e autorizada; respostas curtas não podem escolher outro ID, e sim/não não inferem sucesso/falha automaticamente. O modelo continua responsável pelo significado e pelo objetivo do turno.

## Revisão v5 — condição prévia e continuidade entre sintomas

`suportai-prompts-v5` mantém os mesmos 12 templates e o contrato de revisão `planned_grounding_review_v5`. Acrescenta duas regras explícitas: (1) no atendimento guiado, quando a fonte condiciona a ação a uma confirmação anterior (`antes de`, `somente se`, `caso`), o turno pergunta apenas a condição e não recomenda a ação dependente na mesma unidade; (2) um sintoma ou objetivo diferente, ainda que no mesmo ambiente ou acompanhado de "também", abre uma nova investigação e não reutiliza o ID por coincidência de ambiente. A versão do contrato muda porque o hash dos templates muda; relatórios de v4 permanecem históricos e não são comparáveis como se fossem v5.

## Revisão v6 — condição prévia como etapa guiada

`suportai-prompts-v6` mantém o contrato de revisão `planned_grounding_review_v5` e acrescenta ao revisor uma regra de progresso: quando a próxima etapa documentada é a confirmação de uma condição/pré-requisito, ela é a etapa atual — `applicability: applicable` e a pergunta sobre ela é progresso válido; não marcar `untracked_progress` nem exigir a ação dependente no mesmo turno. A decisão continua independente; o servidor apenas deixa de tratar a condição como pergunta não rastreada. Relatórios v5 permanecem históricos e não são comparáveis como v6.

## Revisão v7 — condição da etapa atual versus etapa posterior

`suportai-prompts-v7` corrige o escopo temporal da regra anterior: uma condição que nomeia uma etapa posterior (“antes da calibração”, “ao final”, “depois de”) pertence àquela etapa, não à etapa inicial. O revisor não deve exigir essa condição nem marcar a etapa inicial como incerta por causa dela. A mudança é geral, baseada no texto documental, e não em equipamento ou fixture.

## Revisão v8 — condição como etapa guiada explícita

`suportai-prompts-v8` adiciona a marca estrutural `condition:true` na unidade de instrução que representa a confirmação de uma condição documentada. O revisor trata essa unidade como a etapa atual (`applicability: applicable`) e a pergunta sobre ela como progresso válido, sem `untracked_progress` e sem exigir a ação dependente no mesmo turno. A marca é produzida pelo servidor no rebuild guiado; o gerador comum não a emite.
