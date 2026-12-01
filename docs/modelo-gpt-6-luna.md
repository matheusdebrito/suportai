# Modelo de chat — GPT-6 Luna

**Data:** 30/11/2026
**Modelo:** `gpt-6-luna`
**Escopo:** modelo de chat. Embeddings continuam em `text-embedding-3-small`.

## Configuração

| Variável | Valor padrão | Uso |
|---|---|---|
| `OPENAI_CHAT_MODEL` | `gpt-6-luna` | Modelo de chat da API |
| `OPENAI_EMBED_MODEL` | `text-embedding-3-small` | Embeddings de indexação e consulta |

O Compose de produção repassa `OPENAI_CHAT_MODEL` para o serviço `api`. Para rollback, defina `OPENAI_CHAT_MODEL=gpt-4.1-mini` e reinicie a API; não é necessário reverter o código.

## Contrato de parâmetros

- GPT-6 Luna usa `reasoning_effort: "none"` no Chat Completions. Esse é o modo que permite function calling e mantém `temperature` 0/0,2 no comportamento atual.
- As chamadas de GPT-6 usam `max_completion_tokens`; `max_tokens` é rejeitado pela família GPT-6.
- O fallback para `gpt-4.1-mini` mantém `max_tokens` e não envia `reasoning_effort`, porque o modelo antigo rejeita esse argumento.
- Respostas vazias ou interrompidas por limite não viram resposta válida.

## Limitações e riscos

- Habilitar raciocínio no GPT-6 exige remover `temperature`, aumentar `max_completion_tokens` e refazer a avaliação comportamental.
- Tokens de raciocínio contam como saída; medir custo e latência antes de produção.
- A troca de modelo não altera ACL, confirmação humana, RAG ou retenção.
- O modelo real ainda precisa de smoke e avaliação opt-in autorizados; testes determinísticos não comprovam qualidade semântica.

## Validação local

```powershell
npm run typecheck
npm test
npm run build
npm run rag:evaluate -w @suportai/api
npm run e2e
```

Avaliações reais continuam exigindo autorização de provedor e custo.
