# Avaliação financeira (teto acumulado)

**Escopo:** avaliações reais pagas com a API da OpenAI. O guard é **opt-in**; produção continua sem alteração.

## Por que existe

Os limites de `agent-budget.ts` controlam passos e tokens por turno, não dinheiro. Este ledger mantém um teto **acumulado** por missão: cada requisição física reserva o custo máximo conservador antes de ser enviada e reconcilia com o `usage` devolvido pelo provedor. Falhas, timeouts e ausência de `usage` **não** liberam a reserva; ela permanece como não reconciliada e continua consumindo saldo.

## Configuração (somente em avaliação)

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `EVAL_SPEND_GUARD` | sim | `true`/`1` habilita o guard. Ausente/`false` mantém o comportamento atual. |
| `EVAL_SPEND_MISSION_ID` | sim | Identificador da missão (ex.: `baseline-2026-12`). |
| `EVAL_SPEND_LIMIT_NANO_USD` | sim | Teto em nanodólares (1 USD = 1.000.000.000). Deve ser inteiro positivo. |
| `EVAL_SPEND_LEDGER` | não | Caminho do ledger. Padrão: `%LOCALAPPDATA%\suportai-eval\eval-spend-ledger.json` (fora do repositório). |
| `EVAL_SPEND_CREATE_LEDGER` | não | `true` apenas em testes/CLI para criar um ledger novo. A API falha fechada se o ledger não existir. |
| `EVAL_CALL_SHA` / `EVAL_CALL_SCENARIO` | não | Rótulos sanitizados registrados nas entradas. |

O guard cobre o cliente de chat/embeddings da API (`apps/api/src/llm.ts`) e o cliente do runner de RAG (`rag-evaluation.ts`). Requisições de chat exigem limite de saída declarado (`max_tokens`/`max_completion_tokens`); `reasoning_effort` diferente de `none` é bloqueado porque o custo de raciocínio não teria teto. Tokens de entrada são limitados pelo tamanho serializado do payload + enquadramento; descontos de cache são ignorados (estimativa conservadora).

## CLI

Executar em `apps/api`:

```powershell
# criar a missão (única operação que cria ledger)
node --import tsx src/eval-spend-cli.ts --init-mission --mission baseline-2026-12 --limit-nano 500000000

# consultar saldo/consumo (não imprime prompts nem documentos)
node --import tsx src/eval-spend-cli.ts --status

# registrar consumo histórico anterior à missão (ledger ainda sem chamadas)
node --import tsx src/eval-spend-cli.ts --seed-pre-mission --pre-mission-nano 30000000 --note "rodadas anteriores"
```

`--ledger` aponta para outro arquivo. Sem `--init-mission`, `--status` falha com `ledger_missing`; um ledger apagado com âncora existente também falha (nunca reinicia o orçamento em zero).

## Runner de avaliação

`scripts/evaluate-support.ps1` aceita:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\evaluate-support.ps1 `
  -ApproveExternalAI -SpendMission baseline-2026-12 -SpendLimitNanoUsd 500000000
```

- `-SpendMission` e `-SpendLimitNanoUsd` devem ser informados juntos.
- Sem eles, a avaliação paga continua com um aviso de que o guard está desligado (comportamento anterior preservado).
- Com eles, o script inicializa o ledger em `test-results/support-eval-<run>/eval-spend-ledger.json` (ou em `-SpendLedger`), exporta as variáveis `EVAL_SPEND_*` e o `usage` é reconciliado durante a execução.
- O ledger e a âncora ficam no diretório do relatório; não contêm prompts, documentos, chaves ou credenciais.

## Tarifas verificadas

Tabela em `apps/api/src/eval-spend-ledger.ts`, nível Standard, verificada em 01/12/2026 na página oficial de preços:

| Modelo | Entrada (US$/1M) | Saída (US$/1M) |
| --- | --- | --- |
| `gpt-4.1-mini` | 0,40 | 1,60 |
| `gpt-6-luna` | 0,10 (0,20 acima de 272K) | 0,50 (0,75 acima de 272K) |
| `text-embedding-3-small` | 0,02 | — |

Modelo sem tarifa verificada é bloqueado. Cache de entrada é ignorado por conservadorismo.

## Limites e segurança

- O guard é opt-in e não altera a produção.
- Modelo padrão do produto continua `gpt-4.1-mini`; `gpt-6-luna` é opt-in por `OPENAI_CHAT_MODEL`.
- O ledger fica fora do repositório por padrão, com checksum, âncora e trava entre processos.
- Nenhuma chamada paga é feita por CI ou por padrão.
- A troca de modelo/limiar continua exigindo avaliação real autorizada e comparação de três rodadas; este guard garante o teto financeiro, não a qualidade semântica.
