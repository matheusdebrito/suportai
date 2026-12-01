# Arquitetura do agente SuportAI — atual e recomendada

**Referência:** auditoria de 30/11/2026, PR #84, `66a318dbae9791aeaa7b33084b574976a82dacb6`.  
**Status:** seção 2 é mapa da implementação observada no SHA de referência; demais seções descrevem invariantes/recomendações e contratos propostos, não funcionalidades entregues. A árvore de código do HEAD documental `108787c` foi comparada com a do SHA auditado, sem alterações em arquivos de código. Revalidar os módulos afetados a cada tarefa. Consulte o [roadmap oficial](../roadmap-harness.md) e a [especificação](../../specs/001-agente-corporativo-conhecimento/spec.md). IDs Axx remetem a `AUDITORIA-AGENTE.md`.

## 1. Objetivo e invariantes

O SuportAI deve permitir consultar, adicionar, complementar e atualizar conhecimento interno de qualquer domínio em linguagem natural. O piloto é TI. A expansão a outros departamentos deve ocorrer por dados, concessões e espaços, não por código específico de cada procedimento. A aplicação orienta pessoas; não configura equipamentos, executa SSH, cria contas de VPN ou concede acesso a sistemas externos.

Invariantes: usuário ativo autenticado; isolamento entre usuários/conversas e espaços; conhecimento vigente, publicado e autorizado como evidência; nenhum segredo de autenticação em conteúdo/resposta/índice; documento e histórico são dados não confiáveis; nenhuma publicação automática; publicação humana autorizada após indexação/revisão; autoria, versão, proveniência e auditoria preservadas; retenção de investigação por 30 dias de inatividade; mudanças de assunto não contaminam o estado anterior.

## 2. Arquitetura atual (mapa observado no código)

```mermaid
flowchart TD
  U[React / Vite] --> H[Fastify / chat.ts]
  H --> A[Autenticacao e autorizacao]
  H --> L[Advisory lock e replay]
  L --> M[Historico autorizado e estado]
  M --> S[semantic-turn: interpretador v3]
  S -->|decisao aceita| O[agent.ts: orquestracao]
  S -->|desabilitado| B[Compatibilidade local]
  S -->|falha| C[Pergunta generica atual]
  O --> R[retrieval.ts: FTS + vetor + rerank]
  R --> P[(PostgreSQL / pgvector)]
  O --> T[Ferramentas de leitura e previa]
  T --> P
  R --> E[TurnEvidenceIndex: catalogo]
  T --> E
  E --> G[Plano de resposta estruturado]
  G --> V[Validacao local + revisao de escopo]
  V --> N[Entailment quando necessario]
  N -->|rejeicao| X[Reparo limitado ou abstencao]
  X --> O
  N -->|aceito| W[Revalidacao e persistencia do turno]
  W --> P
  W --> U
  O --> J[prepare_article: previa persistida]
  J --> P
```

O diagrama abstrai detalhes de caminhos de recuperação e legado; não implica que todas as chamadas ocorrem em todo turno. O caminho HTTP semântico executa consulta inicial interpretada quando aplicável; a composição planejada usa spans estáveis e revisão de todas as fontes admitidas, inclusive não citadas. `select_knowledge` permanece em caminhos não planejados; a ferramenta de composição já resolve referências e seleção, evitando recomendação de adicionar um novo seletor obrigatório.

### Componentes e fronteiras

| Componente | Implementação atual observada | Decisão |
|---|---|---|
| Autenticação e grants | `auth.ts`, `security.ts`, SQL parametrizado, sessão e revisão | Preservar; revisar runtime e casos de revogação. |
| Entrada e persistência | `chat.ts`, `conversation-lock.ts`, migrations 007/009 | Preservar owner/locks; corrigir semântica de erros e unidade de trabalho A03/A05. |
| Interpretação | `semantic-turn.ts` schema v3, reparo, contexto por assunto | Preservar decisão do modelo; não usar regex como roteamento pós-falha. |
| Retrieval | `retrieval.ts`, `llm.ts` | Manter híbrido; tipar degradação e medir diversidade A02/A04. |
| Ingestão | `knowledge.ts`, `worker.ts`, `worker-jobs.ts`, `pdf-extract.ts` | Preservar versionamento/lease/sandbox; distinguir cobertura vetorial. |
| Ferramentas | `agent.ts`, `agent-knowledge-tools.ts`, `knowledge-selection.ts` | Manter capacidades mínimas; explicitar contratos, falhas e idempotência. |
| Evidência | `response-plan.ts`, `structured-evidence.ts`, `grounding-contract.ts` | Preservar IDs/quotes exatos, versão, campos e marcadores. |
| Revisão | `agent-verifier.ts`, `grounding-entailment.ts`, `dialogue-review.ts` | Calibrar falso bloqueio e falso aceite; não eliminar verificações. |
| Estado | `investigation-state.ts`, `investigation-progress.ts`, `conversation-memory.ts` | Preservar fatos/hipóteses separados, vínculo de progresso e ACL. |
| Harness | `agent-budget.ts`, `agent-deadline.ts`, `telemetry.ts`, runner e suites | Melhorar estados, cancelamento, rastros, métricas e gates. |

Evidências de referência: `chat.ts:155-357`, `semantic-turn.ts:175-210`, `retrieval.ts:72-159`, `agent.ts:61-210,248-357,421-536,858-1044`, `response-plan.ts:28-58,106-163`, `agent-verifier.ts:279-387`, `knowledge.ts:318-348`. Caminhos sob `apps/api/src/` no SHA auditado.

## 3. Arquitetura alvo: agente único com fluxos determinísticos de segurança

Não é uma reescrita. As caixas a seguir são responsabilidades e contratos lógicos; não obrigam uma classe, serviço, microserviço ou modelo diferente para cada caixa. Reutilizar os componentes atuais e extrair apenas pontos de acoplamento justificados.

```mermaid
flowchart TD
  UI[Chat / Gestao de conhecimento] --> TURN[Entrada: autenticacao, ACL, trava, identidade do turno]
  TURN --> CTX[Contexto autorizado e investigacao]
  CTX --> INT[Interpretacao semantica tipada]
  INT -->|social| SOC[Resposta social revisada quando necessario]
  INT -->|consulta| SEARCH[Busca hibrida autorizada]
  INT -->|escrita explicita| DRAFT[Proposta editorial]
  INT -->|ambiguidade real| Q[Pergunta discriminante]
  INT -->|falha tecnica| FAIL[Desfecho tecnico sem inventar]
  SEARCH --> INDEX[(Indice publicado e versionado)]
  SEARCH --> CAT[Catalogo de evidencias / alternativas]
  CAT --> DEC[Compor plano ou investigar]
  DEC -->|mais evidencia| SEARCH
  DEC -->|fontes insuficientes ou conflitantes| Q
  DEC -->|plano| VERIFY[Validar refs, valores, escopo, suficiencia e implicacao]
  VERIFY -->|reparo limitado| DEC
  VERIFY -->|nao validado| FAIL
  VERIFY -->|validado| RES[Resultado tipado do turno]
  DRAFT --> RES
  SOC --> RES
  Q --> RES
  FAIL --> RES
  RES --> COMMIT[Revalidar e persistir resultado/progresso/replay]
  COMMIT --> UI
  COMMIT --> DB[(Banco de conversa e auditoria)]
  UI -->|confirmacao humana| EDIT[Rascunho versionado]
  EDIT --> ING[Ingestao, cobertura do indice, revisao]
  ING -->|aprovacao autorizada| INDEX
```

### 3.1 Decisões semânticas versus determinísticas

| Modelo pode decidir | Backend deve garantir |
|---|---|
| Objetivo, objeto, escopo e relação com assunto anterior | Autenticação, revisão de autorização, dono, espaço, vigência e limites |
| Consulta reformulada, necessidade de ler mais, comparação | IDs autorizados, consulta parametrizada, exclusão de versões não vigentes |
| Qual conteúdo é aplicável, complementar ou conflitante | Catálogo e citações vinculados ao texto efetivamente retornado |
| Forma de resposta: valor direto, parâmetros, procedimento, ajuda guiada, lacuna | Preservação de literais, condição, referência, contrato, sanitização e validação final |
| Proposta editorial fiel ao pedido | Regras de edição, confirmação, versionamento, atomicidade e aprovação humana |
| Se falta informação material | Distinguir falha técnica, ausência de evidência, limite, conflito e ambiguidade |

Não criar enums de sistemas específicos (VPN, telefone, impressora, ERP) para selecionar fluxos. Enums de capacidades, desfechos, privilégios, estado e profundidade são contratos úteis. Manter as regras de credenciais, ACL, replay e invariantes no código. O modelo não é controle de acesso.

## 4. Contratos propostos (conceituais)

Os tipos abaixo são esboços de interfaces, não código pronto para inserir. Nomear conforme as convenções existentes. Campos sensíveis devem permanecer em memória efêmera autorizada e não virar telemetria textual de produção.

```ts
type RetrievalResult = {
  status: 'ok' | 'degraded' | 'unavailable';
  mode: 'hybrid' | 'lexical_only';
  reason?: 'embedding_disabled' | 'embedding_failed' | 'partial_index' | 'db_error' | 'timeout';
  candidates: Source[]; // publicados, vigentes e autorizados
  candidateCount: number;
  distinctVersions: number;
  poolLimited: boolean;
};

type TurnOutcome =
  | { kind: 'answered'; coverage: 'sufficient' | 'partial'; citations: Citation[] }
  | { kind: 'clarify'; reason: 'ambiguous_scope' | 'missing_required_detail' | 'conflict' }
  | { kind: 'no_evidence'; searchMode: 'hybrid' | 'lexical_only' }
  | { kind: 'unavailable'; stage: 'interpretation' | 'retrieval' | 'generation' | 'verification'; reason: FailureCode }
  | { kind: 'budget_exhausted'; stage: Stage }
  | { kind: 'not_validated'; reason: VerificationFailure }
  | { kind: 'preview_prepared'; previewId: string }
  | { kind: 'social' };
```

Adaptar tipos existentes `SemanticTurnResult`, `Source`, `AgentOutput`, `GroundingResult` e `AgentMetrics` em vez de criar contratos paralelos concorrentes. Semântica importante: `no_evidence` significa que a busca executada não encontrou fonte confirmável; não é prova de inexistência no mundo. Se a busca falhou/degradou, sinalizar isso. Não diferenciar “não existe” de “existe sem acesso” de maneira que revele conhecimento restrito. Uma pergunta só deve ser feita se a resposta do usuário puder resolver a incerteza.

### 4.1 Estado do turno e idempotência

- Identidade da operação por usuário/conversa/chave; payload vinculado à chave. Mesma chave e payload retornam o mesmo desfecho lógico autorizado; chave conflitante é rejeitada de forma previsível.
- Status sugeridos para operação durável: preparada/processando/concluída/falha recuperável ou terminal, com transições atômicas. Avaliar se campos existentes em `messages` e `pending_actions` bastam antes de nova tabela.
- Inferência fora de transação longa. A prévia pode ser preparada como dado sem efeito até commit ou vinculada ao identificador do turno com recovery explícito. Se falhar após persistência, não criar outra prévia automaticamente.
- Replay deve recuperar as ações ainda válidas/autorizadas e deixar claro se expiraram ou foram confirmadas. Revogação impede replay de conteúdo. Confirmação permanece rota humana idempotente e revalida base vigente. Não prometer exactly-once para chamada externa de LLM; garantir efeitos locais e resultado recuperável.

## 5. Fluxo de consulta e investigação

1. Aceitar mensagem, checar sessão e autorização, limitar tamanho, obter trava e contexto. Não usar conteúdo histórico revogado.
2. Interpretar objetivo/entidade/ambiente/profundidade com schema validado. Se falha do modelo ou orçamento, informar indisponibilidade/limite, não pedir contexto aleatório. Se intenção social, não buscar sem motivo. Se objetivo indireto possível, tentar busca autorizada antes de pergunta não essencial.
3. Formular query curta com termos do objetivo atual, evitando contexto de outro incidente. Preservar valores literais quando importantes. Query rewriting é auxiliar; pergunta original e estado confirmado definem o pedido.
4. Buscar híbrido. Candidatos por versão/documento e trechos complementares devem ser suficientes para comparar alternativas; aplicar ACL antes de modelo e reranking. Registrar modo e cobertura do índice, pool limitado e falha de embedding; não elevar topK/threshold sem medir.
5. Abrir documento vigente/seções necessárias com IDs autorizados. Preservar título/versão/offset/condições. Se documentos forem incompatíveis, fazer pergunta discriminante; se complementares, sintetizar. Se lacuna material, resposta parcial verificável sem extrapolar.
6. Formular plano de resposta. Para configuração como ficha de parâmetros, entregar o conjunto de parâmetros que devem ser considerados juntos. Para procedimento realmente sequencial, responder completo ou guiado conforme intenção. Para valor pontual, não repetir artigo. Respeitar que lista de checkbox é notação documental, não execução real.
7. Validar localmente IDs, citações, campos, números, negações, permissões e limites; revisar aplicabilidade, objetivo e suficiência. Quando necessário, revisão de implicação semântica. Um reparo só quando há motivo acionável e orçamento. Não usar fallback lexical para substituir uma rejeição substantiva. Resposta parcial segura só depois de validação equivalente.
8. Persistir resposta, progresso e dependências revalidados; se fonte mudou/revogou durante o turno, falha fechada ou nova busca autorizada, sem devolver informação obsoleta como vigente.

## 6. Fluxo de cadastro de conhecimento

```mermaid
flowchart TD
  MSG[Pedido explicito de registrar ou atualizar] --> I[Interpretar intencao e alvo]
  I --> S[Espaco editavel, artigo alvo e base vigente]
  S --> P[Proposta fiel: titulo, conteudo, diff]
  P --> VAL[Validar segredos, valores, negacoes, duplicidade]
  VAL --> PRE[Previa ligada ao turno]
  PRE -->|usuario confirma| D[Rascunho e job de ingestao]
  D --> W[Worker: extrair, fragmentar, indexar]
  W -->|indexavel| REV[Revisao humana]
  W -->|falha| ERR[Estado de erro e retry seguro]
  REV -->|aprovar, ACL e versao vigente| PUB[Publicar atomicamente]
  PUB --> SEARCH[Disponivel na busca autorizada]
  REV -->|pedir ajuste| P
```

Preservar conteúdo original e a prévia lado a lado. O modelo pode estruturar o texto, mas não adicionar campos, ativar opções, normalizar valores de forma destrutiva ou transformar negações. Se título atual e conteúdo entram em conflito, indicar; se atualização sem alvo inequívoco, pedir seleção. Não exigir segundo aprovador se o produto já permite aprovador autorizado aprovar artigo próprio; preservar regra existente. Arquivar versões e excluir do índice consultável pela condição de vigência. Possibilidade de reindexação seletiva deve ser baseada em versão e manifesto de embeddings. Se for escolhido manter busca lexical durante degradação, expor cobertura/estado ao aprovador; essa política precisa ser validada com o responsável.

## 7. Exemplo: ficha de VPN e conhecimentos inéditos

Em teste, usar exemplo sanitizado: título `Configuração — VPN Nuvem`, cliente `FortiClientVPN`, conexão `Nuvem - Adm`, gateway `192.0.2.40` (reservado para documentação), `- [ ] Porta Customizada: 8443`, `- [ ] Ativar SSO`, `- [ ] Navegador externo`, certificado `Nenhum`. Esses valores são fictícios; não usar como configuração real.

- “Como eu configuro a VPN?” → apresentar parâmetros registrados juntos, citar versão vigente. Dizer que o campo porta customizada está anotado como desmarcado com valor 8443, sem afirmar porta efetiva; SSO/navegador externo aparecem desmarcados. Não inventar passo de instalação/login.
- “O Carlos precisa da VPN, como eu faço?” → entender necessidade de ajudar terceiro; orientar pelos parâmetros disponíveis, indicar ausência de procedimento de concessão de acesso e instalação. Não afirmar que Carlos já tem acesso ou que basta criar credencial.
- “Qual porta eu uso?” → responder o valor anotado e a condição do checkbox; se usuário pedir porta efetiva, não inferir. Solicitar confirmação do procedimento apenas se necessário.
- “E o IP mesmo?” → usar referência conversacional, revalidar a fonte e retornar gateway com citação; não repetir todo o procedimento.
- Dois ambientes conflitantes → perguntar qual ambiente, salvo contexto inequívoco; não listar tudo como procedimento aplicável.

A mesma lógica deve funcionar para configuração de software fictício de laboratório, regra administrativa e procedimento de impressora sem editar prompts ou código para incluir seus nomes. O holdout deve conter documentos publicados após congelamento da implementação.

## 8. Observabilidade e tratamento de falhas

Traçar estágios por `turnId` opaco: tempo, estado do interpretador, consultas (hash/contagem, não conteúdo), modo de busca, cobertura de embedding, versão do índice, candidatos admitidos, versões distintas, seleção, leituras completas/truncadas, plano/rejeição por código e unidade, reparo, desfecho, tokens de chat e embedding, latência de cada operação, custo estimado e fonte de preços, modelo e versão de prompt, autorização/replay. Não registrar conteúdo privado no log de produção. Em ambiente sintético isolado, permitir artefato explícito de evidência/planos, protegido e com retenção, para reproduzir falhas.

| Falha | Comportamento |
|---|---|
| Provedor indisponível | Informar indisponibilidade. Sem roteamento por chute, sem resposta técnica inventada. |
| Embedding indisponível | Busca lexical degradada explícita, se política permitir; resposta somente se fonte aplicável validada. |
| Nenhuma fonte confirmável | Declarar não ter orientação interna confirmada, sem revelar existência de artigo restrito. |
| Fonte concorrente | Pergunta específica de ambiente/versão, ou comparação quando pedida. |
| Revisão não aprova | Reparo limitado e seguro, ou informar impossibilidade de validar. |
| Timeout | Parar de esperar, cancelar quando suportado; não gravar resultado atrasado de escrita; distinguir prazo de consulta. |
| Revogação, arquivamento, nova versão | Revalidação antes de persistir/retornar; impedir conteúdo não autorizado/obsoleto como atual. |
| Replay/queda | Retomar de operação durável ou devolver resultado autorizado; não duplicar prévia/rascunho. |

## 9. O que preservar, corrigir, simplificar, remover ou implementar

- Preservar: Fastify, PostgreSQL/pgvector, agente único, grants, autorização de fontes, pipeline editorial, schemas, catálogo, notação literal, estado com proveniência, controle de orçamento e CI.
- Corrigir: A02/A03/A05; medir A04/A18/A19; compatibilidade de formato, falha, atualização e recuperação.
- Simplificar: separar máquina de estados/coordenação de políticas e execução de ferramentas em `agent.ts` e persistência/replay em `chat.ts` quando baseline e testes de caracterização estiverem estabelecidos. Não duplicar seletor/revisor sem motivo.
- Remover: apenas regras redundantes e caminhos efetivamente mortos após mapear consumidores e demonstrar paridade. Não há remoção de módulo recomendada com evidência suficiente nesta auditoria.
- Implementar: apenas os contratos e medições faltantes; eventual reindexação, hard caps, cancelamento e otimizações de consulta condicionados à prova de necessidade.

Trade-offs: revisão extra reduz risco, mas aumenta latência/custo e falso bloqueio; busca ampla melhora recall potencial, mas aumenta custo e conflito; resposta literal preserva parâmetros, mas pode ser pouco natural; estado persistente melhora continuidade, mas precisa de revogação e compactação. Resolver por avaliação comparável, não por preferência arquitetural. Ver matriz e roadmap complementares.

**Limite:** diagrama e contratos propostos não foram implementados nem validados em runtime. Não alterar política de negócio, instalar dependências ou migrar o banco nesta auditoria.

## Implementação SA01.1 (CI 46552396819 aprovado no SHA bcf8248)

`llm.ts` distingue vetor válido, integração intencionalmente desabilitada e falha. `index-embeddings.ts` calcula cobertura por trabalho; o worker registra apenas contagens e modo depois de confirmar a gravação. READY continua significando índice textual persistido, não cobertura vetorial integral. `searchKnowledge` mantém `Source[]` e disponibiliza diagnóstico categórico opcional (hybrid/lexical_disabled/lexical_degraded, ok/unavailable e contagem); o agente registra os diagnósticos e trata miss degradado como indisponibilidade, sem relaxar a verificação para hits. A cobertura por ingestão é observável nos logs de novos trabalhos; a cobertura histórica pode ser medida por NULL no banco, mas sua causa não é recuperável retroativamente sem metadados. Não é uma medição global de cobertura por consulta. Sem alterações de ranking, schema, modelo ou limites.

## Implementação candidata SA02.1 (aguarda CI)

A adaptação HTTP conserva o envelope e status 200 dos turnos tratados, mas não usa pergunta de esclarecimento para invalid/unavailable/budget. `semanticFailureReply` separa falha de provedor, timeout, interrupção, resposta inválida e limite de processamento; orçamento reutiliza stopCause do AgentBudget. O motivo categórico do interpretador fica nas métricas. Falha durante reparo permanece unavailable; não dispara fallback lexical, geração ou mutação de investigação. Disabled e decisões accepted continuam no fluxo original. Não há mudança de prompt, modelo, schema de banco ou regras de negócio.

## Implementação candidata SA03.1 (aguarda CI)

A migration 009 já substituiu a chave global por índice único (conversation_id,idempotency_key). Para evitar migration nova, `pending-preview.ts` usa a PK existente de `pending_actions` como vínculo exato para novas propostas HTTP: UUIDv8 derivado por SHA-256 com namespace fixo do ID da mensagem de usuário persistida; IDs legados v4 não são associados por heurística. O backend impõe uma prévia por turno. `respond` prepara e retém a proposta em memória, `chat.ts` persiste a ação e a resposta na mesma transação, com revalidação de conta, conversa, grant e versão-base. A preparação standalone conserva contrato legado. Replay lê somente o ID ligado ao turno, proprietário e autorização vigentes, nunca a lista toda. Se indisponível ou legado, `previewRecovery=unavailable_or_unlinked`; turno sem resposta retorna 409/TURN_INCOMPLETE e remete ao histórico sem reexecutar. Confirmação permanece humana e idempotente, com revalidação antes de retornar resultado anterior. O vínculo por ID não acrescenta FK; é contrato explícito do backend com PK, não garantia relacional independente. Uma FK dedicada pode ser considerada posteriormente, com autorização de migration e preservação do legado; não é necessário para este caminho. Histórico mostra prévias elegíveis separadamente e não tenta atribuir ações antigas a mensagens.

A interface passa a enviar UUIDv4 por operação e mantém em memória a mesma chave/payload quando a entrega não é confirmada. Recuperação explícita consulta a mesma operação e reconcilia a conversa com GET, sem duplicar mensagens ou anexar prévias não vinculadas. Nova mensagem é bloqueada enquanto o envio incerto estiver em recuperação na conversa aberta; navegação explícita para outra conversa abandona esse estado local. O histórico autorizado continua disponível após reload. O teste E2E existente foi ampliado para perder a resposta após commit real e recuperar o envio com a mesma chave. Não persiste o payload em localStorage e não reenvia automaticamente com chave nova.

Validações adicionais: persistência real de índice parcial, totalmente falho e desabilitado em PostgreSQL descartável com lease, cobertura por chunk e busca lexical; indisponibilidade simulada pelo encerramento do pool real em processo de teste isolado (não derruba o servidor). A rota de chat recusa propostas não preparadas no próprio turno ou divergentes do payload preparado. Sem reindexação, migration ou chamadas externas.

## Candidata de ingestão contextualizada SA01.3-C/SA01.4-C

`chunking.ts` preserva structural-v1 e `knowledge.ts` reexporta o contrato antigo. `ingestion-strategy.ts` prepara separadamente evidência, caminho ATX, ordinal da seção e entrada do embedding; ignora títulos dentro de fences, não inventa páginas/offsets e limita os prefixos. `index-embeddings.ts` valida os inputs antes do provedor. O worker usa explicitamente a estratégia ativa structural-v1; somente chunks originais são gravados. Logs da nova ingestão registram contagens e hash da configuração, não títulos/textos. `embedding-identity.ts` exibe configuração vigente, não identidade histórica registrada. O schema ainda não contém seção nem identidade por vetor.

`retrieval.ts` oferece candidata bounded-related-v2 para avaliação interna com SQL autorizado: duas âncoras, até quatro vizinhos, apenas vagas livres, sem trocar resultados já ranqueados. A política ativa permanece legacy. Expansão da mesma seção funciona no comparador in-memory com metadados candidatos; não inferimos seção de registros legados. Persistência e ativação seguem a [proposta de identidade](PROPOSTA-INDICE-EMBEDDINGS.md).

O comparador `rag:ingestion-compare` mantém oito políticas sobre o mesmo conjunto fictício e labels (baseline, estrutura, título, seção, contexto, hierarquia e dois tamanhos). Por padrão usa cosseno de frequência de palavras e uma aproximação da seleção/ranqueamento; não representa score SQL nem embeddings reais. Compare cobertura de evidências e estrutura, recall/precision por documento/chunk, MRR, nDCG, diversidade e custo estimado. Holdout separado, prova de ganho e ativação continuam pendentes.

A revisão `section-lines-v3` (candidata, não ativa) evita fragmentos compostos apenas de títulos quando o descendente imediato possui corpo, preservando as linhas originais e a hierarquia. O manifesto diferencia essa revisão da primeira candidata; a avaliação sintética inicial demonstrou perda de cobertura, não ganho. O baseline permanece ativo até gates aprovados.
