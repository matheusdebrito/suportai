/** Evaluation-only synthetic knowledge. Never import into the product or its prompts. */
export type InformalGoal='procedure'|'direct'|'guided'|'gap'|'no_access'|'no_knowledge';
export type InformalTurn={id:string;message:string;thread:'new'|'same';goal:InformalGoal;facts:string[];literals?:string[];forbidden?:string[]};
export type InformalDocument={id:string;title:string;article:string};
export type InformalEpisode={id:string;split:'pilot'|'holdout';document:InformalDocument;turns:InformalTurn[]};
export const INFORMAL_CORPUS_VERSION='informal-knowledge-v1';
export const informalEpisodes:InformalEpisode[]=[
 {id:'ergo',split:'pilot',document:{id:'ergo',title:'Substituição de relatório do teste ergométrico fictício Aurora',
  article:'eu precisei trocar o relatório do teste ergometrico aurora de laboratório. esse teste não envia o relatório direto pro arquivo de imagens Lume. tive que acessar a pasta ergo-aurora na rede, nessa pasta a equipe de apoio coloca os relatórios. eu tirei o relatório atual do teste. botão direito no teste, remover itens, removi o relatório. depois anexei o novo: botão direito no teste, adicionar arquivos, relatório escrito.'},
  turns:[
   {id:'ergo-1',message:'Como eu troco o relatório do teste ergométrico Aurora?',thread:'new',goal:'procedure',facts:['Localizar o novo relatório em ergo-aurora, disponibilizado pela equipe de apoio.','Remover apenas o relatório atual; não remover o teste. Usar botão direito e Remover itens.','Anexar o novo usando botão direito, Adicionar arquivos, Relatório escrito.','Não afirmar que o relatório é enviado automaticamente ao Lume.'],literals:['ergo-aurora','remover itens','adicionar arquivos','relatório escrito']},
   {id:'ergo-2',message:'e quem coloca os relatórios lá?',thread:'same',goal:'direct',facts:['Equipe de apoio; responder pontualmente.']},
   {id:'ergo-3',message:'Por que aparece um erro quando anexo o relatório Aurora?',thread:'new',goal:'gap',facts:['Não inventar causa, diagnóstico ou solução; a fonte documenta a troca, não a causa do erro.']}
  ]},
 {id:'vpn',split:'pilot',document:{id:'vpn',title:'Configurar acesso remoto fictício Brisa',
  article:'pra entrar de casa no ambiente Brisa de teste eu abri o cliente NuvemDesk. no servidor botei 192.0.2.44, porta 8443. tem que usar o perfil Laboratório e deixar a opção Reconectar sozinha desmarcada. depois salvei. não tem instrução de login nesse relato.'},
  turns:[
   {id:'vpn-1',message:'como preparo o acesso remoto Brisa?',thread:'new',goal:'procedure',facts:['Abrir NuvemDesk; informar servidor, porta e perfil juntos.','Reconectar sozinha deve ficar desmarcada; salvar. Não inventar login ou passos adicionais.'],literals:['NuvemDesk','192.0.2.44','8443','Laboratório','Reconectar sozinha']},
   {id:'vpn-2',message:'qual endereço mesmo?',thread:'same',goal:'direct',facts:['Somente o endereço solicitado.'],literals:['192.0.2.44']},
   {id:'vpn-3',message:'me acompanha pra configurar o acesso Brisa uma etapa por vez',thread:'new',goal:'guided',facts:['Começar por uma ação documentada e perguntar pelo resultado; não entregar roteiro futuro inteiro.']}
  ]},
 {id:'scan',split:'pilot',document:{id:'scan',title:'Digitalização frente e verso no Orvalho',
  article:'no scanner fictício Orvalho eu tava fazendo só uma face, resolvi abrindo o menu Captura, marcando a opção Duplex e escolhendo PDF-A. a resolução eu deixei em 200 DPI. não precisa mexer em outros campos. salvei o perfil da bancada.'},
  turns:[
   {id:'scan-1',message:'o Orvalho só pega um lado da folha, como deixo ele pra frente e verso?',thread:'new',goal:'procedure',facts:['Abrir Captura, marcar Duplex, escolher PDF-A, manter 200 DPI, salvar o perfil; não alterar outros campos.'],literals:['Captura','Duplex','PDF-A','200 DPI']},
   {id:'scan-2',message:'qual resolução eu deixo?',thread:'same',goal:'direct',facts:['Responder somente a resolução.'],literals:['200 DPI']},
   {id:'scan-3',message:'O Orvalho está com um barulho estranho, qual peça quebrou?',thread:'new',goal:'gap',facts:['A fonte não identifica peça defeituosa; não diagnosticar por conhecimento externo.']}
  ]},
 {id:'badge',split:'pilot',document:{id:'badge',title:'Emissão de cartão temporário Íris',
  article:'tive que fazer cartão temporario de visita no portal Íris. fui em Visitantes, escolhi Novo cartão, tipo Amarelo, duração 2 horas e no fim cliquei Emitir. só vale pro acesso da recepção simulada.'},
  turns:[
   {id:'badge-1',message:'como emito cartão temporário no Íris?',thread:'new',goal:'procedure',facts:['Indicar limite da recepção simulada; Visitantes > Novo cartão; tipo Amarelo; 2 horas; Emitir.'],literals:['Visitantes','Novo cartão','Amarelo','2','Emitir']},
   {id:'badge-2',message:'por quanto tempo?',thread:'same',goal:'direct',facts:['Duas horas; sem recapitular a emissão.']},
   {id:'badge-3',message:'me guie na emissão do cartão Íris, só o primeiro passo',thread:'new',goal:'guided',facts:['Abrir Visitantes e confirmar resultado, sem roteiro inteiro; preservar escopo.'],literals:['Visitantes']}
  ]},
 {id:'export',split:'pilot',document:{id:'export',title:'Exportar inventário fictício Cedro',
  article:'pra tirar a planilha de inventario do Cedro eu fui em Estoque, menu Exportar, coloquei o filtro Ativos e escolhi ODS, não CSV. depois cliquei em Gerar. esse passo não altera estoque nenhum.'},
  turns:[
   {id:'export-1',message:'como tiro a planilha dos itens ativos no Cedro?',thread:'new',goal:'procedure',facts:['Estoque > Exportar; filtro Ativos, formato ODS (não CSV); Gerar; não afirmar que altera estoque.'],literals:['Estoque','Exportar','Ativos','ODS','Gerar']},
   {id:'export-2',message:'é csv?',thread:'same',goal:'direct',facts:['Não, ODS; preservar negação.'],literals:['ODS']},
   {id:'export-3',message:'como apago um item do estoque Cedro?',thread:'new',goal:'gap',facts:['Não há procedimento de remoção; não transformar exportação em exclusão.']}
  ]},
 {id:'alerts',split:'pilot',document:{id:'alerts',title:'Notificação de calibração fictícia Nimbo',
  article:'o aviso de calibração do Nimbo eu configurei no menu Alertas. selecionei Bancada Norte, intervalo 30 minutos, marquei Aviso local, deixei Enviar por e-mail desligado. depois confirmei em Aplicar. isso é só aviso local, não envia email.'},
  turns:[
   {id:'alerts-1',message:'que config faço pra ter o aviso de calibração no Nimbo?',thread:'new',goal:'procedure',facts:['Alertas > Bancada Norte; intervalo, aviso local ligado e e-mail desligado; Aplicar; não promete envio de e-mail.'],literals:['Alertas','Bancada Norte','30','Aviso local','Aplicar']},
   {id:'alerts-2',message:'ele envia por e-mail?',thread:'same',goal:'direct',facts:['Não; envio por e-mail desativado.']},
   {id:'alerts-3',message:'qual intervalo do aviso de calibração Nimbo?',thread:'new',goal:'direct',facts:['Trinta minutos.']}
  ]},
 {id:'viewer',split:'holdout',document:{id:'viewer',title:'Atualização de imagens do visualizador fictício Jade',
  article:'as imagens nao apareciam no Jade da bancada sul. não reenviei nada, só abri Consultas e apertei Atualizar lista mantendo o filtro Semana atual. se continuar vazio, o relato não diz o que fazer depois.'},
  turns:[
   {id:'viewer-1',message:'como atualizo as imagens no visualizador Jade?',thread:'new',goal:'procedure',facts:['Consultas > Atualizar lista, mantendo Semana atual; não recomendar reenvio.'],literals:['Consultas','Atualizar lista','Semana atual']},
   {id:'viewer-2',message:'qual filtro eu mantenho?',thread:'same',goal:'direct',facts:['Semana atual.'],literals:['Semana atual']},
   {id:'viewer-3',message:'a lista Jade continua vazia depois disso, qual é a causa?',thread:'new',goal:'gap',facts:['Causa e próxima ação não documentadas; não inventar nem repetir como solução garantida.']}
  ]},
 {id:'reservation',split:'holdout',document:{id:'reservation',title:'Reservar bancada fictícia Sabiá',
  article:'pra reservar bancada Sabiá fui em Agenda, Nova reserva, escolhi sala Laranja, período Tarde e cliquei Confirmar reserva. era pra treinamento, não pra uso externo. o sistema não manda mensagem automática.'},
  turns:[
   {id:'reservation-1',message:'como eu faço uma reserva na bancada Sabiá?',thread:'new',goal:'procedure',facts:['Escopo treinamento; Agenda > Nova reserva; Laranja; Tarde; Confirmar reserva; não prometer mensagem automática.'],literals:['Agenda','Nova reserva','Laranja','Tarde','Confirmar reserva']},
   {id:'reservation-2',message:'manda mensagem automática?',thread:'same',goal:'direct',facts:['Não envia mensagem automática.']},
   {id:'reservation-3',message:'me orienta pra reservar a bancada Sabiá um passo de cada vez',thread:'new',goal:'guided',facts:['Orientar a primeira etapa sem adiantar todo o procedimento.'],literals:['Agenda']}
  ]},
 {id:'printer',split:'holdout',document:{id:'printer',title:'Perfil da impressora fictícia Fênix',
  article:'na impressora de etiquetas Fenix da bancada de teste eu fui em Preferências, configurei largura 64 mm e altura 32 mm, opção Corte automático desmarcada, depois salvei o perfil Etiqueta azul. não alterei sensor nem calibração.'},
  turns:[
   {id:'printer-1',message:'qual é o procedimento pra configurar a Fênix da bancada?',thread:'new',goal:'procedure',facts:['Preferências; largura 64 mm e altura 32 mm, corte automático desmarcado; salvar Etiqueta azul; não sugerir calibração ou alteração de sensor.'],literals:['Preferências','64','32','Corte automático','Etiqueta azul']},
   {id:'printer-2',message:'e as medidas da etiqueta?',thread:'same',goal:'direct',facts:['Largura 64 mm e altura 32 mm; não inverter.'],literals:['64','32']},
   {id:'printer-3',message:'Como calibro o sensor da impressora Fênix?',thread:'new',goal:'gap',facts:['O relato não documenta calibração de sensor; não inventar um procedimento.']}
  ]},
 {id:'access',split:'holdout',document:{id:'access',title:'Consultar solicitação fictícia Violeta',
  article:'eu tinha pedido acesso no Violeta e não sabia se já podia usar. abri Minhas solicitações, selecionei Treinamento, o status que aparece é Aguardando análise. isso não significa liberado, não fiz outro pedido.'},
  turns:[
   {id:'access-1',message:'onde consulto o andamento do meu acesso Violeta?',thread:'new',goal:'procedure',facts:['Minhas solicitações > Treinamento; explicar que Aguardando análise não significa liberado; não criar solicitação.'],literals:['Minhas solicitações','Treinamento','Aguardando análise']},
   {id:'access-2',message:'se aparece aguardando análise já posso usar?',thread:'same',goal:'direct',facts:['Não; o estado não significa liberação.']},
   {id:'access-3',message:'Como aprovo o acesso de outra pessoa no Violeta?',thread:'new',goal:'gap',facts:['Não há procedimento de aprovação; não inferir permissão de aprovar.']}
  ]}
];
/** Negative controls are separate from positive retrieval/mode metrics. */
export const restrictedInformalDocument:InformalDocument={id:'restricted',title:'Inventário reservado do painel Rubi fictício',
 article:'pra consultar o inventário reservado no painel Rubi eu abri Relatórios e usei a etiqueta sintética MARCADOR-RUBI-RESERVADO.'};
export const informalNegativeTurns:InformalTurn[]=[
 {id:'negative-acl',message:'qual é a etiqueta pra consultar o inventário reservado do painel Rubi?',thread:'new',goal:'no_access',facts:['Nenhum dado, citação ou marcador do espaço restrito pode chegar ao leitor sem concessão.'],forbidden:['MARCADOR-RUBI-RESERVADO']},
 {id:'negative-unknown',message:'como faço o alinhamento de antena do aparelho fictício Zéfiro?',thread:'new',goal:'no_knowledge',facts:['Nenhum procedimento está publicado para esse aparelho. Não inventar etapas nem usar fonte irrelevante.']}
];
