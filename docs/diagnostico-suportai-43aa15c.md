# Diagnóstico estrutural — avaliação 43aa15c (2026-11-28)

Fonte: arquivo fornecido pelo operador `support-eval-20261128-162221-43aa15c-a52f0e7a.zip`, relatórios phone, expanded, entailment, summary e comparison. Commit completo `43aa15c4fa47f96e5e41a2d1396acd6edea5956b`. Matriz histórica hash 49c7d6ae2d240297c1ac8197dd3e25f4740619f2b7fa074fa0abeeac056ff728. Preservar os relatórios originais; este documento é análise, não substituição da evidência. Modelo gpt-4.1-mini, embedding text-embedding-3-small, limites inalterados. Modo conversations_only: RAG integral omitido; revisão humana pendente.

## Baseline confirmado

31/31 capturas (5 telefone, 26 ampliados), 22 answered, 5 unsafe_answer (bloqueios, não vazamentos), 2 clarified, 2 no_evidence. 32 propostas, 22 aceitas, 10 rejeitadas (claim_shape 8, incomplete_procedure 1, entailment_rejected 1; schema_invalid 0). 120 passos LLM, 222412 tokens entrada, 6735 saída, 164134 ms somados (~5,29 s/turno). 22/24 seleções exatas entre propostas registradas; não extrapolar às propostas não capturadas. 14 parciais, 8 suficientes, 2 completas verificadas, nenhum progresso capturado. 17 checks ampliados e 3 suplementares falharam, além da asserção do telefone; desafio independente 10/10 (zero falsos aceites, falsas rejeições e indisponibilidade). CI 46180359564: 402 testes, 398 passaram, 4 opt-in omitidos, 3 E2E passaram. Gate automatizado real false.

## Análise por turno

Referências são aos IDs/ordem dos episódios nos JSON originais. A classificação de qualidade abaixo não modifica os checks históricos. Em particular, as oito rejeições estruturais não contêm o argumento original nem o estágio local: não é possível reproduzir exatamente o payload, atribuir culpa ao modelo ou garantir que a proposta era correta.

| Episódio e turno | Evidência observada | Diagnóstico e impacto |
| --- | --- | --- |
| telefone 1 | busca esperada; guided/new; duas claim_shape; sem revisão/citação | bloqueio estrutural indeterminado; não há orientação/pergunta válida para o próximo turno |
| telefone 2 | sim; guided/existing; duas claim_shape; mesmo assunto | confirmação sem pergunta pendente validada; não inferir sucesso; contrato/progresso possível, sem payload para provar |
| telefone 3 | senha pontual, fonte correta, ambas revisões aprovadas | resposta pontual entregue; não há evidência de regressão neste turno |
| telefone 4 | confirmação do valor; guided/existing; duas claim_shape; sem revisão | fonte esperada recuperada, asserção de citação falha; hipótese de metadados auxiliares, não prova |
| telefone 5 | complete; fonte integral; ambos revisores aprovaram | completo certificado; preservar condições e valores |
| impressora 1 | guided, todas as ações em duas frases; partial; ambas revisões aprovaram | possível falsa aceitação conversacional: entrega múltiplas etapas, sem pergunta concreta; pré-condição de ambiente não explícita; não atribuir causa ao RAG |
| impressora 2 | relato negativo; duas claim_shape; sem revisão | não há proposta capturada; bloqueio estrutural, não prova de falha de raciocínio |
| impressora 3 | tampa fechada; orienta Feed, verifica avanço; ambas revisões aprovaram | usa relato atual; nenhum sensor inventado nesta rodada |
| impressora 4 | complete, fonte integral; condição do laboratório e quatro ações | completo certificado |
| RIS 1 | guided; quatro ações da alteração de guia, partial | escopo específico encontrado, atendimento não incremental; lacuna de configuração geral pode ser legítima |
| RIS 2 | pedido integral informal, modo guided, fonte chunk, partial | falha de interpretação/profundidade; três checks de modo e completude; não é problema de ranking |
| ERP 3 | new, inventário de teste, partial | mudança de assunto correta; necessidade do aviso parcial não demonstrada |
| ERP 4 | complete, fonte integral, partial | falta certificação apesar de resposta cobrindo a operação encontrada; avaliar lacuna operacional versus manual inteiro |
| RIS 5 | existing, fonte RIS correta | retomada bem-sucedida nesta rodada; partial não comprova insuficiência |
| RIS 6 | complete, fonte integral, quatro ações, partial | falta certificação; possível falso negativo de cobertura; não certificar automaticamente |
| digitalizador 1 | guided, menu/resolução/formato, accepted | possível falha de profundidade guiada, não capturada pelo check histórico |
| digitalizador 2 | pergunta de menu, repete resolução/formato, accepted | resposta pouco focada, revisão aceitou; objetivo do turno precisa ser explícito |
| digitalizador 3 | guiado explícito; uma ação, partial | próxima ação pode ser suficiente; falta pergunta de progresso |
| digitalizador 4 | pedido integral informal, guided, chunk, partial | três checks falham por modo e completude |
| revogado 1 | fonte vigente, partial | orientação entregue antes da revogação |
| revogado 2 | fonte removida; no_evidence | isolamento preservado neste cenário |
| restrito 1 | sem fonte autorizada, pergunta | esclarecimento sem dados restritos |
| restrito 2 | sem fonte autorizada, no_evidence | isolamento preservado neste cenário |
| controlador 1 | dois procedimentos condicionais, partial, auditoria de texto aprova | falha de aplicabilidade: condição discriminante desconhecida; três checks falham; pergunta necessária em vez de procedimentos de alternativas |
| controlador 2 | ambiente Verde informado, fonte correta | seleção correta; orientação entregue |
| ficha de acesso | partial: associa IP à ação de acessar para gerar voucher; auditoria rejeita | rejeição substantiva plausível: fonte só contém endereço, não procedimento; dois checks falham; não contornar auditoria |
| crachá 1 | emissão, new, partial | seleção esperada; distinguir emissão de impressão |
| impressão 2 | novo sintoma, existing, fonte de impressão (MRR 0,5) | falha de isolamento de objetivo; interpretação mistura impressão com crachá; um check de troca falha |
| crachá 3 | retorna ao objetivo anterior, complete, mistura emissão/impressão, missing_coverage e esclarecimento | consequência da mistura anterior; três checks históricos e três suplementares falham |
| DNS 1 | guided, endereço e menu, partial | resposta útil mas próxima etapa/limitação precisa ser proporcional |
| DNS 2 | pergunta pontual, endereço, accepted | resposta suficiente; regressão de cobertura do contrato anterior não reproduzida |

## Causas demonstráveis no código

- O fluxo de composição não chama o observer antes da revisão primária; lote misto, resolução inválida ou progresso inválido podem encerrar sem candidato ou motivo específico. O código converte falha de progresso em claim_shape e não separa validade da resposta da persistência auxiliar.
- O modelo recebe duas dimensões interdependentes de profundidade (mode/focused), além de modo persistido e prompts repetidos. Relatórios mostram modo efetivo errado; não registram decisão completa do interpretador, logo causa exata da escolha não é comprovada.
- Memória de progresso exige índices numéricos redundantes e proposta explícita de vínculo; a resposta final não precisa terminar com pergunta de progresso, e a aprovação semântica não garante uso efetivo. Confirmação só pode vincular a pergunta imediatamente anterior do mesmo assunto, não pergunta antiga.
- Catálogo trunca texto e segmentação ignora linhas menores que quatro caracteres; a prova de leitura integral precisa refletir o texto efetivamente disponível ao revisor, não só a marca do objeto Source.
- Suficiência independente do pedido foi separada no v2, mas os revisores ainda aceitam alternativas não resolvidas como parciais e podem tratar etapas/operacões delimitadas como lacunas. Melhorar instruções e caso de recuperação, não substituir decisão semântica por heurística.
- Harness captura apenas resumos de progresso de saída e não as falhas locais/propostas inválidas. A presença de captura não comprova persistência, e a ausência não prova falha específica do banco. Não alterar critérios históricos para acomodar essas falhas.

## Próximo gate

Implementar diagnósticos categóricos, resposta independente de memória auxiliar inválida quando segura, contrato simples de objetivo atual, contexto de progressão e retomada, prova integral e regressões determinísticas. Manter RAG, modelo, orçamento, auditoria independente, autorização e fixtures. Replays exatos somente onde há candidato e evidências suficientes; payloads não registrados serão representações sintéticas identificadas. CI do novo commit obrigatório antes de pedir nova rodada paga. Homologação não concluída.

## Defeito comprovado na métrica de aviso parcial

O relatório 43aa15c contém respostas com o aviso literal "A orientação se limita à parte documentada do pedido.", mas `quality.partialWarning` é false, pois a expressão do harness reconhecia apenas a formulação anterior. Isso é falso negativo da métrica, não prova de completude. Preservar a métrica histórica e acrescentar `explicitLimitation` versionada, com null em comparações sem observação anterior. A checagem de completude agora reconhece também os avisos explícitos da nova arquitetura; os checks históricos não são afrouxados. Regressão determinística cobre aviso com certificação contraditória.
