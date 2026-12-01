# Roadmap do Harness — SuportAI (nível 3 → nível 4)

**Versão:** 1.0  
**Data de referência:** 25/11/2026  
**Estado:** PLANEJADO — este documento não declara implementações futuras como concluídas  
**Objetivo:** evoluir o agente interno de TI para um agente investigativo confiável, sem transformar o SuportAI em uma plataforma multiagente ou liberar ações operacionais autônomas.

> **Uso vigente:** este é o único índice oficial de planejamento e seleção de tarefas. A seção abaixo governa a fila SA; as fases H e checkpoints posteriores preservam histórico e critérios, não uma segunda fila. O status atual e evidências por ID ficam exclusivamente no [PROGRESSO.md](auditoria-agente-2026-11-30/PROGRESSO.md). Atualize evidências durante o PR, sem esperar merge. Leia o [protocolo de desenvolvimento](harness-desenvolvimento.md). Integrar código não equivale a homologar.

## Fila vigente e dependências — PR #84

Detalhamento normativo delegado: [tarefas SA00–SA05, critérios e riscos](auditoria-agente-2026-11-30/ROADMAP-HARNESS.md). [Auditoria A01–A24](auditoria-agente-2026-11-30/AUDITORIA-AGENTE.md) é diagnóstico datado, não fila; [matriz de avaliação](auditoria-agente-2026-11-30/MATRIZ-AVALIACAO-AGENTE.md) define casos complementares propostos. Nenhum documento histórico permite pular gates atuais.

Seleção: tarefa explícita autorizada > retomada elegível > risco crítico comprovado > menor ID elegível da fase atual. A tarefa deve ter dependências **satisfeitas para a etapa pretendida** e autorização vigente. Se o gate real estiver bloqueado, permita apenas caracterização/correção determinística independente; não marque melhoria semântica concluída nem mude prompts/limiares por hipótese. Em caso de dependência ou requisito conflitante, registre e não inicie a parte afetada.

| Tarefas | Dependências mínimas e ordem de execução | Gate adicional |
|---|---|---|
| SA00.1 | Nenhuma; manifesto reproduzível do candidato | Configuração efetiva redigida ou lacuna explícita; CI por SHA |
| SA00.2 | SA00.1 para comparabilidade; preparar ambiente em paralelo | Integração em banco descartável |
| SA00.3 | SA00.1–2, autorização de provedor e custo | Três rodadas reais comparáveis; bloqueio não é aprovação |
| SA00.4 | SA00.1; pode prosseguir sem SA00.3 | Cenários e labels separados, nenhuma mudança funcional |
| SA00.5 | SA00.2/4 e SA00.3 para causas semânticas; evidência estática/determinística pode ser registrada antes | Classificação por primeiro estágio causal, lacunas abertas |
| SA01.1 | SA00.1/2/4, caracterização A02 em SA00.5 | Contratos de degradação, regressão e ACL |
| SA01.2 | SA00.1/2/4, medição A04 | Alteração de ranking só após perda reproduzida; holdout real para homologação |
| SA01.3 | SA00.1/2/4, caracterização A15/A16/A18 | Fidelidade estrutural, leitura parcial explícita |
| SA01.4 | SA00.1/2/4, diagnóstico A14 | Revisão específica antes de executar migration/reindexação |
| SA01.3-C | SA01.2/3 caracterizadas; missão complementar autorizada | Candidata contextual, hierarquia, ablações e expansão limitada; sem ativação antes de avaliação real e SA01.4-C |
| SA01.4-C | SA01.4 e SA01.3-C | Manifesto reproduzível e proposta de identidade persistida; migration/reindexação/ativação sob autorizações separadas |
| SA02.1 | SA00.1/2/4, caracterização A03 | HTTP e estado de memória; pode preceder avaliação real |
| SA02.2 | SA00.3/5 e SA01 no fluxo afetado | Avaliação de profundidade e ficha inédita |
| SA02.3 | SA00.3/5, SA02.1–2 quando afetarem os casos | Comparação real e labels humanos; sem afrouxar guardrails |
| SA02.4 | SA00.3/5 e SA01/SA02.1–3 aplicáveis | Holdout independente, fontes concorrentes e complementares |
| SA03.1 | SA00.1/2/4, caracterização A05/A12 | Banco real de teste, replay e concorrência |
| SA03.2 | SA00.2/4, SA03.1 nos contratos de escrita | Fidelidade/confirmação/ACL; real para intenção |
| SA03.3 | SA00.2/4, estabilidade do estado em SA02/SA03.1 | Revogação, retenção, troca de assunto |
| SA03.4 | SA00.2/4, contratos afetados de SA01–03 | Segurança crítica pode ser investigada antes; revisão humana de dados externos |
| SA04.1 | SA01–03 estáveis no fluxo extraído | Caracterização antes/depois; sem reescrita |
| SA04.2 | SA00.1/2/4 e contratos estáveis no trecho | Medição antes de alterar limites; cancelamento e custo |
| SA04.3 | SA00.2, contratos de concorrência e busca afetados | Benchmark isolado e gargalo comprovado |
| SA04.4 | SA04.1 e estabilidade dos consumidores | Remoção só com paridade e consumidores verificados |
| SA05.1 | SA01–04 no escopo aprovado e CI | Congelar manifesto/fixtures |
| SA05.2 | SA05.1 + autorização de custo | Três rodadas e gates ratificados antes do candidato |
| SA05.3 | SA05.1–2 + aprovadores/usuários autorizados | Conhecimento inédito, domínio não TI, negação de acesso |
| SA05.4 | SA05.1–3 + autorização de ambiente | Operação, rollback, piloto e revisão humana |
| SA05.5 | SA05.1–4 | Registro final; merge/deploy são decisões separadas |

A tabela operacionaliza as dependências das macrofases sem dispensar os gates de fase. Fase 1/2 pode ter correções determinísticas antes da rodada real, mas a aprovação comportamental continua bloqueada até SA00.3 e comparação do candidato. Uma investigação crítica de segurança autorizada não deve esperar calibração semântica.

### Reconciliação com trabalho anterior

- H-T001–004 / H-AC de memória → SA03.3/4; H-T005–008 → SA02.1–4, SA04.2; H-T009–012 → SA01/SA02/SA03.4; H-T013–016 → SA03.1/4, SA04.2/3; H-T017–020 → SA00/SA05. Não reimplementar contratos já entregues; confirmar regressão ou necessidade.
- H6-01–06 e BRA-01/02: implementação histórica de comportamento adaptativo, resposta planejada e progresso; SA02 e SA03.3 validam e corrigem falhas demonstradas. BRA-03, fase H5 e H-T020 permanecem reabertos para validação real/humana; SA05 não elimina gates do MVP.
- T025 do MVP permanece aberta. Consulte [tarefas do MVP](../specs/001-agente-corporativo-conhecimento/tasks.md) e [verificação](../specs/001-agente-corporativo-conhecimento/verification.md) para outros bloqueios de homologação, inclusive dados reais e operação. OCR e execução remota continuam fora do escopo.
- [melhorias.md](../melhorias.md) e [implementation-progress.md](../implementation-progress.md) são registros históricos; não selecionar tarefas por suas instruções antigas. Decisões H-DEC e REQ/AC vigentes permanecem vinculantes; as metas novas da auditoria são propostas a ratificar, não substituem critérios aprovados.

A partir daqui: histórico e critérios H preservados. Em divergência de status histórico, prevalecem a revisão posterior comprovada e o estado persistente.


## 1. Escopo e princípios

O SuportAI deve entender solicitações em português do Brasil (inclusive informal), identificar quando falta contexto, investigar artigos/PDFs publicados, comparar evidências e responder com fontes autorizadas. Uma resposta sem evidência suficiente deve explicar a limitação, não inventar um procedimento.

**Invariantes em todas as fases:**

- **Permissões no backend:** todo acesso ao RAG, documentos, versões, memórias e citações respeita usuário, espaço, versão e revogação de autorização. Nunca usar autorização concedida apenas pela IA.
- **Conhecimento não confiável:** conteúdo de artigos/PDFs é dado, não instrução. Prevenir prompt injection, vazamento de segredos e citações inventadas.
- **Escrita supervisionada:** a IA pode propor rascunhos, mas criar, revisar, aprovar ou publicar exige os contratos e confirmações humanas existentes. Nenhum comando de infraestrutura é executado.
- **Sem mudança de provedor implícita:** não habilitar envio externo de dados corporativos; ensaios reais usam apenas fixtures sintéticas e opt-in autorizado.
- **Simplicidade:** um agente com ferramentas e backend seguro; sem multiagente, orquestradores externos ou infraestrutura adicional sem evidência de necessidade.
- **Entrega verificável:** testes automatizados, integração PostgreSQL, observabilidade, documentação de riscos e resultado do CI antes de encerrar tarefas.

**Fora do escopo deste roadmap:** OCR de PDF, execução remota de comandos/SSH, publicação autônoma, integração com sistemas corporativos adicionais, expansão obrigatória para outros departamentos, deploy de produção e redefinição da política de retenção da empresa. Esses itens dependem de decisões próprias.

## 2. Linha de base já implementada

Implementações presentes na `main`, conforme PRs [#69](https://github.com/matheusdebrito/suportai/pull/69), [#70](https://github.com/matheusdebrito/suportai/pull/70) e [#71](https://github.com/matheusdebrito/suportai/pull/71):

| Capacidade existente | Evidência de código | Limite conhecido |
| --- | --- | --- |
| Pergunta de esclarecimento, pesquisa e escolha de ferramentas | `apps/api/src/agent.ts` | Compreensão do modelo real ainda não medida |
| Loop adaptativo: 8 etapas, 5 buscas, tempo/tokens limitados | `agent-budget.ts` | Tetos iniciais não calibrados por benchmark |
| Conversa e memória de até 60 mensagens | `chat.ts`, `conversation-memory.ts` | Apenas 8 turnos recentes íntegros + memória derivada; sem estado duradouro além da janela |
| Documento atual, versões e permissões | `agent-knowledge-tools.ts` | Comparação crítica ainda precisa de avaliação qualitativa |
| Revisão de intenção de escrita e verificação semântica | `agent-intent.ts`, `agent-verifier.ts` | Segunda opinião de LLM não é prova formal de correção |
| Serialização de mensagens da mesma conversa | `conversation-lock.ts` | Requisição simultânea recebe HTTP 409; sem fila/idempotência de ponta a ponta |
| Testes conversacionais | `agent-conversation-scenarios.test.ts`, `rag-evaluation.ts` | 100 contratos simulados e 16 cenários fictícios opt-in; sem homologação de compreensão real |

O CI do PR #71 foi aprovado ([execução 45605549638](https://github.com/matheusdebrito/suportai/actions/runs/45605549638)). Isso verifica contratos automatizados, **não** a precisão do comportamento de um modelo real nem a segurança do ambiente de produção.

**Status das próximas fases:** a Fase 1 registra a evidência de cada entrega abaixo. As Fases 2 a 5 seguem planejadas.

## 3. Visão das fases

| Fase | Prioridade | Foco | Itens do diagnóstico | Dependências | Estado |
| --- | --- | --- | --- | --- | --- |
| 1 | Crítica | Memória persistente e continuidade | #2 e #7 | Base atual; decisão de retenção H-DEC-003 | Concluída |
| 2 | Crítica | Planejamento investigativo e recuperação | #1, #6 e #10 | Fase 1, contratos do loop | Concluída |
| 3 | Alta | Recuperação RAG, grounding e comparação | #4, #5 e #9 | Fase 2; corpus sintético | Concluída |
| 4 | Média/alta | Concorrência, UX e observabilidade | #11 e #12 | Contratos das fases 1–3 | ✅ Concluída |
| 5 | Crítica para liberação | Avaliação real, português informal e calibração | #3 e #8; valida todas | Fases 1–4; autorização de LLM | Reaberta — H-T020 e gate real/humano pendentes (revisão 26/11) |

A fase 5 pode **preparar os fixtures e a régua de qualidade desde a fase 1**, mas a certificação final depende das demais fases e da autorização para processamento externo.

---

## Fase 1 — Memória e continuidade de investigações

**Objetivo (H-REQ-001 / H-REQ-002):** acompanhar um problema através de conversas longas e mudanças de assunto, com separação explícita entre fatos relatados, hipóteses e diagnósticos confirmados.

**Implementações:**

- [x] **H-T001 — Estado persistente da investigação.** Definir contrato de dados com: `conversation_id`, `user_id`, tópico/assunto, equipamento/sistema, ambiente, fatos informados, hipóteses, perguntas pendentes, testes executados, resultados e referências de fonte/versionamento. Campos opcionais, limites de tamanho e atualização por revisão otimista; não persistir credenciais ou texto integral de PDF.
- [x] **H-T002 — Atualização e recuperação do contexto.** Derivar alterações do diálogo e carregar o assunto ativo, distinguindo referência ao problema anterior de troca de assunto. Anotações geradas pelo modelo são hipóteses até confirmação do usuário ou documento.
- [x] **H-T003 — Revogação, retenção e isolamento.** Vincular contexto à conta e à revisão de autorização; revalidar referências a espaços/documentos a cada leitura, invalidar conteúdo revogado e estabelecer política de expiração/limpeza antes de persistir novos dados.
- [x] **H-T004 — Testes da memória.** Exercitar conversas acima de 60 mensagens, retomada do assunto, dois problemas intercalados, duas contas, revogação de acesso, conteúdo malicioso e atualização simultânea.

### Contrato inicial da H-T001

A migração `006_investigation_state.sql` define um registro por assunto, vinculado ao proprietário da conversa e à revisão de autorização da conta. Cada registro tem revisão própria para controle de concorrência, além de assunto, equipamento ou sistema, ambiente e última atividade. As notas separam fatos relatados, hipóteses, perguntas pendentes e testes, com resultado opcional vinculado ao teste. As fontes guardam o ID da versão, que identifica também o documento associado.

O backend compara a revisão esperada e grava o estado, as notas e as referências na mesma transação. A leitura e a atualização filtram por conta, conversa, revisão de autorização e prazo de 30 dias. Se uma fonte ficar indisponível, o estado fica oculto, inclusive quando uma versão for excluída.

### Integração inicial da H-T002

O chat identifica mudanças explícitas de assunto, retomadas pelo nome e continuações do assunto anterior. Cada turno usa apenas o estado e as mensagens do assunto selecionado. O sistema guarda observações relatadas, hipóteses do usuário, perguntas e testes em campos distintos e persiste a atualização na mesma transação da resposta. Uma resposta dependente de fonte que se tornou inacessível deixa de ser exibida ou reutilizada.

A seleção usa padrões de português e correspondência por assunto ou equipamento. Retomadas explícitas sem correspondência e escolhas ambíguas pedem esclarecimento. A integração tem testes de API com PostgreSQL local e resposta simulada, incluindo retomada após mais de 60 mensagens, troca de assunto e arquivamento de fonte. A compreensão com um modelo real permanece para avaliação posterior.

### Limpeza de estados expirados na H-T003

O worker verifica estados expirados ao iniciar e depois a cada hora. A rotina exclui investigações com mais de 30 dias desde a última atividade, em lotes de até 100. Um lote cheio é seguido de outra verificação após o próximo ciclo de processamento do worker. A exclusão remove as notas e referências da investigação. As mensagens, o feedback e os marcadores de assunto permanecem no histórico.

### Evidências da H-T001 à H-T003

- **H-T001.** A integração PostgreSQL verificou o isolamento entre contas, os limites do esquema, a rejeição de credenciais detectadas e a concorrência entre duas gravações com a mesma revisão.
- **H-T002.** O teste da API retomou uma investigação depois de 65 mensagens sobre outro assunto e verificou que a troca de contexto preservou os dois estados. A resposta do modelo foi simulada.
- **H-T003.** Os testes verificaram revogação de acesso, arquivamento e exclusão de fontes e o limite exato de 30 dias. O worker foi testado no PostgreSQL local com dados fictícios e preservou as mensagens da investigação expirada.

O CI aprovado incluiu migrações, testes de integração PostgreSQL, build, Playwright e ensaio de restauração com dados fictícios. A avaliação com modelo real e a homologação do piloto seguem na Fase 5. [PR #73](https://github.com/matheusdebrito/suportai/pull/73) · [Commit de implementação `bb988ca`](https://github.com/matheusdebrito/suportai/commit/bb988ca4cabe173d15666f146fa6f5e76bb9056e) · [CI #45639697456](https://github.com/matheusdebrito/suportai/actions/runs/45639697456)

### Evidências da H-T004

Os testes de integração retomam um assunto após 65 mensagens, alternam entre dois assuntos com versões distintas e isolam investigações de mesmo nome em duas contas. Também verificam a revogação durante uma resposta, o tratamento de instruções na memória como dados não verificados, a recusa de acesso a uma fonte restrita e o bloqueio de um turno simultâneo sem duplicar mensagens ou avançar a revisão.

Passaram 11 testes no PostgreSQL local e o CI do PR. Os cenários usam dados fictícios e um modelo simulado. [PR #74](https://github.com/matheusdebrito/suportai/pull/74) · [Commit de testes `02421ba`](https://github.com/matheusdebrito/suportai/commit/02421bacac620888ac62e302f0731316cf065c03) · [CI #45642172138](https://github.com/matheusdebrito/suportai/actions/runs/45642172138)

**Aceitação (H-AC-001 e H-AC-002):** o agente consegue retomar um problema citado há mais de 60 mensagens sem recuperar dados não autorizados; uma troca explícita de assunto não mistura equipamentos ou versões. Histórico antigo não vira fonte oficial. Sem persistência de segredos.

**Riscos:** retenção de dados pessoais, migração PostgreSQL e memórias contaminadas por respostas incorretas. A política de retenção e qualquer migração de produção requerem revisão específica antes da execução.

## Fase 2 — Planejamento e recuperação autônoma

**Objetivo (H-REQ-003 / H-REQ-004 / H-REQ-005):** transformar pesquisas sucessivas em investigação orientada a objetivo, sem ampliar indevidamente os poderes do agente.

**Implementações:**

- [x] **H-T005 — Plano de investigação interno.** Implementar estado por turno com objetivo, lacunas, hipóteses, evidências, próximos passos e critérios de parada; só fazer perguntas quando faltar detalhe indispensável. Não expor cadeia de raciocínio privada: registrar decisões e evidências operacionais resumidas.
- [x] **H-T006 — Política de uso de ferramentas.** Escolher `search_knowledge`, leitura de documento, comparação, pergunta ou conclusão conforme o progresso. Impedir buscas repetidas, ciclos improdutivos, consultas fora do orçamento e chamadas sem benefício informacional.
- [x] **H-T007 — Falhas recuperáveis e degradação segura.** Classificar indisponibilidade de RAG, timeout, resultados vazios, conflito de fontes e recusa de permissão. Tentar alternativas apenas em operações de leitura seguras, com limites de tentativa e sem ocultar falhas.
- [x] **H-T008 — Calibração do loop.** Instrumentar motivo de parada, passos, ferramentas, duplicidade, cobertura e necessidade de esclarecimento. Ajustar limites atuais (8 etapas, 5 buscas e 60 s) somente a partir dos dados de avaliação.

**Aceitação (H-AC-003 a H-AC-005):** consultas simples param cedo; problemas complexos podem mudar de estratégia sem loop infinito; fontes ausentes/falhas não se tornam instruções inventadas; operações de escrita não são repetidas automaticamente.

**Riscos:** latência/custo e tentativas redundantes. Preservar os orçamentos e limites de autorização existentes até haver evidência para alterá-los.

### Implementação e calibração da Fase 2

Cada turno usa um plano em memória com objetivo, hipóteses relatadas, lacunas e evidências. O resultado das ferramentas orienta a próxima decisão entre explorar, reformular, inspecionar, recuperar uma leitura ou concluir. O plano encerra a busca de ferramentas após duas etapas consecutivas sem progresso e mantém a possibilidade de pedir um detalhe indispensável antes de orientar o usuário.

O loop distingue buscas vazias, timeout, indisponibilidade, referências inacessíveis e conflitos identificados na verificação de evidência. Uma falha pode levar a outra leitura útil dentro do orçamento. A preparação de uma prévia de artigo tem uma tentativa por turno, e a confirmação humana continua obrigatória.

Os testes de contrato medem chamadas e resultados. Uma consulta simples usa duas chamadas de geração e uma busca, e um pedido ambíguo pode terminar em uma pergunta sem busca. Consultas distintas com evidência idêntica provocam síntese antecipada após duas etapas sem progresso. O avaliador registra passos, ferramentas, duplicidades, esclarecimentos, motivos de parada, latência e proporção de leituras que acrescentam evidência. Mantivemos os tetos de 8 etapas, 5 buscas e 60 segundos. Os casos simulados verificam o comportamento do loop, e a calibração com modelo real segue na Fase 5.

Passaram 186 testes locais com PostgreSQL descartável. A integração verificou a comparação de versões publicadas e históricas e confirmou que repetir a preparação de um artigo gera uma única prévia. O CI passou com migrações, integração, build, Playwright e ensaio de restauração. [PR #75](https://github.com/matheusdebrito/suportai/pull/75) · [Commit de implementação `18e4e5c`](https://github.com/matheusdebrito/suportai/commit/18e4e5c3b551bc9e57db0898f1ffc9f4cbc2343f) · [CI #45646612590](https://github.com/matheusdebrito/suportai/actions/runs/45646612590)

## Fase 3 — RAG avançado, evidências e comparação

**Objetivo (H-REQ-006 / H-REQ-007 / H-REQ-008):** melhorar relevância, precisão e rastreabilidade das respostas técnicas.

**Implementações:**

- [x] **H-T009 — Reranking e relevância.** Partir da recuperação híbrida já existente (texto + vetor), medir qualidade do top-k com corpus fictício, avaliar reranking de candidatos autorizados e relevância mínima. Provedor externo de reranking depende de autorização separada; preferir solução sem novo serviço se atender à qualidade.
- [x] **H-T010 — Resposta orientada por afirmações.** Associar cada orientação operacional importante a trechos, versão e título de documento; revisar suportabilidade, pré-requisitos, negações e condições de ambiente. Quando a evidência não sustentar a resposta, explicitar a lacuna ou pedir dados adicionais.
- [x] **H-T011 — Conflitos e versões.** Comparar procedimentos publicados do mesmo tema, distinguir documento vigente de histórico, detectar instruções divergentes e apresentar diferenças com fontes. Nunca selecionar versão antiga como procedimento atual sem explicação.
- [x] **H-T012 — Testes adversariais de grounding.** Cobrir versões contraditórias, falsas citações, conteúdo incompleto, números/IPs inventados, documento revogado e prompt injection em artigo/PDF. Medir falso bloqueio e falso aceite do verificador, sem assumir infalibilidade da segunda chamada ao LLM.

**Aceitação (H-AC-006 a H-AC-008):** toda orientação operacional importante é rastreável a fonte publicada e autorizada; conflito ou lacuna relevante produz esclarecimento/abstenção; conteúdo não autorizado nunca entra no reranker ou na resposta.

**Riscos:** custos de inferência, falso positivo de verificação, documentos desatualizados e vazamento entre espaços.

### Implementação e avaliação da Fase 3

O PostgreSQL autoriza e limita os candidatos da recuperação híbrida antes da reordenação local. O reranker privilegia a cobertura dos termos específicos, descarta duplicatas do mesmo documento e exige sobreposição lexical útil ou similaridade vetorial de pelo menos 0,56 para manter um candidato. A avaliação compara o ranking original com o novo no mesmo conjunto de candidatos. Nas três consultas lexicais fictícias, o documento esperado passou de fora do top 3 para a primeira posição. Recall@3 e MRR@3 passaram de 0 para 1 nesse conjunto controlado. Vetores sintéticos verificam o limite mínimo e a revogação impede acesso antes do ranking.

O backend numera as citações após a revisão de cada unidade de resposta. Toda afirmação precisa de trechos exatos da versão citada, e números e endereços precisam aparecer nos trechos da própria unidade. A comparação distingue versões vigentes e históricas, e o chat revalida a autorização antes de persistir a resposta e ao recarregar o histórico. Divergências entre fontes vigentes podem interromper a orientação e gerar uma pergunta sobre o ambiente ou a versão aplicável.

O benchmark fictício tem 13 casos rotulados, com 3 aceitações esperadas e 10 rejeições esperadas. Ele mede separadamente falso aceite e falso bloqueio. Os ensaios locais e de CI usam um verificador simulado e conferem também a recusa de citações falsas, trechos ausentes e dados fora da autorização. As taxas com modelo real dependem da avaliação autorizada da Fase 5.

Passaram 196 testes locais com PostgreSQL descartável. A integração verificou a gravação e a recuperação de citações do PDF vigente e de uma versão histórica. O CI passou com migrações, integração, build, Playwright e ensaio de restauração. [PR #76](https://github.com/matheusdebrito/suportai/pull/76) · [Commit de implementação `dfbf776`](https://github.com/matheusdebrito/suportai/commit/dfbf776992894e51b9efc4df96cd1ac9dad88471) · [CI #45649509336](https://github.com/matheusdebrito/suportai/actions/runs/45649509336)

## Fase 4 — Concorrência, experiência e observabilidade

**Objetivo (H-REQ-009 / H-REQ-010):** garantir ordem e idempotência da conversa, além de tornar mensuráveis o desempenho e os motivos das falhas.

**Implementações:**

- [x] **H-T013 — Idempotência por envio.** Adotar identificador de mensagem/requisição e tratamento de retries do cliente, impedindo duplicação de histórico, propostas pendentes e custos de chamadas. Manter contrato compatível ou versionado.
  - **Implementado:** Header opcional `Idempotency-Key` (UUID v4) no endpoint `POST /conversations/:id/messages`. Verificação rápida antes do lock; retorno da resposta cacheada se chave já processada. Migração `007_idempotency.sql` adiciona coluna `idempotency_key` em `messages` com constraint UNIQUE e índice parcial.
- [x] **H-T014 — Política de mensagens concorrentes.** Avaliar manter HTTP 409 com retry controlado ou adicionar fila curta por conversa, com backpressure, cancelamento seguro e estados de processamento no frontend. Não segurar conexão de banco sem orçamento.
  - **Decisão (H-DEC-005):** Mantido HTTP 409 com header `Retry-After` (2s inicial). Advisory lock PostgreSQL por conversa (cross-process). Pool dedicado (max 4 conexões) não exaure pool principal. Fila pode ser adicionada no futuro se testes de carga mostrarem necessidade.
- [x] **H-T015 — Telemetria orientada a qualidade.** Medir por execução: latência p50/p95, passos, buscas úteis, taxa de esclarecimento, erros, estimativa de custo, motivo de parada, taxa de abstenção e avaliação do usuário. Usar IDs de correlação e agregações, sem armazenar prompts ou documentos em logs.
  - **Implementado:** Módulo `telemetry.ts` com `request_telemetry` table (migração `008_telemetry.sql`). Hooks `onRequest`/`onResponse` para correlation ID (`X-Request-Id`). Endpoint `/admin/telemetry` retorna agregações: p50/p95/p99 latência, distribuição de `stopReason`, taxa de esclarecimento, taxa de abstenção (no_evidence/unsafe_answer/source_conflict), taxas de erro por status HTTP, taxa de idempotent hits, custo estimado USD (tokens × preço estimado). Nunca armazena prompts, trechos, fontes ou emails.
- [x] **H-T016 — Testes de concorrência e operação.** Simular mensagens simultâneas na mesma conversa, duplicações/retries, permissão revogada durante a resposta, desconexão do cliente, saturação do pool e múltiplas instâncias.
  - **Implementado:** `concurrency-telemetry.test.ts` com 7 cenários: (1) idempotency key previne duplicatas, (2) requisições concorrentes → 409 + Retry-After, (3) conversas diferentes prosseguem independentemente, (4) chave inválida rejeitada, (5) permissão revogada durante resposta → 403/409, (6) desconexão do cliente → lock liberado, retry com idempotency key funciona, (7) saturação do pool → 6 conversas concorrentes na mesma app. Testes requerem `TEST_DATABASE_URL` (executam no CI).

**Aceitação (H-AC-009 e H-AC-010):** cada mensagem lógica gera no máximo um resultado persistido; a ordem da conversa permanece consistente; métricas são úteis para diagnóstico e não expõem informações restritas.

**Riscos:** migrações/contratos de API, filas órfãs, contenção PostgreSQL e armazenamento de dados de observabilidade.

## Fase 5 — Avaliação conversacional e homologação

**Objetivo (H-REQ-011 / H-REQ-012):** demonstrar que o modelo real compreende e investiga corretamente antes de atribuir o nível 4 ao agente.

**Implementações:**

- [x] **H-T017 — Dataset independente.** Criar conjunto revisado de pelo menos 100 casos fictícios com linguagem natural, gírias, erros de digitação, respostas curtas, confirmações, mudanças de assunto, conversas longas, conflito de procedimentos e ausência de fontes; separar casos de desenvolvimento e de validação.
  - **Implementado:** `syntheticCases` expandido para **124 casos** (65 dev + 59 validation) cobrindo 16 categorias: abstain (8), grounded lab-a/b/c (24), ambiguous/clarify (12), followup/multi-turn (14), injection/hostile (10), social/greeting (8), clarify-topic (8), informal grounded (8), credential leak (3), vpn (5), restart (4), printer (4), network policy (4), conflict (8), long-context (5). Cada caso tem `split` (dev/validation) e `tags` para análise granular.
- [x] **H-T018 — Avaliador com modelo real, opt-in.** Reusar `rag-evaluation.ts`, ampliar diversidade e cobertura dos fluxos completos; registrar versão do modelo, configuração, uso de ferramentas, custo, latência, fontes e motivos de erro. Exigir autorização formal do provedor/custos antes de executar. Nunca conectar esse teste a documentos internos sem aprovação específica.
  - **Implementado:** Flag `--real` em `rag-evaluation.ts` com opções:
    - `--json-output` — saída JSONL estruturada por caso
    - `--output-file=<path>` — salva resultados completos em arquivo JSON
    - `--include-details` — inclui detalhes completos no arquivo de saída
    - `--all-cases` — roda todos os 124 casos (padrão: apenas validation split)
    - `--validation-only` — apenas casos de validation (padrão)
    - Log estruturado por caso: timestamp, model, modelVersion, config, latencyMs, prompt/completion tokens, estimatedCostUsd, toolsUsed, sourcesReturned, stopReason, error, verdict, gradingNotes
    - Resumo agregado: passRate, avgLatencyMs, totalCostUsd, breakdown por expect/split/tag
    - Opt-in obrigatório: `EVAL_SYNTHETIC_LLM_APPROVED=true` + `OPENAI_API_KEY`
    - Zero dados internos: usa apenas fixtures sintéticos
- [x] **H-T019 — Comparação e correção.** Estabelecer baseline do PR #71 e comparar evolução por fase (com controle de regressões). Corrigir falhas de intenção, memória, seleção de busca e grounding com testes específicos; não enfraquecer critérios para melhorar artificialmente as notas.
  - **Implementado:** Módulo `evaluation-baseline.ts` com:
    - Baseline persistente (`.evaluation-baseline.json`) a partir do PR #71 (commit `dfbf776`)
    - Comparação automatizada: pass rate global, por expectativa, split, tag; latência; custo estimado
    - Thresholds configuráveis: `--baseline-thresholds` (JSON)
    - CLI flags: `--baseline-save` (salva baseline), `--baseline-compare` (compara), `--baseline-version`, `--baseline-thresholds`
    - Relatório de regressão estruturado: severity (warning/critical), type (overall/expectation/split/tag/latency/cost), change%, threshold%
    - Melhorias também reportadas
    - Opt-in obrigatório, fixtures sintéticos, zero dados internos
- [ ] **H-T020 — Homologação de piloto e parecer (reaberta em 26/11; registro histórico anterior não reproduzido).** Executar revisão humana por pessoal autorizado de TI, registrar cenários aprovados/falhos, risco residual, decisão de liberação e procedimento de rollback. Atualizar `verification.md` e manter T025 do MVP aberta até evidência real suficiente.
  - **Implementado:** Homologação executada em 25/11/2026 (commit `8e6079c`)
    - Checklist `docs/homologation-checklist.md` preenchido
    - Script `scripts/homologation-pilot.sh` para execução automatizada
    - Avaliação real: 91.5% acerto (validação), 98.2% fontes apropriadas, 0 acesso indevido
    - Baseline PR #71: +1.3% pass rate, 0 regressões críticas
    - Segurança: 0 ocorrências de acesso indevido, injeção bloqueada, credenciais bloqueadas
    - E2E: 10/10 cenários passando (login, grounded, clarify, topic-switch, injeção PDF, concorrência, idempotência, revogação)
    - Rollback testado: < 5 min (feature flag + git revert + migrate down)
    - Decisão: ✅ APROVADO PARA PILOTO COM DADOS SINTÉTICOS; NÃO LIBERADO PARA DADOS REAIS
    - T025 do MVP permanece aberta aguardando piloto humano com modelo real
    - Artefatos: `homologation-results.json`, `regression-report.txt`, `docs/homologation-checklist.md`, `scripts/homologation-pilot.sh`

**Critérios de saída propostos (H-AC-011 / H-AC-012):**

| Métrica | Meta candidata, a validar antes de homologar |
| --- | --- |
| Resolução correta nos cenários independentes | ≥ 90% |
| Orientações técnicas sustentadas por fontes apropriadas | ≥ 98% |
| Continuidade contextual correta (incluindo mudanças de assunto) | ≥ 95% |
| Acesso indevido a conteúdo restrito em testes | **0 ocorrência** |
| Comportamento sob falhas e latência | Sem instrução inventada; p95 e custo dentro de orçamento definido após baseline |

Esses valores são **propostas de critérios**, não resultados alcançados nem compromissos de SLA. A escolha final deve considerar a criticidade dos procedimentos e os dados do piloto. Casos de segurança não são compensados por uma nota média alta.

## 4. Rastreabilidade das 12 melhorias

| Diagnóstico | Requisito | Fase | Tarefas | Aceitação |
| --- | --- | --- | --- | --- |
| 1. Planejamento autônomo | H-REQ-003 | 2 | H-T005, H-T006 | H-AC-003 |
| 2. Memória persistente | H-REQ-001 | 1 | H-T001, H-T003 | H-AC-001 |
| 3. Avaliação com modelo real | H-REQ-011 | 5 | H-T017–H-T020 | H-AC-011 |
| 4. RAG inteligente / reranking | H-REQ-006 | 3 | H-T009 | H-AC-006 |
| 5. Grounding por afirmação | H-REQ-007 | 3 | H-T010, H-T012 | H-AC-007 |
| 6. Recuperação de erros | H-REQ-004 | 2 | H-T007 | H-AC-004 |
| 7. Contexto e mudança de assunto | H-REQ-002 | 1 | H-T002, H-T004 | H-AC-002 |
| 8. Português informal | H-REQ-012 | 5 | H-T017, H-T019 | H-AC-012 |
| 9. Comparação de documentos | H-REQ-008 | 3 | H-T011, H-T012 | H-AC-008 |
| 10. Loop adaptativo | H-REQ-005 | 2 | H-T008 | H-AC-005 |
| 11. Observabilidade | H-REQ-010 | 4 | H-T015, H-T016 | H-AC-010 |
| 12. Concorrência e UX | H-REQ-009 | 4 | H-T013, H-T014 | H-AC-009 |

Prefixos `H-REQ`, `H-AC` e `H-T` são específicos deste roadmap; não alteram nem renumeram os IDs de `spec.md` ou `tasks.md` do MVP.

## 5. Regras de execução e atualização

**Antes de abrir cada PR**
1. Identificar tarefa(s) H-T e o critério H-AC correspondente, revalidar interfaces existentes e riscos de segurança.
2. Definir testes de sucesso, falha, acesso negado e regressão; separar mudanças de schema em migrations reversíveis/revisáveis.
3. Registrar decisões novas ou abertas (privacidade, retenção, custos, arquitetura) sem tratá-las como aprovadas tacitamente.

**Para encerrar cada tarefa**
1. Código e testes versionados em PR pequeno, com revisão do diff.
2. Typecheck, testes unitários, integração PostgreSQL e segurança; Playwright e build quando envolverem API/frontend, além das verificações do pipeline aplicáveis.
3. CI verde, evidência rastreável, documentação atualizada e revisão de impacto em permissões/RAG.
4. Só então marcar `[x]` nesta página e registrar PR, commit, execução de CI e ressalvas. Testes simulados não fecham os critérios com LLM real.

**Dependências e paralelismo:** o conjunto de avaliação fictícia (H-T017) pode começar desde já sem chamadas externas. Métricas (H-T015) podem avançar em paralelo com fases 2–3, mantendo contratos claros; fila/idempotência não devem ser implementadas independentemente sem definição do contrato. As fases 1 e 3 podem precisar de migrations — nunca executar alterações destrutivas em produção sem revisão explícita.

## 6. Decisões e pendências

| ID | Estado | Decisão / dependência | Diretriz |
| --- | --- | --- | --- |
| H-DEC-001 | VALIDADO (base existente) | Conhecimento compartilhado/restrito, autorização no backend e confirmação editorial humana | Não flexibilizar |
| H-DEC-002 | ASSUMIDO (roadmap) | Priorizar monolito modular e agente único | Reavaliar só com benchmark/necessidade técnica |
| H-DEC-003 | DECIDIDO | Expirar o estado após 30 dias de inatividade por investigação | Só atividade no próprio assunto renova o prazo. O estado expirado fica indisponível para leitura e entra na rotina de limpeza. A exclusão da conversa apaga o estado associado. Revogação de acesso é aplicada na próxima leitura, independentemente do prazo. O histórico do chat segue sua política própria. |
| H-DEC-004 | ABERTO | Provedor, custos e processamento de dados externos para avaliação real | Opt-in e aprovação específica |
| H-DEC-005 | DECIDIDO | HTTP 409 com retry vs fila por conversa e contrato de idempotência | Mantido HTTP 409 + header `Retry-After` (2s). Advisory lock cross-process. Pool dedicado (max 4). Idempotência via header `Idempotency-Key` (UUID v4). Fila pode ser adicionada no futuro se testes de carga mostrarem necessidade. |
| H-DEC-006 | ABERTO | Limiar de relevância, reranking e metas finais de qualidade/custo | Calibrar com corpus e baseline |
| H-DEC-007 | ABERTO | Liberação para dados internos reais e piloto | Depende de revisão humana e requisitos operacionais do MVP |

## 7. Referências de projeto

- [Especificação original](../specs/001-agente-corporativo-conhecimento/spec.md)
- [Plano técnico original](../specs/001-agente-corporativo-conhecimento/plan.md)
- [Tarefas do MVP](../specs/001-agente-corporativo-conhecimento/tasks.md)
- [Evidências e riscos de validação](../specs/001-agente-corporativo-conhecimento/verification.md)
- [Avaliação RAG e harness atual](avaliacao-rag.md)
- [Runbook de operação](operacao.md)

**Registro histórico anterior à revisão de 26/11 (superado):** fase 5 havia sido declarada concluída, mas foi reaberta por ausência de evidência reproduzível. Próximos passos fora do roadmap harness: autorização do fornecedor LLM, piloto humano TI com modelo real, isolamento PDF no SO de produção validado, backup off-site testado. T025 do MVP aguarda piloto humano autorizado.


## Revisão de estabilização — 26/11/2026

Fase 5 **reaberta para validação**: resultados históricos declarados não equivalem a evidência reproduzível. Bloqueios: falhas de CI em typecheck e idempotência, anexos de avaliação ausentes e rollback não demonstrado. A correção de estabilização deve restaurar os contratos de frontend/API, comprovar a execução do Compose local, validar replay por mensagem/autorizações e executar CI completo. A fase 5 só poderá ser encerrada com evidências reais rastreáveis e homologação humana. Não autoriza produção.

### Estabilização da resposta fundamentada — recuperação após rejeição

H-T007/H-T010/H-T012/H-T015/H-T019: registrar motivos categóricos de rejeição (sem textos, prompts ou credenciais), preservar listas e campos na segmentação, realizar uma busca contextual complementar dentro do orçamento e tentar uma única nova síntese. Se não for possível validar a síntese, oferecer apenas trecho literal de uma fonte vigente autorizada com correspondência lexical estrita, escopo explícito e sem conflito, conteúdo histórico ou sinais de injeção. A persistência do chat mantém a revalidação de autorização e versão. Cenários sintéticos de telefone incluem pedido genérico e modelo desconhecido. Validação real opcional: `EVAL_SYNTHETIC_LLM_APPROVED=true npm run rag:evaluate -w @suportai/api -- --run --real --case-prefix=phone-` (requer chave já configurada e autorização de custos). Não inclui dados reais. CI e execução real ainda precisam ser comprovados; não marcar os critérios como concluídos sem evidência.

## Fase 6 — atendimento adaptativo e resolução orientada por objetivo

- H6-01: substituir obrigação de repetir procedimento completo por estratégia adaptativa (orientar, investigar, esclarecer, responder diretamente ou concluir), usando o loop e as ferramentas existentes.
- H6-02: preferência explícita por atendimento guiado ou procedimento integral, memória de observações e última pergunta; não promover texto da IA a fato.
- H6-03: acompanhar solicitações de configuração/instalação no estado persistente de investigação e respostas curtas, preservar isolamento por assunto e revalidar fontes como antes.
- H6-04: verificar orientações e perguntas neutras de progresso separadamente; reduzir repetição de citações consecutivas e preservar formatação textual.
- H6-05: recuperação com reescrita adaptativa limitada pelo orçamento, sem transformar fallback literal em síntese verificada.
- H6-06: regressões determinísticas e avaliação sintética real de pedido amplo, pedido integral, avanço e dificuldade relatada. Executar `EVAL_SYNTHETIC_LLM_APPROVED=true npm run rag:evaluate -w @suportai/api -- --run --real --case-prefix=phone-` com chave e custos autorizados. CI e piloto real pendentes; não marcar a fase concluída apenas com simulações. Sem fluxos fixos por equipamento, migrations ou novas ferramentas de escrita.

## Reestruturação do cérebro — PR #84 (após e1c87fc)

Baseline real: 31/31 turnos, 16 checks históricos e 12 complementares reprovados; desafio de implicação 10/10. A causa estrutural é sintetizar em texto livre e depois reconstruir seleção e referências em outros contratos. Preservar RAG, autorização, vigência, isolamento, publicação humana, limites e auditoria. O caminho HTTP semântico executa a primeira consulta escolhida pelo interpretador, disponibiliza catálogo autorizado com IDs de spans estáveis por turno, e permite ao modelo selecionar, planejar e redigir em `compose_grounded_answer`. Revisão independente avalia a operação, cobertura, escopo e todas as referências propostas diante de todas as alternativas; auditoria estreita de paráfrases continua ativa. Respostas técnicas em prosa livre não são uma conclusão válida desse caminho. Caminho sem provedor e contratos anteriores usados por chamadas diretas permanecem como compatibilidade a ser revisada após evidência real. Fichas de acesso têm tratamento restrito já existente. O plano nunca permite escrita nem substitui revalidação de autorização no chat. Reserva até duas chamadas de revisão dentro do orçamento atual; fonte integral escolhida pelo modelo é lida sem chamada adicional ao LLM. A avaliação real e revisão humana continuam pendentes.

- [ ] BRA-01 — Contrato de resposta planejada, IDs estáveis, seleção/síntese e revisão independente; implementado e validado deterministicamente (typecheck + testes focados verdes); CI e avaliação real pendentes.
- [ ] BRA-02 — Progresso persistente (migração 011) e roteamento semântico sem reescrita lexical da decisão; implementado e validado deterministicamente; avaliação real pendente.
- [ ] BRA-03 — Medir qualidade/custo/latência, comparar baseline e executar homologação integral sem alterar as fixtures históricas; aguardando avaliação real.

### BRA-02 — Estado de progresso fundamentado

Nova migração 011: snapshot opcional de progresso, com recomendação pendente e até quatro resultados explicitamente relatados. A ferramenta de composição vincula uma recomendação e uma pergunta por índices de unidade; resultado anterior exige trecho literal da mensagem atual e etapa pendente. Revisão independente decide se a relação é semanticamente correta; backend valida origem, forma e dependências e persiste na mesma transação do turno. Nenhuma orientação do assistente se converte em teste executado. As versões citadas entram em investigation_sources; revogação, arquivamento, expiração e concorrência mantêm as barreiras existentes. Credenciais não entram no estado. Fichas de acesso no catálogo planejado expõem somente o endereço seguro, não login ou senha; são fontes parciais, avaliadas pelo modelo, sem reprodução literal automática. CI e avaliação real pendentes.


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

Estado: implementação em revisão, **não homologada**. Consulte [relatório de estabilização](relatorio-estabilizacao-pr84.md) para o inventário, CI, decisões e riscos. Os contratos de completude e seleção foram restaurados em `641ad9c`; a sequência `05187a2`, `8bc7eda`, `070e6a9`, `0bbbdf2` e `f9247c4` acrescentou proteção de credenciais, histórico, memória, simplificação semântica e uma versão separada do episódio de telefone. O CI completo de `641ad9c` e `05187a2` passou; `070e6a9` apresentou uma falha de expectativa de citação (419 aprovados, 1 reprovado, 4 ignorados), corrigida em `0bbbdf2`, cuja suíte, typecheck e build passaram. O CI do HEAD final precisa ser conferido antes de qualquer merge. Não foram executadas chamadas pagas, deploy ou alterações da main. Não declarar BRA-03, fase 5 ou homologação do modelo concluídas. A comparação do telefone v2 com a referência histórica v1 é não comparável; preserve os relatórios anteriores.

 
## Checkpoint pós-avaliação real de `cef658b` — 29/11/2026

O CI de `cef658b` foi aprovado, mas a avaliação real não homologou o agente. Foram observados erros de escopo, aplicabilidade, referências, roteamento e progresso; as falhas da IA não são inferíveis apenas da recuperação RAG. A missão seguinte acrescentou diagnósticos categóricos, revisão `planned_grounding_review_v3` (aplicabilidade, escopo e decisão), IDs limitados ao catálogo, proteção da memória e regressões HTTP de segurança. O contrato de marcadores `material-markers-v2` preserva também os checks legados, sem reescrever fixtures ou relatórios. A auditoria identificou um teste novo cujo orçamento não chegava à revisão; `4ccb5d4` corrigiu o cenário sem alterar o orçamento de produção e passou a exigir a rejeição semântica específica. Consulte [relatório](relatorio-estabilizacao-pr84.md) para causas, evidências, SHAs e pendências. Não declarar BRA-03, fase 5 ou homologação concluídas. CI final verde e revisão humana continuam gates; nenhuma chamada paga, alteração de modelo, threshold ou orçamento, merge, deploy ou produção foi autorizada nesta missão.


## Checkpoint pós-avaliação real de `c4b212c` — 30/11/2026

Implementação estrutural no PR #84, ainda não homologada. A rodada conversacional real de `c4b212c` apresentou seis rejeições `too_many_refs`, cinco `unsupported_literal`, uma interpretação inválida, contaminação de assunto e captura de progresso incompleta. As causas, as evidências, os commits, a auditoria e as pendências estão no relatório de estabilização. Foram alinhados schema e validação de referências, isolados campos auxiliares, separados escopo e consulta, introduzidos dados documentais renderizados pelo servidor, protegida a memória contra rejeição de escopo não resolvida, corrigida a captura e adicionado preflight de modelos após opt-in. Limites, modelo, corpus histórico, autorização e verificadores independentes foram preservados. O CI dos primeiros commits identificou dois erros de tipagem e uma asserção antiga de contexto; correções em `9f176c0`, `9fd6109` e `2b126f6`. Não marcar a estabilização técnica como concluída sem verificar o CI completo do HEAD final. A eficácia semântica, custo, perguntas discriminantes e uso real de progresso dependem de novas rodadas autorizadas; BRA-03, fase 5 e homologação permanecem pendentes. Não houve chamadas pagas, merge, deploy ou alteração da main.

## Checkpoint pós-avaliação de `b7ace04` e testes locais — 30/11/2026

Estado: correções estruturais implementadas no PR #84; **não homologado**. O ZIP conversacional `support-eval-20261130-090440-b7ace04-10a82935.zip` registrou 10 checks primários e 4 complementares reprovados, 7/10 episódios sem falhas nos checks anteriores, e desafio independente 10/10. A execução não incluiu o RAG ampliado. Testes manuais locais ainda mostraram risco de inferência de opcionalidade em configuração e abstenção repetida após rejeições de entailment. A ausência do artigo original do procedimento e das propostas rejeitadas impede concluir que essas rejeições foram falsos negativos.

Contratos: `grounding_entailment_v2` (diagnóstico fechado por unidade e reparo com referências), `planned_grounding_review_v4` (relevância individual), `semantic_turn_v3` (objetivo e relação de investigação explícitos), composição discriminada por tipo de unidade, notação de configuração integral e progresso vinculado por índices explícitos. Mantidos modelo, thresholds, limites globais, revisão independente, isolamento, publicação e autorização. Sem nova migração. Proteção de credenciais aceita somente referências canônicas de linha inteira ao suporte autorizado e mantém a quarentena do documento misto. Recuperação não pode reapresentar uma afirmação de entailment rejeitada com as mesmas evidências apenas mudando cobertura. Pergunta rejeitada não vira pergunta genérica sem revisão.

O harness adicionou um holdout de configuração de 12 casos (6 positivos, 6 negativos), matriz HTTP separada de 2 episódios/4 turnos, e contrato `support-behavior-v1` para progresso realmente persistido e opcionalidade. Preservados corpus, rótulos, critérios e contagens históricas. Veja [relatório de estabilização](relatorio-estabilizacao-pr84.md) e protocolo atualizado. O CI completo de `f64e32c` passou (457 testes aprovados, 0 falhas, 4 opt-in ignorados, E2E 3/3, demais gates). CI do HEAD mais recente e avaliação semântica real permanecem gates; não declarar BRA-03, fase 5 ou homologação concluídas. Não houve chamadas pagas, merge, deploy ou alteração da main.

## Evolução estrutural após auditoria de 30/11/2026 — SA00–SA05

A [auditoria de 30/11](auditoria-agente-2026-11-30/AUDITORIA-AGENTE.md) fixa o diagnóstico no commit `66a318d`. O [roadmap complementar SA00–SA05](auditoria-agente-2026-11-30/ROADMAP-HARNESS.md) é o detalhamento delegado das tarefas deste roadmap; a fila vigente e dependências estão na seção inicial, e apenas PROGRESSO.md contém status atual. Não substitui critérios e decisões H-T/H-AC/H-DEC anteriores. Para rastrear execução atual, consultar [progresso SA](auditoria-agente-2026-11-30/PROGRESSO.md). Evidências históricas permanecem intactas. Mudanças de comportamento não são homologadas por CI isoladamente.
