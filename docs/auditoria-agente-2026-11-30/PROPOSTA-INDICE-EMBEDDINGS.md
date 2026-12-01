# Proposta — identidade do índice de embeddings (SA01.4 / A14)

**Data:** 30/11/2026. **Escopo:** decisão arquitetural e migration futura. **Status:** proposta, não aprovada; nenhuma migration foi criada ou executada nesta entrega.

## Evidência atual

- `apps/api/sql/001_init.sql` declara `knowledge_chunks.embedding vector(1536)` e índice HNSW com `vector_cosine_ops`. O pgvector rejeita vetores de outra dimensão, conforme teste `embedding-identity.test.ts`.
- `apps/api/src/llm.ts` fixa `EMBEDDING_DIMENSIONS=1536`, envia `dimensions:1536` e usa `OPENAI_EMBED_MODEL` (padrão `text-embedding-3-small`) tanto na indexação quanto na consulta, pelo mesmo `embedTextOutcome`.
- A cobertura vetorial é observável (`vector_dims(embedding)` por chunk e chunks com `embedding IS NULL`) por `npm run rag:index-identity -w @suportai/api`.
- **Lacuna:** o banco não registra qual modelo gerou cada vetor. Dois modelos diferentes com a mesma dimensão (por exemplo, `text-embedding-3-small` e `text-embedding-3-large` com `dimensions:1536`) produzem espaços incompatíveis que o schema aceita. Não há evidência de troca efetiva no ambiente implantado; a configuração efetiva não foi verificada nesta sessão.

## Opções

1. **Manter como está e congelar o modelo por configuração operacional.** Menor custo; depende de disciplina externa e não detecta troca acidental.
2. **Registrar a identidade por versão indexada (recomendada).** Acrescentar metadados ao índice e exigir reindexação explícita quando o modelo/dimensão/revisão de chunking mudar.
3. **Recriar todo o índice a cada mudança de modelo.** Simples, mas indisponibilidade e custo altos; inadequado como padrão.

## Proposta (opção 2)

Migration nova, sujeita a revisão separada antes de execução:

- `knowledge_chunks.embedding_model text`, `embedding_dimensions smallint` e, opcionalmente, `embedding_revision smallint` para a política de chunking; nulos para vetores legados (identidade desconhecida).
- `document_versions.index_identity text` ou tabela `embedding_index_manifest` com modelo, dimensão, revisão de chunking, data e SHA da configuração.
- Reindexação seletiva: marcar versões cuja identidade difere da configuração vigente, criar novos `ingestion_jobs` com lease e substituir chunks na mesma transação (`storeClaimedResult` já faz `DELETE`+`INSERT` sob lease).
- Consulta híbrida: comparar somente vetores da identidade vigente; vetores legados continuam disponíveis apenas para busca lexical até reindexação autorizada.
- Operação: endpoint/rotina de diagnóstico (contagem por identidade) e bloqueio de publicação quando a versão exigir reindexação, sem apagar dados.

## Critérios de aceitação da futura tarefa

- Migration revisada e aplicada duas vezes em banco descartável, com checksum estável.
- Índice misto detectado e consultas não comparam espaços diferentes.
- Reindexação seletiva idempotente, com lease, rollback e cobertura registrada.
- Nenhuma chamada paga, troca de modelo ou reindexação de dados reais sem autorização específica.

## Bloqueio

Depende de autorização para migration nova e decisão de arquitetura. Até lá, permanecem válidos o modelo fixo, a dimensão 1536 e o diagnóstico read-only; não há garantia de detecção de troca de modelo de mesma dimensão.
