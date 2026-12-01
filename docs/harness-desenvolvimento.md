# Protocolo de desenvolvimento orientado a agentes — SuportAI

**Escopo:** agentes que desenvolvem o repositório, não o agente de suporte em execução. Entrada obrigatória: [AGENTS.md](../AGENTS.md). Independente de IDE, modelo ou fornecedor. Instruções não concedem permissões nem garantem obediência.

## 1. Mapa de contexto e autoridade

| Necessidade | Fonte oficial / recorte |
|---|---|
| Objetivo, regra de negócio, REQ/AC, DEC e questões abertas | [spec.md](../specs/001-agente-corporativo-conhecimento/spec.md); ler seções do requisito afetado |
| Arquitetura atual e proposta, fronteiras, responsabilidades | [arquitetura](auditoria-agente-2026-11-30/ARQUITETURA-AGENTE.md) §2 atual no SHA auditado, §3+ alvo; reconfirmar no código |
| Decisões técnicas H-DEC, critérios H-AC, fila e dependências | [roadmap oficial](roadmap-harness.md) |
| Estado de execução / handoff | [PROGRESSO.md](auditoria-agente-2026-11-30/PROGRESSO.md) |
| Tarefa SA, achado e caso de teste | [detalhamento](auditoria-agente-2026-11-30/ROADMAP-HARNESS.md), [auditoria](auditoria-agente-2026-11-30/AUDITORIA-AGENTE.md), [matriz](auditoria-agente-2026-11-30/MATRIZ-AVALIACAO-AGENTE.md) |
| Setup, execução e operação | [README](../README.md), [runbook](operacao.md) |
| Testes reais, comparabilidade e segurança | [protocolo de suporte](support-evaluation.md), [RAG](avaliacao-rag.md), [PDF](avaliacao-pdf.md), [verificação MVP](../specs/001-agente-corporativo-conhecimento/verification.md), [CI](../.github/workflows/ci.yml) |
| Relatos anteriores | [estabilização](relatorio-estabilizacao-pr84.md), [correção comportamental](relatorio-correcao-comportamental-pr84.md), [progresso histórico](../implementation-progress.md), [melhorias históricas](../melhorias.md) |

Precedência: políticas da ferramenta e autorização explícita > segurança/integridade > requisitos e decisões aprovados > decisões arquiteturais aprovadas > critérios e contratos > roadmap > orientações > histórico. Código e testes provam comportamento observado; nunca substituem requisito por acidente. Se houver divergência, cite fontes, identifique decisão posterior aprovada e registre no progresso. Não altere regra de negócio unilateralmente. A proposta de arquitetura não é prova de implementação, nem um histórico de CI comprova outro SHA.

## 2. Ciclo de execução e recuperação

1. Confirmar branch/HEAD/PR, diff, autorização e instruções de diretório. Reconciliar estado e evidências; não sobrescrever trabalho.
2. Selecionar tarefa explícita ou retomar a menor tarefa elegível conforme fila e dependências. Registrar ID, objetivo, escopo e gate. Se bloqueada, indicar dependência e continuar somente em tarefa independente autorizada.
3. Ler contexto mínimo: requisito, decisão, contrato, arquitetura e arquivos/testes afetados. Usar nomes de módulos/funções; não depender de números de linha históricos.
4. Investigar a causa; reproduzir ou caracterizar com teste que falha quando possível. Diferenciar fato, hipótese e risco não medido. Não hardcode por artigo/equipamento.
5. Planejar menor mudança coerente, preservar contrato e segurança; validar necessidade antes de dependência/refatoração. Para mudanças de persistência, considerar falha, replay e concorrência.
6. Implementar dentro do escopo; rodar regressões focadas antes de ampliar. Testes acompanham cada incremento, não apenas o final.
7. Revisar diff, segurança e efeitos; aplicar gates da seção 3. Registrar comando, ambiente, SHA, saída/contagem, skips, custo autorizado, CI e lacunas.
8. Commit/push somente se autorizado; usar branch vigente, sem force push. Confirmar HEAD antes de enviar. Não confundir commit criado com push confirmado.
9. Atualizar PROGRESSO.md e retomar próxima elegível quando autorizado. Se o tempo ou ferramenta terminar, registrar checkpoint; nenhum trabalho posterior é presumido.

Falha de teste/CI: ler primeiro erro e log do SHA correto, diferenciar código, fixture, ambiente e instabilidade. Corrigir causa, repetir teste focado e gate aplicável; não enfraquecer checks. Falha de IA: registrar primeiro estágio causal (ingestão, indexação, retrieval, interpretação, seleção/aplicabilidade, geração, referências, revisão/entailment, memória, ACL, persistência, orçamento); manter labels/corpus históricos, comparar candidato com baseline. Evitar corrigir sintomas downstream. Após duas tentativas consecutivas sem nova evidência, parar a estratégia, formular hipótese diferente baseada em evidência ou registrar bloqueio. Esse limite de trabalho do desenvolvedor é uma convenção documental, não o orçamento do agente de produto.

### Handoff e estados

O estado ativo é exclusivamente PROGRESSO.md. Para cada tarefa registre ID/achados, estado, dependência, escopo/arquivos, teste/evidência e próximo passo; referencie relatórios em vez de duplicá-los. Ao encerrar: último SHA **de evidência** (o commit que contém o checkpoint pode ser posterior), PR, CI, alterações pendentes, decisões, riscos, comandos e autorizações necessárias. Na retomada, confira Git/CI atual antes de usar o checkpoint. Não registre raciocínio privado, segredos ou conteúdo corporativo.

| Estado | Critério para transição |
|---|---|
| Pendente | Escopo definido, ainda sem execução |
| Em andamento | Tarefa elegível selecionada, investigação/implementação iniciada |
| Implementada, aguardando validação | Diff completo e revisável; testes/gates ainda incompletos |
| Validada deterministicamente | Contratos relevantes verificados com testes/CI; avaliação real ainda não comprovada se aplicável |
| Validada com modelo real | Avaliação real autorizada, comparável e gates de comportamento aplicáveis satisfeitos |
| Bloqueada | Dependência, autorização, ambiente ou evidência necessária ausente; indicar condição de retomada |
| Não aplicável | Justificativa e evidência de que a mudança não é necessária; não usar para ocultar falha |
| Concluída | Todos os critérios aplicáveis satisfeitos, diff revisado, CI do candidato verificado (ou dispensa documental explícita se não disparar), evidências registradas |

Uma tarefa bloqueada pode preservar evidência parcial no registro. Revisão humana continua obrigatória quando exigida. Uma regressão posterior reabre a tarefa com nova evidência, sem apagar histórico.

## 3. Gates por risco e comandos reais

Node 22+, npm workspaces, PostgreSQL 17 + pgvector. Consulte manifests [raiz](../package.json) e [API](../apps/api/package.json), CI e README. Antes de comando persistente, confirmar ambiente descartável, ausência de produção, permissões e efeitos. Nunca expor strings de conexão com credenciais. Instalar dependências somente se autorizado; não inventar scripts.

| Alteração | Validação mínima |
|---|---|
| Documentação isolada | Diff somente documental, links relativos/destinos, comandos vs manifests/scripts, consistência de IDs/estados; consultar CI disparado. Não exigir avaliação paga ou migration nova. |
| Função/contrato | Teste focado, regressão, `npm run typecheck`, `npm test`, `npm run build` conforme impacto; CI candidato |
| HTTP, memória, ACL, persistência, concorrência | Integração com PostgreSQL real descartável, `DATABASE_URL` e `TEST_DATABASE_URL` apontando ao mesmo banco de teste; mocks só nos serviços externos; sucesso, negação, falha, retry, revogação |
| Schema | Revisão e autorização específica de migration nova; em banco descartável autorizado, `npm run db:migrate` duas vezes, conferir checksum/idempotência; nenhuma edição de migration aplicada |
| Fluxo de usuário | `npm run e2e` com Chromium, API/worker/web e banco descartável, seguindo setup do CI |
| PDF/infra/operação | `npm run pdf:security-preflight -w @suportai/api` conforme runbook, CI de sandbox/Compose/restore; sem executar contra produção |
| RAG/grounding | `npm run rag:evaluate -w @suportai/api` (dry-run), `npm run rag:evaluate -w @suportai/api -- --grounding` (listar benchmark); avaliar recall/precisão/segurança conforme corpus |
| Semântica, modelo, prompt, ranking ou orçamento | Regressão determinística + comparação real autorizada para declarar ganho comportamental; manter modelo/corpus/labels congelados quando comparar |
| Homologação | SA05, critérios aprovados, piloto humano, segurança e operação; merge/deploy são autorizações separadas |

Runner Windows (consultar [script](../scripts/evaluate-support.ps1) e [protocolo](support-evaluation.md)):
- Sem IA, com dependências já disponíveis, Docker e ambiente de teste autorizados: `powershell -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\evaluate-support.ps1 -DatabaseSmoke -SkipInstall`. Prepara bancos descartáveis; não usar se houver dúvida sobre destino.
- Somente após autorização explícita de provedor, custo e ambiente sintético: `powershell -NoProfile -ExecutionPolicy Bypass -File .\\scripts\\evaluate-support.ps1 -ApproveExternalAI -SkipInstall`. `-ConversationOnly` restringe escopo, não substitui corpus RAG; `-BaselineReport` exige relatório comparável. A flag não é autorização por si só.
- Não combinar `-DatabaseSmoke` e `-ApproveExternalAI`/ `-ConversationOnly`. Sem opt-in, runner recusa execução. CI usa smoke sem IA. Não registrar chave nem material corporativo em fixtures.

Quality gate de segurança: backend decide acesso, revalida fontes e não divulga segredos; regressão crítica bloqueia release, não importa a média. Gate comportamental: interpretação, retrieval, aplicabilidade, fidelidade, citação, naturalidade, continuidade e abstenção; preservar holdout por documento/família, labels independentes e checks históricos. Metas propostas da auditoria (95% por turno/recall@5, 90% episódios e 100% checks críticos) aguardam ratificação; não são resultados nem garantias. Registrar numerador/denominador e comparação por rodada. Código verde não aprova IA real.

## 4. Governança, decisões e controles

Ao decidir algo relevante, registrar ID existente (DEC/H-DEC/SA), contexto, alternativas, decisão, motivo, consequências, critério de revisão e status (proposta/aprovada/rejeitada/substituída). Não criar ADR para mudança trivial; mudança de regra precisa de aprovação. Não autorizar automaticamente dependência, troca de modelo, execução de migration nova, envio externo, merge, deploy ou produção. Chave disponível não autoriza uso.

| Controle | Enforcement atual / limite |
|---|---|
| AGENTS, mapa, fila, handoff, autorização de sessão | Documental; depende de modelo/ferramenta e revisão |
| Contratos, testes unitários e HTTP/DB, typecheck/build/E2E | Automatizados por scripts e [CI](../.github/workflows/ci.yml); cobertura não universal |
| Isolamento PDF, smoke Compose, backup/restore, auditoria de dependências | Workflows existentes; verifique logs por SHA, não inferir prontidão de produção |
| ACL, versão, confirmação, idempotência e orçamento | Código/DB existentes, com riscos abertos A02–A24; não substituir por prompt |
| Proteção de branch, privilégios runtime, política externa de dados | Verificar configuração/autoridade; não comprovadas apenas pela documentação |
| Homologação e operações sensíveis | Decisão humana e autorização explícita |

**Propostas futuras, fora desta entrega documental:** (1) check leve de links relativos e comandos reais no CI, com relatório de falso positivo/negativo; (2) validação de IDs/dependências e transições de tarefa sem duplicar fonte de estado; (3) manifesto versionado de avaliação e gates semânticos opt-in que nunca enviem dados reais; (4) verificação de segredos e revisão de proteção de branch/permissões; (5) testes de fronteira arquitetural apenas após caracterizar acoplamento. Critério de aceitação: falhas reais detectadas sem quebrar fluxos legítimos, nenhuma chamada paga por padrão, nenhum enfraquecimento do CI. Exigem autorização específica para scripts/workflows.

## 5. Prompt de continuidade

> Leia AGENTS.md, confira o estado e o roadmap oficial, selecione a próxima tarefa elegível e execute-a dentro das autorizações vigentes. Valide e registre evidências e handoff; não faça merge/deploy sem autorização.
