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

## Complemento SA01.4-C — estratégia contextualizada (proposta; não executar)

O contrato candidato agora gera `configurationHash` SHA-256 da configuração (modelo, dimensão, normalizador, algoritmo, contextualização, tamanho e sobreposição) e metadados transitórios por chunk. A identidade do índice legado permanece desconhecida; não preencher campos históricos por suposição. Consolidar em um único manifesto de índice por geração/versionamento da versão, não em dois mecanismos de identidade divergentes. Guardar snapshot do título usado na indexação (o título do documento pode mudar) e identidade por geração; associar cada chunk à geração, com ordinal único, seção/nível/caminho e, só se confiáveis, origem/página. Campos desconhecidos de legado continuam NULL. O texto enriquecido é entrada derivada, nunca evidência original.

Proposta de migração, sem arquivo SQL executável nesta missão: adicionar tabela de gerações/manifestos com FK para versão, identificador da configuração, estado staging/ready/failed, cobertura e snapshot de título; adicionar referência de geração e metadados aos chunks, preservar leitura legado durante transição; índice único (geração, ordinal). Antes de escrever a migration, revisar a PK atual (version_id,ordinal), a estratégia de geração concorrente e todos os leitores (busca, leitura, backup, publicação). Não alterar migrations 001–011. A consulta deve selecionar apenas geração ativa da versão publicada e autorizada. Só comparar vetores cujo modelo/dimensão sejam comprovadamente compatíveis; diferenças de contextualização no mesmo modelo são políticas distintas para A/B, não espaços matematicamente incompatíveis. Modelo histórico desconhecido exige decisão operacional explícita e política lexical segura. Não retroatribuir modelo pelo valor de env.

Reindexação: primeiro inventário read-only por identidade e tamanho/cobertura; calcular chamadas lógicas por chunk e estimativa de custo com tarifa aprovada; congelar candidato e limites; criar jobs seletivos idempotentes por versão+configuração, lease e staging; gerar dados fora da transação; confirmar lease e identidade/versionamento, validar cobertura e invariantes de ACL, publicar geração somente após gates e autorização. Preservar conteúdo editorial imutável e geração ativa anterior até troca atômica. Em falha manter a anterior; retomar por identidade/lease sem duplicar efeitos; rollback aponta de volta à anterior compatível (sem apagar dados), não reverte aprovação editorial. Remoção de geração antiga exige retenção e autorização. Avaliar tamanho/tempo/locks em PostgreSQL descartável antes de aprovar migration. Não há agendamento de reindexação nem flag de ativação no código atual. O candidato é avaliável sem tocar o índice real.
