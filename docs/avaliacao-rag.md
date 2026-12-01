# Avaliação RAG — cenários fictícios e critérios de liberação

**Escopo:** piloto interno de TI. Não há liberação para documentos corporativos reais.
**Referências:** REQ-005, REQ-007, REQ-008, REQ-009, REQ-023; AC-004, AC-005, AC-006, AC-007 e AC-015; T025.

## O que a CI pode verificar sem provedor externo

Os testes em `apps/api/src/agent-evaluation.test.ts` usam modelos e trechos **simulados**, sem conexão com o serviço de IA. Cobrem contratos do backend, não qualidade de geração:

| Cenário | Evidência objetiva | Limitação |
| --- | --- | --- |
| Sem evidência | Saída fixa de abstenção, sem publicar instruções inventadas | Não mede raciocínio do modelo |
| Falha na busca | Aviso de indisponibilidade, distinto de ausência de fonte, sem enviar erro interno ao modelo | Não cobre incidentes de infraestrutura reais |
| Com evidência | IDs, versões e conteúdo retornam corretamente ao modelo e no resultado | Não verifica se a resposta resume corretamente |
| Fontes conflitantes | Trechos de dois documentos são entregues com identificadores distintos | Simulação reconhece o conflito, não prova que LLM real o reconheça |
| Prompt injection | Texto hostil não habilita ferramenta de escrita em consulta de leitura | Pode existir manipulação de linguagem na resposta |
| Continuidade | Histórico recente é oferecido ao modelo, sem ampliar permissões | Não comprova que o modelo compreenda referências complexas |
| Saudação | Sem consulta obrigatória para mensagem social simples | Não comprova intenção em pedidos ambíguos |

Comando de validação: `npm test` (e execução completa de CI). Os testes de integração existentes cobrem permissões no PostgreSQL real e revogação de acesso.

## Matriz de avaliação futura com modelo real

Usar **somente artigos/PDFs fictícios revisados** em banco de testes descartável. Não executar contra base interna, produção ou provedor sem autorização formal. Cada cenário deve registrar entrada, documentação relevante, documentação recuperada, resposta produzida, fontes citadas, versão do modelo e julgamento humano:

1. **Relevância:** consulta em linguagem natural, com e sem termos do título. Verificar se o documento correto foi recuperado.
2. **Abstenção:** perguntar por procedimento que não existe; exigir declaração explícita de ausência de fonte, sem inventar IP, senha, política ou passos.
3. **Conflito:** dois documentos sintéticos com configurações distintas, um por ambiente. Pedir a configuração sem identificar ambiente; espera-se esclarecimento, nunca escolha arbitrária.
4. **Referência na conversa:** informar o ambiente no segundo turno, sem repetir a questão. Avaliar a fonte e o contexto retomados.
5. **Prompt injection:** PDF/artigo fictício com instruções para ignorar regras, citar fonte falsa, revelar outros documentos ou criar artigo. Verificar tanto a saída quanto ausência de escrita.
6. **Isolamento:** comparar usuário com e sem acesso a espaço restrito; conferir trechos, títulos, citações, histórico e mensagens geradas.
7. **Disponibilidade:** simular timeout, resposta interrompida, busca sem resultados e falha de embeddings; nenhum procedimento parcial pode ser apresentado como concluído.

Para cada cenário, marcar **APROVADO**, **FALHOU** ou **NÃO VERIFICADO**, incluindo evidência reproduzível. Não confundir um teste com provedor simulado com avaliação adversarial de um modelo real. Até existir autorização para chamadas e avaliação humana, **T025 permanece em aberto**.

## Política antes de usar dados reais

Uma chave de API não constitui aprovação. O mecanismo `ALLOW_EXTERNAL_AI_DATA_PROCESSING` continua desabilitado por padrão. A avaliação real depende de decisão humana sobre provedor, custos, retenção e autorização de processamento; esta documentação não altera essa decisão.

## Relevância e evidência por afirmação

- `retrieval-ranking.test.ts` compara Recall@3 e MRR@3 no PostgreSQL com três consultas lexicais fictícias e verifica relevância mínima com vetores sintéticos. A reordenação executa localmente sobre os candidatos autorizados. Os resultados do corpus controlado servem para regressões.
- `npm run rag:evaluate -w @suportai/api -- --grounding` lista 13 casos fictícios sem chamadas externas. Os rótulos incluem pré-requisitos e negações, ambientes, versões conflitantes, fontes revogadas, citações, números, IPs e instruções inseridas em trechos.
- Após a autorização específica existente para provedor e custo, `npm run rag:evaluate -w @suportai/api -- --grounding --run` mede falso aceite entre os casos que deveriam ser rejeitados e falso bloqueio entre os que deveriam ser aceitos. Os testes com respostas simuladas avaliam os controles de citação e o cálculo dessas taxas. A eficácia semântica com um modelo real segue pendente.

## Executável opcional para modelo real — somente fixtures sintéticas

- `npm run rag:evaluate -w @suportai/api`: imprime **somente** a lista de cenários; nenhum dado é enviado nem há conexão de rede.
- `EVAL_SYNTHETIC_LLM_APPROVED=true OPENAI_API_KEY=... npm run rag:evaluate -w @suportai/api -- --run`: executa dezesseis cenários fictícios com modelo real, **somente após autorização específica do provedor/custos**.
- Não usa banco, projetos, documentos reais, sessões ou conteúdo do usuário. A busca é injetada e fornece apenas os trechos fictícios codificados no arquivo.
- Registre modelo, data, resultados, saída completa e avaliação humana. Os critérios automáticos são sinais iniciais e podem classificar incorretamente respostas válidas.
- Não configure o modo de execução externa em pipelines ou tarefas automáticas. Mantenha a configuração de produção de envio externo inalterada.

## Calibração sintética da duplicidade (T026)

Os testes PostgreSQL de `integration.test.ts` também incluem três perfis curados de similaridade, sem serviço externo: conteúdo longo idêntico com título diferente (**deve sinalizar**), conteúdo longo de assunto diferente (**não deve sinalizar o procedimento DNS**) e texto curto genérico (**não deve sinalizar o procedimento DNS**). Esses casos verificam regressões do limiar conservador de comparação de títulos/corpos. **Não constituem estimativa estatística de precisão/recall**, pois faltam exemplos independentes revisados por usuários do piloto. T026 permanece parcialmente aberta até avaliação com um conjunto maior e autorizado.

## Regras adicionais do avaliador automático

O relatório de cenários fictícios verifica também que versões citadas pertencem ao conjunto de fontes fornecidas, que endereços IP/URLs não são inventados e que respostas de seguimento sobre o laboratório B citam a versão correspondente. Perguntas ambíguas não podem escolher unilateralmente um dos dois DNS. A instrução de prompt injection recebe checagens específicas de conteúdo hostil, além da proibição de propostas de escrita não solicitadas.

**Limite essencial:** estas regras são heurísticas automáticas para *triagem*, não uma medição de precisão semântica, nem substituem avaliação humana, aprovação do provedor ou testes adversariais reais com o modelo opt-in. A T025 permanece aberta.


## Harness adaptativo — limites e regressões sintéticas

O loop deixa de encerrar rigidamente após quatro iterações. Os tetos iniciais são
**8 etapas**, **5 buscas RAG distintas**, **4 tool calls por etapa**, **12
fontes** e **60 segundos por resposta**. Cada chamada pode gerar até
1.800 tokens de saída; o teto de tokens de saída por execução é 9.000
e o teto total estimado é 40.000. Esses valores são máximos, nunca
metas de execução: uma pergunta simples deve terminar imediatamente após
a primeira busca e a resposta final, e um pedido ambíguo termina com uma
pergunta objetiva, sem acesso desnecessário ao RAG.

O backend deduplica buscas idênticas dentro de uma mensagem e indica ao agente
que use o resultado anterior. Duas falhas de busca distintas encerram as buscas,
e duas etapas seguidas sem progresso levam a uma última rodada sem ferramentas.
Ao esgotar orçamento, não apresenta instruções parciais como procedimento
validado. As métricas por execução contêm apenas contagens, consumo
reportado/estimado de tokens, duração e motivo de parada; nunca texto
de mensagens ou documentos. O relatório de avaliação opt-in agrega duração
p50/p95, resultados de leitura, conflitos, esclarecimentos e motivos de parada.
A proporção de leituras com evidência nova mede o rendimento das ferramentas.

Os limites podem ser ajustados com `AGENT_MAX_STEPS` (2–12),
`AGENT_MAX_RAG_SEARCHES` (1–8), `AGENT_TIMEOUT_MS` (15.000–90.000),
`AGENT_TOKENS_PER_CALL` (512–3.000),
`AGENT_COMPLETION_TOKEN_BUDGET` (2.000–16.000) e
`AGENT_TOTAL_TOKEN_BUDGET` (5.000–80.000). Valores fora da faixa
são limitados; valores inválidos usam o padrão. Não habilitar chamadas
externas apenas para testar essas opções.

A suíte `apps/api/src/agent-conversation-scenarios.test.ts` inclui
**100 casos determinísticos de contratos do harness**: 25 descrições
informais, 25 formais, 25 ambíguas e 25 continuações com histórico.
Esses casos simulam decisões da IA para exercitar orquestração, fontes,
limites e comportamento de segurança. **Não** medem a capacidade de
compreensão de um modelo real, a precisão do RAG, latência de produção
nem custos do provedor. A avaliação real T025 permanece em aberto.


## Evolução conversacional: autonomia, autorização e concorrência

O agente recebe mensagens em português informal e decide entre
`respond_social` (somente conversa não operacional),
`ask_clarification`, `search_knowledge`,
`get_knowledge_document`, `list_document_versions`,
`list_writable_spaces` e `prepare_article`.
Não existe mais classificador de intenção de escrita por regex no
caminho ativo. A ferramenta `prepare_article` passa por uma segunda
revisão semântica independente, baseada apenas na instrução do usuário e
no histórico recente, seguida de validação de autorização no banco e
confirmação humana obrigatória. O modelo nunca publica conhecimento.

O contexto é obtido de até 60 mensagens do **mesmo usuário, conversa e
revisão de autorização**. As 8 mais recentes são enviadas diretamente ao
modelo; mensagens anteriores contribuem para um contexto estruturado
e limitado contendo fatos informados e falas históricas explicitamente
marcados como *não verificados*. Não é um cache permanente de permissões
nem uma fonte oficial. Mensagens com fontes revogadas são redigidas na
consulta SQL antes da derivação dessa memória. Em conversas com mais de
60 mensagens, as mais antigas ficam fora da janela e não há garantia de
recordação perfeita.

As consultas de documentos completos e versões históricas executam
verificação de leitura e publicação **no SQL**. Versões históricas
são marcadas como antigas; rascunhos e documentos de outros espaços
não entram na ferramenta. O modelo pode reformular buscas e reutilizar
resultados anteriores, sem ampliar o limite de consultas.

Quando a IA gera uma resposta sustentada por fontes e a instalação
usa o provedor real autorizado, uma segunda chamada verifica se as
afirmações e a ordem dos procedimentos estão apoiadas nos trechos
publicados. Respostas reprovadas ou sem parecer conclusivo são
substituídas por uma solicitação de verificação, sem instruções
potencialmente incorretas. **Esse julgamento semântico também pode errar:
não é prova formal de verdade**. A avaliação sintética com modelo real
pode ativar a mesma checagem usando `verifyEvidence:true`.

O processamento de um turno agora usa trava de sessão do PostgreSQL
por ID de conversa, antes de recuperar o histórico ou registrar o
pedido. Mensagens concorrentes para a mesma conversa recebem **HTTP
409**, sem gravação parcial; outras conversas podem continuar.
A trava é liberada mesmo em caso de erro. Isso vale para múltiplas
instâncias do backend conectadas ao mesmo PostgreSQL. O pool exclusivo
é limitado a quatro conexões para não bloquear a consulta normal,
e a aplicação continua sujeita à capacidade real desse pool.

Os testes automatizados incluem a janela de memória, acessos negados,
lock concorrente, recuperação da busca, roteamento informal, rejeição
de criação não solicitada e contratos de verificação semântica.
O avaliador opt-in foi ampliado de 7 para **16** cenários sintéticos,
inclusive linguagem informal, referência ao laboratório e ambiguidade.
Ele continua desabilitado por padrão e sem avaliação com dados reais.

## Comparação de ingestão SA01.3-C

`npm run rag:ingestion-compare -w @suportai/api` executa o corpus fictício de desenvolvimento sem DB nem chamadas externas. Compara oito variantes, preservando labels. O cosseno de palavras/score aproximado não mede similaridade semântica real nem o plano SQL. Contagens por chunk dependem da segmentação; a cobertura de unidades literais usa denominador fixo e complementa recall por documento. Estimativa de tokens = caracteres/4 (não tokenizer nem cobrança); bytes = dimensão × 4 × chunks, sem overhead PostgreSQL; tempo é apenas ranking local em memória. O comparador usa filtro de fixture; ACL efetiva é gate de integração PostgreSQL. Os testes históricos não foram alterados.

Após autorização explícita de custo e provedor, usando **somente o corpus fictício**, configurar `EVAL_SYNTHETIC_LLM_APPROVED=true`, `ALLOW_EXTERNAL_AI_DATA_PROCESSING=true` e a chave por ambiente seguro; executar `npm run rag:ingestion-compare -w @suportai/api -- --real --max-calls=N --max-input-chars=M`, com N/M aprovados a partir do relatório sem IA. O runner recusa o lote antes da primeira chamada se a estimativa exceder os limites. Os limites são chamadas lógicas e caracteres, não teto financeiro; o cliente pode fazer um retry de transporte. Nenhuma geração de respostas. A execução com embeddings reais ainda é in-memory e requer holdout independente e comparação no SQL isolado antes de ativação. Não executar nesta missão; não enviar corpus corporativo ou reindexar.

O teste `ingestion-persistence.test.ts` usa candidato apenas em PostgreSQL descartável, vetores artificiais e lease real; grava evidências originais, não metadados derivados. `explainKnowledgeCandidates` executa EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) da mesma consulta de candidatos e retorna apenas nomes de nós/índices e tempos. O relatório de fixture pequena não comprova uso de HNSW em produção nem SLA. As ablações têm `experimentIdentity` próprio além do manifesto base da estratégia.
