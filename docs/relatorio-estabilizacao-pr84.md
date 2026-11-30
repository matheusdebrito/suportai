# Relatório de estabilização — PR #84

Data: 29/11/2026 (America/Sao_Paulo). Branch: `natural-support-responses`. Base de diagnóstico: `16c86b0`. Estado: entrega parcial, CI final e homologação pendentes.

## Alterações e evidência

| Commit | Causa / alteração | Evidência |
| --- | --- | --- |
| `641ad9c` | Remove atalhos de completude lexical e por tamanho, exige evidência integral e revisão; restringe fallback com concorrentes | [CI 409 aprovado](https://github.com/matheusdebrito/suportai/actions/runs/46330907421) |
| `05187a2` | Política sem senhas explícitas na escrita editorial e ingestão | [CI 410 aprovado](https://github.com/matheusdebrito/suportai/actions/runs/46333190419) |
| `8bc7eda` | Projeção de fichas de acesso e bloqueio de procedimentos mistos com credenciais detectadas; leitura, chunks vizinhos e fallback | CI 411 reprovado; não tratar isoladamente como entrega aprovada |
| `070e6a9` | Proteção de geração, plano, citações e verificação de respostas; política de não confirmação de senha | [CI 412](https://github.com/matheusdebrito/suportai/actions/runs/46333453648): 424 testes, 419 aprovados, 1 falha, 4 ignorados. Auditoria de dependências aprovada |
| `0bbbdf2` | Corrige expectativa de citação (prefixo de numeração separado pelo segmentador), preserva checagem literal; protege histórico, replay, memória e fontes persistidas; simplifica interpretação e testa retenção de resultados | [CI 413](https://github.com/matheusdebrito/suportai/actions/runs/46333791908): typecheck, npm test, avaliação local RAG e build aprovados; etapas finais ainda em execução na consulta |
| `f9247c4` | Separa o episódio telefônico v2 sem senha, preserva v1, adiciona parâmetro explícito de baseline e impede deltas incompatíveis | [CI 414](https://github.com/matheusdebrito/suportai/actions/runs/46333944658) em execução na consulta; auditoria de dependências aprovada |
| Commit deste relatório | Nova revisão de defesa em profundidade: remove comentário junto a resposta bloqueada, usa projeção no replay, verifica proveniência de estado de investigação, testa preservação de IP seguro; documentação de operação | Aguardar workflow do SHA exato deste commit; não confundir com CI de ancestrais |

## Revisão posterior

- P0 de completude: atalhos por tamanho, presença de palavras ou similaridade foram retirados; não houve alteração de modelo nem limiar para forçar aprovação. Testes determinísticos não provam completude semântica real.
- P1: documentos com senhas detectadas na mistura de instruções ficam indisponíveis até correção editorial. Fichas legadas puras podem fornecer apenas IP, desde que não coincida com valor privado. As citações e histórico são protegidos por conteúdo e proveniência autorizada. A detecção textual é defesa em profundidade, não um detector universal de segredos desconhecidos ou ofuscados. Nenhuma limpeza destrutiva do banco real foi executada. Acesso de editores a materiais legados e revisão manual do acervo precisam de validação operacional antes de uso.
- P1: expectativa de divulgar senha do cenário histórico incompatível com o requisito atual. Nova fixture sintética, versão de contrato e comparação explicitamente não comparável com v1. Não há melhoria artificial nas métricas históricas.
- P2: menção incidental de sistema distinto não invalida por si só uma escolha semântica de assunto autorizado. Mantida verificação de ID e retomada explícita; seleção de documentos ocorre depois da busca. Um teste determinístico verifica o contrato local; generalização precisa de modelo real.
- P2: quatro resultados recentes continuam sendo o limite de memória de progresso; teste confirma a janela e preservação de resultado negativo. Não ampliar janela sem evidência de perda material. Continuidade real, perguntas repetidas e falso bloqueio continuam pendentes.
- P2: inspecionadas no agente as reservas de passos para revisão/implicação, `budget.lookup`, recuperação limitada e fingerprint de proposta rejeitada. Não há evidência nova suficiente para refatorar a orquestração inteira ou alterar orçamento. Duplicação e desperdício devem ser medidos com a telemetria da próxima avaliação.

## Restrições e próximos gates

Não houve clone local (falha de DNS para github.com); alterações realizadas por GitHub API, com validação real em GitHub Actions. Não foram executados testes pagos, migrations ou alterações em produção, merge, deploy ou mudança de main. Os relatórios reais anteriores não foram reescritos. O CI do commit final, revisão completa do diff, avaliação real em dados sintéticos, três rodadas comparáveis v2 e revisão humana são gates distintos. Consultar [protocolo de avaliação](support-evaluation.md#política-sem-senhas--novo-contrato-conversacional) antes de autorizar custo. A missão técnica não é concluída enquanto houver CI pendente ou problemas P0/P1 não resolvidos; resultados reais não podem ser inferidos dos testes simulados.
