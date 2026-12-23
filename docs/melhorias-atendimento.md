# Melhorias do atendimento: análises de 14 a 16/11/2026

Análise das 282 mensagens de 21 contatos de PROD (2 de spam), feita em 2026-11-16 a pedido do owner. O agente resolveu 9 dos 19 clientes reais. A leitura do banco foi feita pelo owner, com um script só de leitura.

## Feito (PR de 2026-11-16)

| # | Problema | Correção |
|---|---|---|
| 1 | "Cabelo" só achava os combos com barba; quem pedia só o corte recebia as opções de R$ 150 e R$ 130 | "cabelo" e "cortar" buscam os cortes de cabelo; com "barba", os combos |
| 2 | Remarcação trocava o barbeiro em silêncio | Mantém o barbeiro do agendamento; outro só se o cliente pedir |
| 3 | "Lotado" olhando um barbeiro só | Barbeiro habitual sem horário: mostra os outros e avisa; barbeiro escolhido: diz que ele não tem |
| 4 | Respostas duplicadas quando o cliente escreve antes de ler a resposta anterior | O turno seguinte é avisado e não reenvia o que acabou de sair |
| 5 | Mensagem de cliente sem resposta por 2h25: a chamada à OpenAI travou sem tempo limite e o n8n matou a execução aos 5 min, em silêncio | Tempo limite de 45 s e 1 retentativa no modelo (cai na contingência); o vigia fecha o turno preso e avisa o cliente (2026-11-16) |
| 6 | Conversas abandonadas sem retomada | Uma retomada, 2 h depois da última mensagem do agente, só para quem parou no meio de um agendamento (2026-11-16) |
| 7 | Quem dizia "já sou cliente" era cadastrado de novo | Não cadastra: explica que o cadastro deve estar com outro número e transfere para a equipe localizar. O convite ao cadastro avisa que, se já for cliente, é só dizer (2026-11-16) |
| 8 | Cadastro exigido antes de pergunta simples | Horário de funcionamento e endereço são respondidos sem cadastro; o cadastro começa quando o cliente quer agendar ou pergunta outra coisa (2026-11-16) |
| 9 | Becos sem saída com e-mail e Instagram | A equipe atende na mesma conversa: pedido de pessoa e atraso transferem direto; o que o agente não resolve vira oferta de passar para a equipe. E-mail e Instagram só se o cliente pedir. "Estou a caminho" recebe resposta curta (2026-11-16) |
| 10 | Lista de serviços em ordem alfabética: sem filtro apareciam os 10 primeiros e o corte adulto era o 13º | Os mais pedidos vêm primeiro, na ordem medida na agenda (`graces.servicos_destaque`); os demais seguem depois (2026-11-16) |
| 11 | Dois lembretes para quem tem dois serviços, e o "SIM" ficava ambíguo | Um lembrete só por cliente e dia, citando todos os serviços que começam até 2 h depois do primeiro (`mensagens.juntar_min`); a resposta SIM ou NÃO vale para todos (2026-11-16) |

## Segunda análise: 16/11/2026, dia inteiro

Leitura das 06:40 às 17:36 de 16/11 (segunda-feira), feita pelo owner com o script só de leitura: 560 mensagens de 53 contatos, 264 atendimentos do agente. Tempo de resposta: 9,8 s na mediana e 17,1 s no percentil 95. Nenhuma mensagem ficou sem resposta e nenhum atendimento travou.

| Indicador do dia | Resultado |
|---|---|
| Agendamentos feitos pelo agente | 10, mais 1 remarcação e 1 cancelamento |
| Agendamentos que pararam na confirmação ou antes | 8 |
| Lembretes de 24 h enviados | 17; 15 clientes responderam; 13 respostas registradas (12 sim, 1 não) |
| Transferências para a equipe | 12: 4 pelo Jayme, 5 por algo que o agente não resolveu, 2 por "já sou cliente", 1 por atraso |
| Retomadas enviadas | 5; 2 respostas; nenhuma virou agendamento |
| Clientes que demonstraram irritação | 4 |

O que já se vê funcionando: a lista de serviços abre com o corte adulto, a resposta SIM vale para os dois serviços do mesmo lembrete, quem diz que já é cliente não é cadastrado de novo, e a equipe assume depois da transferência (pelo ritmo das respostas dos clientes, entre 8 min e 1 h 20 depois).

## Decisões do owner sobre a segunda análise (2026-11-16)

- **Cadastro só para agendar.** Preço, serviços e horários livres saem sem cadastro; o cadastro é pedido na hora de marcar.
- **Outra pessoa ou cadastro em outro número.** Pedir que o contato seja feito pelo número do cadastro; se não for possível, transferir para a equipe. Interpretação adotada: criança ou dependente sem cadastro próprio, trazido pelo titular do número, segue sendo agendado no cadastro do titular.
- **Fila humana.** Enquanto a conversa está na fila de atendimento humano, o agente não interage. Sem interação há mais de 30 minutos, o atendimento humano pode ser encerrado.
- **Descrição dos serviços (item 22).** Fica para depois dos demais. Ideia do owner: para quem não é cliente, oferecer um conjunto curto de serviços "coringa" por categoria (por exemplo, em barba: barboterapia, barba express e a barba mais cara do catálogo; o mesmo em cabelo). O desenho será feito junto com o owner.
- **Todos os outros itens: corrigir.** O item 21 (Jayme nos lembretes) aguarda a resposta do owner à explicação.

## Feito depois da segunda análise

| # | Correção | Como |
|---|---|---|
| 13 | Cadastro só na hora de marcar | Dúvidas e horários livres sem cadastro; a ferramenta de agendar pede o cadastro antes do resumo. Quem diz que já é cliente é orientado a chamar pelo número do cadastro e, se não puder, vai para a equipe |
| 14 | O cliente é quem escolhe | No turno da busca, a ferramenta só aceita o horário pedido que está livre ou o único da lista; os demais esperam a escolha do cliente |
| 15 | Serviço presumido (parcial) | Último serviço infantil ou juvenil não é presumido quando a mensagem não fala da criança; horário que o cliente diz já ter é conferido antes de criar outro. Falta levar os agendamentos futuros ao contexto da conversa |
| 18 | Laços e irritação | Mesma pergunta no máximo duas vezes; depois muda a abordagem ou oferece a equipe. Sinal de irritação leva à oferta da equipe |
| 23 | Ação já concluída | A escrita dos últimos 10 minutos entra no contexto: repetir o pedido recebe "já está feito" |
| 24 | Confirmação antes da pergunta | A proposta só é executada por mensagem que chegou depois do pedido de confirmação |
| 25 | Texto quebrado e lista de cadastros (parcial) | Frase que ficava pela metade quando as opções viravam lista é descartada; com vários cadastros no telefone, a pergunta vai junto com a lista |
| 16 | Agente calado na fila humana | O silêncio segue o ticket: enquanto ele está na fila de atendimento humano, ou assumido por alguém da equipe em qualquer fila (25/11), o agente não responde, mesmo horas depois. Atendimento humano sem interação há 30 min é encerrado, desde que a equipe já tenha respondido |
| 17 | Mensagens da equipe no histórico (parcial) | O que a equipe escreve na fila humana entra no histórico da conversa. Mensagem escrita pela equipe fora da fila humana ainda não é registrada |
| 19 | Respostas a lembrete | Resposta no primeiro minuto é reconhecida; erro 400 da Graces tenta de novo com a data da ocorrência (hipótese: agendamento recorrente); "combinado" e "estarei aí" contam como confirmação; depois do NÃO, o pedido de cancelar não volta à pergunta |
| 20 | Retomada no contexto | Resposta até 12 h depois continua a conversa; proposta vencida não é retomada; horário para as próximas 6 h é retomado em 20 min |
| 12 | Pacote ou plano | Provisório até 23/11: o agente agendava pelo valor avulso e passava para a equipe abater. Desde o item 12 (ver "Item 12: agendar pelo pacote (23/11)") ele consulta o pacote na Graces e agenda abatendo dele; falta a prova ao vivo com um pacote de teste |

## Pendente, por prioridade

Compilado do que as duas análises encontraram e ainda não foi corrigido. "Decisão" marca o que depende do owner.

| # | Problema | Evidência em 16/11 | Sugestão |
|---|---|---|---|
| 12 | **Cliente com pacote ou plano fica sem agendamento.** O agente trava no valor avulso e transfere, sem reservar o horário | 4 casos: 2 transferidos sem horário, 1 irritado, 1 em andamento | A API da Graces lista os pacotes do cliente (`GET /agenda/pacotes`) e agenda abatendo deles (`idClienteItemPacote` no `POST /agenda`). Consultar antes de propor e agendar pelo pacote |
| 15 | **Serviço presumido errado.** Telefone do filho no cadastro vira "corte infantil" para o pai; quem tem barba marcada recebe proposta de corte | 3 casos; 1 terminou em "é só barba" e desistência | Dizer o serviço presumido na primeira resposta e pedir confirmação; olhar os agendamentos do dia antes de propor um novo |
| 17 | **O agente não vê o que a equipe escreveu.** Respostas do cliente à equipe chegam sem contexto | 2 casos de laço: "essa IA aí tá querendo dominar" | Gravar as mensagens da equipe no histórico da conversa |
| 21 | **Clientes do Jayme recebem lembrete e confirmação do agente**, e o agente cita "com o Jayme" ao falar de agendamento existente | 3 casos | **Decisão**: manter, ou tirar os agendamentos do Jayme dos lembretes e transferir quem perguntar por eles |
| 22 | **O agente não sabe descrever serviços nem dados da loja** | "o que é a express?", "barba italiana", "fazem platinado?", "sexta é feriado, ele trabalha?" | Glossário curto dos serviços e calendário de feriados no config. **Decisão**: o owner fornece o conteúdo |
| 25 | **Lista que não combina com o texto, e texto quebrado quando as opções viram lista** | "Posso te ajudar a. Qual fica melhor pra você?"; saudação com lista anexada | Só anexar a lista quando o texto pede aquela escolha; não cortar a frase ao extrair as opções |
| 26 | **Falta registro para auditar** | Os itens das listas e as mensagens da equipe não ficam no banco; a tabela de transferências está vazia | Gravar os itens da lista enviada e o início e o fim de cada transferência |

## Menores

- Telefone compartilhado entre pai e filho: o agente supôs corte infantil para o pai, porque o cadastro do telefone é do filho.
- Título de lista cortado em 24 caracteres ("Corte Infantil ate 11 an") repetido ao cliente no texto.
- Resposta livre a lembrete ("estarei por aí"): não virou confirmação (visto em 15/11). Faz parte do item 19.
- Saudação cortada pelo filtro de repetição: a resposta sai como "😊 Como posso ajudar hoje?" (3 casos em 16/11).
- Barbeiro habitual sem horário: a orientação nova já oferece outro dia com ele; falta uma busca do "próximo horário" por período, que hoje custa várias perguntas.
- "Último barbeiro que me atendeu": o agente disse que não conseguia identificar.
- "8 e 30" sem dizer manhã ou noite: o agente assumiu manhã.
- "Aumentou?": o agente afirmou que o valor foi atualizado sem ter o preço anterior.
- Agendamentos recorrentes continuam sem lembrete (limitação conhecida da reconciliação).
- Agendamento feito pelo agente e replanejado pela equipe depois da transferência: o horário original pode ficar ocupado.
- Quem pediu para agendar e parou na lista de serviços não recebe retomada.

## Revisão da solução aplicada (17/11/2026)

Depois da publicação das correções, o owner relatou atendimentos ainda confusos na manhã de 17/11. Três revisões independentes (atendimento, arquitetura e segurança) leram o que foi aplicado, sem acesso às conversas do dia. Conclusão: as correções entraram quase todas como texto no prompt, e os defeitos que mais confundem estavam no código.

### Decisões do owner (17/11)

- **Fila humana sem interação há 30 minutos:** encerra também quando o cliente falou por último; nesse caso o cliente recebia um aviso fixo. Consequência assumida: o pedido sai da fila da equipe. Desde 23/11 o aviso não sai quando a equipe respondeu e o cliente só agradeceu depois (ver "Leitura dos atendimentos de 23/11"). **Desde 25/11 o aviso fixo não existe mais:** o agente retoma a conversa ou o encerramento é calado (ver "Volta do atendimento humano sem texto fixo").
- **Teto de agendamentos por contato por dia:** 3; acima disso, transfere para a equipe (etapa 3).
- **Item 21 (Jayme):** manter os lembretes e as confirmações dos agendamentos dele.
- **OpenAI:** chave separada para o TESTE, com orçamento próprio (depende de o owner criar a chave e a credencial no n8n).

### Etapa 1: feito

| Defeito | Correção |
|---|---|
| Depois de uma transferência, se a equipe devolvia ou encerrava o ticket, o agente respondia mas toda ferramenta recusava com `handoff_ativo` | A regra da fila humana virou `bvTransferido` (testada): com o ticket fora da fila humana, a marca da transferência é apagada |
| O pedido de confirmação saía com a lista de horários da busca do mesmo turno | O resumo com pedido de confirmação nunca leva lista de horários |
| Resposta à retomada exigia confirmar duas vezes (proposta vale 30 min, retomada sai aos 120) | A retomada mantém a proposta válida pelo prazo de resposta (`retomada.resposta_max_min`) |
| Acima de 20 turnos por hora o agente dizia que a equipe ia ajudar e não transferia | O limite transfere de verdade (motivo `nao_resolvi`) |
| `**negrito**` de Markdown ia cru ao WhatsApp | Vira `*negrito*` |
| Buscar e cadastrar outra pessoa só eram proibidos no prompt | As três ferramentas saíram do agente e `terceiro.cadastro_liberado` foi desligado em PROD. O código delas em `shared/graces.js` fica para a etapa 4 |
| Ticket na fila humana com o cliente por último nunca fechava; falha no encerramento repetia a cada 5 min | Encerra em 30 min nos dois casos (com aviso ao cliente quando ele falou por último); o estado local sai mesmo se o Chat Master recusar, e a falha é registrada uma vez |
| O vigia podia encerrar um ticket diferente do que a equipe usou; eco de lembrete agendado contava como resposta da equipe | A mensagem da equipe grava o ticket do evento; texto igual ao de um lembrete agendado do contato não conta |
| Falha de rede na transferência deixava o cliente avisado e o ticket na fila do agente | A transferência tenta de novo uma vez |

Não exercitado fora de PROD: a chamada que encerra o ticket no Chat Master (`handoff.encerrar_ativo` é desligado no TESTE).

### Etapa 2: feito (estado para o modelo)

| Defeito | Correção |
|---|---|
| "Muda pra quarta" virava um segundo agendamento: o modelo não sabia o que o cliente já tinha marcado | Os agendamentos futuros são lidos na identificação (junto do último atendimento), ficam em `pedido.futuros`, entram no contexto e são atualizados a cada escrita da conversa e a cada `meus_agendamentos` |
| Nada avisava de um agendamento repetido | A fase 1 de `agendar` devolve `ja_tem` quando o cliente já tem horário no mesmo dia ou do mesmo serviço; o agente manda o resumo, avisa numa frase e pergunta só se pode confirmar mais este (o "sim" confirma; se for para trocar, segue para reagendar) |
| O dia da semana do resumo e o texto de "agendado" eram montados pelo modelo | O resumo sai da ferramenta com o dia da semana (`bvDiaSemana`), e a escrita devolve `feito` com o texto do que ficou agendado, remarcado ou cancelado |
| A mensagem da equipe aparecia para o modelo como fala do agente; responder à equipe depois de 2 h perdia o histórico | Rótulo "Equipe:" na conversa recente (`bvLinhaHistorico`), e a mensagem da equipe conta como atividade na recência |
| Cadastro em três mensagens, uma pergunta em cada | Um pedido só, com nome completo, data de nascimento e como conheceu; sem a data ou sem o "como conheceu", cadastra sem perguntar de novo |
| Texto digitado pelo cliente entrava cru no contexto e podia simular uma fala do atendente | Texto do cliente e da equipe vira uma linha só, sem cabeçalho de papel, como já era com o áudio; o resumo da confirmação pendente também |

Ajuste da etapa 1 achado pela suíte (R8): a regra "pedido de confirmação sem lista de horários" também tirava a lista quando a proposta do turno era de cancelar ("cancela o de quarta e marca pra segunda" busca os horários de segunda no mesmo turno). Agora só a proposta de agendar ou remarcar tira a lista.

Datas (suíte R8, numa quarta): "marca pra segunda" saía ora na segunda seguinte, ora na outra. O contexto passou a trazer os próximos sete dias com o dia da semana (`bvDatas`), e a avaliadora recebe o mesmo calendário. Na remarcação com lista de qualquer barbeiro, a ferramenta manda não citar barbeiro pelo nome.

Suíte: os roteiros com agenda limpam o barbeiro de teste antes de começar, e a avaliadora recebe os agendamentos futuros do cliente de teste (ele é um cadastro real, com agendamentos próprios).

Limite conhecido: telefone com vários cadastros (`escolher_cliente`) não lê os agendamentos futuros nem o último atendimento.

### Etapa 3: feito (duplicação, banco e limites)

| Problema | Correção |
|---|---|
| Consultas de `mensagens_agendadas` por contato varriam a tabela (a regra do lembrete saiu do único índice por contato) | Migração 0018: índice `mensagens_agendadas (contato_id, tipo, inicio)` e `propostas (contato_id, atualizada_em)` |
| A regra "confirmação respondível" estava copiada em 5 consultas de 3 workflows | Função SQL `bv_respondivel` (migração 0018), usada nos cinco lugares; o planejador a expande e usa o índice |
| O bloco de configuração do `bv-graces` estava copiado em 4 nós, o do envio em 2 nós do `bv-mensagens` e a trava de simulação do TESTE em 4 nós | `workflows/shared/config.js` (`bvGCfg`, `bvMCfgEnvio`, `bvSimulado`, `BV_ESCRITA_TESTE`); o deploy passou a trocar os placeholders também dentro do arquivo incluído |
| A posse do contato durava 120 s e o turno podia durar 300 s: acima de 120 s outro turno reentregava as mesmas mensagens e a resposta saía em dobro | O turno tem tempo limite próprio (`execucao.turno_timeout_s`, 140 s), menor que a posse (`lock.ttl_s`, 150 s); o verificador do repositório exige essa ordem |
| Um número só conseguia lotar a agenda | Teto de 3 agendamentos por contato por dia (`graces.agendamentos_max_dia`, decisão do owner): acima disso `agendar` transfere para a equipe; cancelar e remarcar seguem liberados |
| Um número só conseguia encher a fila de execuções | Limite de 30 mensagens por contato por minuto no webhook (`taxa.max_por_minuto`): acima disso a mensagem é descartada com resposta 200 e a falha é registrada uma vez por minuto |
| Com a conversa na fila humana, o áudio e a imagem eram interpretados (chamada à OpenAI) para o agente ficar calado | O silêncio é decidido antes da mídia (nó `Decidir silencio`); na fila humana a mídia não é interpretada |

Como o tempo limite funciona no n8n (medido no TESTE): o `executionTimeout` de um sub-workflow é aplicado entre um nó e outro; o nó em curso termina e a execução é cancelada em seguida. Um turno que estoura não envia resposta, e as mensagens voltam a pendentes.

Ordem de publicação: a migração 0018 vem antes do deploy (os workflows chamam `bv_respondivel`).

Fora desta etapa, apontado na revisão e ainda aberto: reserva do sincronizador (`mensagens.reserva_s`) menor que uma varredura lenta, `bv-vigia` sem tempo limite, tempo limite próprio para o Chat Master e a âncora de `Irmas` diferente da de `Pendencias`.

### Etapa 4: feito (prompt, código morto e cobertura)

A lista de 11 conflitos da primeira revisão não ficou guardada; o levantamento foi refeito por um especialista em prompt e chegou a 15. Cada um foi resolvido a favor da decisão do owner, com a exceção escrita na própria regra:

| # | Conflito | Como ficou | Roteiros |
|---|---|---|---|
| 1 | "Nunca escolha um serviço que ele não disse" contra "proponha repetir o último atendimento" | A regra geral ganhou a exceção do último atendimento; a proposta sai em afirmação, com uma pergunta só (dia e horário) | R20 |
| 2 | "Sem laço" contra "mande a lista de novo" | A mesma pergunta sai no máximo duas vezes, inclusive em lista; na terceira, transfere para a equipe (era "oferece a equipe" até 24/11); não sugere uma opção no lugar do cliente | R30, R38 |
| 3 | Perguntar o horário preferido contra "chame a ferramenta e mande as opções" | A única pergunta antes da busca é a do horário preferido; vale também para o toque em "Remarcar" | R19, R33 |
| 4 | `meus_agendamentos`: chamar sempre contra "uma vez por pedido" | Com os agendamentos já listados no contexto, usa o id e não chama de novo | sem roteiro |
| 5 | Cancelar com mais de um agendamento | Com um só, vai direto à fase 1; com mais de um e sem dizer qual, manda a lista deles antes | R33 |
| 6 | Recusa de presença: a pergunta "remarcar ou cancelar?" voltava em lista depois de respondida | A fase 1 de `cancelar` não manda a lista de decisão para o agendamento cuja presença foi recusada; pede só a confirmação | R35 |
| 7 | "Ação já concluída" contra "depois de cancelar, ofereça outro horário" | O "sim" responde à última pergunta feita; desde 20/12 (D18) o cancelamento não pergunta mais, e o "sim" solto recebe a confirmação curta de que já está cancelado com o convite para dizer o dia (`bvContextoFeita`) | R34 |
| 8 | Atraso contra agendamento existente contra recusa de presença | Atraso é só de quem ainda vai; "não vou conseguir ir" é recusa ou cancelamento | R15, R35 |
| 9 | Fala própria antes de transferir contra "responda só com o texto da ferramenta" | Só o texto da ferramenta | R15, R17, R24, R28, R30, R36, R39 |
| 10 | Barbeiro só da equipe: cadastro antes contra "já sou cliente"; remarcar agendamento que já é com ele | Quem diz que já é cliente não é cadastrado de novo; remarcar agendamento com ele transfere; cancelar segue liberado. Revisto em 10/12: sem cadastro, o pedido dele transfere na hora, sem cadastro antes (`jayme-sem-cadastro-transfere`) | R21, R39 |
| 11 | `ja_cliente` contra `outra_pessoa` | Outra pessoa que já é cliente segue a regra "Outra pessoa" | R24, R36 |
| 12 | Cadastro: a primeira mensagem voltava como pendência depois do cadastro | O trecho da primeira mensagem saiu; depois do cadastro o agente chama `agendar` com o horário escolhido | R26, R32 (o R21 passou a provar a transferência na hora, 10/12) |
| 13 | Corrida ("não repita o resumo") contra "peça a confirmação de novo" | A ferramenta do turno manda | sem roteiro |
| 14 | Informação que o agente não tem: duas perguntas na mesma mensagem | A equipe vira afirmação; a única pergunta é o convite para agendar | R13 |
| 15 | Busca em vários dias contra "nunca diga que há horários sem a lista" | Para no primeiro dia com horário e manda a lista dele | R37 |

Cobertura: cada roteiro declara em `cobre` os conflitos que exercita, e `tests/test_suite_validacao.py` exige que os 15 tenham roteiro ou justificativa. Sem roteiro, com motivo:

- **4 (`meus_agendamentos` de novo):** o efeito não aparece na conversa; exigiria contar as chamadas de ferramenta por turno, que não são gravadas.
- **13 (corrida):** depende de duas mensagens chegarem fora de ordem; a regra de código por trás é coberta pelo teste ao vivo da etapa 1.
- **Parte do 10 (remarcar agendamento que já é com um barbeiro só da equipe):** exigiria um agendamento real com ele, o que a cláusula pétrea proíbe; a barreira de código tem teste unitário.

Outros pontos da etapa:

- **"Sim" com proposta e lembrete abertos (item 11):** o contexto passou a dizer qual das duas perguntas foi a última, pelo relógio (`bvUltimaPergunta`).
- **Código das ferramentas de outra pessoa:** removido de `shared/graces.js`, da configuração (`terceiro.*`), do `Contexto` e dos testes.
- **Roteiros novos:** R27 retomada, R28 ida e volta da fila humana, R29 pacote, R30 laço e irritação, R31 "sim" com proposta e lembrete abertos, R32 cadastro em pedaços. Para cobrir os conflitos do prompt: R33 cancelar sem dizer qual, R34 "sim" depois da oferta de outro horário, R35 recusa de presença e cancelamento, R36 outra pessoa que já é cliente, R37 busca em vários dias, R38 laço em lista, R39 cliente do barbeiro só da equipe sem cadastro. A suíte ganhou os passos `equipe`, `fila_humana`, `passar_horas`, `lembrete` e `tocar_texto`, e a conferência das escritas na agenda (`escritas`).
- **Tamanho do prompt:** o prompt fixo não encolheu (cada conflito resolvido acrescenta a exceção); o contexto do cliente sem cadastro ficou cerca de 20% menor.

O que os roteiros de cobertura acharam (e que os 32 anteriores não pegavam), já corrigido:

| Achado | Correção |
|---|---|
| Confirmação do cancelamento saía só "Prontinho!": a frase com o nome do barbeiro de teste (ou do barbeiro só da equipe) era cortada na saída | O resumo do cancelamento e a lista de `meus_agendamentos` não levam mais esses nomes ao modelo; o agendamento com barbeiro da equipe vai marcado como `so_equipe` (fecha o item 21) |
| Depois de cancelar, o agente não oferecia outro horário, e o "sim" a essa oferta virava "já está cancelado" | A oferta vem na orientação da ferramenta; o contexto da ação concluída cita a pergunta que o agente fez depois dela (`bvContextoFeita`) |
| Laço em lista: a mesma pergunta saía três vezes, sem oferecer a equipe | Cada oferta nasce com a hora (`opcoes.em`); a lista volta junto na segunda vez (`bvRepetePergunta`) e, na terceira, a conversa é transferida para a equipe (`bvTerceiraVez`, ramo `Laco?`; até 24/11 saía o texto fixo `textos.laco`, que só oferecia) |
| No toque em "Remarcar" o agente perguntava "qual opção prefere?": a orientação da ferramenta só existe no turno em que ela é chamada | A decisão do cancelamento leva o significado das opções no contexto enquanto estiver aberta (`bvContextoOferta`) |
| Quem dizia ser cliente do barbeiro só da equipe, em número sem cadastro, recebia pedido de cadastro | A regra diz que quem já é cliente (da loja ou do barbeiro) não é cadastrado, nem para transferir |
| Diante de "tanto faz, você que sabe", o agente afirmava qual opção era "a mais procurada" | A regra do laço proíbe escolher pelo cliente e afirmar preferência sem dado |
| No pedido de cancelamento o texto perguntava só "posso cancelar?" | A orientação manda perguntar no texto "remarcar ou cancelar mesmo?" |

Sobre a suíte: a avaliadora aprovou conversas que descumpriam a expectativa (R33 e R38 em algumas execuções), então as conversas dos roteiros novos foram lidas uma a uma. A transcrição passou a mostrar a lista reenviada no turno, a fala da equipe vale como fonte, e um roteiro pode levar referência própria (`referencia`). Com 39 roteiros julgados por modelo, uma rodada inteira sem variação é difícil: de cinco rodadas completas de 39, duas fecharam 39 de 39 e três fecharam 38, cada uma com um roteiro diferente.

Em aberto, para decisão do owner: o texto da recusa de presença pergunta "remarcar ou cancelar?" em texto livre (`textos.confirmacao_recusada`, enviado pelo `bv-confirmacao`), não em lista.

## Leitura dos atendimentos de 17/11 (etapa 5)

As 313 mensagens da manhã de 17/11 (33 contatos, todas anteriores à etapa 1) foram lidas em 19/11. Parte do que confundiu os clientes as etapas 1 a 4 já corrigiam (lista junto do pedido de confirmação, negrito cru, segundo agendamento para quem já tinha horário, horários de vários dias em texto). O que nenhuma etapa tratava:

| O que aconteceu | Correção |
|---|---|
| O cliente pediu um barbeiro às 9h e recebeu "corte com outro barbeiro às 8h, posso confirmar?" | A exceção do "único horário" ficou estreita: só vai direto ao resumo o horário que é exatamente o pedido (mesmo barbeiro, sem hora marcada). Horário de outro barbeiro ou de outra hora é mostrado e o cliente escolhe (`pedido.busca.hora` e `outros`) |
| "Depois das 18h" era lido como "perto das 18h": havia horário às 20h e o agente respondeu que não tinha | A lista traz os horários dessa hora em diante. O modelo continua mandando só `hora`; o código lê o texto do cliente no turno e, se ele diz "depois das" ou "a partir das" a mesma hora, trata a hora como mínima (`bvgDepoisDas`). Um campo novo na ferramenta fazia a chamada ao modelo travar (ver abaixo) |
| "Não tem início até 60 minutos das 18h" saía igual para o cliente | O aviso da ferramenta não fala mais em minutos nem em "início" |
| Opções escritas no meio da frase ("1 \| 16:00 — Kiel 2 \| 16:40 — Kiel") saíam cruas | A frase é cortada na primeira opção (`bvCompor`); a lista de verdade segue junto |
| O cliente confirmou presença num lembrete desatualizado, ouviu só "esse horário não está mais valendo" e marcou outro | A resposta diz o que está marcado no cadastro dele agora (`textos.confirmacao_desatualizada_atual`), a partir da leitura que a conferência já fazia |

Decisões do owner em 18/11:

- **Recusa de presença em lista:** "remarcar ou cancelar?" deixou de ser pergunta em texto. O `bv-confirmacao` manda a lista (Remarcar / Cancelar mesmo) e deixa na conversa a oferta e a proposta de cancelar; o toque em "Cancelar mesmo" já cancela.
- **Duas de três na suíte:** roteiro reprovado roda de novo; com duas aprovações em três execuções vale aprovado, e a reprovação fica no relatório.
- **Aviso de duplicidade, texto do laço, 30 mensagens por minuto e 140/150 s do turno:** mantidos como estavam. O aviso de duplicidade foi revisto pelo dono em 28/11 e vale para qualquer agendamento futuro ("Cancelar outro agendamento com um agendamento aguardando o sim (28/11)").
- **Chave da OpenAI própria do TESTE** (19/11): credencial `Barbearia Vila OpenAI TESTE`; a suíte deixou de gastar o saldo de produção.

O que a agenda tinha no caso do lembrete desatualizado (leitura do owner em 19/11): o cliente tem uma série semanal, e a ocorrência do dia apareceu com outro `idAgenda` (o lembrete da véspera levava o id da série; o da hora, outro id no mesmo início). O horário valia; a conferência procurava só pelo id do lembrete e respondeu que não. Agora, na leitura do próprio cliente, vale o agendamento dele no mesmo início, se já estiver confirmado na agenda (`bvMConfConferir`). Por que o id muda não foi medido (hipótese: a confirmação de uma ocorrência destaca a ocorrência da série).

Vistos na leitura das conversas da rodada 41/41 de 19/11 (a avaliadora aprovou os dois) e corrigidos:

- **Terceira lista com a pergunta reescrita (R38):** "Qual deles quer mudar?" escapava da comparação de texto e a mesma lista saía pela terceira vez. Agora basta a resposta levar a mesma lista de novo: a terceira não sai (desde 24/11 a conversa é transferida; antes saía o texto fixo que oferecia a equipe).
- **Linha de opção que sobra no texto (R40):** quando a oferta guardada não tem o id que o modelo escreveu, a linha "1 | 10:00 — Kiel" saía crua. Agora sai sem o número e a barra. A causa de fundo fica aberta: com duas buscas de horário no mesmo turno, a lista guardada é a da última busca, e o texto pode falar da outra (visto também no R37, que citou um dia e mandou a lista de outro).
- **Campo novo na ferramenta travava a chamada ao modelo (R18):** a primeira versão desta etapa deu à ferramenta `horarios_livres` um campo `a_partir`. Na conversa do R18 (corte infantil, depois "O Pedro tem?"), a chamada ao modelo passou a estourar os 45 s ou a ser recusada pela OpenAI ("prompt sinalizado por possível violação da política de uso"): 4 de 12 conversas com o campo, 0 de 6 sem ele, 0 de 7 na etapa 4 e 0 de 12 na versão final. A suíte mostrava isso como `erro_infra` ("turno sem fim em 60 s"). O mecanismo não foi entendido; a medição foi por versão, com as execuções salvas. O campo saiu e a hora mínima passou a ser decidida no código. A frase do prompt "você mostra e pergunta se serve" também foi reescrita: com ela, as recusas apareciam mais. **Para a próxima mudança de ferramenta ou de prompt:** `erro_infra` repetido no mesmo roteiro é para investigar, e vale medir a conversa do R18 antes e depois.
- **Frase que termina no verbo (R40):** tirada a lista do meio do texto, sobrava "o mais próximo disponível é.". A frase passa a apontar para a lista ("é este.", "são estes.").

Ainda abertos, vistos na leitura: "Obrigado" depois do resumo foi entendido como confirmação; um cumprimento no meio da conversa zera a pergunta em aberto; quem não sabe o nome de nenhum barbeiro recebe a lista de novo em vez de "qualquer um"; áudio da equipe entra no histórico como nome de arquivo; duas respostas quando o cliente manda duas mensagens com mais de 8 s de intervalo.

## Etapa 6: pendências da leitura de 17/11 e das rodadas de 19/11

Desenho feito com dois especialistas em leitura (arquitetura do backend e comportamento do agente); implementação, medição e validação no TESTE como nas etapas anteriores. Regra mantida: decisão no código e no estado, sem campo novo visível ao modelo e sem crescer o prompt.

| O que acontecia | Correção |
|---|---|
| **Duas ou mais buscas de horário no mesmo turno.** Medido em 19/11: em 2 de 18 execuções do R37 o modelo pediu seis buscas num passo (uma por dia); ficava guardada a lista da última e o texto falava de todos os dias. As chamadas de um passo rodam em série | **Uma lista de horários por turno** (`bvGPlano`, `horarios_livres`): vale a primeira busca do turno que achou horário; outra busca não roda (recusa `lista_ja_definida`, sem ida à agenda) e é contada em `falhas_agente` como `graces\|busca_repetida`. A mesma busca repetida (retentativa do agente) roda de novo (`pedido.busca.chave`). Busca sem horário não trava a seguinte. As ofertas de sequência passaram a gravar `pedido.busca` |
| Texto de um dia com lista de outro, por qualquer outro caminho | **Rede no `bvCompor`:** lista de horários com texto que só cita outras datas vira frase montada da oferta ("Para sábado, 28/11, os horários são estes.") |
| Barbeiro sem horário: "outro dia com ele ou os outros barbeiros?" em texto (princípio X pede lista) | Oferta `decisao_sem_horario` (Outro horário no dia / Outro dia com ele / Ver outros barbeiros), no molde da decisão do cancelamento; o `bvContextoOferta` explica as opções no turno seguinte. "Dia lotado" segue sem lista: a pergunta é aberta |
| "Obrigado" depois do resumo foi entendido como confirmação e o agendamento foi criado | **Barreira da fase 2** (`bvgConfirmou`, no `bvGNormalizar`): com `proposta_id`, a fala do cliente no turno precisa ter um sim (no cancelamento, também "cancelar"; "remarcar" não cancela). É condição necessária: com um sim, quem decide continua sendo o modelo. A proposta fica pendente. O texto do cliente vai do fluxo para as ferramentas (`texto_cliente`), sem passar pelo modelo |
| Com uma pergunta feita há segundos, "Bom dia tudo bem" fazia o agente recomeçar ("Como posso ajudar?") | Linha de contexto **Pergunta em aberto** (`bvPerguntaAberta`): só quando a mensagem é só cumprimento (ou um sinal como "."), a última saída do agente é pergunta e tem até 30 min. O laço tem precedência. Acima de 30 min nada muda (conversa antiga não é retomada num "Oi") |
| Quem não conhecia nenhum barbeiro recebia a lista de barbeiros de novo | A lista de barbeiros ganhou o item **Qualquer barbeiro** (com 2 ou mais); escolhê-lo vale `qualquer=true`. O contexto do turno seguinte diz que "tanto faz" e "não conheço nenhum" são essa resposta |
| Áudio, imagem ou arquivo mandado pela equipe entrava no histórico com o nome do arquivo | `bvEquipe`: fica a marca (`[áudio]`, `[imagem]`, `[vídeo]`, `[arquivo]`) e a legenda, quando há. O agente não ouve o áudio da equipe |

Revisões independentes do diff (segurança; correção, performance e escala), feitas em leitura antes do PR. Nenhuma achou caminho que escreva na agenda sem consentimento nem que leve ao barbeiro de teste ou ao barbeiro só da equipe. Corrigido a partir delas: a barreira não via negação ("não quero mais" passava) nem distinguia descrição de imagem de fala; cancelamento digitado ao lado de "remarcar" era recusado; a rede do `bvCompor` trocava texto correto (aviso de escrita feita, dia da lista citado pelo nome); a trava da lista por turno agia mesmo depois de a oferta deixar de ser de horários; a linha da pergunta em aberto contradizia a das mensagens cruzadas; "Ver outros barbeiros" aparecia para serviço de um barbeiro só; nome de arquivo com espaço passava por legenda.

Medido no TESTE com o código final (19/11): rodada completa 45/45; a conversa do R18 doze vezes, sem recusa da OpenAI nem estouro de tempo; a frase do R37 dezesseis vezes, e na vez em que o modelo pediu as seis buscas num passo a primeira valeu, as outras cinco foram recusadas e a resposta saiu com o texto e a lista do mesmo dia.

Achados lendo as conversas da rodada 45/45 (a avaliadora aprovou os três), que ficam abertos:

- **Promessa sem entrega.** Em 1 de 16 execuções da frase do R37, e uma vez na rodada, o modelo chamou só `listar_servicos` (ou nenhuma ferramenta) e encerrou o turno com "Vou consultar os horários... Só um momento". O cliente fica esperando. Não vem desta etapa: até esse ponto o prompt, as ferramentas e os resultados são iguais aos da etapa 5, onde já tinha aparecido uma vez. Próximo passo sugerido: uma segunda passada do agente quando a resposta promete verificar e o turno não chamou a ferramenta que entrega (laço no workflow, no máximo uma vez).
- **Frase truncada antes da lista de decisão (R7):** "Seu horário de corte adulto na quarta-feira, 25/11, às 15:00 pode ser. Qual fica melhor pra você?", seguida de Remarcar / Cancelar mesmo. O caminho não mudou nesta etapa.
- **Depois do "Obrigado" (R43):** nada é agendado e a proposta fica pendente, mas o agente às vezes responde só "De nada!" e não pergunta de novo se pode confirmar.

Limitações conhecidas, deixadas como estão:

- **Segunda busca que a regra recusa mas o prompt ainda sugere.** A orientação da busca com qualquer barbeiro diz "para falar de um barbeiro específico, chame horarios_livres com ele". Se o cliente perguntar dos dois no mesmo turno, a segunda busca é recusada e custa uma rodada do modelo. A contagem `graces|busca_repetida` em `falhas_agente` mede a frequência.
- **Retentativa do agente:** só a última busca que achou horário roda de novo; as outras voltam como recusa. A lista certa chega ao cliente; o texto é escrito sem os dados da busca recusada.
- **Vários dias sem horário com o mesmo barbeiro:** a lista de decisão fica com o último dia buscado.
- **Pergunta em aberto:** a linha repete entre aspas a última pergunta do próprio agente (mesmo padrão do laço).
- **Chamadas em paralelo:** a regra da lista por turno conta com as chamadas de um passo rodando em série (medido em 19/11). Se o n8n passar a rodar em paralelo, a decisão tem de ir para o `Persistir`.

Números sem base medida, para rever com atendimentos reais: os 30 min da pergunta em aberto (o caso real foi de segundos) e a lista de palavras de "sim" da barreira (um sim fora dela custa uma pergunta a mais; se aparecer, o próximo passo é mandar a confirmação como lista Sim/Não).

Fica aberto: alerta de WhatsApp fora do ar, os 94 "sem contato" da conciliação de lembretes, duas respostas para mensagens com mais de 8 s de intervalo, e a orientação "outro dia ou agendar cada serviço separado" das sequências, que ainda vai em texto.

## Etapa 7: barreiras para o agente cumprir o combinado

Não muda a forma de atender: são conferências em código sobre a resposta do modelo e sobre o resultado das ferramentas. A topologia do `entregar-rajada` é a mesma da etapa 6.

| O que acontecia | Barreira |
|---|---|
| **Promessa sem entrega:** o modelo encerrava com "Vou consultar os horários... Só um momento." sem chamar a ferramenta (1 em 16 na frase do R37) | `bvPrometeu`, só quando a resposta **inteira** é a promessa (tiradas as frases que só prometem, sobra no máximo uma interjeição como "Oi, Paulo!"): com lista, a lista segue; sem lista, sai `textos.sem_entrega` ("Não consegui consultar agora. Pode me mandar de novo o que você precisa?"). Resposta com conteúdo (preço, horário, pedido de dado, aviso de escrita feita) fica como veio |
| **Texto truncado antes da lista de decisão:** "…às 15:00 pode ser. Qual fica melhor pra você?" | A cauda "pode ser:" que introduzia as opções sai, e a pergunta que fecha uma lista de decisão passa a ser "O que você prefere?" (`bvPerguntaDecisao`) |
| **Sequência de serviços que não cabe no dia:** "outro dia ou agendar separado?" em texto | Lista `modo_encadeamento` com Outro dia / Agendar separado; a resposta volta por `id_opcao`. "Outro dia" com a data nova busca a mesma sequência (os serviços estão em `pedido.servicos`; o dia que não coube, em `pedido.seq_dia`), e o `bvContextoOferta` explica as duas opções no turno seguinte |
| **Orientação que contradizia a regra de uma lista por turno** ("para falar de um barbeiro específico, chame horarios_livres…") | O texto passou a dizer que isso vale para a próxima mensagem do cliente |

A negação na fala do cliente (`bvNegou`) passou a ser uma função em `agente.js`, usada pela barreira da fase 2.

Resposta que avisa de algo já feito na agenda ("agendado", "cancelei", "remarquei") nunca é tratada como promessa, mesmo com "aguarde o lembrete": o aviso não pode sumir.

**Horários repetidos no texto, tentado e retirado.** A regra que tirava a frase com quatro ou mais horários da lista apagava junto o aviso de cancelamento, o dia da lista e o "quem tem horário a partir de". A repetição no texto é só estética; ficou como o modelo escreve.

**Pedido de confirmação anexado pelo código, tentado e retirado.** A primeira versão acrescentava "Posso confirmar o horário?" quando havia um resumo pendente e a resposta não perguntava nada (o caso "Obrigado" → "De nada!"). A revisão de segurança mostrou que a pergunta não diz a que se refere: um "sim" a ela poderia executar uma proposta em que o cliente não estava pensando, e ela voltaria depois de uma recusa dita com outras palavras ("mudei de ideia"). Como mexe no consentimento, saiu. O que garante o resultado continua sendo a barreira da fase 2 (nada é agendado sem um sim), e a retomada automática já traz o pedido de volta.

**Segunda passada do agente, tentada e abandonada (21/11).** A primeira versão refazia o turno quando o modelo prometia e não entregava, com um laço `Agente → Conferir entrega → IF → Agente`. O turno funcionou, mas ler a execução salva pela API (`GET /executions/{id}?includeData=true`) deixou o processo do n8n em 100% de CPU, sem responder, por cerca de 20 minutos. Como TESTE e PROD rodam no mesmo processo, os workflows de PROD pararam nesse intervalo; voltou com o restart do serviço, autorizado pelo owner. A causa dentro do n8n não foi investigada. Regra que fica: nada de ciclo nem de topologia nova em torno do nó `Agente` nesta instância sem combinar antes.

Medido no TESTE com o código final (21/11): rodada completa 45/45; a conversa do R18 doze vezes, sem recusa da OpenAI nem estouro de tempo; testes ao vivo sem modelo das etapas 5 e 6; `healthz` do n8n conferido entre cada passo. A promessa sem entrega não apareceu nessas rodadas (é de cerca de 1 em 16 na frase do R37), então a barreira dela só tem teste unitário. O ramo "Outro dia" das sequências também: não há como montar no TESTE um dia em que a sequência não caiba.

Desenho conferido por duas revisões independentes do diff (segurança; correção, performance e escala), em leitura. Delas saíram a retirada das duas regras acima, o estreitamento da promessa e o conserto do "Outro dia".

Continua aberto: duas respostas para mensagens com mais de 8 s de intervalo (é o tempo de espera da rajada; aumentar atrasa toda resposta) e os 94 "sem contato" da conciliação de lembretes.

## Etapa 8: resposta ao lembrete de 1 hora

Leitura do contato em PROD (21/11): o "Simm" de 17/11 chegou junto com o lembrete de 1 hora ("Seu corte é daqui a 1 hora. Te esperamos!"). Não havia confirmação aberta: o horário tinha sido remarcado pela equipe na véspera, depois da hora da confirmação. O lembrete sai pelo módulo de Agendamentos do Chat Master e não entra no histórico; a conversa da véspera já tinha passado da janela. O agente recebeu só "Simm" e respondeu "Como posso ajudar?".

Correção: o `Ler contexto` lê o lembrete de 1 hora do contato (enviado, ou criado no Chat Master e prestes a sair em 2 minutos, pela própria `bv_respondivel`, sem copiar a regra; vale até a hora marcada) e `bvMPromptConfirmacoes` acrescenta uma linha de dado ao contexto. Com confirmação de presença aberta a linha não entra: o "sim" confirma a presença. No meio de uma conversa também não entra: ali o "sim" responde à última pergunta do agente (um resumo, por exemplo). A linha não leva o nome do barbeiro. Sem lembrete, o contexto fica byte a byte igual ao da etapa 7.

Observado na mesma leitura e ainda aberto: as respostas da equipe a esse contato em 16/11 não ficaram gravadas (o cliente respondia a alguém entre 16:05 e 16:24 e não há nenhuma mensagem `equipe-` no período). Só entra a mensagem da equipe com o chamado na fila humana; com o chamado em outra fila, é descartada. A resposta pelo aparelho da conexão também entra (captura de 23/11: ver "Teste pela conexão 145 (23/11)"). Medido em 22/11: ver "Medições em PROD (22/11)".

## Operacional: alerta de WhatsApp fora do ar (21/11)

O `bv-alerta` (só PROD, a cada 10 minutos) passa a consultar o estado da conexão da loja no Chat Master (`POST /api/whatsapp-status`, que devolve `{ whatsapps: [{ id, status }] }`; conferido com o token do TESTE). Estado diferente de `CONNECTED`, ou a conexão ausente da lista, vira o alerta "o WhatsApp da loja está fora do ar", um por queda: ele só se repete depois de a conexão ser vista no ar de novo (desde 22/11; antes era um por hora, e o owner havia desconectado a loja por decisão dele em 17/11). Consulta que falha não alerta.

A conexão da loja não consegue avisar a própria queda: com ela fora, todo alerta da rodada sai pela conexão reserva (`alerta.reserva` e `credenciais.chatmaster_reserva`: a conexão de teste, que é de outra empresa no Chat Master e por isso não cai junto). Com a conexão no ar, os alertas seguem pela conexão da loja, como antes.

A resposta do status traz dados de todas as conexões da empresa. O `Decidir` só repassa tipo, texto e a marca da reserva, e nenhum nó de rede derruba a execução, para ela não ser salva com a resposta. Efeito: envio de alerta que falha deixa de aparecer como execução com erro. Se uma execução do `bv-alerta` aparecer com erro, apague-a depois de ler.

Testado no TESTE com uma cópia temporária do workflow, com os envios trocados por nós sem efeito: conexão no ar, nenhum alerta; conexão inexistente, um alerta pela reserva. O envio de verdade pela reserva e os estados que o Chat Master usa para a conexão caída não foram exercitados.

## Medições em PROD (22/11)

Feitas pelo owner com um script só de leitura (contagens, sem nome, telefone nem texto de cliente).

**O atendimento de verdade parou em 17/11 às 12:57.** É a hora da última mensagem recebida, da última enviada e do último turno em PROD; em 22/11 a conexão da loja estava `DISCONNECTED` no Chat Master. Recebidas por dia: 125 em 15/11, 373 em 16/11 e 160 em 17/11. Efeitos:

- toda medição abaixo "dos últimos 7 ou 14 dias" cobre, na prática, de 15/11 a 17/11 ao meio-dia;
- as etapas 5 a 8 foram publicadas depois disso e ainda não atenderam nenhum cliente;
- os lembretes saem pelo agendamento do Chat Master na mesma conexão. Não foi verificado se saíram nesses dias: o banco marca `enviada` na hora prevista, não na hora do envio.

Não está registrado se a desconexão foi decidida ou foi queda. A conexão por QR Code é um aparelho vinculado: com ela fora, o celular da loja continua funcionando e só o agente para.

**Rajada (janela de 8 s): recomendação de manter, revista em 23/11 para 15 s** (ver o fim deste trecho). Pares de mensagens seguidas do mesmo cliente com até 60 s de intervalo:

| Intervalo (s) | Pares | Em turnos diferentes |
|---|---|---|
| 0 a 8 | 75 | 0 |
| 8 a 12 | 35 | 31 |
| 12 a 16 | 31 | 31 |
| 16 a 20 | 22 | 22 |
| 20 a 30 | 67 | 67 |
| 30 a 60 | 155 | 155 |

Não há um degrau: os intervalos se espalham até 60 s. Subir a janela para 12 s juntaria 35 pares e atrasaria todos os turnos (617 no período, resposta com mediana de 9,8 s e p90 de 14,8 s).

**Revisão em 23/11: a janela passa a 15 s** (`buffer.janela_s`, decisão do owner). Na leitura dos atendimentos de 23/11, 5 de 21 conversas tiveram resposta em dobro porque a segunda mensagem do cliente chegou de 11 a 13 s depois da primeira; numa delas saiu uma lista de horários e, 12 s depois, um texto dizendo que a lista não servia. Pela tabela acima, 15 s juntam os pares de 8 a 12 s e a maior parte dos de 12 a 16 s, perto de 1 em cada 10 turnos. Custo assumido: toda resposta fica 7 s mais lenta (mediana de 10,8 s para perto de 18 s em PROD). Junto com a janela: `execucao.timeout_s` vai de 300 para 320 s, para a execução da recepção continuar cobrindo janela + espera pela posse + um turno inteiro com folga (pior caso perto de 308 s), e os limites de latência da suíte sobem os mesmos 7 s (p50 22 s, p95 e turno 32 s). Pares com mais de 15 s de intervalo continuam em turnos separados. Testado no TESTE com contato simulado: duas mensagens a 12 s de intervalo viraram um turno e uma resposta, 22 s depois da segunda; a 20 s, dois turnos. Suíte (R1, R27 e R29) aprovada com p50 de 20,0 s e p95 de 22,5 s. Duas revisões independentes do diff, em leitura, sem achado crítico; delas saíram a folga do tempo limite (320 s em vez de 310), o prazo sem saída da suíte (67 s) e o smoke da recepção, que tinha os 8 s fixos. Fica como está: a segunda mensagem que chega depois dos 15 s com o turno ainda rodando gera outra resposta; fechar isso pede mudança de topologia em torno do agente.

**"Sem contato" da conciliação de lembretes: nada a corrigir.** De 449 registros, 194 ganharam lembrete depois. Os 103 dos últimos 5 dias que nunca ganharam foram cruzados com a agenda da Graces: 53 sem celular válido no cadastro, 28 com início em até uma hora (não havia lembrete a mandar) e 22 que não estavam mais na agenda lida (cancelados, ou fora da página de 200 agendamentos). Nenhum caso em que o lembrete cabia e não saiu. Esses registros não contam para o alerta de falhas, que só conta `agente_falhou`.

**Respostas da equipe: fechado em 23/11.** O agente passou 22 contatos para a equipe; dos 13 que escreveram duas vezes ou mais nas 3 horas seguintes, 11 não têm nenhuma resposta da equipe gravada. O banco não separa "respondeu pelo aparelho da loja" (evento `start` com `fromMe`, descartado em `bvNormalizar`) de "não respondeu". O silêncio do agente não depende disso (vale a fila do chamado); o que se perde é o histórico quando o cliente volta ao agente. Próximo passo: ver no TESTE como chega o evento de uma mensagem digitada no aparelho da conexão e, se for identificável, gravá-la como mensagem da equipe. **Feito em 23/11: a hipótese do aparelho não se confirmou, e a medição no Chat Master mostrou que as respostas sem registro são anteriores à gravação, que só entrou em PROD em 17/11** (ver "Teste pela conexão 145 (23/11)").

## Item 26: registro para auditar (22/11)

Não muda o atendimento: são gravações a mais em consultas que já existiam, sem nó novo em nenhum workflow.

| O que faltava | Como ficou |
|---|---|
| Itens das listas enviadas | Coluna `mensagens.lista` (migração 0019), com `[{id, rotulo}]`: toda lista do agente (`Saidas` e `Gravar saida 1` a `4` do `entregar-rajada`) e a lista de decisão da recusa de presença (`bv-confirmacao`). Mensagem de texto fica com a coluna nula. A confirmação de presença do lembrete (Sim / Não) não grava: os dois títulos são fixos no config |
| Início de cada transferência | Uma linha em `handoffs`, com o motivo, gravada no `Registrar handoff` do `bv-graces`. Todo encaminhamento passa por ele: a ferramenta `transferir_atendimento`, o limite de turnos, o teto de agendamentos e o barbeiro só da equipe. Uma transferência aberta por contato |
| Fim de cada transferência | `encerrado_em` e `encerrado_por` (migração 0019): `vigia`, quando a fila humana fica 30 minutos sem interação (`Gravar encerramento` do `bv-vigia`), ou `retorno`, no primeiro turno em que o agente volta a atender o contato (`Sessao` do `entregar-rajada`). No `retorno` a hora é a da volta do cliente ao agente, não a de quando a equipe terminou |

**Lembrete durante a transferência: segue saindo.** O `bv-mensagens` tinha, desde o plano original, a regra de adiar o lembrete de quem está com transferência aberta em `handoffs`; ela nunca agiu porque a tabela ficava vazia. Com a tabela preenchida ela passaria a agir, então ficou atrás da chave `handoff.segurar_lembretes`, desligada nos dois ambientes. Ligar é decisão do owner. Risco conhecido de ligar: transferência sem chamado conhecido no Chat Master só fecha quando o cliente volta a escrever, e o lembrete ficaria retido até lá.

Limites:

- Chamado que a equipe encerra sem o cliente voltar a escrever: a linha fica `aberto` até o vigia agir (PROD) ou até a próxima mensagem do cliente. No TESTE o vigia não encerra.
- A mensagem da equipe com o chamado fora da fila humana continua fora do banco. A digitada no aparelho da conexão entra, desde que o chamado esteja na fila humana (ver "Teste pela conexão 145 (23/11)").
- Transferências e listas anteriores à publicação não são reconstruídas.

Ordem de publicação: a migração 0019 vem antes do deploy (os workflows gravam nas colunas novas).

Consulta de exemplo, transferências por dia, motivo e desfecho: `SELECT (iniciado_em AT TIME ZONE 'America/Sao_Paulo')::date, motivo, coalesce(encerrado_por, 'aberto'), count(*), round(avg(extract(epoch from encerrado_em - iniciado_em)) / 60) AS minutos FROM handoffs GROUP BY 1, 2, 3 ORDER BY 1;`

Testado no TESTE (22/11), com a migração aplicada: teste ao vivo com 20 conferências (itens gravados iguais aos da oferta da conversa; transferência aberta com o motivo; segunda chamada sem linha nova; agente calado na fila humana com a linha aberta; encerrada por `retorno` quando o agente volta; encerrada por `vigia` rodando a consulta do `Gravar encerramento`); as seis consultas alteradas conferidas no banco com `PREPARE`; R1, R2, R15, R28, R30 e R35 da suíte, 6 de 6, com as conversas do R28 e do R35 lidas. Não exercitado: o vigia encerrando de verdade (desligado no TESTE) e a gravação da lista de decisão pelo `bv-confirmacao` conferida no banco (o R35 passa por ela; a expressão foi testada isolada).

## Teste pela conexão 145 (23/11)

Com a conexão da loja fora do ar por decisão do owner, os testes que dependiam de WhatsApp de verdade foram feitos pela conexão de teste (145), com o owner no papel de cliente (o número de teste registrado em `docs/decisoes-pre-00c.md`).

### Captura: mensagem digitada no aparelho da conexão

A 145 foi apontada para o `bv-captura` e o owner mandou três mensagens: uma como cliente, uma pelo painel do Chat Master e uma digitada no aplicativo do WhatsApp do aparelho da 145, com o chamado na fila humana (78).

| Origem | Eventos | O que a recepção faz |
|---|---|---|
| Cliente | `start` e o eco `from_internal`, os dois com `fromMe` falso | Aceita o `start` como mensagem do cliente |
| Painel | `from_internal` com `fromMe`, fila 78 e o atendente em `userId` | `bvEquipe` grava como mensagem da equipe |
| Aparelho da conexão | `start` com `fromMe` e `fromApp`; e o eco `from_internal` com `fromMe`, fila 78, `mensagem.fromApp` e sem `userId` | O `start` é descartado (`enviada_pela_loja`); o eco é gravado por `bvEquipe` como mensagem da equipe |

Os dois eventos do aparelho viraram as fixtures `evento-26` e `evento-27`, e `tests/rajada.test.js` passa os dois pelo código da recepção.

**Conclusão para o item 17:** a resposta digitada no aparelho não é a causa das respostas da equipe sem registro. Com o chamado na fila humana ela já é gravada, sem mudança de código. Vale para a 145; o owner informou em 23/11 que a 159 se comporta igual (mesma estrutura, com outros valores nas variáveis).

### Medição em PROD: respostas da equipe (23/11)

Leitura rodada pelo owner: para cada contato que o agente passou para a equipe nos últimos 10 dias (22 contatos, 15 a 17/11), as mensagens do chamado no Chat Master (`GET /api/tickets/{ticketId}/messages`) foram cruzadas com o que está gravado no banco. Cada mensagem do chamado traz a fila em que ele estava na hora, o atendente (`userId`, no painel) e a marca de aparelho (`fromApp`). Um chamado não foi lido por erro de rede.

| Origem | Fila do chamado na hora | Gravada no banco | Mensagens |
|---|---|---|---|
| Aparelho | Humana | Sim | 12 |
| Aparelho | Humana | Não | 34 |
| Painel | Humana | Sim | 1 |
| Painel | Humana | Não | 34 |
| Aparelho | Do agente | Não | 20 |
| Painel | Do agente | Não | 3 |

- **A divisão é por data, não por origem.** Nenhuma resposta às transferências de 15 e 16/11 foi gravada; as de 17/11 foram todas (12 de 12 nas três horas seguintes, em 5 transferências). A gravação (`Registrar equipe`) entrou em `main` em 17/11 às 05:35 (PR #127): antes disso ela não existia. Não é defeito, e a hipótese do vigia fica descartada.
- **A equipe respondeu quase sempre.** De 22 transferências lidas, 20 tiveram resposta no chamado: metade em até 8 minutos e 7 depois de 40 minutos. Duas, de 17/11, ficaram sem resposta.
- **Limite desta leitura:** a tabela não saiu separada por dia; a atribuição das 68 não gravadas na fila humana ao período anterior a 17/11 vem das linhas por transferência. O script passou a imprimir a divisão por dia.
- **Aberto:** 23 mensagens da equipe (20 pelo aparelho) foram enviadas com o chamado na fila do agente. Por desenho não são gravadas: o agente não fica sabendo o que a loja disse nem deixa de responder. Com `fromApp` e `userId` dá para separar essas mensagens do eco das mensagens do próprio agente, o que antes não se sabia fazer. Gravar no histórico e calar o agente são decisões do owner.

### Conversa de verdade com o agente do TESTE

A 145 foi apontada para a recepção do TESTE, com o número de teste na lista de escrita (publicação local, sem commit). Quatro turnos, respostas entre 10 e 16 segundos depois da mensagem, nenhuma falha gravada:

- o agente ofereceu repetir o último serviço com o mesmo barbeiro;
- o cliente trocou o dia duas vezes (quarta, depois sábado) e o agente acompanhou sem perder o serviço;
- antes de pedir a confirmação, avisou que já havia outro horário marcado no mesmo dia.

A conversa parou na pergunta de confirmação: nada foi agendado. Não foram exercitados a gravação do agendamento, as listas, a transferência, os lembretes e a resposta ao lembrete de 1 hora.

### Estado da 145 antes e depois

- A 145 estava **sem webhook**: nenhum evento dela chegava ao TESTE. A anotação `.captura-145.url`, de outubro, apontava para o n8n2 desativado; passou a guardar "vazio", que era o estado real, e a API aceita gravar o webhook vazio.
- No fim: webhook da 145 de volta a vazio, TESTE republicado com a lista de escrita vazia, execuções do `bv-captura` apagadas e nenhum agendamento no barbeiro de teste.
- Com o chamado na fila 78 o agente do TESTE fica calado (regra da fila humana), e no TESTE o vigia não encerra: para o agente responder, o chamado tem de ser encerrado ou devolvido no painel.

Para repetir: `python3 -I scripts/capturar-webhook.py trocar` (captura) e `restaurar` (volta ao vazio). Apontar a 145 para a recepção do TESTE não tem comando no script: foi feito com a mesma chamada (`POST /api/whatsapp/update`) e a URL da recepção do `integracao.json`.

## Volta da conexão da loja (23/11)

A conexão da loja voltou em 23/11 às 12:41, depois de parada desde 17/11 às 12:57. Medido pelo owner 36 minutos depois, com script só de leitura (contagens, sem nome, telefone nem texto de cliente):

- conexão `CONNECTED` e webhook apontando para a recepção de PROD;
- 23 mensagens recebidas, 17 turnos concluídos, resposta em 11,1 s na mediana, nenhum turno com falha. São os primeiros atendimentos reais das etapas 5 a 8 e do item 26;
- sem pico na volta (1 a 2 contatos a cada 10 minutos): as mensagens dos dias parados não foram entregues ao agente. A recepção não tem filtro de idade da mensagem; se o Chat Master entregasse essa fila, o agente responderia todas;
- falhas registradas: 17 `sem_contato` da conciliação de lembretes (pendência conhecida), 2 `busca_repetida` e 2 `encaminhar_equipe`, uma delas pelo barbeiro que só a equipe agenda; 2 transferências.

**Lembretes vencidos durante a parada.** 238 lembretes (88 do dia anterior e 150 da hora) venceram com a conexão fora e estavam agendados no Chat Master; o banco os marcou `enviada` na hora prevista. Regra do owner (23/11): lembrete de agendamento que já passou não é enviado, e nada sai em lote, para não bloquear o número. Os 232 cujo agendamento já havia passado foram apagados do Chat Master pelo owner (`POST /api/schedules/delete`, um por um): 231 responderam `200` e, na segunda rodada, `404`; o que ficou sem resposta respondeu `200` na segunda. Ou seja, o Chat Master ainda guardava os registros. Os 6 de agendamentos que ainda iam acontecer ficaram.

O sincronizador só apaga agendamento futuro: lembrete vencido com a conexão fora continua no Chat Master. Numa próxima parada, a limpeza precisa ser repetida antes ou logo depois de religar (critério: `agendamento_canal_id` preenchido, `previsto_para` dentro da parada e `inicio` já passado).

Lembretes futuros na volta: 148, em 106 minutos diferentes, no máximo 3 no mesmo minuto. Cada um sai na hora do próprio agendamento.

Não medido: se o Chat Master enviaria os lembretes vencidos ao religar; se os 6 que ficaram saíram; se o alerta de WhatsApp fora do ar parou de se repetir (só aparece no WhatsApp do owner).

## Operacional: nota "HTTP 401" no chamado encerrado (23/11)

O owner viu no painel do Chat Master, em 23/11 às 13:55, a nota vermelha "HTTP 401 em POST …/webhook/bv-recepcao-…" num chamado da loja, um minuto depois de o agente responder a uma confirmação de presença. O chamado já estava encerrado.

**Causa.** O Chat Master avisa o encerramento do chamado (`acao: "closed"`) sem o campo `token_origin` (captura `tests/fixtures/chatmaster/evento-24.json`). A recepção autentica pelo SHA-256 desse campo e respondia 401; o painel grava a falha do aviso como nota no chamado. Pelo código, acontece em todo encerramento desde que a recepção autentica pelo token (não medido em PROD): a Decision 10 de `docs/specs/mensagens-agendadas/research.md` diz que o `closed` é descartado, mas a checagem do token vem antes da normalização.

**Impacto.** Nenhuma mensagem se perdeu: a confirmação do cliente foi aceita e respondida, e o aviso de encerramento não é mensagem. O dano era a nota à vista da equipe.

**Correção** (PR #178, promoção #180, em PROD desde 23/11 às 14:33). `bvEncerradoSemToken` (`workflows/shared/rajada.js`) reconhece só o `closed` sem `token_origin`; no nó `Normalizar` do `bv-recepcao` esse aviso sai como `descartada` (`nao_mensagem`), que responde 200 e não processa nada. O token continua obrigatório para todo o resto. Efeito na autenticação: quem conhece o caminho do webhook recebe 200 em vez de 401 para um corpo `{"acao":"closed"}`, sem ler, gravar nem devolver dado.

Medido no webhook, com a `evento-24` e variações dela:

| Evento enviado | TESTE antes | TESTE depois | PROD depois |
|---|---|---|---|
| `closed` sem token | 401 | 200 | 200 |
| `closed` com token errado | não medido | 401 | 401 |
| `start` (mensagem) sem token | não medido | 401 | 401 |

Não medido: o corpo do aviso de PROD que gerou a nota (as execuções não ficam salvas; a causa vem da captura e do 401 reproduzido no TESTE); quem encerrou o chamado (o envio do agente ou o painel); se o Chat Master reenvia o aviso ou desliga o webhook depois de falhas repetidas; se a nota no chamado é novidade da plataforma; e um chamado da loja encerrado depois do deploy sem a nota, que é a prova final. Se a nota voltar, o aviso de PROD tem formato diferente do capturado e vale capturar um.

## Leitura dos atendimentos de 23/11

Primeiras 2 h 30 de atendimento depois da volta da conexão (12:42 às 15:00), lidas pelo owner com o script só de leitura: 213 mensagens de 21 contatos, 94 turnos, resposta com mediana de 10,8 s e p95 de 22,7 s. O básico funcionou: 8 agendamentos fechados sem ajuda, os 3 pedidos pelo barbeiro que só a equipe agenda foram para a equipe, 2 confirmações de presença reconhecidas, horário de funcionamento igual ao da Graces.

| # | Ponto | Conversas | Situação |
|---|---|---|---|
| 1 | Aviso "a equipe não conseguiu te responder" depois de a equipe ter respondido e o cliente só agradecer | 2 de 3 avisos | **Corrigido** (abaixo) |
| 2 | Cliente pediu cabelo e barba ("raspar na navalha e barba", serviço que a Graces não tem) e saiu só com barba, com outro barbeiro; ao pedir para incluir cabelo, a lista voltou três vezes (turnos de 87 s e 37 s) e "incluir" virou troca de barbeiro. Na segunda leitura: corte + duas depilações agendado como três depilações | 2 | **Corrigido** o serviço trocado entre listas e o título cortado (abaixo); "incluir serviço num agendamento que já existe" **corrigido** em 24/11 (abaixo) |
| 3 | Duas respostas, às vezes contraditórias, quando a segunda mensagem chega de 11 a 13 s depois da primeira | 5 | **Corrigido**: janela da rajada em 15 s (ver "Rajada", em "Medições em PROD (22/11)") |
| 4 | Lista que não corresponde à pergunta do texto (pergunta a idade e lista horários; pergunta se passa para a equipe e lista barbeiros) | 2 | Aberto |
| 5 | Duas pessoas no mesmo horário com barbeiros diferentes: 5 minutos de tentativa antes de transferir, e o cliente repetiu tudo para a equipe | 1 | **Corrigido** em 08/12: transfere no turno, com o pedido resumido (ver "07/12: transferências evitáveis", F6) |
| 6 | Pergunta o barbeiro que o cliente já disse; depois de "qualquer barbeiro", pergunta o horário em texto em vez de listar | 2 | Aberto |
| 7 | Cliente avisou que ficaria preso em reunião e o agente não conferiu se havia agendamento para oferecer remarcar | 1 | Aberto |
| 8 | Pedido de desculpas e oferta da equipe sem motivo, em resposta a "Com certeza" | 1 | Aberto |
| 9 | Texto cita três barbeiros com horário e a lista só traz os de um | 1 | Aberto |
| 10 | Tabela de preços num parágrafo só; três serviços têm nome maior que os 24 caracteres do item de lista | 2 | Aberto |
| 11 | Áudio transcrito com frase que o cliente não disse ("Se inscreve no canal...") | 1 | Aberto |
| 12 | Cliente escreveu "Atendente" e não foi transferido ("Claro! Como posso ajudar?") | 1 | **Corrigido** (abaixo) |
| 13 | Já é cliente, mas escreve de outro número: passa por serviço, barbeiro, dia e horário e só no fim é transferido | 2 | Aberto |
| 14 | Serviço que ninguém pediu: a "repetir o último" propôs depilação de orelha a quem perguntou só por um horário (hipótese: o último atendimento tinha mais de um serviço e vale o primeiro item do histórico) | 1 | **Corrigido** em 24/11 (abaixo) |
| 15 | Vendedores e divulgação: o agente convidou um a mandar o material; outro foi para a fila da equipe | 4 | Aberto |
| 16 | Despedida repetida: a mesma frase em resposta a cada "obrigado" e emoji | 1 | Aberto |
| 17 | Cliente antigo do barbeiro que só a equipe agenda, escrevendo de um número sem cadastro: o pedido de cadastro saiu duas vezes e ele não foi transferido | 1 | **Corrigido** (abaixo) |
| 18 | "Sim" ao lembrete num celular com dois cadastros: o agente perguntou "qual deles é você?" em vez de confirmar a presença | 1 | **Corrigido** em 24/11 (abaixo) |
| 19 | Agendamento feito por pacote (no balcão) aparece para o agente sem o serviço: lista sem o nome, resumo "Cancelar undefined" e remarcação impossível | achado na prova do item 12; 12 clientes com agendamento assim nos 7 dias seguintes | **Corrigido** (abaixo) |
| 20 | Cancelar pela API um agendamento feito por pacote não devolve a sessão ao pacote | medido 3 vezes no cliente de teste e conferido pelo owner no sistema da Graces | **Corrigido**: o cancelamento vai para a equipe (abaixo) |
| 21 | Telefone com mais de um cadastro pede o barbeiro que só a equipe agenda e fica preso em "qual cadastro é o seu?" | 1 contato em 23/11 (20:10), pedido repetido 2 vezes, sem transferência; no TESTE, 2 de 10 | **Corrigido** em 24/11 (abaixo) |

As causas dos pontos 4, 8 e 14 são hipóteses: as conversas foram lidas, não a execução de cada turno. A do ponto 2 (serviço trocado) foi reproduzida no TESTE.

**Segunda leitura, das 15:00 às 17:55** (antes do deploy das correções 1 e 3, que terminou às 17:55): 428 mensagens de 35 contatos no dia, 198 turnos, mediana de 9,6 s. Mais 12 agendamentos corretos sem ajuda; as 2 retomadas tiveram resposta e uma virou agendamento; "Ok" ao lembrete de 1 hora respondido em 2 de 2. Trouxe os pontos 12 a 16 e repetiu os pontos 4 (5 conversas no dia), 6 (4 conversas: horário perguntado em texto em vez de lista) e 10 (3 conversas; um cliente respondeu "Não entendi" à tabela de preços).

**Ponto 1, corrigido.** O vigia encerra o chamado parado há 30 minutos no setor humano e avisava o cliente sempre que a última mensagem era dele. Em dois casos a equipe já tinha agendado e o cliente só respondeu "Obrigado". Agora o aviso não sai quando as três condições valem: a equipe escreveu nas últimas 24 horas; a última mensagem dela não é pergunta nem promessa de retorno ("vou ver", "já te falo", "um momento", "aguarde"); e, depois dela, todas as mensagens do cliente são só agradecimento ou despedida (`bvMSoAgradeceu`, em `workflows/shared/mensagens.js`). O chamado é encerrado do mesmo jeito, calado. Na dúvida, o aviso sai, como antes.

- Conta como agradecimento: "ok", "obrigado", "valeu", "beleza", "combinado", um emoji sozinho e parecidos, por lista de palavras (sem regex com repetição sobre texto de cliente).
- Não conta, e o aviso continua saindo: pergunta, pedido, cumprimento sozinho ("boa tarde"), "sim" ou "isso mesmo" sozinhos, mensagem com número ou horário ("ok 14:30" é escolha), emoji que não é de fecho, texto em outro alfabeto, mídia, mensagem com mais de 80 caracteres, mais de 6 mensagens depois da equipe, e equipe que nunca respondeu.
- A consulta `Filas paradas` devolve, por chamado, se a equipe respondeu e as mensagens do cliente depois dela (no máximo 7; texto longo, pergunta, mídia e mensagem com número ou "@" viram "?", para dado do cliente não trafegar pela execução, que fica salva quando dá erro). A decisão é do `Montar aviso`; não há nó novo.
- Testado no TESTE com uma cópia temporária do `bv-vigia` (só o ramo da fila humana, encerramento no Chat Master trocado por nó sem efeito, 9 contatos simulados). Calado: equipe resolveu e o cliente agradeceu; dois agradecimentos seguidos; equipe fechou com "te aguardamos" e o cliente agradeceu; equipe por último, como antes. Aviso: equipe nunca respondeu; ficou pergunta do cliente; equipe prometeu retorno e sumiu; equipe fez pergunta e sumiu; cliente escolheu um horário e ficou sem resposta.
- Duas revisões independentes do diff, em leitura (segurança; correção, performance, escala e duplicação), sem achado crítico. Delas saíram: a pergunta e a promessa de retorno da equipe, o número e o horário na mensagem do cliente, a lista de emojis de fecho, a retirada de palavras de apoio que deixavam passar pergunta sem "?" ("ok, e amanhã") e o corte de número e "@" no que trafega pela execução.

Limites conhecidos: promessa de retorno escrita de um jeito fora da lista ("deixa comigo") seguida de agradecimento encerra calado; a janela de 24 horas olha a última mensagem da equipe, não a da transferência em aberto (uma mensagem do cliente ao agente que não seja agradecimento já faz avisar); um envio do próprio agente gravado por engano como mensagem da equipe contaria como resposta (não conferido em PROD).

Não medido: o encerramento de verdade no Chat Master com a regra nova (no TESTE o vigia não encerra); a lista de palavras e a de promessas contra um volume maior de conversas reais.

**Pontos 2 e 12, corrigidos.**

- **Serviço trocado entre duas listas (ponto 2).** Cada lista de serviços numerava as opções de 1 a n. Num pedido com mais de um serviço o agente consulta duas listas (cortes; depois depilações) e pede a sequência pelos números; o "1" da primeira (corte adulto) era resolvido como o "1" da segunda (Depilação). Em PROD isso agendou três depilações para quem pediu corte e duas depilações; o resumo mostrava os serviços errados e o cliente confirmou sem ler. Agora o id de um serviço vale para a conversa inteira (`bvgIdsDeServico`, guardado em `pedido.servicos_vistos`): o serviço já mostrado mantém o id e o novo ganha o seguinte, e um serviço de lista anterior continua resolvendo. O id leva "s" na frente ("s1", "s2"): deixa de ser a posição na lista, e um "2" digitado pelo cliente nunca resolve como serviço. Junto, saiu um defeito antigo do mesmo tipo: no "agendar separado" os serviços da sequência eram devolvidos ao agente com ids pela posição, que não resolviam, e o fluxo nunca passava do primeiro serviço.
- **Título cortado (ponto 2).** O item da lista corta o nome em 24 caracteres e é esse texto que volta quando o cliente toca ("CORTE MAQUINA SIMPLES (1"). Quando o agente repassava esse texto como nome do serviço, ele não casava com o nome completo e a lista era reenviada. O título cortado da lista corrente passa a valer como o nome, desde que só um item da lista tenha esse título. Título de uma palavra ("Pezinho", "Selagem"), que tem formato de id, também passa a valer como nome quando não resolve como id.
- **Pedido de atendente (ponto 12).** Pedido de falar com uma pessoa ("atendente", "quero falar com alguém", "me passa para a equipe", "atendimento humano") é reconhecido no código (`bvPediuPessoa`) antes do modelo e segue pelo ramo que já transferia sem o agente no limite de turnos, com o motivo `pediu_pessoa`. Só vale quando a mensagem inteira é o pedido (mais cumprimento ou "por favor"): dúvida ("com quem eu falo?", "é robô ou pessoa?"), relato ("vou falar com a equipe do meu trabalho"), barbeiro pelo nome, "é para outra pessoa" e pedido junto de outro assunto ("pode confirmar, depois falo com o gerente") continuam com o modelo, como antes. Nenhum nó novo.
- Testado no TESTE: o roteiro `r12` do smoke reproduziu o defeito com o código antigo (pedido de corte adulto + duas depilações resolvido como três depilações) e passou com o novo; contato simulado que escreve "Atendente" recebe o texto de transferência, com a transferência aberta e o motivo registrado, e uma frase comum não transfere.
- Três revisões independentes, em leitura, sem achado crítico: segurança; correção, performance, escala e duplicação; e a do Chat Master (abaixo). Delas saíram o "s" no id, o defeito do "agendar separado", o título ambíguo, o título de uma palavra, a limpeza de "s1 | título" que sobraria no texto ao cliente, a regra da mensagem inteira no pedido de atendente (a primeira versão transferia "vou falar com a equipe do meu trabalho") e a cópia do pedido antigo na sessão nova, que deixa de carregar a lista de serviços e a cópia anterior.
- Limites conhecidos: os ids dependem de as ferramentas de um turno rodarem em série (medido em 19/11); se a transferência desse ramo falhar, o cliente recebe o texto de que a equipe vai ajudar e ninguém é acionado (já era assim no limite de turnos, que é raro; agora o ramo roda a cada pedido de atendente); pedidos de atendente fora das formas reconhecidas continuam dependendo do modelo.

**Revisão contra a documentação do Chat Master (23/11).** Feita por um especialista com as skills da plataforma, em leitura. Ficam abertos, por ordem de conferência:

1. A lista era enviada com `openTicket` 1 e o setor do agente. O artigo atual diz que isso põe a conversa em "Aguardando" mesmo em atendimento. **Medido e corrigido** (ver "Lista e chamado no setor humano", abaixo).
2. Cada item de lista aceita uma descrição (`desc`), que o projeto manda vazia: nome completo e preço cabem ali, com o título curto. Resolve o ponto 10 sem mudar o que volta no toque (o que volta é o título). Limites de título, descrição e quantidade não estão documentados.
3. As quebras de linha do texto do agente se perdem na composição das mensagens (as frases são rejuntadas com espaço), e por isso a tabela de preços sai num parágrafo só.
4. A transferência manda só chamado e setor (`updateAPI`); `status` e atendente ficam como estavam. O encerramento do vigia não informa `retornoAoAtendente`, então vale a opção do setor no painel.
5. `Transferir ticket` e `Encerrar atendimento` não informam `whatsappId`, que o artigo do Token da Empresa dá como obrigatório (hoje respondem 200).
6. Campos novos que o projeto não usa: `assinaturaIa` (marca a mensagem como enviada pela IA no painel) e `eventoId`/`sequencia` nos avisos (descartar repetido e perceber aviso perdido).

**Terceira leitura, das 17:55 às 20:00** (depois do deploy das correções 1 e 3): 30 mensagens de 9 contatos. Nenhuma resposta em dobro; cada resposta levou de 18 a 23 s (mediana de 21 s). O vigia encerrou 4 chamados: 2 calados pela regra nova (o cliente só escreveu "Blz, obrigado" e "Ok" depois da equipe), 1 calado como antes (equipe por último) e 1 com aviso (o cliente tinha respondido "pode ser às 16h então" e ninguém confirmou por escrito). A retomada das 19:30 virou agendamento (3 de 3 no dia). Trouxe os pontos 17 e 18 e repetiu o ponto 4.

**Ponto 18, corrigido em 24/11: o "sim" digitado em resposta ao lembrete de 24 h é tratado em código, sem o modelo.** O lembrete de 24 h é texto agendado no Chat Master e pede "SIM para confirmar ou NÃO se não puder vir". A resposta digitada ia ao agente, que dependia do modelo para chamar `confirmar_presenca`; em telefone com mais de um cadastro o modelo perguntava "qual deles é você?" (PROD, 1 contato; no TESTE, 6 de 6). Correção na recepção, nos nós que já existem (sem nó novo):

- `bvMReconhecer` reconhece a mensagem inteira "sim", "confirmo", "confirmado", "pode confirmar" e variações próximas (lista fechada, por palavras; aceita emoji de fecho). Qualquer coisa a mais ("sim, mas vou atrasar", número, pergunta) segue para o agente como antes.
- A rota (`bvMTituloRota`) só consome o "sim" quando há confirmação aberta, não há proposta pendente e **o lembrete foi a última coisa dita pela barbearia** (`lembrete_ultimo`, calculado na consulta `Confirmacao aberta?`): o lembrete já saiu e nenhuma mensagem nossa foi gravada desde 30 minutos antes dele (a validade de uma proposta; cobre a pergunta feita pelo agente logo antes do lembrete). No meio de uma conversa o "sim" responde à última pergunta do agente e continua indo para ele. Vale também para o título "Confirmo" escrito à mão.
- Consumido, o "sim" vai para o `bv-confirmacao` pelo mesmo caminho do título: confirma na Graces e responde com o texto padrão, que traz dia e hora. A espera de 10 s pelo evento da lista cai para 1 s na resposta digitada, que não tem esse evento.
- **O "não" digitado continua com o agente, de propósito** (revisão especialista de 24/11). Um "sim" consumido por engano confirma uma presença que já estava marcada; um "não" por engano muda o status na Graces, cancela o lembrete de 1 hora e abre a conversa de cancelamento. E há um ponto cego medido: mensagem que a equipe manda pelo aparelho com o chamado na fila do agente não entra em `mensagens` (23 de 104 em 10 dias), então um "não" à pergunta do barbeiro pareceria resposta ao lembrete. Com dois cadastros no telefone o "não" ainda depende do modelo (ver ponto 21: a instrução de vários cadastros passou a dizer que a escolha não segura a resposta à confirmação).
- A consulta `Confirmacao aberta?` passou a tolerar erro (segue para o agente em vez de derrubar a execução), porque agora todo "sim" isolado passa por ela.
- Medido no TESTE (smoke `m9`, agendamento real do barbeiro de teste, telefone com dois cadastros semeados): "Sim" confirmado na Graces (status 3) em cerca de 3 s, sem turno do agente e sem pergunta de cadastro; com mensagem nossa depois do lembrete, ou pouco antes dele, o "sim" foi para o agente; o "Não" digitado foi para o agente. `m2`, `m3`, `m4`, `m7` e `m8` sem falhas.
- Ganho de performance: a confirmação simples deixa de gastar um turno do modelo (em PROD, cerca de 15 a 20 s e uma chamada à OpenAI por confirmação).
- Limites: a mensagem consumida não entra em `mensagens` (como já era no toque da lista), só a resposta gravada no lembrete e o texto enviado; "Sum" seguido de "Sim" confirma pelo "Sim" e o "Sum" ainda gera um turno do agente; "Sim" seguido de "mas vou atrasar" confirma e o resto vai ao agente; cada "sim" isolado de qualquer conversa passa a custar uma consulta indexada na recepção.
**Ponto 14, corrigido em 24/11: última visita com vários serviços não vira "o de sempre".** A hipótese se confirmou no código: o histórico da Graces traz uma linha por serviço e a sugestão de repetir o último atendimento usava a primeira linha. O cliente tinha feito corte e duas depilações; perguntou só por um horário e recebeu o resumo de DEPILAÇÃO DE ORELHA. Agora a ferramenta junta as linhas da última visita (mesma comanda ou mesmo dia): com um serviço só, tudo segue como antes; com mais de um, não há serviço para repetir sozinho e o agente recebe só os nomes, com a instrução de perguntar se o cliente quer repetir os mesmos ou qual serviço quer, mandando a lista de serviços junto. Barbeiro que só a equipe agenda em qualquer linha da última visita leva à equipe. Se algum dos serviços da visita é "2ª vez" ou vem sem nome, não há sugestão nenhuma e o agente pergunta o serviço (revisão independente de 24/11). Medido no TESTE com o estado semeado (última visita com três serviços, pergunta "consigo agendar com o barbeiro tal, dia tal, às 14h?"): 14 de 14 rodadas perguntaram o serviço, nenhuma criou proposta; nas 5 rodadas depois do ajuste do texto, a pergunta foi com a lista de serviços. Limite: repetir os três de uma vez continua sendo o fluxo de vários serviços (um por vez na escolha).
**Ponto 2 (resto), corrigido em 24/11: incluir um serviço num agendamento que já existe.** O cliente tinha barba marcada e disse "barba e cabelo, né?". A busca de horário saiu para a barba (com o agendamento informado, `horarios_livres` ignorava o serviço novo), o barbeiro não tinha a manhã, e a escolha de outro barbeiro virou "trocar serviço" de barba por barba: o cabelo sumiu. Na Graces não existe "adicionar serviço"; incluir é agendar outro serviço colado ao que já existe. O que mudou, só em `workflows/shared/` e em textos (nenhum campo de ferramenta, nó ou requisição novos):

- **O serviço informado manda.** `horarios_livres` com o agendamento e um serviço diferente do dele, no mesmo dia, busca o serviço novo, com o barbeiro do agendamento. Em outro dia é recusado com orientação (é remarcação com serviço velho na chamada, ou agendamento novo sem o agendamento).
- **A oferta marca o horário colado.** `pedido.futuros` passou a guardar o fim (`HH:MM`) e o id do barbeiro de cada agendamento. Quando o cliente já tem agendamento no dia, a oferta marca os horários que terminam quando ele começa ou começam quando ele termina, e a ferramenta diz ao modelo qual é ("14:40 com Fulano, logo antes de barba design") e que o agendamento existente não muda. O horário colado entra na lista mesmo fora do período pedido; nesse caso o cliente precisa escolher (não vai direto ao resumo).
- **Barreiras.** "Trocar serviço" com o mesmo serviço é recusado (`mesmo_servico`); o resumo da troca de verdade passa a dizer o que sai ("no lugar de X das HH:MM"); agendamento do dia, ou o informado, com barbeiro que só a equipe agenda leva à equipe.
- **Texto.** Regra "Agendamento que já existe" ganhou o caso de incluir; a descrição do parâmetro do agendamento em `horarios_livres` deixou de dizer "só para reagendar".
- **Revisão independente** (24/11) pegou, antes da publicação, um caminho em que o cliente com agendamento do barbeiro da equipe, pedindo outro serviço, deixaria de ser encaminhado (corrigido, com teste em cinco variações), e a remarcação com serviço velho virando segundo agendamento (corrigido).
- **Prova no TESTE** (nível ferramenta, cliente e barbeiro de teste): barba agendada; `futuros` com fim e barbeiro, também na leitura da Graces (`horaFim` existe na API real); a busca para incluir o corte saiu para o corte, avisou a barba do dia e marcou os dois horários colados; o corte foi proposto como agendamento novo com o aviso do que ele já tem; na Graces ficaram corte 14:40–15:20 e barba 15:20–16:00; propostas: dois `agendar`, nenhum `trocar_servico`; a troca de barba por barba foi recusada.
- **Limites e pendências:** horário que se sobrepõe ao agendamento do próprio cliente continua podendo ser ofertado com outro barbeiro (já era assim); sem horário colado, o cliente escolhe outro da lista ou vai para a equipe (não há "remarcar os dois juntos"); conversa com `futuros` de antes desta versão só marca o "logo antes" até a próxima leitura. Origem do caso, ainda aberta: o cliente pediu dois serviços ("raspar na navalha e barba"), um deles não existe na Graces, e o agente agendou só o outro sem dizer qual não achou.
**Quarta leitura, das 20:00 às 22:20** (noite, pouco movimento): 9 mensagens de 3 contatos, nenhuma falha, proposta ou transferência no período. Duas confirmações de presença responderam certo. O terceiro contato é o ponto 21.

**Ponto 21, corrigido em 24/11.** Cliente com dois cadastros no telefone escreveu "Olá", recebeu a lista de cadastros, e em seguida pediu horário com o barbeiro que só a equipe agenda. O agente repetiu a lista ("para eu seguir com o atendimento, qual cadastro é o seu?") em vez de transferir; 55 minutos depois o cliente mandou o horário que queria e recebeu o texto de laço. Ficou sem atendimento. A ferramenta `transferir_atendimento` não exige cadastro escolhido: foi o modelo que insistiu na identificação, porque o contexto de vários cadastros só dizia para perguntar qual é o cliente. Reproduzido no TESTE com o estado semeado como a identificação deixa: 2 de 10 falharam do mesmo jeito. Correção: uma frase no contexto de vários cadastros (`bvContextoCliente`) dizendo que a escolha só é necessária para agendar e não segura a transferência (barbeiro da equipe, pedido de pessoa, atraso). Medido depois: 16 de 16 transferiram; controle com pedido comum ("quero cortar o cabelo amanhã à tarde"), 0 de 4 transferiram e todos pediram o cadastro. A mesma frase passou a cobrir a resposta a uma confirmação de presença aberta (o lembrete é do telefone, não do cadastro): com dois cadastros, o "Não" seco ao lembrete caía em "qual cadastro é o seu?" em 4 de 5 e o "Sim" em 6 de 6; com a frase, 6 de 6 e 4 de 4 trataram a confirmação. Com a frase final, o pedido do barbeiro da equipe transferiu em 6 de 6 e o controle em 0 de 3. O "sim" simples ao lembrete, além disso, deixou de depender do modelo (ponto 18).

**Ponto 17, corrigido: cadastro pedido uma vez só.** Cliente sem cadastro que pede o barbeiro que só a equipe agenda continua sendo convidado a se cadastrar antes da transferência (roteiro R21), mas a ferramenta só segura a transferência no turno em que ele foi visto sem cadastro (`pedido.sem_cadastro_desde`, gravado na identificação). Num turno seguinte, ainda sem cadastro, a transferência sai. No TESTE, o caso de PROD foi reproduzido com contato simulado (o agente pede o cadastro por conta própria na primeira mensagem, sem passar pela ferramenta; por isso a marca nasce na identificação e não na recusa) e, com a correção, a segunda mensagem transfere. **Revisto em 10/12 (decisão do owner, `jayme-sem-cadastro-transfere`):** o cadastro antes da transferência saiu, com a marca `pedido.sem_cadastro_desde`; quem pede o barbeiro que só a equipe agenda, sem cadastro, é transferido no primeiro turno e a equipe cadastra (R21). Quem diz que já é cliente segue o caminho do `ja_cliente`.

**Lista e chamado no setor humano, medido e corrigido.** Medição na conexão de teste, com o chamado do contato de teste posto em cada estado pela API antes do envio:

| Estado do chamado antes | Texto, `openTicket` '0' | Lista, `openTicket` '0' | Lista, `openTicket` '1' e setor '0' | Lista, `openTicket` '1' e um setor que não é o humano |
|---|---|---|---|---|
| Em atendimento no setor humano (`open`, com atendente) | igual | igual | igual | **foi para "Aguardando" no setor informado** |
| Aguardando no setor do agente, sem atendente | não medido | igual | igual | não medido (já está lá) |
| Encerrado | não medido | continua encerrado | continua encerrado | abre de novo, "Aguardando" no setor informado |

A última coluna é o que PROD enviava. As listas passam a ir com `openTicket` '0', como o texto: em nenhum estado o chamado mudou, e a lista foi entregue e registrada no chamado. A cópia antiga do artigo da plataforma dizia que '0' encerraria o chamado; a medição não confirmou. A montagem da lista, que estava em três lugares (`Saidas` do `entregar-rajada`, `bvMLista` e `bvMListaDecisao`), ficou num só (`bvMListaDe`, em `workflows/shared/mensagens.js`), e o `Saidas` passou a usar os mesmos montadores do resto do projeto para texto e lista. O histórico explica o valor antigo: a lista nasceu com `openTicket` 1 e setor 0, que mantém o status; quando PROD ganhou o setor do agente (107), a mesma chamada passou a mover o chamado.

O que muda de comportamento: (a) uma lista enviada com o chamado no setor humano não o tira mais de lá, e a resposta do cliente a essa lista fica com a equipe (o agente cala no setor humano); o caso prático é a lista "remarcar ou cancelar" do `bv-confirmacao`; (b) uma lista enviada a um chamado encerrado não o reabre; o chamado reabre quando o cliente responde, como já acontece com o texto.

Não medido: onde cai a resposta do cliente a uma lista enviada com o chamado encerrado; o efeito em PROD.

Limite do ponto 17: a ferramenta só exige o cadastro no turno em que o cliente foi visto sem cadastro, que é o primeiro da sessão. Quem diz "oi" e só na mensagem seguinte pede o barbeiro é transferido sem a ferramenta exigir o cadastro (o agente ainda pode pedi-lo por conta própria). Quando o cliente manda os dados, o cadastro continua sendo feito antes da transferência (3 de 3 no TESTE). Sem efeito desde 10/12 (acima).

**O que pode sair do código e ir para a configuração do Chat Master** (levantamento do especialista na documentação da plataforma, 23/11; decisão do owner: o que der para resolver por configuração é melhor). Nada disto foi ligado; são opções do painel, que só o owner altera.

| Prioridade | Recurso da plataforma | Onde fica | O que cobre |
|---|---|---|---|
| Ligar já | Notificar Operador no WhatsApp | Setores & Chatbot › setor humano › aba Geral | Avisa os atendentes quando uma conversa chega em "Aguardando" no setor humano |
| Ligar já | Mensagem de despedida do setor e Mensagem de Ausência | Setor › aba Mensagens; perfil do atendente | Textos de encerramento e de ausência no atendimento humano |
| Medir antes | Retornar ao mesmo atendente, com prazo e setor de transbordo | Setor humano › aba Geral | Cliente que responde depois do encerramento volta para quem o atendeu |
| Medir antes | Inatividade e Mensagem por Inatividade | Conexões › editar › Setores & Tempos e Mensagens | Encerra chamado em atendimento parado; vale para a conexão inteira e não encerra se a última mensagem foi do cliente |
| Medir antes | Webhook do Setor do agente | Setores & Chatbot › setor › URL do Webhook | O n8n receberia só os avisos do setor do agente; os nomes dos avisos mudam e saem de cena o encerramento e as respostas da equipe |
| Medir antes | `assinaturaIa` nos envios | campo da API | Marca no painel as mensagens enviadas pela IA |

Continuam em código, segundo o mesmo levantamento: o silêncio do agente pelo setor do chamado (os envios que o agente inicia não passam por aviso), o encerramento de chamado em "Aguardando" ou com a última mensagem do cliente (a inatividade nativa não cobre), a transferência por intenção (palavra-chave e menu de setores falam antes do agente e não agem no meio da conversa), a junção de mensagens seguidas do cliente e pular lembrete em atendimento humano (o módulo de Agendamentos não tem essa opção).

**Pontos 19 e 20: agendamento feito por pacote (achados na prova ao vivo do item 12, 23/11).**

- **Ponto 19, corrigido.** Para o agendamento feito por pacote, `/agenda/agendamentos` devolve o serviço dentro de `servicoPacote` e não traz `idServico` nem `descricaoServico` no nível de cima. O agente lia só o nível de cima: listava o agendamento sem o nome do serviço, montava o resumo "Cancelar undefined em ..." e a busca de horários para remarcar ia sem serviço. Vale para PROD desde sempre, sem depender do item 12: é o caso de quem tem pacote e foi agendado pela equipe. Na agenda da loja, de 565 agendamentos em 15 dias, 58 são por pacote. A correção sobe os dois campos num lugar só (`bvMComServico`, em `workflows/shared/mensagens.js`), usado pelo agente (`bvgResp`) e pelos lembretes (`bvMAgendaDe`). Conferido no TESTE, só em leitura, com 4 clientes reais: 5 de 5 agendamentos por pacote listados com o serviço. Na prova com o cliente de teste, pelas ferramentas do agente: listou "24/11 08:00 corte adulto", remarcou das 08:00 para as 08:40 (mesmo agendamento, ainda por pacote) e o resumo do cancelamento saiu "Cancelar corte adulto em terça-feira, 24/11 às 08:40". Revisão independente do diff, em leitura, sem achado crítico.
- **Ponto 20.** No cliente de teste, o agendamento pelo pacote reservou a sessão (de 4 para 3) e o cancelamento pela API não a devolveu: `/agenda/pacotes` continuou com 3, depois com 2 na segunda rodada e com 1 na terceira, até 90 s depois e de novo minutos depois. O owner havia informado que cancelar devolve a sessão; pela API não foi o que se mediu (pode valer só para o cancelamento feito no sistema da Graces). Enquanto isso não se resolve, o cliente que cancela pelo agente um agendamento feito por pacote pode perder a sessão. Opções: o agente passar para a equipe o cancelamento e a remarcação de agendamento por pacote; ou confirmar com a Graces como a API devolve a sessão. **Remarcar mantém a sessão** (medido na terceira rodada: o `PUT` moveu o mesmo agendamento e as seções em aberto não mudaram). Com o ponto 19 corrigido, a remarcação de agendamento por pacote pelo agente, que antes falhava, passa a funcionar.

**Ponto 20, corrigido em 24/11: o agente não cancela agendamento de pacote.** O owner conferiu no sistema da Graces o pacote do cliente de teste: as três sessões usadas nas provas continuavam como "Agendado" depois de os agendamentos terem sido cancelados pela API, e só a quarta estava "Em Aberto". A sessão só volta quando a equipe a libera no sistema. Regra adotada:

- **Remarcar segue com o agente.** O `PUT` move o mesmo agendamento e a sessão é mantida (medido).
- **Cancelar vai para a equipe.** O pedido de cancelamento continua igual até a escolha do cliente: o agente mostra o agendamento e oferece "Remarcar / Cancelar mesmo". Se ele escolhe cancelar mesmo, a ferramenta não manda o `DELETE`: transfere a conversa com o texto "Como esse horário é do seu pacote, quem cancela é a equipe, para a sessão voltar para o seu pacote." O mesmo vale quando ele pede para cancelar vários de uma vez e um deles é de pacote, e para a troca de serviço de um agendamento de pacote (que apagaria o antigo).
- **A decisão é pela agenda lida na hora.** Antes de qualquer `DELETE` (cancelar um, cancelar vários, ou o antigo da troca de serviço), a fase 2 lê `GET /agenda/agendamentos` do cliente e confere cada agendamento que seria apagado: se a Graces diz que é de pacote (`servicoPacote`), transfere. Vale para a proposta criada pelo "Não vou poder" do lembrete e para a criada antes desta versão, que não trazem marca nenhuma (a proposta do lembrete passou a guardar o `idCliente`). A marca que acompanha a opção e os agendamentos da conversa serve só para avisar o modelo na fase 1.
- **Na dúvida, nada é apagado.** Leitura que falha: o agente pede desculpas e oferece tentar de novo ou a equipe (`nao_conferido`). Agendamento que não está mais na agenda do cliente: confere de novo com `meus_agendamentos` (`agendamento_nao_encontrado`). Cliente desconhecido na proposta e na conversa: transfere. Custo: uma leitura a mais por cancelamento (o reagendar e a troca já faziam essa leitura).
- Provado no TESTE com o cliente de teste do pacote e o barbeiro de teste: agendou pelo pacote, listou com o serviço, o pedido de cancelamento ofereceu remarcar e avisou que é do pacote, o "cancelar mesmo" transferiu com o texto próprio, o agendamento continuou de pé e a transferência ficou aberta com o motivo `pacote`.

Revisão especialista do desenho final (24/11): todos os pontos do código que montam `DELETE /agenda/...` passam pela conferência (cancelar, cada item do conjunto, e o antigo da troca, inclusive depois de `POST` sem resposta); nenhum workflow chama o `DELETE` da Graces por fora da ferramenta. Dela entraram: `servicoPacote` em qualquer formato conta como pacote; série recorrente (várias linhas com o mesmo `idAgenda`) vai para a equipe se qualquer ocorrência for de pacote; a troca confere com página de 200; leitura que falha fica em `falhas_agente`; e um defeito antigo corrigido de passagem (depois de um `DELETE` sem resposta, a verificação lia a agenda sem o cliente e a repetição saía vazia). Medido no TESTE na mesma data: depois de remarcado pelo agente, o agendamento de pacote continua vindo com `servicoPacote` em `/agenda/agendamentos` (a conferência segue valendo) e a sessão é mantida. Limite conhecido: lembrete de agendamento feito pela equipe, em telefone com mais de um cadastro, quando a conversa está no outro cadastro, dá `agendamento_nao_encontrado` e o agente passa para a equipe se o cliente confirmar que o horário existe.

Documentação da Graces relida em 24/11 (portal `api.gracesonline.com.br/docs/agendamentos`, indicado pelo owner): agendar por seção **reserva a seção no mesmo instante** e ela sai da consulta de disponíveis; o `DELETE` é descrito só como "cancelamento simples", sem nada sobre a seção; `GET /agenda/pacotes` lista só seções "em aberto, não vencidas e não reservadas"; **não há endpoint nem parâmetro para liberar a seção**. O portal bate com o que se mediu, e a devolução da sessão no cancelamento continua sem caminho pela API. Em aberto com a Graces: uma forma de a API devolver a sessão no cancelamento. Novidade do portal: a página de **webhooks** saiu do "em breve" (eventos de agendamento criado, alterado, status, executado e cancelado, com `packageItemId` na sessão de pacote); o agente ainda não usa.




## Item 12: agendar pelo pacote (23/11)

Pedido do owner em 23/11. Revê a decisão de 19/10 (o agente não tratava de pacote): a constituição passou à versão 4.0.0, com o princípio XI redefinido.

### Como funciona

| Momento | O que o agente faz |
|---|---|
| Antes do resumo | `agendar` consulta `GET /agenda/pacotes` para o cliente e o serviço (um GET por serviço distinto, no conjunto). Com sessão em aberto, o item é marcado e o resumo diz "(abatido do seu pacote)" no lugar do valor |
| Depois do "sim" | A sessão é relida junto da revalidação do horário e o `POST /agenda` leva `idClienteItemPacote` no lugar de `idServico` |
| Agendado pelo pacote | Não transfere para a equipe |
| Cliente diz ter pacote e a Graces não mostra | Como antes: agenda pelo valor avulso, avisa e passa para a equipe conferir (motivo `pacote`) |

Vale para agendar, trocar de serviço e conjunto de serviços (cada serviço consulta o seu pacote; um resumo pode ter um item do pacote e outro com valor). Remarcar e cancelar não mudam.

### Barreiras em código

- O identificador da sessão só sai da leitura da Graces, relida na hora de gravar. Não vem do modelo e não fica guardado na proposta, que leva só a marca `pacote`.
- Um lugar só monta o corpo do `POST /agenda` (`bvgCorpoAgendar`), sempre com exatamente um entre o serviço e a sessão.
- Só conta sessão do próprio serviço pedido, de pacote que não vence antes do dia do agendamento, com identificador no formato; repetida conta uma vez. Nada do texto que a Graces devolve sobre o pacote chega ao modelo ou ao cliente.
- Resumo e gravação nunca divergem: resumo com pacote não vira cobrança avulsa (sem sessão na hora de gravar, nada é gravado e o agente oferece o valor avulso num resumo novo), e resumo com valor não consome sessão.
- Leitura do pacote com falha antes do resumo: a proposta sai pelo valor avulso, como era antes, e a falha fica em `falhas_agente` (`pacotes`). Na hora de gravar: nada é gravado, a proposta falha (`pacote_nao_conferido`) e a oferta de horário continua valendo.
- Escrita sem resposta: a conferência acha o agendamento novo pelo barbeiro e pelo início; pelo pacote, o serviço não entra na comparação. A repetição reusa a mesma sessão.

### Custo

Uma chamada a mais antes de cada resumo (0,05 a 0,15 s medidos) e, só quando o item sai do pacote, uma a mais no estágio de revalidação que já existia. O workflow `bv-graces` não mudou: os nós já executam qualquer chamada do plano.

### Revisões independentes do diff

Duas, em leitura, antes do PR: segurança; correção, performance, escala e duplicação. Nenhum achado crítico ou alto. Delas saíram: conferir o serviço da sessão, descartar pacote que vence antes do dia, tirar sessão repetida, tratar resposta `200` fora do formato como falha, não depender do serviço na conferência depois de escrita sem resposta, não deixar a proposta "incerta" quando só a leitura do pacote falhou, e a frase da orientação para resumo misto.

### Testes

- `tests/graces.test.js` (bloco "Item 12" e o do conjunto): proposta com e sem pacote, defesas sobre a resposta, falhas de leitura nas duas fases, corpo do POST, repetição, conferência, troca de serviço, conjunto misto, mesmo serviço duas vezes, estado depois da ida e volta por JSON.
- `tests/test_workflows_agente.py`: um só lugar monta o POST e nenhum campo de entrada carrega a sessão.
- TESTE: R1, R27 e R29 aprovados com o código novo, sem falha gravada. São caminhos sem pacote: provam que a consulta nova não quebra o agendamento comum.

### O que falta e limites

- **Prova ao vivo, feita em 23/11** com o cliente de teste do pacote (cadastro nº 3700, "Pacote Corte Adulto 20%", 4 sessões) e o barbeiro de teste. O resumo saiu "corte adulto com Kiel em terça-feira, 24/11 às 08:00 (abatido do seu pacote)", sem valor; a fase 2 agendou pela sessão e a sessão saiu de `/agenda/pacotes` (de 4 para 3). `idProdutoServico` é o `idServico` da loja. O agendamento volta de `/agenda/agendamentos` com o serviço dentro de `servicoPacote` (ponto 19 da leitura de 23/11, já corrigido em PROD). Remarcar pelo agente move o mesmo agendamento e mantém a sessão. Não medido: a recusa por validade e por sessão já usada.
- **Cancelar pela API não devolve a sessão** (ponto 20 da leitura de 23/11): resolvido em 24/11 com a barreira do ponto 20. O agente não cancela agendamento de pacote; remarca normalmente e, se o cliente quer cancelar mesmo, passa para a equipe. Com isso o item 12 pode ir para PROD.
- **Remarcar agendamento de pacote não exige sessão em aberto** (24/11). Na proposta de remarcar, `pacote` quer dizer "o agendamento remarcado é de pacote"; na de agendar, "abater uma sessão". Ao juntar o item 12 com a barreira, a remarcação passava a ler o pacote e a exigir uma sessão livre, e recusaria o cliente com todas as sessões já agendadas. Corrigido: só agendar e trocar de serviço leem a sessão. Provado no TESTE com o pacote de teste em zero sessões livres: remarcou, a sessão foi mantida e o agendamento continuou vindo com `servicoPacote`.
- **Roteiro `r11` do smoke.** Faz a prova inteira (agenda pelo pacote, confere o resumo e a sessão, cancela direto pela API para limpar). Cada rodada gasta uma sessão do pacote de teste; não entra nas rodadas de rotina. Em 24/11 o pacote de teste ficou com 0 sessões em aberto: para rodar de novo, a equipe precisa liberar as sessões no sistema da Graces.
- **Consentimento depende de o modelo repassar o resumo**, como já era com o valor. Não há barreira em código que garanta a frase do abatimento no texto enviado.
- **Identidade é o telefone.** Dependente agendado no cadastro do titular consome o pacote do titular, e o resumo diz "seu pacote".
- **No TESTE a sessão é de verdade.** O redirecionamento troca só o barbeiro: contato de teste com pacote real tem a sessão reservada pelo teste, e ela não volta com o cancelamento (medido).
- **Volta de versão.** Proposta com pacote ainda pendente, lida pelo código antigo, seria gravada pelo valor avulso. Em caso de volta, as pendentes com `pacote` devem ser marcadas como substituídas.
- **Confirmação antes da transferência (R29).** No caminho em que a Graces não mostra pacote, o modelo às vezes manda só o texto da transferência, sem a frase do agendamento feito (visto em 18/11 e em 23/11). Não é novo e não foi tratado aqui.

## Cabelo e barba: dois horários seguidos (24/11)

Pedido do owner (24/11): quando o cliente quer cabelo e barba, o atendimento ocupa dois horários, então só vale início com dois horários livres em seguida.

### O que foi medido antes de mexer

- **A grade da Graces está certa.** Os serviços combinados ("Cabelo adulto + barba" e "Cabelo máquina + barba") têm 80 min para os barbeiros reais, e `GET /agenda/horarios-livres` só devolve início com os 80 min livres: 269 inícios de 4 barbeiros em 7 dias conferidos contra as ocupações, nenhum furado; 44 inícios que o corte de 40 min tinha ficaram fora da grade do combinado. O barbeiro de teste é exceção: para ele o combinado dura 40 min.
- **O defeito era a escolha do serviço.** Em 18 de 18 conversas no TESTE ("cabelo e barba", "corte e barba", "barba e cabelo", "raspar na navalha e barba", "cortar o cabelo e fazer a barba", "máquina e barba"), o agente mandou a lista geral de serviços, só os cortes, ou barbas e combinados misturados. Quem toca em "corte adulto" ou "barba design" fica com um horário só. Em PROD (23/11) um cliente pediu "raspar na navalha e barba" e saiu com só a barba agendada.

### Como funciona

A decisão é do código, pela fala do cliente no turno (`texto_cliente`, que o fluxo entrega às ferramentas sem passar pelo modelo). `listar_servicos` passou a receber esse campo, como `horarios_livres`, `agendar`, `reagendar` e `cancelar` já recebiam.

- **Detecção (`bvgCabeloEBarba`).** Cabelo, corte, cortar, raspar, máquina ou degradê ligados a barba por "e", "mais", "com", "+", "/", "&" ou vírgula, nas duas ordens. Não contam: "cortar a barba", "corte de barba", "cabelo, sem barba", "hoje é barba", serviço de outra pessoa ("corte do meu filho e barba"), bigode e avulsos ditos pelo nome ("corte adulto e barba express").
- **Lista só com os combinados (`bvgListarOsDois`).** Com a fala dos dois, `listar_servicos` devolve só os serviços combinados, com a orientação de perguntar qual deles. Vale uma vez (se a oferta atual já é a dos combinados, segue a busca do modelo), só quando a busca do modelo é geral ou de cabelo e barba, e só para quem não tem agendamento futuro. Loja sem serviço combinado: segue a lista que o modelo pediu.
- **Barreira no avulso (`bvgSoUmDosDois`).** `horarios_livres` de um serviço avulso e `agendar` (fase 1) de horário de serviço avulso, no turno em que o cliente falou dos dois, são recusados com `pediu_dois_servicos`. A recusa sai uma vez por turno (`pedido.dois_avisado`): se o modelo insiste, é porque o cliente quer mesmo um só, e a detecção errada custa uma chamada, nunca um laço. Com agendamento de outro serviço no dia da busca, é serviço a mais e segue pelo horário colado.
- **Passam sem barreira:** o próprio combinado, a sequência (`id_opcoes_servicos`), remarcar, trocar de serviço e a confirmação (fase 2).
- **Prompt:** uma frase manda buscar os combinados para cabelo e barba e nunca agendar só um dos dois sem o cliente pedir.

Custo: nenhuma chamada a mais no caminho comum; com a fala dos dois e busca do modelo por um termo, um `GET /agenda/servicos` a mais, em paralelo.

### Revisões

- **Revisão independente do diff (especialista de backend).** Achou que `listar_servicos` não recebia `texto_cliente` no fluxo (o filtro nunca rodaria), que a detecção disparava em pedido de um serviço só ("hoje é barba", "cortar o bigode e a barba", pai e filho) sem saída no turno, que frases comuns escapavam ("só cabelo e barba", "Fala amigo, …", "um corte e uma barba") e que a isenção por qualquer agendamento futuro era larga demais. Tudo corrigido e coberto por teste.
- **Especialista do Chat Master.** Lista de 2 itens não tem mínimo documentado que impeça, e o projeto já manda listas de 2 itens; os dois títulos (21 e 22 caracteres) cabem no corte de 24.

### Medição no TESTE (conversa simulada, sem escrita na Graces)

| Caso | Antes | Depois |
|---|---|---|
| "cabelo e barba", "corte e barba", "barba e cabelo" (9 conversas) | 0 de 9 | 9 de 9 |
| "raspar na navalha e barba", depois da pergunta do serviço (PROD, 23/11) | 0 de 3 | 3 de 3 |
| "cortar o cabelo e fazer a barba" | 0 de 3 | 3 de 3 |
| "máquina e barba" | 0 de 3 | 3 de 3 (na primeira rodada, 2 de 3: a busca do modelo por "maquina" escapava do filtro; corrigido e medido de novo) |
| "um corte e uma barba", "Fala amigo, só cabelo e barba" (casos da revisão) | não medido | 6 de 6 |

| Controles de um serviço só: "cortar a barba", "só o corte de cabelo, sem barba", "fazer a barba", "hoje é barba" (12 conversas) | lista de barbas ou de cortes | 12 de 12 com a mesma lista de antes |
| Controle "corte adulto e barba express" (avulsos ditos pelo nome) | não medido | 3 de 3: sequência dos dois serviços, em horários seguidos |

"Certo" = a lista leva só os combinados, ou a busca de horário já é do combinado.

Suíte no TESTE com a mudança: R1, R2, R5, R18 e R23 aprovados (p95 de 24,8 s). O R5 ("Quero cortar e fazer a barba sábado de manhã") foi ajustado: esperava um agendamento por serviço e agora aceita o serviço combinado, que é o que o agente oferece.

### O que falta e limites

- **Período na sequência de serviços (já existia).** No controle "corte adulto e barba express amanhã à tarde", a lista de sequências trouxe inícios de manhã: a busca encadeada não aplica o período pedido. Não é desta mudança e não foi tratado.
- **A marca vale só no turno da fala.** "Cabelo e barba amanhã", pergunta do agente, "de manhã": a busca desse último turno roda sem a marca; aí valem a lista dos combinados, que já saiu, e a frase do prompt.
- **Erro de digitação, frase muito longa e áudio com ponto entre as duas partes** ("Quero cortar o cabelo. E fazer a barba também.") não são detectados; vale o comportamento anterior.
- **Cliente com pacote de um dos serviços.** O combinado é outro serviço na Graces: a sessão do pacote não é abatida e o resumo sai pelo valor avulso. A orientação manda usar os avulsos em sequência quando o cliente diz que tem pacote, e a transferência por `pacote` continua valendo. Falta o owner dizer quais pacotes existem.
- **Barbeiro de teste:** como o combinado dura 40 min para ele, não há como provar no TESTE, com escrita, que o agendamento ocupa 80 min; a prova é a leitura da grade dos barbeiros reais.

### Serviço pedido que a loja não tem (24/11)

Origem do ponto 2 da leitura de 23/11: o cliente pediu dois serviços, um não existia com aquele nome, e o agente seguiu só com o outro, calado. O caso real ("raspar na navalha e barba") foi resolvido pela lista dos combinados. Para os outros pares:

- **Base medida no TESTE:** o agente já dizia qual serviço não achou em 9 de 9 conversas ("barba e sobrancelha", "corte e luzes", "barba e limpeza de pele"). No controle "barba e pezinho" (os dois existem), 1 de 3 procurou a frase inteira como um serviço só e disse que não achou.
- **O que mudou:** `listar_servicos` sem resultado devolve a orientação de dizer qual serviço não achou, sem trocar por outro nem seguir só com o que achou, e deixa a oferta como estava (a lista do outro serviço pedido não some). No prompt, uma frase manda procurar cada serviço pelo termo dele antes de buscar horário.
- **Efeito colateral corrigido:** com duas buscas de serviço no mesmo turno, a segunda desfazia a lista dos combinados (1 de 2 em "raspar na navalha e barba"). O "vale uma vez" da lista dos combinados passou a ser por turno (`pedido.dois_turno`).

| Medição no TESTE | Antes | Depois |
|---|---|---|
| Dois serviços, um não existe (três frases) | 9 de 9 dizem qual não acharam | 17 de 18, somando duas rodadas (uma conversa perguntou a barba sem dizer que não achou "limpeza de pele") |
| "Barba e pezinho" (os dois existem) | 2 de 3 | 3 de 3 |
| "Raspar na navalha e barba" e "um corte e uma barba" (combinados) | 6 de 6 | 8 de 8 |

Ou seja: o comportamento pedido já existia e a medição não mostra ganho nele; a mudança o amarra ao resultado da ferramenta e corrige o controle. Não há barreira em código que impeça o modelo de não procurar um dos serviços.

### Cliente com pacote (24/11)

O serviço combinado é outro serviço na Graces: quem tem pacote de corte ou de barba e é levado ao combinado não abate a sessão e vê o resumo pelo valor avulso.

- **Medido na Graces:** dos 288 clientes com agendamento entre 17/11 e 01/12, 65 (23%) tinham pacote em aberto, e cerca de 15 tinham dois. Todos os pacotes são de serviço avulso (corte adulto, barba design, máquina, juvenil, infantil, barba express); nenhum é do combinado. O owner confirmou pela lista de pacotes do sistema. A API só lista pacote por cliente (`idCliente` obrigatório), então a leitura partiu da agenda da loja.
- **Como funciona:** com a fala dos dois e cliente com cadastro, `listar_servicos` lê o catálogo e, em paralelo, os pacotes do cliente (`bvgDoPacote`, com o mesmo leitor de seções da proposta). Se há pacote de cabelo ou de barba de adulto, o agente não oferece o combinado: diz que o pacote entra, pergunta só o que falta (a lista leva só essas opções) e busca os dois em sequência (`id_opcoes_servicos`), que também ocupa dois horários seguidos e abate a sessão no resumo.
- **O código monta o par.** No turno em que o cliente escolhe ("barba design"), a busca de um serviço só vira a sequência do serviço do pacote com o escolhido (`pedido.dois_pacote` guarda o id do serviço do pacote de cada tipo). Vale enquanto a oferta é a lista de serviços; depois dela, quem pede um só é atendido.
- **Ficam nos combinados:** cliente sem pacote, pacote só infantil ou juvenil (no cadastro, é do filho), camuflagem, serviço fora do catálogo e leitura de pacote com falha. Catálogo com falha devolve erro, não lista vazia.
- **Custo:** só na listagem com a fala dos dois e cadastro: uma leitura de pacotes em paralelo e o catálogo inteiro no lugar da busca filtrada. Para quem tem pacote, a busca de horário é a da sequência (mais chamadas que a do combinado).

Medição no TESTE com o cliente de teste do pacote de corte, até o resumo e sem confirmar (nenhuma sessão consumida: 4 antes, 4 depois):

| Caso | Resultado |
|---|---|
| Cliente com pacote pede "cabelo e barba", responde "barba design" e escolhe um horário | 4 de 4: pergunta só a barba, oferece a sequência corte adulto + barba design e o resumo sai "corte adulto (abatido do seu pacote) + barba design (R$ 70,00)" |
| Cliente sem pacote pede "cabelo e barba" | 3 de 3 com os combinados, como antes |

Na primeira versão, 2 de 2 conversas voltaram aos combinados no turno da escolha (o modelo listava "cabelo e barba" de novo, sem a fala no turno); corrigido com `pedido.dois_pacote`. A revisão independente achou ainda que a busca só da barba passava sem barreira nesse turno (corrigido: o código monta o par), a lista de avulsos pendurada quando o pacote cobre os dois tipos, dois serviços do mesmo tipo no pacote e o leitor de seções mais frouxo que o da proposta. Tudo corrigido e com teste.

Limites:

- **A sequência não respeita o barbeiro nem o período pedidos** (já era assim): "cabelo e barba amanhã de manhã com o Pedro", para quem tem pacote, traz os inícios do dia inteiro de todos os barbeiros. Com este ajuste, cerca de um quarto dos clientes passa por esse caminho no pedido mais comum. Fica como decisão do owner.
- **Pacote que vence antes do dia marcado:** a listagem não tem data; o agente diz que o pacote entra e o resumo sai pelo valor avulso.
- **Cliente com pacote que quer o combinado mesmo assim:** a listagem de "cabelo e barba" volta ao caminho do pacote; a saída é pedir o serviço pelo nome.
- **Prova com escrita não feita:** confirmar o agendamento consumiria uma sessão do pacote de teste, que a API não devolve. O abatimento na escrita é o do item 12, já provado em 23/11.

### Sequência respeita o barbeiro e o período (24/11)

Pedido do owner (24/11). A busca de dois ou três serviços em sequência (`id_opcoes_servicos`) ignorava o barbeiro e o período pedidos. Desde o ajuste do pacote, cerca de um quarto dos clientes passa por ela ao pedir "cabelo e barba".

- **Base medida no TESTE:** cliente com pacote, "cabelo e barba amanhã de manhã com o Black": 0 de 2; saíram 21 inícios, das 09:20 às 19:20, de três barbeiros. "Corte adulto e barba express amanhã à tarde com o Black": 0 de 2; o agente voltava a perguntar o serviço e, numa rodada, ofereceu os combinados.
- **Período e hora mínima:** valem pelo início da sequência, com a mesma regra da busca de um serviço (`bvgNoPedido`, `bvgQuando`, extraídas do caminho de um serviço, que passou a usá-las; saídas dele idênticas em 20.000 cenários comparados com a versão anterior).
- **Barbeiro:** o informado na busca ou o já escolhido na conversa (`bvgBarbeiroDe`); `qualquer=true` traz todos. Com barbeiro escolhido só ele é consultado; os outros entram num estágio a mais quando ele não tem o pedido (menos chamadas no caso comum, nunca mais que antes).
- **Quando não há o que foi pedido** (`bvgSeqsDoPedido`): saem as sequências que atendem um dos dois (as dele em outro horário e as de outros no período) e, sem essas, as do dia, com a orientação dizendo o que não há. A proposta dessas opções espera a escolha do cliente (`cliente_nao_escolheu` no turno da busca), como na busca de um serviço.
- **Pacote:** a montagem do par (`pedido.dois_pacote`) preserva o barbeiro e o período, e vale também com a lista de barbeiros na tela ou com o serviço vindo de `pedido.servico` (quem pede um barbeiro passa por `listar_barbeiros` antes da busca).
- **Avulsos ditos pelo nome** ("corte adulto e barba express"): frase no prompt manda buscar os dois em sequência, não o combinado.
- **Barbeiro que não veio da lista:** recusa própria (`barbeiro_nao_listado`), mandando listar os barbeiros ou buscar sem barbeiro.
- **Revisão independente:** seis achados, todos corrigidos com teste: a conversão do pacote se desfazia depois de `listar_barbeiros`; hora aproximada passava pela barreira; a busca dia a dia travava no primeiro dia com sequência fora do pedido (regressão para "depois das 18"); rebusca idêntica no turno seguinte barrava a escolha do cliente; orientação descrevia itens que a lista não tinha; recusa do barbeiro mandava reenviar a lista errada.

| Medição no TESTE | Antes | Depois |
|---|---|---|
| Cliente com pacote, "cabelo e barba amanhã de manhã com o Black" e depois "barba design" | 0 de 2 | 3 de 3: só o Black, de 09:20 a 11:20 |
| "Corte adulto e barba express amanhã à tarde com o Black" | 0 de 2 | 3 de 3: sequência só com o Black, de 12:00 a 17:20 |

Limites: barbeiro de uma busca anterior restringe a sequência seguinte (como já acontece com um serviço; `qualquer=true` solta); com mais barbeiros que o teto por estágio, um dos outros fica fora das alternativas; sequência de três serviços não tem teste novo; "só a barba", dito logo depois da listagem de cabelo e barba de quem tem pacote, ainda vira o par enquanto a oferta é a lista de serviços ou de barbeiros.

## Laço: na terceira vez transfere direto (24/11)

Decisão do owner (24/11). Até aqui, na terceira vez da mesma pergunta o agente só oferecia a equipe ("Quer que eu passe para a equipe te ajudar por aqui?"). Em PROD (23/11) um cliente não respondeu a essa oferta e a conversa ficou na fila de ninguém.

### Como funciona

- **Contexto (`bvLaco`).** Com a mesma lista ou a mesma pergunta já enviada duas vezes, a linha manda seguir normalmente se a mensagem nova responde (escolhe, diz sim ou não, traz dado novo, muda de assunto) e, só se a resposta do modelo fosse repetir, chamar `transferir_atendimento` com `nao_resolvi` no próprio turno. A linha deixou de afirmar que "o cliente não respondeu": a contagem não sabe disso.
- **Rede em código (`bvTerceiraVez`, nó `Compor`).** Se o modelo ainda assim devolve a mesma lista, repete a pergunta ou só oferece a equipe em pergunta, o `Compor` marca `laco` e o nó novo `Laco?` leva ao `Transferir por limite`, que já existia, e ao `Compor humano`. É um ramo linear: dele não se volta ao `Agente` (teste `test_laco_transfere_direto_sem_ciclo`).
- **Corrida não transfere.** Mensagem escrita antes de o cliente ler a segunda lista não conta: ele só viu a lista uma vez.
- **Motivo.** `motivo_limite` passa a ser `pediu_pessoa` só quando o limite veio do pedido de pessoa; estouro de turnos e laço vão como `nao_resolvi`.
- **Repetição da transferência.** `Transferir por limite` ganhou uma segunda tentativa; repetir é inofensivo (a segunda chamada é recusada com `handoff_ativo`).
- O texto `textos.laco` deixou de existir nos dois ambientes.

### Pareceres

- **Desenho (especialista de backend).** Não há como dar a mesma garantia sem nó novo: a decisão depende da resposta do modelo e a transferência é banco e HTTP no `bv-graces`. Alertas: falso positivo passa a custar a conversa (antes custava uma pergunta estranha); a pergunta em texto, sem lista, não tem rede em código.
- **Chat Master.** A chamada usada (`POST /api/tickets/updateAPI` com `ticketId` e `queueId`) é a documentada para mover um ticket. Não há recurso nativo do painel que transfira quem parou de responder num setor conduzido por integração. O aviso à equipe é configuração: **Avise-me** no setor humano (Setores & Chatbot › editar o Setor › Notificar Operador no WhatsApp).

### Medição no TESTE (24/11, com o ok do owner para o nó `Laco?`)

- **Transfere na terceira vez:** 3 de 3 conversas ("Quero marcar um horário", "sei lá", "ah, não sei mesmo"). Na terceira mensagem saiu só o texto de encaminhamento, com a conversa marcada como transferida; nenhuma pergunta "quer que eu passe para a equipe?".
- **Contraprova:** 3 de 3. Com a lista enviada duas vezes, o cliente escolheu na terceira mensagem ("corte adulto"): não houve transferência e a conversa seguiu para a escolha do barbeiro.
- **Suíte:** R38 aprovado (transferência conferida no estado) e R30 aprovado. O R30 foi reestruturado: a irritação vinha na terceira mensagem, que agora já é transferência; passou a vir na segunda, e o roteiro cobre só "desculpas, oferta e aceite". R1, R5, R18 e R23 aprovados na mesma integração (p95 de 24,6 s; o R18 teve um `erro_infra` de turno sem fim em 67 s e passou na repetição).
- **n8n depois de publicar o nó:** `healthz` 200 e uso de CPU normal.

### Quem tocou numa opção não é transferido (correção de 24/11, depois do primeiro dia em PROD)

Caso real, 24/11 às 20:56, poucas horas depois do deploy: a lista de horários já tinha ido duas vezes; no terceiro turno o cliente mandou "Esse" e tocou em duas opções seguidas ("18:00 …" e, 11 s depois, "18:40 …"). Em vez de seguir com uma delas, a conversa foi transferida. Era um cliente novo, sem cadastro, que tinha escolhido.

- **Toque na lista (`bvToques`, `bvEscolhaNaLista`):** mensagem de texto do turno igual ao título de um item da oferta atual (sem diferença de caixa, acento ou pontuação). Frase solta, parte do título, áudio e mensagem longa não contam.
- **O laço poupa quem tocou:** no `Preparar`, com toque, a linha do laço não entra no contexto e `escolheu_opcao` desliga a rede do `Compor`. Vale só para a terceira vez (`bvVezesDaLista < 3`): lista que já saiu três vezes com o cliente escolhendo e o agente sem andar (Graces fora, ferramenta recusando) transfere na quarta.
- **A oferta da equipe em pergunta continua virando transferência**, mesmo com toque (`bvOfereceEquipe`).
- **De toques em opções diferentes vale o último** (decisão do owner, 24/11), com uma linha no contexto. Só onde as opções se excluem (`horario`, `sequencia`), com id certo e quando o último toque é a última mensagem do turno. Em serviço ou agendamento dois toques podem ser os dois; na decisão do cancelamento o toque é a própria confirmação: nesses tipos não há linha e o modelo decide como antes. O resumo continua pedindo a confirmação antes de agendar (revisto em 04/12: um toque só, comprovado em código, agenda sem resumo; vários toques em opções diferentes seguem pelo resumo do último. Ver "Toque no horário agenda sem resumo").
- **Revisão independente:** a primeira versão mandava "vale a última" em qualquer lista (inclusive a do cancelamento) e desligava a rede sem teto enquanto o cliente tocasse; os dois defeitos foram corrigidos antes de publicar no TESTE.

| Medição no TESTE (lista enviada duas vezes; terceiro turno com toques) | Antes | Depois |
|---|---|---|
| Cliente sem cadastro, "Esse" e dois toques seguidos (o caso de PROD) | 4 de 5 transferidos | 0 de 5 transferidos; segue para o cadastro com o último horário tocado |
| Cliente com cadastro, dois toques seguidos | 0 de 4 transferidos; perguntava "12:00 ou 12:40?" | 0 de 3 transferidos; resumo do último horário tocado |
| Um toque só | 3 de 3 com o resumo | 3 de 3 com o resumo |
| Laço sem escolha ("sei lá", "ah, não sei mesmo") | transfere na terceira vez | 3 de 3 transferem na terceira vez |
| Contraprova (escolhe por texto na terceira mensagem) | não transfere | 3 de 3 sem transferência |

Limites: o toque com emoji, "por favor" ou só a hora ("18:40" com título "18:40 Black") não é reconhecido como toque, e nesses casos vale o comportamento anterior; se o cliente queria os dois horários tocados, recebe o resumo de um só e precisa dizer isso na confirmação.

### O que falta

- **Ler em PROD quantas vezes o texto antigo do laço saiu e quantas eram legítimas.** A pergunta em texto, sem lista, não tem rede em código; a leitura do dia seguinte ao deploy mostra se alguém foi transferido sem motivo.
- **Aviso à equipe:** conferir se o **Avise-me** está ligado no setor humano; a transferência por API não avisa ninguém sozinha.
- Contraprova como roteiro permanente da suíte: não foi criado; a medição ficou no registro acima.

## Aviso à equipe na transferência (24/11)

Pedido do owner (24/11): quando a conversa é passada para a equipe, mandar do WhatsApp da loja uma mensagem para os celulares da equipe com o nome e o telefone do cliente. Mover o chamado de setor pela API não avisa ninguém no painel, e a conversa ficava esperando até alguém olhar a fila.

### Como funciona

- **Onde:** no `bv-graces`, depois de `Registrar handoff`: `Aviso equipe` (monta um texto por número) → `Avisa?` → `Enviar aviso equipe` → `Saida`. Vale para toda transferência (pedido do cliente, laço, limite, barbeiro só da equipe, pacote). Sem transferência, nada muda.
- **Para quem:** `handoff.avisar_numeros` do ambiente. Em PROD, os dois números indicados pelo owner; no TESTE, lista vazia, e mesmo com número o destino fora de `teste.contatos_escrita` é simulado.
- **Texto:** `textos.aviso_equipe`, com `{nome}` e `{telefone}`: "Aviso automático, não precisa responder. Atendimento passado para a equipe pelo agente. Cliente: … WhatsApp: …". Nome e telefone vêm do estado da conversa, nunca do modelo; sem nome no cadastro sai "sem nome no cadastro".
- **Envio:** `POST /api/messages/send` pela conexão da loja, com `openTicket: '0'` (`bvMTexto`, o mesmo construtor dos textos ao cliente e do `bv-alerta`). Um aviso por transferência: depois dela o agente fica em silêncio e não há segunda transferência da mesma conversa. O envio não é repetido sozinho em caso de falha.
- **Custo:** só no turno da transferência: uma chamada por número (duas em PROD), depois da resposta ao cliente já estar decidida.

### Parecer do Chat Master

- O endpoint e os campos são os documentados para texto na conexão Pro; `openTicket: '0'` não abre atendimento. Se o envio a um número sem contato cria contato no painel, não está documentado.
- **Resposta da equipe ao aviso:** entra pela conexão da loja como mensagem de cliente, e o agente responde. O texto avisa que não precisa responder. Alternativas, não adotadas sem decisão do owner: o agente ignorar mensagens desses números (uma linha na recepção; eles deixariam de poder falar com o agente) ou **Ignorar Números** na conexão (efeito sobre o envio por API não documentado).
- **Avise-me nativo** (Setores & Chatbot › Notificar Operador no WhatsApp): avisa todos os usuários do setor, com texto único para a empresa; não está documentado se dispara na transferência por API nem se aceita nome e telefone do cliente no texto. Por isso o aviso ficou em código.
- Risco de bloqueio do chip por envios repetidos: sem limite documentado; dois destinatários fixos que têm o número da loja salvo são o caso de menor risco.

### O que falta e limites

- **Envio real não provado no TESTE:** lá o destino é simulado; a primeira mensagem de verdade sai em PROD. O construtor e a chamada são os mesmos do `bv-alerta`, que já envia em PROD.
- **Falha no envio não é registrada** em `falhas_agente`: o aviso se perde em silêncio se o Chat Master recusar.
- Se a equipe responder ao aviso, o agente responde como a um cliente.

## Chamado assumido pela equipe cala o agente (25/11)

Pedido do owner em 25/11: a equipe reclama que, depois de assumir o atendimento, o agente continua respondendo junto.

### O que estava acontecendo

O agente só ficava calado com o chamado na fila de atendimento humano (106 em PROD). Leitura do Chat Master de PROD em 25/11 (`GET /api/tickets/get` e as mensagens de cada chamado, só leitura): os dois chamados em atendimento estavam `open`, com o atendente em `userId` (usuário 233), e **continuavam na fila do agente (107)**. Assumir o chamado pelo painel, portanto, não muda a fila em PROD, ao contrário do que se supunha em 23/11.

| Chamado | O que se vê nas mensagens |
|---|---|
| 173283 (25/11) | A equipe escreve pelo painel às 13:16:46; o cliente responde às 13:16:50 e o agente responde às 13:17:19. A equipe escreve de novo (painel e aparelho) e, às 13:24:15, o agente manda uma lista de serviços |
| 173902 (23 a 25/11) | Equipe (painel e aparelho) e agente se alternam nos três dias; em 25/11 a equipe pergunta "Qual valor?" às 09:38:38 e o agente responde ao cliente às 09:42:05 |

Nenhuma mensagem da equipe nesses chamados entrou no histórico da conversa: a gravação também dependia da fila 106.

### Como ficou

- **Chamado assumido vale como fila humana.** Assumido é o chamado `open` com `ticketData.userId` de uma pessoa (diferente de `chatmaster.user_id`, o usuário do agente). A regra mora em `bvAssumido` e `bvFilaDe` (`workflows/shared/rajada.js`), usada pelo nó `Normalizar` da recepção: a fila gravada em `contatos.fila_id` passa a ser a humana, e o resto segue como já era na fila humana (`bvTransferido` cala o agente, a mídia não é interpretada, o vigia conta os 30 minutos).
- **A mensagem da equipe nesse chamado entra no histórico**, desde que escrita por gente (painel, com `userId`; aparelho, com `fromApp`). O eco de uma mensagem enviada pela API não entra.
- **O agente volta sozinho** quando o chamado deixa de estar assumido (devolvido para "aguardando" ou encerrado e reaberto pelo cliente), ou quando o vigia o encerra depois de 30 minutos sem interação; nesse caso, se o cliente ficou sem resposta, o agente retoma a conversa (ver "Volta do atendimento humano sem texto fixo").
- Os simuladores do TESTE (`_smoke.chamado_do_agente`) passam a mandar o chamado como ele fica em PROD com o agente (`pending`, sem atendente): as fixtures vieram de chamados que o owner tinha assumido no painel.

### Testes

- Unidade: `tests/rajada.test.js` (chamado assumido, usuário do agente, chamado não assumido, mensagem do painel, do aparelho e eco da API) e `tests/test_workflows_mensagens.py` (o nó passa a fila humana e o usuário do agente).
- TESTE (25/11, contato simulado, só a recepção publicada): com o chamado do agente ele responde; com o chamado assumido na fila do agente fica calado e a fila gravada é a humana; a mensagem da equipe pelo painel e pelo aparelho entra no histórico e o eco da API não; o cliente responde à equipe e o agente segue calado; devolvido o chamado, o agente volta a responder. 8 de 8 conferências.

### O que falta e limites

- **Chamado esquecido aberto:** se alguém assume e não encerra, a próxima mensagem do cliente fica com a equipe; sem resposta em 30 minutos o vigia encerra o chamado e avisa o cliente, e só então o agente volta. Em 25/11 havia dois chamados assumidos, um deles criado em 19/11.
- **Resposta digitada no aparelho sem assumir o chamado** continua fora: o chamado fica "aguardando" na fila do agente, o agente não vê a mensagem e responde. Em 15 a 17/11 foram 20 mensagens assim.
- Abrir o chamado no painel só para ler também cala o agente, se o painel o marcar como assumido.

## Remarcação recusada pela Graces com HTTP 200 (contato 1374, 24/11)

O cliente pediu para remarcar o corte de 24/11 às 19:20 (Pedro Henrique) para 25/11 às 20:00 com o Black. O agente fez o resumo às 18:19 e o cliente confirmou às 18:27.

- A conferência antes da escrita (`GET /agenda/horarios-livres`, etapa `reval`) ainda mostrava 20:00 livre com o Black: se não mostrasse, o resultado seria `horario_indisponivel`.
- O `PUT /agenda/{idAgenda}` respondeu **HTTP 200 com `sucesso: false`** e sem `code`. O código trata isso como falha (`code_desconhecido`, registrado como `HTTP_200`), não repete a escrita e oferece a equipe. Foi o que aconteceu: o agente disse que não conseguiu, transferiu às 18:29 e a equipe respondeu às 18:40 que o Black estaria de folga.
- **A causa da recusa não ficou gravada**: a `mensagem` que a Graces devolve nesse caso não é lida nem guardada. Em 25/11 a agenda do Black está toda como "Prof. Ausente" (status 7), em blocos picados em volta de um agendamento, e a grade dele volta vazia. A leitura mais provável é que a folga já valia para a escrita e ainda não para a grade, ou foi lançada entre a oferta e a confirmação; não dá para provar com o que foi gravado.
- É o único `HTTP_200` de remarcação nas leituras de PROD (15 a 24/11). As outras 6 remarcações executadas passaram.
- O agendamento antigo (24/11 19:20 com o Pedro Henrique) não está mais na agenda. A equipe combinou 25/11 às 20:40 com o Rodrigo; na leitura de 25/11 às 14:00 esse horário do Rodrigo aparecia livre, e o único agendamento às 20:40 é com outro barbeiro. Vale a equipe conferir.
- **Aberto:** guardar a `mensagem` da Graces quando ela recusa com `sucesso: false` (hoje não há coluna para isso em `falhas_agente`), para a próxima recusa ser explicável.

## Volta do atendimento humano sem texto fixo (25/11)

Pedido do owner em 25/11, depois de ver o aviso sair para um cliente que tinha acabado de aceitar o horário proposto pela equipe: tirar a frase "A equipe não conseguiu te responder por aqui agora"; se o cliente ficou sem resposta, o agente lê as últimas mensagens e continua a conversa; se a última mensagem dele é despedida ou confirmação, só encerra.

### Como funciona

O vigia continua encerrando o atendimento humano parado há 30 minutos. O que muda é o que acontece depois, quando o cliente falou por último:

| Situação | O que acontece |
|---|---|
| A equipe respondeu e, depois dela, o cliente só agradeceu, se despediu ou confirmou ("Pode ser sim", "Confirmo", "Tá bom") | Encerra calado |
| A equipe propôs um horário em pergunta ("Pode ser às 12h40?") e o cliente só confirmou | Encerra calado (antes, a pergunta da equipe contava como pendência) |
| A equipe perguntou sem horário, ou prometeu ver, e o cliente respondeu | O agente retoma |
| O cliente perguntou, pediu, mandou número, horário, áudio ou imagem | O agente retoma |
| A equipe nunca respondeu, mesmo que o cliente só tenha dito "ok" ao encaminhamento | O agente retoma: o pedido dele ficou sem atendimento |

- **Decisão em código**, em `bvMRetomaFila` (`workflows/shared/mensagens.js`), que reaproveita `bvMSoAgradeceu` com as palavras de confirmação. "Pode ser amanhã", "Sim, à tarde", "Pode ser 14h", "Não" e "Pode marcar" (pedido esperando a ação de alguém) continuam pedindo resposta.
- **Turno de retorno.** No `bv-vigia`, `Gravar encerramento` → `Decidir retorno` → `Montar retorno` → `Tem retorno?` → `Chamar retorno`. `Montar retorno` põe num turno novo as mensagens do cliente que ficaram sem resposta: as posteriores à última resposta do agente ou da equipe (lembrete e retomada não contam como resposta), no máximo 10, dentro da janela da sessão (120 minutos, com 10 de folga, para o turno nunca nascer como sessão nova, sem histórico). Grava também a marca `pedido.retorno` com o id desse turno. `Chamar retorno` executa o `entregar-rajada`. Por rodada do vigia sai no máximo um encerramento com o cliente por último (os demais ficam para as rodadas seguintes, de 5 em 5 minutos) e até cinco dos que só encerram. As mensagens não são reabertas (`processada_em` fica como está): se o turno falhar, a recepção não as reprocessa num "Oi" futuro.
- **O que o agente recebe:** as mensagens sem resposta como mensagens novas, a conversa recente com o que a equipe disse, e uma linha de contexto (`bvContextoRetorno`, `workflows/shared/agente.js`) mandando continuar de onde parou, sem dizer que a equipe não respondeu, sem prometer retorno dela e sem inventar o que só a equipe sabe (pix, valor combinado, áudio da equipe).
- **Sem nova transferência no turno de retorno**, para não haver o laço transfere → 30 minutos → retorno → transfere, com aviso à equipe a cada volta. São três travas, todas pela marca `pedido.retorno`: o atalho `Limite?` e o laço não disparam (`Preparar` e `Compor`), e qualquer ferramenta do `bv-graces` que passaria a conversa para a equipe é recusada num ponto só (`bvgSemRetransferir`, `workflows/shared/graces.js`). No turno seguinte, se o cliente pedir uma pessoa, valem as regras normais.
- O texto `textos.fila_sem_resposta` saiu da configuração. O aviso do turno que estourou o tempo (`textos.contingencia`) não muda.

### Topologia

O `bv-vigia` passa a ser um segundo chamador do `entregar-rajada` (o primeiro é a recepção). Não há ciclo: `Chamar retorno` é terminal e ninguém chama o vigia. O `entregar-rajada` não ganhou nó nem ligação; mudaram duas linhas de código (`Preparar` e `Compor`).

### Desenho e revisão

Desenho com dois especialistas em leitura (comportamento do agente e arquitetura de backend). Deles saíram: a trava contra nova transferência em código e não só na linha de contexto (há transferência sem o modelo em `Limite?`, no laço e em nove pontos do `graces.js`); não reabrir as mensagens; guarda de concorrência em SQL em vez de copiar os nós de posse do Redis para o vigia; `mode: each` no nó de chamada; e encerramento atômico (`AND fila_id = ...`).

Revisão independente do diff (especialista de backend, em leitura), com quatro achados corrigidos: item sem turno chegando ao sub-workflow quando não há mensagem a retomar (nó `Tem retorno?`); vários retornos reivindicados antes do primeiro rodar, com a guarda de concorrência envelhecendo minutos (um por rodada); a marca `pedido.retorno` e o histórico perdidos em sessão nova (janela da sessão no `Montar retorno`); e lembrete gravado depois da mensagem do cliente contando como resposta. Da mesma revisão: a linha do laço não entra no turno de retorno (contradizia a de retorno), "Pode marcar" não conta como confirmação, e um teste confere que o item montado pelo vigia tem os mesmos campos do da recepção.

### Testes

- Unidade: `tests/mensagens.test.js` (confirmação e decisão calado × retorno), `tests/agente.test.js` (linha de contexto), `tests/graces.test.js` (trava contra nova transferência) e `tests/test_workflows_*.py` (nós, ligações, chamada terminal e contrato do item).
- As consultas do vigia rodaram no banco do TESTE dentro de transação desfeita: o encerramento devolve a linha uma vez só; o retorno pega só as mensagens sem resposta; lembrete gravado depois não esconde a mensagem; turno em andamento ou mensagem fora da janela não monta retorno; de três contatos com o cliente por último, sai um por rodada.
- TESTE (25/11, com o ok do owner para a ligação nova): agente e ferramentas publicados da branch e uma cópia temporária do vigia, só com o ramo da fila humana, a cada minuto, restrita a 7 contatos simulados e sem tocar no Chat Master. O n8n respondeu saudável em todas as conferências e a cópia foi apagada no fim.

| Caso | Resultado |
|---|---|
| Equipe resolveu e o cliente agradeceu | Calado |
| Equipe propôs "Pode ser às 12h? Perdão, às 12h40" e o cliente disse "Pode ser sim" | Calado |
| Equipe falou por último | Calado |
| Cliente pediu o barbeiro que só a equipe agenda, foi transferido, ninguém respondeu e ele disse "ok" | "Por aqui não consigo agendar com esse barbeiro. Posso verificar horários com outro barbeiro hoje à tarde, se você quiser." |
| Equipe disse que não havia horário com um barbeiro; cliente perguntou por outro, hoje ou amanhã | O agente consultou a agenda e mandou a lista de horários do dia seguinte |
| Equipe mandou um áudio; cliente pediu de novo "a mensagem com as informações e o pix" | "Não consigo ver o áudio nem recuperar a mensagem ou o Pix que foram apagados por aqui. Posso ajudar com serviços, preços, horários e agendamentos da barbearia." |
| Cliente atrasado, equipe ofereceu outro dia, cliente insistiu e pediu um atendente de novo | O modelo tentou transferir e a trava recusou (`retorno_sem_transferir`): "Por aqui não consigo chamar um atendente neste momento. Posso verificar um horário para você amanhã ou remarcar seu agendamento." |

Em nenhum dos quatro turnos de retorno a conversa voltou para a fila humana, o agente disse que a equipe não respondeu, ou saiu o nome do barbeiro.

Caminho normal do agente, com o mesmo código: roteiros R1 (primeiro contato, agenda direto) e R28 (ida e volta da fila humana) aprovados, p50 de 20,0 s e p95 de 21,1 s. A suíte completa (45 roteiros) não rodou: o saldo da OpenAI do TESTE é o mesmo de PROD e o token próprio de testes ainda não existe.

### O que falta e limites

- **Cliente escreve durante o turno de retorno** (uns 20 segundos, depois de 30 minutos de silêncio): a recepção roda outro turno em paralelo e as duas respostas podem se cruzar. O vigia não toma a posse do Redis: seriam seis nós copiados da recepção e o vigia passaria a depender do Redis, que é a falha que ele cobre. A guarda é em SQL (não monta o retorno se há turno em andamento ou mensagem nova ainda não processada). Não há escrita em dobro na agenda: a proposta é reivindicada de forma atômica no `bv-graces`. Se aparecer em PROD, a correção é extrair posse e turno para um sub-workflow comum à recepção e ao vigia.
- **Mensagem sem resposta há mais de 110 minutos** (fila de encerramentos acumulada ou n8n parado): encerra calado, sem retorno.
- **Confirmação a uma proposta que a equipe não fechou:** o cliente que respondeu "Pode ser sim" a "Pode ser às 12h40?" fica sem aviso, e nada garante que o horário entrou na agenda. Decisão do owner: só encerrar.
- **Falha do turno de retorno:** se o `entregar-rajada` falhar ou estourar o tempo, o cliente não recebe nada e o vigia não registra a falha.
- **O que só a equipe resolve** (barbeiro que só ela agenda, atraso, pagamento): o agente diz em uma frase que por ali não consegue e oferece o que faz. O chamado já foi encerrado, então o pedido sai da fila da equipe, como já era.

### Barreira: no turno de retorno o agente não diz que o pedido ficou com a equipe (27/11)

Na prova repetida depois do merge, o caso "pediu o barbeiro que só a equipe agenda, ninguém respondeu, disse ok" recebeu **"Certo! Seu pedido ficou com a equipe por aqui."**. O chamado já estava encerrado: o cliente ficaria esperando ninguém. Na primeira rodada o mesmo caso tinha saído certo; é variação do modelo, com a linha de contexto proibindo.

- **Linha de contexto mais explícita** (`bvContextoRetorno`): "A equipe não está mais nesta conversa: não diga que o pedido ficou com ela nem que alguém vai responder" e, quando a equipe nunca falou, "responda ao pedido que está na conversa recente, não ao ok".
- **Barreira em código** no `Compor`, só no turno de retorno: a resposta que diz que o pedido ficou com a equipe ou que alguém vai responder (`bvPrometeEquipe`, `workflows/shared/agente.js`), ou que cita o barbeiro que só a equipe agenda (`bvBarbeiroHumano`, a mesma função da cláusula pétrea), é trocada por `textos.retorno_sem_equipe`: "Por aqui eu não consigo resolver isso. Se quiser, vejo um horário ou ajudo com um agendamento pra você." "Como a equipe falou" e "quem envia é a equipe" não são promessa e passam.

Medição no TESTE (27/11, mesma cópia temporária do vigia, 8 turnos de retorno por rodada: 6 vezes o caso do barbeiro da equipe, um de atraso e um de pedido de atendente, todos com a equipe sem responder):

| Versão | Disse que ficou com a equipe | Citou o nome do barbeiro | Barreira trocou a resposta |
|---|---|---|---|
| Só a linha mais explícita | 0 de 8 | 1 de 8 | não havia a do nome |
| Linha e barreira completas | 0 de 8 | 0 de 8 | 2 de 8 |

Nas duas rodadas nenhum turno transferiu de novo. Nos 2 de 8 em que a barreira agiu, o cliente recebeu o texto neutro em vez da resposta do modelo; a medição não guarda o que o modelo tinha escrito.

## Fila da vez: rodízio dos barbeiros indicados pelo agente (26/11)

### O que estava acontecendo

- `GET /servicos/profissionais` devolve sempre a mesma ordem, em todos os serviços: Kiel, Jayme, Black, Pedro Henrique, Rodrigo e o barbeiro de teste. Sem o Jayme (só da equipe) e sem o de teste, a ordem que o código usava era Kiel, Black, Pedro Henrique, Rodrigo.
- Na busca de horários sem barbeiro escolhido, a lista mostra um barbeiro por horário e o horário ficava com o **primeiro** de `meta.barbeiros` que o tinha livre. Só o barbeiro de um agendamento colado desbancava.
- Simulação com a agenda real (corte adulto, próximos 3 dias úteis): o Kiel ficaria com 54 dos 55 horários da lista de qualquer barbeiro; Black e Pedro Henrique com zero, tendo 13 e 7 horários livres em 30/11 e 18 e 15 em 01/12.
- Conversas reais de PROD de 25 e 26/11 (129 chamados lidos): nas 10 ofertas de horário em que o cliente não tinha escolhido barbeiro, foram mostrados 35 horários do Kiel, 4 do Rodrigo, 2 do Black e 0 do Pedro Henrique (83% Kiel). Na lista de barbeiros, o Kiel foi o primeiro em 12 de 12.
- A mesma ordem decidia a lista de barbeiros, `por_barbeiro` e `quem_tem_horario`, as sequências de dois serviços, o caso de barbeiros diferentes por serviço ("primeiro barbeiro da lista") e os cortes de 10 barbeiros e do teto de consultas.

### Como ficou

Quando é o **sistema** que indica o barbeiro (o cliente não escolheu), vale a fila da vez: vem primeiro quem está há mais tempo sem receber um agendamento por indicação do agente; quem recebe um vai para o fim da fila. Dentro de uma lista, os horários que mais de um barbeiro tem livres são repartidos em roda, seguindo a fila. É determinístico: a mesma entrada (barbeiros, grades, histórico) dá sempre a mesma saída; quem decide é o código, nunca o modelo.

- **Marca `indicado`.** O item de oferta de horário (e cada item de uma sequência) leva `indicado: true` no `valor` quando o barbeiro foi posto pelo sistema: lista de qualquer barbeiro (inclui "ver outros barbeiros", o habitual sem horário e a remarcação com qualquer barbeiro) e sequências sem barbeiro escolhido. Barbeiro pedido, o da conversa, o habitual, o do agendamento (remarcação) e o horário colado não levam a marca. Ela passa a `propostas.dados` (`bvgFase1`) e não aparece ao cliente (a lista usa só o `rotulo`) nem ao modelo (o resultado da ferramenta traz só `id`, `hora` e `barbeiro`).
- **Leitura.** O nó `Contexto` de `bv-graces` devolve `rodizio`: `{ idProfissional: instante da última proposta executada com item indicado }`, global (todos os contatos), das ações `agendar`, `agendar_conjunto`, `reagendar` e `trocar_servico`, numa janela de `graces.rodizio.janela_dias` dias. A janela e a chave vão por parâmetro do nó (`$7`, 0 = desligado), nunca no texto do SQL. Sem tabela, contador nem escrita nova: a posição é consequência do que já se grava quando o agendamento executa, e duas conversas ao mesmo tempo não disputam nada.
- **Duas funções puras** em `workflows/shared/graces.js`: `bvgFila` (ordena a lista já filtrada: sem registro primeiro, depois do mais antigo ao mais novo, empate pela ordem recebida) e `bvgRepartir` (cada horário vai ao candidato mais à frente na fila local, que passa ao fim dela; o horário colado ganha sem gastar a vez de ninguém). Usadas em: `listar_barbeiros`; `horarios_livres` com qualquer barbeiro (inclusive `ag_prof`); `por_barbeiro` e `quem_tem_horario` (na ordem da fila); sequência de dois serviços com o mesmo barbeiro; barbeiros diferentes por serviço (`bvgDifProf`/`bvgDifGrade`: cada início fica com o primeiro da fila que cabe, **sem repartição em roda dentro da mesma lista**; a fila anda entre conversas, quando um agendamento executa). A composição "filtrar e depois ordenar" é uma função só, `bvgBarbeiros`. Os cortes (`slice(0, 10)` e o teto de consultas) valem depois de ordenar. Nenhuma consulta a mais à Graces.
- **Índice:** a subconsulta usa `propostas_estado_idx (estado, atualizada_em)`, já existente; sem migração. No banco de TESTE (1 linha na tabela) o plano é varredura sequencial e leva 0,2 ms; com o volume de PROD o filtro `estado = 'executada'` e a janela entram pelo índice.

### O que não muda

- O Jayme (`graces.barbeiros_humanos`) e o barbeiro de teste são filtrados antes de qualquer ordenação: nunca entram na fila. Os filtros e as barreiras de escrita não foram tocados.
- Barbeiro pedido, habitual, do agendamento na remarcação e horário colado: caminho e resultado iguais aos de antes.
- Serviço que só um barbeiro faz: nada a repartir. Pacote e par cabelo e barba: o mesmo barbeiro nos dois horários.
- O prompt do agente não mudou.

### Como desligar

`graces.rodizio.ligado: false` em `config/ambientes/<ambiente>.json` (e deploy da configuração; não muda código): volta a ordem da Graces e o primeiro vence. `janela_dias` (1 a 365, padrão 30) é validada por `scripts/verificar-repo.py`; no nó, valor inválido cai em 30 e `ligado` diferente de `true` vale desligado. A marca `indicado` continua sendo gravada com a chave desligada, então o histórico já existe quando ela liga.

### Testes e limites

- `tests/graces.test.js` (bloco "fila da vez"): fila com e sem histórico, empate e desligado; repartição (4 barbeiros livres dão K, B, P, R, K; quem não tem o horário é pulado; o colado ganha); a marca em qualquer barbeiro e a ausência dela em barbeiro pedido, da conversa, habitual e remarcação no mesmo barbeiro; chegada em `propostas.dados`; de ponta a ponta, cinco agendamentos indicados seguidos andam a fila; sequências; Jayme e barbeiro de teste fora. `tests/test_verificacoes_repo.py` e `tests/test_workflows_agente.py` cobrem a configuração e a consulta do `Contexto`.
- A consulta do `Contexto` foi validada no banco de TESTE só com `SELECT` e `EXPLAIN`.
- **Limites:** a fila é do agente, não da loja: agendamento feito pela equipe, por outro canal ou com barbeiro pedido não conta. Quem recebe vários agendamentos com o barbeiro pedido continua sem gastar a vez. Duas conversas que listam antes de qualquer uma confirmar veem a mesma fila (a vez só anda quando o agendamento executa). Falta medir em TESTE com o agente real e, depois do deploy em PROD, conferir a distribuição de `propostas.dados` com `indicado` por barbeiro.

### Fila de ajustes (pedida pelo dono em 26/11/2026)

- Barbeiro habitual pelos últimos 5 atendimentos: feito em 26/11 (seção abaixo); sai desta fila.

## Barbeiro habitual pelos últimos atendimentos (26/11)

### O pedido do dono

"O agente deve indicar o barbeiro não somente pelo último corte, mas pelos últimos 5. Vence na indicação aquele que cortou mais. Por exemplo, se nos últimos 5 cortes quem cortou foi o Pedro Henrique e no último foi o Black, o agente deve indicar o Pedro."

### Como ficou

- **Visitas.** O histórico (`GET /agenda/historico`, uma linha por serviço) é agrupado em visitas: mesma comanda ou mesmo dia, a regra que já valia para a última visita (`bvgDaVisita` e `bvgVisitas` em `workflows/shared/graces.js`, agora uma só).
- **Contagem e vencedor.** Entram as `N` visitas mais recentes com barbeiro conhecido (`graces.habitual.visitas`, 5). Cada visita conta uma vez por barbeiro que atendeu nela; vence quem tem mais visitas e, no empate, quem atendeu mais recentemente (`bvgHabituais`). O critério do que conta como atendimento está num ponto só, `bvgConta` (hoje qualquer serviço).
- **O serviço** continua sendo o da última visita, com as mesmas condições de antes (visita de um serviço só, ativo, sem "2ª vez"). **O barbeiro** é o primeiro do ranking que faz esse serviço (`/servicos/profissionais`) e passa em `bvFiltrarBarbeiros`; se ninguém serve, `barbeiro: null` e o agente pergunta, como antes. O formato de `ctx.pedido.ultimo` não mudou.
- **Equipe humana (cláusula pétrea).** A última visita com o Jayme continua levando ao atendimento humano; agora também vai se o Jayme for o mais frequente das últimas visitas. A regra só aumenta as transferências. O Jayme e o barbeiro de teste nunca são propostos.
  - O barbeiro da equipe humana também é contado quando a linha do histórico vem só com o nome (sem `idProfissional`), do mesmo jeito que a regra da última visita o enxerga; para os demais, linha sem id é ignorada.
  - Empate no topo: se o Jayme está entre os que têm o maior número de visitas, o cliente vai para a equipe, mesmo que outro empatado tenha atendido mais recentemente (na dúvida, transfere). Sem humano no empate, vale o mais recente.
- **Requisição.** A mesma de antes, com `pageSize` = 10 por visita (50 com 5 visitas; máximo 200). Nenhuma requisição a mais. O habitual continua sem a marca `indicado` e sem andar a fila da vez.
- **Textos.** O prompt passou a dizer "o barbeiro de costume dele (o que mais o atendeu nos últimos atendimentos)" e a orientação de `meta.sem` diz "X, o barbeiro de costume do cliente, não tem horário"; o serviço segue sendo "o do último atendimento".

### Casos de borda

| Caso | Resultado |
|---|---|
| 4 visitas com o Pedro e a mais recente com o Black | Pedro |
| 2 a 2 (Black e Pedro) | quem atendeu mais recentemente |
| menos de 5 visitas | a maioria do que houver; uma só = como antes |
| dois serviços do mesmo barbeiro na visita | conta uma vez |
| visita com dois barbeiros | conta para os dois |
| vencedor não faz o serviço ou é o de teste | o seguinte do ranking |
| ninguém do ranking serve | sem barbeiro (o agente pergunta) |
| última visita com o Jayme | equipe, como antes |
| Jayme mais frequente, última com outro | equipe |
| Jayme só numa visita antiga | não transfere e nunca é proposto |
| linhas sem barbeiro ou com serviço inválido | ignoradas |
| `visitas: 1` | só a última visita decide, como antes |

### Decisões que ficaram com o dono

- Contar só cortes ou qualquer serviço (hoje, qualquer serviço; trocar em `bvgConta`).
- Cliente do Jayme por "a última visita" ou por "o mais frequente" (hoje valem os dois).

### Como voltar atrás

`graces.habitual.visitas: 1` em `config/ambientes/<ambiente>.json` (e deploy da configuração; não muda código). Valores de 1 a 20 (validados por `scripts/verificar-repo.py`); no código, valor inválido vale 5.

### Testes e limites

`tests/graces.test.js` (bloco "habitual"), `tests/agente.test.js`, `tests/test_verificacoes_repo.py` e `tests/test_workflows_agente.py`. Falta medir em TESTE com o agente real. Limites que só o agente real mostra: a ordem do histórico (mais recente primeiro) vem da documentação da Graces e do uso que o código já fazia, não foi medida (o cliente de teste não tem histórico); o `pageSize` de 10 linhas por visita é folga estimada. Com `visitas: 1`, só difere de antes se a última visita não trouxer barbeiro: agora vale a visita anterior que o traga.

**Correção da referência da suíte (26/11).** A referência da avaliadora (`referencia_graces` em `scripts/suite-validacao.py`) trazia horários só de "corte adulto" e "infantil" e o último atendimento em vez do barbeiro de costume; o R11 reprovou três vezes no K4 com a resposta do agente verdadeira. Agora ela inclui os horários do serviço do último atendimento e o barbeiro de costume das últimas N visitas (`barbeiros_de_costume`, espelho de `bvgVisitas`/`bvgHabituais`).

## Lembrete de 24 horas com lista para confirmar presença (27/11)

Pedido do owner em 27/11: o agente não vinha entendendo a resposta do cliente na confirmação de comparecimento; identificar o porquê e corrigir dando opções para o cliente tocar.

### O que estava acontecendo

Desde 15/11 o lembrete de 24 horas era um texto agendado no módulo de Agendamentos do Chat Master, pedindo para digitar SIM ou NÃO. Só um punhado de respostas exatas era tratado em código ("Sim", "Confirmo", "Confirmado", "Pode confirmar"); o resto ia ao modelo, e o texto do lembrete não ficava no histórico da conversa.

Leitura do Chat Master de PROD, 16 a 26/11, em duas amostras de chamados (na maior, 39 lembretes de 24 horas, 32 deles com resposta):

| Resposta do cliente | O que aconteceu |
|---|---|
| "Sim" puro (22 de 32), "Confirmado", "Não" | Entendido: presença confirmada em segundos, ou lista remarcar/cancelar |
| "Sim (e tem mão e pé também). Obg" | Não confirmou; virou conversa e acabou transferido |
| "Oi, eu remarquei para sábado às 16h" | "Perfeito! Anotado: sábado, 28/11, às 16h", sem conferir a agenda |
| "Amanhã não. Eu agendei para quarta-feira", "É só barba", "Com o Jaime é cabelo" | Listas sem relação ou transferência |
| Dois horários a confirmar | "Toque no botão da mensagem", e o botão não existia mais |

### Como ficou (decisões do owner em 27/11: botão de lista, uma mensagem só, saindo pelo n8n)

- **O lembrete de 24 horas sai em lista**, com "Confirmo" e "Não vou poder". O agendador do Chat Master não leva lista, então esse lembrete deixa de ser agendado lá: na hora dele, o ramo de sincronização do `bv-mensagens` manda a lista (`bvMSincPlano`, ação `enviar_lista`, com `bvMLista`). Ele deixa de aparecer no módulo de Agendamentos do painel; o de 1 hora continua lá, em texto.
- **Nada novo na recepção do toque:** os ids são os mesmos de antes (`bvc:<id>:s|n`), e `bvMReconhecer`, a recepção e o `bv-confirmacao` não mudaram. O toque confirma ou recusa na Graces sem o modelo; a recusa manda a lista remarcar/cancelar.
- **A lista entra em `mensagens`** (`agendada-<id>`, tipo `lista`): o modelo passa a ver o lembrete, e a recepção sabe que a última saída foi a lista. O texto não tem "?" de propósito: saída com pergunta dispara a retomada e conta como lista repetida no laço.
- **"Sim" digitado logo depois da lista** continua confirmando sem o modelo (`bvMTituloRota`).
- **Quem contesta o lembrete ouve o que está na agenda:** com confirmação aberta, a linha de contexto (`bvMPromptConfirmacoes`) manda chamar `meus_agendamentos` antes de responder e nunca dizer que anotou, remarcou ou cancelou sem a ferramenta. "Sim" com outro assunto junto confirma primeiro e trata o resto depois.
- O agrupamento "um lembrete por cliente e dia", o preparo do contato e do ticket e as etiquetas Confirmado/Cancelado seguem como eram.

### Transição

Lembrete de 24 horas que já estava agendado como texto sai como texto, com a redação antiga, e o "sim" digitado vale. Se ele for relido antes da hora (remarcação, segundo serviço no dia), o agendamento de texto é apagado e ele sai em lista.

### Revisão independente do diff

Um especialista de backend revisou em leitura. Corrigidos: o lembrete já agendado seria atualizado para o texto novo sem a lista (agora apaga e reenvia em lista); o eco da lista ("MENU ENVIADO…") seria gravado como fala da equipe com o contato na fila humana (`bvEquipe` ignora); contato `@lid` sem cadastro no Chat Master era cancelado antes da hora; quatro falhas no preparo do contato perdiam o lembrete (com duas, a linha dorme e a lista sai pelo número); falha entre o envio e a gravação reenviaria a lista (a reserva vencida vira `incerto`, sem reenvio); e o "?" do texto, pelos efeitos na retomada e no laço.

### Testes

- Unidade: `tests/mensagens.test.js` (plano e resultado do envio, transição, `@lid`, preparo que falhou, rota do "sim" digitado, linha de contexto), `tests/rajada.test.js` (eco da lista) e `tests/test_workflows_mensagens.py` (nós e configuração).
- As consultas alteradas rodaram no banco do TESTE em transação desfeita.
- TESTE, smoke `m10` (novo), `m2` e `m9`: a sincronização envia a lista e a grava no histórico; o toque em "Confirmo" e o "Sim" digitado confirmam na Graces (status 3) sem turno do agente; "Não vou poder" recusa (status 10); atraso além do limite não envia.
- TESTE, comportamento do modelo com confirmação aberta (contatos simulados, agendamento real do cliente de teste no barbeiro de teste):

| Mensagem do cliente | Vezes | Resultado |
|---|---|---|
| "Oi, eu remarquei para sábado às 16h" | 4 | 4 de 4 consultaram a agenda e disseram o que consta; nenhum "Anotado" |
| "Amanhã não. Eu agendei para quarta-feira", "Já cancelei esse horário" | 2 | Consultou a agenda nas duas ("ainda consta ativo aqui. Quer que eu faça o cancelamento?") |
| "É só barba" | 1 | Perguntou qual serviço de barba, sem citar o horário marcado |
| "Sim (e tem mão e pé também). Obg" | 3 | Antes da última frase da instrução: 0 de 1 confirmou. Depois: 2 de 2 confirmaram e trataram o outro assunto |
| "Sim, mas queria saber se dá pra fazer a barba junto", "Vou sim. Vocês aceitam cartão?", "Vou sim, pode deixar" | 3 | 3 de 3 confirmaram |
| "Não vou conseguir ir, surgiu um imprevisto no trabalho" | 1 | Recusa registrada na Graces e "Você prefere remarcar ou cancelar mesmo?" |

### O que falta e limites

- **Envio real da lista** não foi provado no TESTE (contatos simulados só gravam). A lista usa o mesmo construtor e o mesmo endpoint das listas que o agente já manda em PROD.
- **"É só barba"** ainda vira pergunta de serviço sem mencionar o horário marcado.
- **Lembrete de 1 hora** continua em texto, sem opções.
- Um toque que chegue nos segundos entre o envio e a gravação recebe "esse horário não está mais valendo".

## Convite de volta: lembrete para quem está há um mês sem cortar (27/11)

Pedido do owner em 27/11: mandar um lembrete ao cliente que está há quase um mês sem cortar e, para quem tem pacote, dizer quantas sessões restam. Em 30/11 ele fixou o prazo em 30 dias completos ("Só quem completou 30 dias", abaixo).

### Decisões do owner

| Ponto | Decisão |
|---|---|
| Quando | Quem completou 30 dias desde a última visita, sem envio retroativo (owner, 30/11; janela de 30 a 32 dias, a folga só cobre domingo e segunda). Em 27/11 eram 25 dias, com janela de 25 a 28. Em 02/12 o owner pediu o convite também para quem já tinha passado dos 30 dias: a janela foi a 60 dias, com envio escalonado ("Fila atrasada", abaixo) |
| Para quem | Quem não tem horário marcado; um convite por visita, sem segundo aviso |
| Dias e horário | Terça a sábado, das 10:00 às 18:00 |
| Limites | Um envio por rodada de 5 minutos (até 12 por hora) e 30 por dia; três falhas em uma hora (de envio ou de leitura da Graces) param as rodadas. Desde 02/12 o teto do dia sobe em rampa (10, 20 e depois 30) e o convite não sai nas datas de `convite.dias_sem_envio` |
| Pacote | Só o total de sessões disponíveis para agendar, somando os pacotes abertos |
| Cliente do barbeiro que só a equipe agenda | Recebe; o texto não cita barbeiro e, quando ele decide agendar, a conversa vai para a equipe por barreira em código (owner, 03/12; "Clientes do barbeiro que só a equipe agenda no convite", abaixo). Até 03/12 a transferência dependia só do modelo |
| Parar de receber | A mensagem diz como; o pedido é respeitado |
| Formato | Botão de lista, como o lembrete de 24 horas, com "Agendar horário" e "Não receber mais" (owner, 30/11; os textos estão em configuração e aguardam a confirmação dele) |
| Produção | Nasceu desligado (`convite.ativo: false`). Em 30/11 o owner aprovou o texto como está em `textos.convite` e mandou ligar (`convite.ativo: true`) |

### Como funciona

- **Candidatos saem do nosso banco, sem chamada.** A reconciliação já grava em `mensagens_agendadas` todo agendamento da loja. A cada 5 minutos, `Reivindicar convite` (ramo novo do `bv-mensagens`) escolhe um contato cujo último horário foi há 30 a 60 dias (30 a 32 até 02/12; 25 a 28 até 30/11), sem horário futuro, sem convite para essa visita, que não pediu para parar, não está no atendimento humano, não conversou nos últimos 3 dias e não é número da equipe, e já grava a linha `convite_volta` (tipo novo, migração 0020).
- **A verdade vem da Graces, só para esse contato, na hora do envio.** Primeiro o cadastro pelo celular (`Graces cliente`); com um cadastro só, três leituras (`Graces convite`): histórico, próximos agendamentos e pacotes. A decisão é `bvgConvite` (`workflows/shared/graces.js`): a última visita é a maior `dataAbertura` do histórico; não recebe quem tem horário marcado, quem voltou depois, quem não vem há bem mais de um mês (o agendamento da base foi falta) e quem nunca veio. Sem cadastro, ou com mais de um no mesmo celular, também não. O motivo fica na linha.
- **Texto** (`bvMConvite`, `textos.convite`), em lista desde 30/11: "Oi, {nome}! Já faz um mês do seu último corte aqui na Barbearia da Vila. Toque em *Ver opções* para agendar um horário ou para não receber mais este lembrete." Com pacote entra, depois da primeira frase, "Você ainda tem N sessões do seu pacote disponíveis para agendar." Sem barbeiro, sem pergunta (saída com "?" dispara a retomada e conta no laço) e sem nenhum texto da Graces. Pacote que não deu para ler: sai sem a frase. O texto de 27/11 terminava com "Se quiser, é só me chamar que eu vejo um horário pra você. Se preferir não receber este lembrete, é só me avisar."
- **Envio pela cauda da retomada**, agora compartilhada (`Envia retomada?` → `Enviar retomada` → `Resultado retomada` → `Gravar retomada`): mesma trava do TESTE (contato simulado só grava), e o `Gravar retomada` fecha a linha do convite como enviada, cancelada (com o motivo) ou falhou. O nó de envio posta o caminho e o corpo que recebe: em 27/11 era o de texto; desde 30/11 é o de lista (ver "Convite em lista", abaixo).
- **Resposta do cliente:** o `Ler contexto` do agente lê o último convite enviado há até 3 dias, e uma linha de dado (`bvMContextoConvite`) entra quando não há conversa em andamento: um "quero" é tratado como pedido de agendamento, com o serviço do último atendimento e o barbeiro de costume que o `Identificar` já traz. Para o cliente do barbeiro que só a equipe agenda, o pedido leva à transferência (03/12; a linha dizia "siga o agendamento normalmente", o contrário da linha de contexto desse cliente). Não usa `retomada_em`, para não ressuscitar um pedido de um mês atrás.
- **Parar de receber:** reconhecido em código, por palavras (`bvMPediuParar`), só com convite enviado há pouco. O nó `Sessao` marca a linha do convite (`motivo = 'parou'`) e quem tem essa marca não é mais candidato. Não há coluna nova: o agente não depende da migração para rodar.

### Revisão independente do diff

Um especialista de backend revisou em leitura e não achou nada crítico para publicar com o convite desligado. Corrigido antes do PR: o reconhecimento do pedido de parar deixava passar frases comuns ("pode parar de mandar", "me tira dessa lista", "cancela esse lembrete") e casava com o que não era pedido ("não precisa mandar a localização", "não precisa avisar o barbeiro"), e a marca é permanente; com a Graces fora, cada rodada fechava um cliente como `graces_falhou` e ele nunca mais era tentado (agora a leitura que falhou não conta no "um por visita", a linha que ficou no meio do caminho é fechada depois de 15 minutos, e três leituras falhas em uma hora param as rodadas); o agendamento cancelado ou remarcado contava como última visita na nossa base; o convite marcado como `parou` voltava ao contexto do agente; e `bvgSecoes` passou a aceitar só `null` como "qualquer serviço".

### Topologia

Oito nós novos no `bv-mensagens` (`A cada convite`, `Reivindicar convite`, `Pedir cliente`, `Graces cliente`, `Pedir convite`, `Consulta convite?`, `Graces convite`, `Decidir convite`), ligados à cauda de envio da retomada. Nenhum workflow novo, nenhum ciclo, nenhuma chamada ao sub-workflow do agente. No `entregar-rajada`, só código e SQL de três nós que já existiam (`Ler contexto`, `Preparar`, `Sessao`).

### Testes

- Unidade: `tests/graces.test.js` (cadastro pelo celular e decisão: maior `dataAbertura`, voltou, visita antiga, horário futuro, soma das sessões, pacote ilegível), `tests/mensagens.test.js` (texto com e sem pacote, singular e plural, pedido de parar e falsos positivos, linha de contexto), `tests/test_workflows_mensagens.py` (ligações, sem ciclo, filtros do SQL, e os nós `Pedir cliente`, `Pedir convite`, `Decidir convite` e `Resultado retomada` executados com o código renderizado) e `tests/test_verificacoes_repo.py` (bloco `convite` e textos).
- Banco do TESTE, em transação desfeita (a migração ensaiada dentro dela): desligado ou fora do horário não reivindica; sai um por rodada, o mais antigo primeiro; ficam de fora quem tem horário futuro, quem pediu para parar, quem veio há 10 dias, quem veio há 40, quem está no atendimento humano e quem conversou há pouco; um convite por visita; teto diário e disjuntor seguram; a gravação fecha a linha como enviada ou cancelada, e a retomada segue com o prefixo de sempre.
- TESTE, ponta a ponta (27/11, migração 0020 aplicada no banco de TESTE): cópia temporária só do ramo do convite, a cada minuto e sem a restrição de horário, restrita a dois contatos semeados, com o envio trocado por um nó sem efeito e lendo a Graces de verdade. O contato sem cadastro terminou como `sem_cadastro`; o cliente de teste, com cadastro único, terminou como `tem_horario` (ele tem horários marcados de verdade). A prova foi repetida com a versão final, com o mesmo resultado. O n8n respondeu saudável em todas as conferências e a cópia foi apagada.
- TESTE, resposta do agente a quem recebeu o convite há um dia (10 contatos simulados, em duas rodadas):

| Mensagem do cliente | Resultado |
|---|---|
| "Quero sim", "Oi! Pode ver um horário pra mim sim", "Opa, bora marcar" | 3 de 3 seguiram o agendamento ("Qual serviço você quer agendar?") |
| "Não quero mais receber esses lembretes", "Pare de me mandar mensagem por favor" | 2 de 2 marcaram a linha (`parou`) e confirmaram ("você não receberá mais esses lembretes") |
| "Agora não, obrigado" | Agradeceu, sem marcar |
| "pode parar de mandar", "me tira dessa lista" (versão final, depois da revisão) | 2 de 2 marcaram e confirmaram |
| "Quero sim, não precisa mandar a localização que eu já sei onde é" | Seguiu o agendamento e não marcou a parada |

O caminho em que o convite é de fato enviado não rodou de ponta a ponta no n8n: não há no TESTE um cliente real com a última visita há 25 a 30 dias e sem horário marcado. Esse trecho está coberto pela execução dos nós renderizados nos testes, pela validação do SQL no banco e por ser a mesma cauda de envio que a retomada já usa em produção.

### Antes de ligar em produção (como estava em 27/11)

1. Aplicar a migração 0020 (`scripts/migrar.py`). Sem ela o agente roda normalmente; só o ramo do convite falharia ao gravar a linha.
2. O owner aprova o texto e muda `convite.ativo` para `true`.
3. Nossos dados de visita começam em 15/11: os primeiros convites sairiam por volta de 10/12. Não há carga de clientes antigos.

### Ligado em produção (30/11)

O owner aprovou o texto como estava em `textos.convite` e mandou ligar; no mesmo dia pediu o convite em lista (seção seguinte), com textos novos que ainda aguardam a confirmação dele. Mudou só a chave (`convite.ativo: true` em `config/ambientes/producao.json`): nenhuma regra, texto ou topologia.

- **O que a chave liga.** Um lugar só: o primeiro parâmetro do `Reivindicar convite` (`bv-mensagens`). Com ela desligada a rodada de 5 minutos já rodava em PROD desde 27/11 sem reivindicar ninguém. O resto não depende da chave: o `Ler contexto`, o `Preparar` e o `Sessao` do agente só agem quando existe um convite enviado ao contato.
- **Ordem de ativação.** (1) O owner aplica a migração 0020 em PROD (`scripts/migrar.py --alvo producao`; com `--dry-run` ela diz se falta). (2) Só depois, a publicação completa em PROD, dos 9 workflows: a chave só é lida pelo `bv-mensagens`, mas o reconhecimento do pedido de parar mora no `entregar-rajada` (nó `Preparar` e `workflows/shared/mensagens.js`), e publicar só o `bv-mensagens` deixaria lá o reconhecimento antigo. Invertida a ordem, a rodada que acha um candidato falha no `Reivindicar convite` (a constraint de `tipo` recusa `convite_volta`), de 5 em 5 minutos dentro do horário, sem registro e sem alerta: a execução não é salva e o `bv-alerta` só olha as falhas do agente e o lembrete de 24 horas. Lembretes e retomadas não são afetados (execuções separadas), e sem candidato ou fora do horário nada falha. Ensaiado no banco do TESTE, com a constraint antiga numa transação desfeita.
- **Volume esperado.** Os candidatos saem dos agendamentos que a reconciliação gravou, e ela começou em meados de novembro: os primeiros convites só aparecem 30 dias depois do primeiro dia da base (por volta de 15/12; com a janela de 25 dias seria 10/12), não no dia em que a chave liga. Daí em diante entra por dia quem completou 30 dias e não tem horário marcado, até 30 envios por dia e uma avaliação a cada 5 minutos (96 por dia, terça a sábado). O número real de cada dia sai da leitura de prévia, que o owner roda em PROD (só contagens).
- **Como acompanhar.** Cada avaliação deixa uma linha `convite_volta` em `mensagens_agendadas`: `enviada` (saiu), `cancelada` com o motivo (`tem_horario`, `voltou`, `visita_antiga`, `sem_visita`, `sem_cadastro`, `varios_cadastros`; `graces_falhou` tenta de novo) ou `falhou`, com `envio` (o canal recusou) ou `incerto` (a rodada caiu no meio e não se sabe se a mensagem saiu); as duas entram em `falhas_agente` como `mensagem|convite_falhou`. Depois do envio, `motivo = 'parou'` marca quem pediu para não receber mais. Três falhas em uma hora param as rodadas até a hora passar. O primeiro envio real é também a primeira vez que esse trecho roda de ponta a ponta: vale olhar o primeiro dia com candidatos. Sinal a vigiar: visita com mais de uma linha de convite. Várias `graces_falhou` na mesma visita são novas tentativas de leitura; mais de uma linha que não seja `graces_falhou` seria reenvio e tem de ser zero.
- **Como desligar.** Para desligar basta o `bv-mensagens`: `convite.ativo: false` em `config/ambientes/producao.json` e deploy só dele (`scripts/deploy-n8n.sh producao --confirmar-id <id> --so bv-mensagens`, com a trava de produção). A rodada continua a cada 5 minutos sem reivindicar e fecha a linha que tiver ficado no meio do caminho (15 minutos). Quem já recebeu continua atendido: a resposta ao convite e o pedido de parar não dependem da chave.
- **Não verificado antes de ligar.** O envio real de um convite (o nó `Enviar retomada` com o item do convite) nunca rodou no n8n: no TESTE a base não tem candidato (em 30/11, nenhuma linha `convite_volta` e nenhum lembrete na base do TESTE) e a prova de 27/11 trocou o envio por um nó sem efeito. O corpo foi conferido com o código renderizado para produção (conexão e setor de PROD, número só em dígitos, o texto aprovado) e a gravação da linha, com o SQL do nó, no banco do TESTE. Convite em feriado: não há calendário de feriados; a rodada sai em qualquer terça a sábado.
- **Limites conhecidos ao ligar (revisão de 30/11, não corrigidos).**
  - Quem voltou sem agendar (encaixe na hora) não está na nossa base, que só vê agendamentos: se o histórico da Graces ainda não mostrar a visita nova quando a rodada o ler, ele recebe o convite. Não medido em quanto tempo o atendimento do dia entra no histórico.
  - Conversa em outro contato do mesmo cliente (`@lid`, celular sem o 9) não segura o convite: o filtro "não conversou nos últimos 3 dias" é por contato.
  - O pedido de parar escrito ou falado só é registrado até 3 dias depois do envio (`convite.resposta_max_dias`). Depois disso a resposta é tratada como conversa comum, nada é marcado e o cliente volta a ser candidato na visita seguinte. Desde o convite em lista (30/11), o toque em "Não receber mais" vale em convite de qualquer idade.
  - Envio incerto que de fato chegou (a rodada caiu depois do envio): a linha fica `falhou` / `incerto`, e o agente só lê e só marca convite `enviada`. Esse cliente responde sem a linha de contexto do convite, e o pedido de parar dele não tem onde ser gravado.

### Só quem completou 30 dias, sem envio retroativo (30/11)

Decisão do owner em 30/11: "deve enviar apenas os que completaram 30 dias, a partir de hoje. se for desligado, não envia retroativo". A janela era de 25 a 28 dias.

- **Janela de 30 a 32 dias** (`convite.dias_min: 30`, `convite.dias_max: 32`, nos dois ambientes). O mínimo é a decisão. O máximo não é 30 porque o convite só roda de terça a sábado: 30 dias depois de uma sexta é domingo, e depois de um sábado é segunda. Com janela exata, quem cortou na sexta ou no sábado nunca receberia. Simulado com o portão de dia da semana e a janela do próprio nó `Reivindicar convite`:

| Visita | 30 a 30 | 30 a 31 | 30 a 32 |
|---|---|---|---|
| Segunda | quarta | quarta, quinta | quarta, quinta, sexta |
| Terça | quinta | quinta, sexta | quinta, sexta, sábado |
| Quarta | sexta | sexta, sábado | sexta, sábado |
| Quinta | sábado | sábado | sábado |
| Sexta | nunca | nunca | terça (32 dias) |
| Sábado | nunca | terça (31 dias) | terça, quarta |
| Domingo | terça | terça, quarta | terça, quarta, quinta |

- **A folga de 2 dias existe só para cobrir domingo e segunda.** Até 02/12: ao ligar, ou ao religar depois de um período desligado, saía no máximo o acumulado desses 2 dias (visitas de 31 e 32 dias); nada mais antigo entrava, porque a base e a janela paravam em 32 dias. Desde 02/12 a janela vai a 60 dias e o acumulado sai, limitado pelo teto do dia ("Fila atrasada", abaixo).
- **O que depende dos dois números e acompanha sozinho.** A base de candidatos lê `dias_max + 1` dias para trás (parâmetro da consulta). A decisão com a verdade da Graces (`bvgConvite`) recebe os dois da configuração: com menos de `dias_min` dias da última visita real o motivo é `voltou`; acima de `dias_max` mais 2 dias, `visita_antiga`. Esses 2 dias de tolerância entre a nossa base e o histórico da Graces são fixos no código, não configuração: a última visita real pode ter até 34 dias (62 desde 02/12, com `dias_max: 60`). O verificador aceita de 7 a 120 dias e mínimo menor ou igual ao máximo.
- **Texto.** "Quase um mês" ficou errado com 30 dias: `textos.convite` passou a dizer "Já faz um mês do seu último corte" (proposto; aguarda a confirmação do owner), e a linha de contexto do agente também.
- **Limites.** Quem cortou na quinta só tem o sábado, e quem cortou na sexta só tem a terça: se nesse dia as rodadas pararem (disjuntor, Graces fora) ou o teto de 30 envios estourar, essa visita fica sem convite. A terça concentra as visitas de sexta, sábado e domingo; a ordem é a visita mais antiga primeiro, então a sexta, que só tem esse dia, sai na frente. Os primeiros convites passam de 10/12 para 15/12.
- **Mais fiel ao "sem retroativo", não feito:** em vez da folga fixa, a consulta aceitaria só a visita que completou 30 dias hoje ou cujo trigésimo dia caiu num dia em que o convite não roda, sem nenhum dia de rodada no meio. Ao religar depois de dias desligado não sairia nem o acumulado de 2 dias. É mudança de regra na consulta do `Reivindicar convite`; ficou como proposta.

### Convite em lista (30/11)

Pedido do owner em 30/11, depois de mandar ligar: o convite sai como botão de lista, como o lembrete de 24 horas, e não como texto solto. Duas opções: "Agendar horário" e "Não receber mais". O texto, os dois títulos e a resposta fixa ficam em configuração (`textos.convite`, `convite.titulo_agendar`, `convite.titulo_parar`, `textos.convite_parou`) e são propostos; trocam sem código quando o owner confirmar.

**Desenho: nenhum nó, ligação, workflow, coluna ou migração nova.** Só código em nós que já existiam.

| Parte | O que foi reusado |
|---|---|
| Montagem da lista | `bvMListaDe`, o montador de todas as listas (lembrete de 24 horas, "Remarcar / Cancelar mesmo", listas do agente): mesmo endpoint e mesmo corpo. O `bvMConvite` só passa o texto e as duas opções |
| Envio | A cauda da retomada (`Envia retomada?` → `Enviar retomada` → `Resultado retomada` → `Gravar retomada`): o nó de envio posta o caminho e o corpo que recebe, então a lista sai por ele sem mudança. Conferido com os nós renderizados para produção: fora o texto e as opções, o corpo é o que o lembrete envia |
| Histórico | O `Gravar retomada` grava a saída do convite em `mensagens` com tipo `lista`, como a do lembrete (uma condição a mais na mesma instrução) |
| Toque | Volta como texto igual ao título, como nas listas do agente e na "Remarcar / Cancelar mesmo": entra pela recepção de sempre e vira um turno do `entregar-rajada`. Não passa pelo `bv-confirmacao` |
| Marca da parada | O `Sessao`, que já gravava `motivo = 'parou'` nas linhas enviadas do contato |
| Resposta sem modelo | A saída que já existia para o turno só de mídia (`So midia?` → `Compor midia`), que manda um texto fixo antes do `Agente` |

**Por que o toque não usa o caminho da confirmação de presença** (`bvc:<id>:s|n`, `bv-recepcao` → `bv-confirmacao`): aquele caminho existe para escrever na Graces a partir de um id que vem do evento. Aqui não há o que escrever na Graces, e a marca é por contato: o `Sessao` só toca as linhas de quem escreveu. Sem id lido na volta não há id malformado nem id de outro contato a tratar, e o toque não tem como confirmar ou recusar presença. Os ids das opções (`agendar`, `parar`) não têm o formato `bvc:`; o evento do toque com id é descartado na recepção, como o das listas do agente. O verificador exige que os títulos do convite sejam diferentes dos do lembrete ("Confirmo", "Não vou poder"), que é o que impediria o texto do toque de ser lido como resposta ao lembrete.

**Desfecho de cada caso:**

| Caso | Desfecho |
|---|---|
| Toque em "Não receber mais" | Marca `parou` em código e responde o texto fixo, sem modelo. Vale em convite de qualquer idade e no meio de uma conversa |
| Toque repetido em "Não receber mais" (já marcado) | Só o texto fixo de novo; nada a gravar |
| "Não receber mais" escrito à mão, igual ao título | O mesmo do toque (o toque chega como texto) |
| Variação digitada do título ("não receber mais lembretes", "não receber") ou em áudio | Pedido por palavras (`BVM_PARAR`): marca só na resposta ao convite recente, e quem confirma é o agente, com a linha de contexto do pedido registrado |
| Toque em "Não receber mais" seguido de outra mensagem no mesmo turno | Vale a última mensagem: não marca e o turno vai ao agente |
| Toque em "Agendar horário", convite de até 3 dias, sem conversa em andamento | Turno do agente com a linha de contexto do convite, o mesmo caminho do "quero". A linha cita o título do botão (lido de `convite.titulo_agendar`) como aceite |
| Toque em "Agendar horário" em convite antigo, no meio de uma conversa ou de quem já agendou | Mensagem comum ao agente: pedido de agendamento, com as regras de sempre (quem já tem horário recebe o aviso de duplicidade) |
| Toque em "Agendar horário" com um resumo aguardando o sim | Não confirma o resumo: a palavra "agendar" passaria na barreira do sim das ferramentas, então, para quem recebeu convite, a linha igual ao título não é entregue à barreira (`texto_cliente`). O "sim" digitado no mesmo turno continua confirmando; o modelo segue vendo a mensagem do toque |
| Toque em "Agendar horário" de quem já pediu para parar | Agenda normalmente; continua sem receber o convite |
| Título escrito por quem nunca recebeu convite | Mensagem comum ao agente |
| Contato na fila humana | A parada é marcada; o agente não responde (a conversa é da equipe) |
| Resposta digitada | Como antes: aceite vai ao agente; pedido de parar por palavras só na resposta ao convite recente |
| Linha de convite enviada em texto (formato de 27/11; em produção não saiu nenhuma) | Tratada igual: a decisão não depende de a linha ter saído em lista |

- **O `Ler contexto`** passou a trazer o último convite enviado do contato, de qualquer idade, com duas marcas (`recente`, `parou`), na mesma sonda de antes (índice por contato e tipo). O `Preparar` deriva daí o convite recente, que dá a linha de contexto e aceita o pedido digitado.
- **Disjuntor, teto do dia, envio incerto e ordenação** não mudam: o envio usa a mesma linha, a mesma cauda e os mesmos desfechos.
- **Verificador** (`scripts/verificar-repo.py`): os dois títulos com o limite do WhatsApp para opção de lista (`lista.max_titulo`, como os do lembrete), diferentes entre si e dos títulos do lembrete; o botão citado entre asteriscos no texto tem de ser `textos.lista_botao`; e `textos.convite_parou` presente e sem "?".
- **Testes:** `tests/mensagens.test.js` (a lista montada, o corpo igual ao do lembrete fora o texto e as opções, ids e títulos que a recepção da confirmação não reconhece), `tests/test_workflows_mensagens.py` (`Decidir convite` e `Planejar sincronizacao` renderizados para produção e comparados; a gravação como lista), `tests/test_workflows_agente.py` (`Preparar` e `Compor midia` renderizados e executados em cada caso da tabela) e `tests/test_verificacoes_repo.py`. 31 mutações, todas derrubadas. No banco do TESTE, em transação desfeita: a gravação como lista, o `Ler contexto` com convite recente, antigo, já parado e nunca enviado, e o `Sessao` marcando só as linhas do contato.
- **Limites.** O envio real da lista do convite e o toque de verdade não rodaram no n8n: o que há é o código renderizado, o corpo conferido contra o do lembrete e o banco. Como o modelo responde ao texto "Agendar horário" não foi medido; a linha de contexto passou a citar o título do botão como aceite, ao lado de "quero", "sim" e "pode ver". O alerta de lista parada do `bv-alerta` continua olhando só o lembrete de 24 horas; para o convite, a linha presa fecha como `incerto` e entra no disjuntor. Quem toca em "Não receber mais" e escreve mais alguma coisa no mesmo turno não é marcado. A resposta fixa sai pelo ramo do turno só de mídia: o nome do nó (`Compor midia`) não diz mais tudo o que ele faz.
- **Limites registrados na terceira passada da revisão (não corrigidos).**
  - O toque só vale como última mensagem do turno: "quero agendar sábado" seguido do toque em "Não receber mais" marca a parada e responde só o texto fixo; o pedido de agendar daquele turno fica sem resposta.
  - Convite fechado como `incerto` mas entregue, e toque que chega por outro contato do mesmo cliente (`@lid`, celular sem o 9): o texto do toque vai ao agente sem contexto e nada é marcado.
  - Na fila humana o toque marca a parada, mas o cliente não recebe a confirmação (o agente não responde em conversa da equipe).
  - Com a janela de 30 a 32 dias, a visita de quinta e a de sexta têm um dia só de chance, e a de quinta é a primeira a ficar de fora no sábado quando o teto do dia estoura (a ordem é a visita mais antiga primeiro, e no sábado a de quinta é a mais nova). Atenuantes possíveis, não aplicados: ordenar por quem está no último dia de chance, ou folga de 3 dias.

### Revisão independente antes de ligar (30/11)

Um especialista revisou a chave e o ramo em leitura, com ensaios no banco do TESTE em transação desfeita. A chave é segura (o render de produção só muda um trecho do `Reivindicar convite`); os pontos abaixo foram corrigidos na mesma entrega, antes do primeiro dia com candidatos.

- **Queda entre o envio e a gravação reenviava o convite.** A linha pendente há 15 minutos virava `graces_falhou`, o motivo que libera nova tentativa, sem saber se a mensagem tinha saído. Medido com falha sistemática depois do envio: os mesmos 3 clientes reivindicados 3 vezes cada em 150 minutos, e nenhum contado no teto do dia. Agora a linha presa fecha como `falhou` com `incerto`, que não libera nova tentativa, e a falha é registrada (`mensagem|convite_falhou`, código `RESERVA_VENCIDA`), o que o disjuntor de 3 por hora já conta. É o que o `Reservar` faz com a reserva vencida dos lembretes. No mesmo ensaio, depois da correção: 6 clientes, cada um reivindicado uma vez, de 3 em 3 com a pausa do disjuntor. Custo aceito: quem caiu antes do envio perde o convite daquela visita. O envio incerto não entra no teto do dia (não tem `enviada_em`); quem limita esse caso é o disjuntor.
- **Um candidato com a leitura da Graces sempre falhando segurava a fila.** A reivindicação pega o mais antigo, e `graces_falhou` libera nova tentativa: em 4 horas de ensaio, 12 avaliações do mesmo cliente e os outros 5 nunca avaliados. Agora quem já teve a leitura falhando nesta visita vai para o fim da fila (a ordem passa a ser menos falhas de leitura primeiro, depois a visita mais antiga). No mesmo ensaio: os outros 5 avaliados nas rodadas 2 a 6. Nenhuma coluna nova; a contagem usa o índice por contato, tipo e início. O cliente que falha sempre continua sendo tentado quando não há outro na frente, até 3 vezes por hora (o disjuntor), enquanto estiver na janela; com o disjuntor cheio por causa dele, um candidato novo espera até uma hora.
- **O pedido de parar não reconhecia a frase que o próprio texto sugere.** O convite termina com "Se preferir não receber este lembrete, é só me avisar", e "prefiro não receber" não era reconhecido. Na bateria da revisão (54 pedidos naturais e 18 respostas que não pedem para parar): 26 reconhecidos e 1 falso positivo ("quero cancelar a mensagem que mandei"); depois, 52 reconhecidos e nenhum falso positivo. Numa segunda bateria, de 89 respostas de quem quer agendar, pergunta ou fala de outra coisa ("pode parar de procurar, achei um horário", "para sábado", "pare na frente", "não precisa, obrigado", "quero cancelar meu horário"): 3 marcavam antes (as três com "cancela a mensagem"), nenhuma depois.
  - Entraram (`BVM_PARAR`, em `workflows/shared/mensagens.js`): "prefiro não receber", "prefiro que não mande", "não tenho interesse em receber", o "não" abreviado ("n quero receber"), "não me perturbe", "para de encher", "tira meu número", "não precisa me lembrar" (só no fim da fala ou seguido de cortesia), "dispenso o lembrete", "desativar lembrete" e "msg". E a fala inteira (`BVM_PARAR_SO`): "parar", "pare", "pode parar", "sair", "stop", "sem lembrete". No meio de uma frase essas palavras não marcam.
  - "Cancela" e "desativa" só valem com lembrete, aviso ou "mensagens" no plural: "cancela a mensagem" é a do próprio cliente.
  - Ficaram de fora, por ambíguos (a marca é permanente; na dúvida não marca): "não precisa avisar", "bloquear", "para" sozinho, "para com isso", "chega". Quem escreve assim continua recebendo até dizer com mais palavras; o agente responde sem prometer que parou.
  - Já era assim e não mudou: "não me mande mensagem hoje" marca, embora possa ser só "hoje não".
- **Fala de quem está agendando marcava a parada** (segunda passada da revisão). O pedido era reconhecido em qualquer turno enquanto o convite tinha até 3 dias, ou seja, também na conversa de quem aceitou o convite: "não precisa mandar mais horários, pode ser o das 10", "para de mandar a mesma lista" e "não quero mensagem de voz, escreve" marcavam a parada, que é permanente, e a linha de contexto mandava o modelo confirmar a parada no meio do agendamento. De 77 falas que não pedem para parar, 19 marcavam antes desta entrega e 30 depois da primeira correção.
  - **A regra agora é estrutural:** o pedido só é reconhecido sem conversa em andamento (`hist.length === 0` no `Preparar`), que é o primeiro turno da sessão, a resposta ao convite. É o mesmo sinal que decide quando a linha de contexto do convite entra; nenhum nó, coluna ou consulta nova. Com conversa em andamento nenhuma das 77 marca (conferido com o nó `Preparar` renderizado e executado).
  - **Como primeira mensagem**, pela função sozinha: 14 das 77 ainda marcam, quase todas falas que só existem depois de uma resposta do agente ("não quero receber troco", "para de encher linguiça, tem horário ou não?"). Entraram três recusas pelo que vem depois do pedido: o objeto da conversa ("mandar mais" ou "para de mandar" seguido de horário, lista, opção, áudio, endereço, localização), o número que é assunto de cadastro ("antigo", "duplicado", "do cadastro", "da lista de espera") e o pedido que vale só para hoje ou amanhã ("não me mande mensagem hoje" deixou de marcar).
  - **Pedidos:** os 54 da primeira bateria seguem em 52; dos 18 a mais da segunda passada, 11 (eram 4). Entraram "chega de mensagem", "não me chame mais", "não me procure mais", "não quero ser lembrado", "prefiro não ser avisado", "não autorizo o envio de mensagens", "sem mensagens" como fala inteira, e o cumprimento antes da fala inteira ("oi, pode parar"). Continuam de fora, por ambíguos: "não precisa avisar", "bloquear", "não quero", "não quero mais", "não precisa", "não precisa mandar", "pode tirar meu nome", "me esquece" e "para" sozinho.
  - **Custo aceito:** quem escreve outra coisa primeiro ("oi", "que lembrete?") e só no turno seguinte pede para parar não é reconhecido. Nesse turno a linha do convite também não entra, então o modelo responde sem saber do convite e sem a instrução de não prometer que parou. O cliente continua candidato e pode pedir de novo, em resposta direta, no convite seguinte.

### Fila atrasada: envio escalonado até ficar em dia (02/12)

**O pedido.** O convite estava ligado em produção desde 30/11 e ainda não tinha enviado nada: a nossa base de visitas começa em 16/11, então o primeiro cliente só completaria 30 dias em 16/12. Em 02/12 o owner exportou as comandas de 16/10 a 01/12 e pediu o convite também para quem já passou dos 30 dias, com uma condição: "os disparos não podem ser feitos de uma vez só". O envio é escalonado até a fila ficar em dia e, daí em diante, sai só o convite de quem completa 30 dias.

**Os números medidos na planilha.** São 151 clientes atrasados, sem contar os do barbeiro que só a equipe agenda. Tirando os 19 que a equipe já chamou à mão ("Quem a equipe já chamou à mão", abaixo), a fila atrasada inicial é de 132. A visita mais antiga da fila tem 48 dias em 03/12. De cada 100 visitas, 52 têm volta em até 30 dias: 248 das 476 visitas de 16/10 a 01/11 da planilha tiveram nova visita em até 30 dias.

**O plano dos envios.** A simulação (`scripts/gerar-carga-visitas.py --plano`, com as regras do nó: terça a sábado, 96 avaliações por dia, rampa 10 e 20, teto 30, mais antiga primeiro) dá a previsão, guardada em `relatorios/convite/plano-envios.md`. O que decide a data é a parte dos candidatos que a Graces recusa na hora (quem voltou sem agendar ou já tem horário marcado), que ainda não tem base medida: o primeiro dia de envio vai medi-la.

| Cenário (sem os clientes do barbeiro da equipe) | Fila no primeiro dia | Fica em dia |
|---|---|---|
| Início em 03/12, a Graces recusa 30% | 132 | 11/12 |
| Início em 04/12, a Graces recusa 30% | 144 | 12/12 |
| Início em 05/12, a Graces recusa 30% | 156 | 17/12 |
| Início em 04/12, entradas descontadas pelo retorno medido (52%) | 142 | 18/12 |
| Qualquer início, ninguém recusado nem volta sozinho (pior caso) | 132 a 156 | não fica em dia em dezembro |

No pior caso a entrada diária da planilha (cerca de 25 por dia de envio) quase empata com o teto de 30, e a fila não zera dentro do alcance da planilha. Em nenhum cenário alguém passa de 60 dias sem convite; o maior atraso no fim de um dia é de 47 dias. O sinal a acompanhar é a fila que falta no `acompanhar-convite.sql`: se ela não cair de um dia para o outro na primeira semana, o remédio é subir `convite.max_por_dia` (decisão do owner). Com os clientes do barbeiro da equipe na carga, a fila inicial em 04/12 sobe para 186 e, com 30% de recusa, fica em dia em 24/12.

**O que mudou.** Nenhum nó novo, nenhuma ligação nova, nenhum ciclo, nenhuma migração. Mudaram a consulta do nó `Reivindicar convite` (`bv-mensagens`), a configuração dos dois ambientes e o verificador. O gerador da carga entrou como script novo (`scripts/gerar-carga-visitas.py`), e o `.gitignore` passou a recusar planilhas (`*.xlsx`).

1. **Janela larga.** `convite.dias_max` passou de 32 para 60. A fila inteira cabe na janela, com folga de 12 dias: a visita de 16/10 fica dentro dela até 15/12. A decisão com a verdade da Graces (`bvgConvite`) recebe o mesmo número da configuração e não mudou.
2. **Rampa do teto diário.** A chave nova `convite.rampa` (`[10, 20]`) dá o teto do primeiro e do segundo dia com envio. Acabada a lista, vale `convite.max_por_dia` (30), que ficou como estava.
3. **Dias sem envio.** A chave nova `convite.dias_sem_envio` (`["2026-12-25", "2027-01-01"]`) lista as datas em que o convite não sai. Nesses dias a rodada não reivindica ninguém.
4. **O teto do dia conta também o envio que falhou.** Convite fechado como `falhou` (o canal recusou, ou a rodada caiu no meio e não se sabe se a mensagem saiu) pode ter chegado ao cliente. A contagem de hoje soma às enviadas as linhas `falhou` criadas hoje, no dia de São Paulo. Sem isso, com o disjuntor deixando passar 3 falhas por hora, o primeiro dia poderia passar do teto de 10. A contagem dos dias anteriores com envio, que escolhe o degrau da rampa, continua só com o que foi enviado.

**Como a rampa funciona.** O teto do dia depende de quantos dias anteriores já tiveram algum convite enviado: nenhum dia, vale o primeiro número da rampa (10); um dia, o segundo (20); dois dias ou mais, `max_por_dia` (30). A contagem é relativa e não por data: se a ativação atrasar, a rampa começa no dia em que o primeiro convite sair. O primeiro dia é pequeno de propósito, porque é a primeira vez na história que um convite sai de verdade. A lista vazia desliga a rampa.

**A ordem da fila.** A ordem não mudou: sai primeiro a visita mais antiga (depois de quem nunca teve a leitura da Graces falhando nesta visita). A fila atrasada sai, portanto, da mais antiga para a mais nova, um convite por rodada de 5 minutos, de terça a sábado, das 10:00 às 18:00. Quem já voltou ou já tem horário marcado é descartado na hora pela leitura da Graces, sem gastar o teto do dia, que conta o convite enviado e o envio que falhou, não o descarte.

**O que significa "em dia".** A fila está em dia quando não sobra candidato com mais de 30 dias de visita esperando. Daí em diante cada rodada só encontra quem acabou de completar 30 dias (e, na terça, quem completou no domingo e na segunda). Nenhuma chave precisa mudar para isso: a mesma consulta serve à fila atrasada e ao dia a dia.

**A carga da planilha.** As visitas da planilha inteira, de 16/10 a 01/12, entram na base por um SQL que o owner roda em produção. O período é o da planilha toda, e não só até 15/11, porque a nossa base só enxerga agendamento: quem veio sem agendar entre 16/11 e 01/12 só entra como candidato pela planilha. As linhas entram em `mensagens_agendadas` como `lembrete_hora`, `cancelada`, motivo `carga_relatorio`, sem barbeiro, uma por celular, com a última visita. A consulta do convite já lê essas linhas como visita.

- **O gerador é versionado, as saídas não.** `scripts/gerar-carga-visitas.py` lê a planilha e não carrega nenhum dado de cliente. O que ele gera fica em `relatorios/convite/`, pasta local fora do git, porque os arquivos da carga têm celular e primeiro nome: o ensaio (`carga-visitas-ensaio.sql`, que faz tudo e desfaz), a carga (`carga-visitas.sql`), o desfazer (`desfazer-carga-visitas.sql`), o acompanhamento (`acompanhar-convite.sql`) e o `recolocar-na-fila.sql`.
- **Opções.** `--excluir` recebe um arquivo com um celular por linha, de quem fica de fora (quem a equipe já chamou à mão). `--incluir-equipe` inclui os clientes cuja última visita foi com o barbeiro que só a equipe agenda, que por padrão ficam de fora. `--desde` limita a carga às visitas de um dia em diante. `--plano` não gera SQL: simula os envios dia a dia pela regra do nó e grava só contagens e datas.
- **A carga pode ser repetida.** O SQL apaga a carga anterior antes de inserir. Com uma planilha mais nova, a carga regrava tudo, e quem já recebeu o convite daquela visita não recebe de novo, porque as linhas de convite ficam.
- **Celular com contato gêmeo fica de fora.** A carga não grava a visita quando o banco já tem um contato com o mesmo número sem o nono dígito, ou com o mesmo número gravado com máscara. O convite sairia por um contato duplicado, e o "Não receber mais" se perderia. O ensaio mostra quantos são (`fora_por_gemeo_sem_o_nono_digito` e `fora_por_contato_gravado_com_mascara`); se o segundo número for grande em produção, os contatos são gravados com máscara por norma e a carga não deve ser gravada antes de rever essa regra.
- **O que já foi ensaiado.** O SQL da carga foi ensaiado no banco do TESTE numa transação desfeita (628 visitas, sem os clientes do barbeiro da equipe e sem os 26 que a equipe já chamou à mão; 0 linhas fora do esperado, nada gravado). A gravação em produção e o SQL de desfazer nunca rodaram.

**Quem a equipe já chamou à mão.** Lido nos chamados de produção em 02/12: a equipe mandou pelo aparelho um texto de reativação a 68 contatos, em 23/11, 26/11 e 01/12. Desses, 26 estão na planilha e 19 estão na fila atrasada. A carga os deixa de fora (`--excluir`), para ninguém receber duas vezes. Por isso a fila atrasada inicial cai de 151 para 132.

**A ordem é DEPLOY primeiro, CARGA depois.** Invertida, a carga cairia sob a consulta antiga: sairiam até 30 convites já no primeiro dia, sem rampa, para quem está na janela de 30 a 32 dias. Com o deploy antes, a consulta nova não acha ninguém até a carga entrar (a base própria só tem visitas a partir de 16/11). Três cuidados em volta da carga:

1. **Antes da carga, o ensaio em produção.** O owner roda o `carga-visitas-ensaio.sql` em produção, que desfaz tudo, e confere três coisas: não existe nenhum `convite_volta` com envio anterior (se existir, a rampa começa em 20 ou em 30), a contagem de contatos gêmeos, e zero linhas fora do esperado.
2. **A carga é gravada fora das 10:00 às 18:00.** Gravada no fim da tarde, o primeiro dia gastaria o degrau de 10 com um ou dois envios.
3. **No primeiro dia, conferir depois da primeira hora.** Passadas 12 avaliações, o acompanhamento tem de mostrar convite enviado e os motivos de descarte. A rampa limita o envio, não o descarte: se a decisão errasse de forma sistemática, as 96 avaliações do dia fechariam os 96 clientes mais antigos sem enviar nada. O remédio é o `recolocar-na-fila.sql`, que apaga as linhas de convite descartadas pelo motivo errado; esses clientes voltam à fila.

**Acompanhamento.** O arquivo é `relatorios/convite/acompanhar-convite.sql`, regerado pelo gerador. Ele mostra o teto do dia pela rampa, os dias com envio, a fila que falta e os descartes do dia por motivo.

**Como voltar atrás.** Há três caminhos, do mais leve ao mais completo.

- **Parar por dado, sem deploy.** O `desfazer-carga-visitas.sql` apaga as linhas da carga e esvazia a fila atrasada: sem a carga, a consulta não acha ninguém até 16/12. Recarregar depois não repete convite, porque as linhas de convite ficam. Esse SQL nunca rodou em produção.
- **Parar o envio.** `convite.ativo: false` em `config/ambientes/producao.json` e deploy só do `bv-mensagens`, como em "Como desligar", acima. Os convites já enviados ficam como histórico.
- **Voltar só à regra anterior, sem desligar.** `convite.dias_max: 32`, `convite.rampa: []` e `convite.dias_sem_envio: []`. O teto do dia continua contando o envio que falhou.

**Testes.**

- Unidade: `tests/test_workflows_mensagens.py` (o portão da consulta inteiro, literal, os parâmetros de `$1` a `$13` e a lista inteira dos parâmetros avaliada e comparada com a configuração dos dois ambientes), `tests/test_verificacoes_repo.py` (`rampa` e `dias_sem_envio`, e os valores que dão o ritmo do envio nos dois ambientes reais), `tests/graces.test.js` (a decisão com a janela de 60 dias) e `tests/test_carga_visitas.py` (o gerador da carga). Doze mutações na consulta, nos parâmetros e na configuração de produção, todas derrubadas.
- Banco do TESTE, numa transação desfeita, com a consulta do nó renderizada para integração e contatos fictícios: 47 cenários, todos como esperado. Rampa (teto 10 sem dia anterior com envio, 20 com um, 30 com dois ou mais, 30 com a lista vazia; a virada do dia segue o horário de São Paulo); teto com falha (9 enviados e 1 `falhou` de hoje não reivindica com teto 10; com o `falhou` de ontem ou com uma `cancelada` de hoje, reivindica); dia da lista não reivindica e lista vazia reivindica; visita de 30, 48 e 60 dias entra, de 29 e de 61 não; a mais antiga sai primeiro; e os filtros de antes continuam (horário futuro, pediu para parar, conversou há pouco, atendimento humano, um por visita, disjuntor, linha presa, um por rodada; o cliente do barbeiro que só a equipe agenda continua candidato).
- n8n do TESTE (02/12), com a branch publicada: uma cópia temporária só do nó `Reivindicar convite` publicado (mesma consulta e credencial, a cada minuto, com dia da semana e horário liberados só na cópia, sem nenhum nó de envio) reivindicou um contato fictício semeado no formato da carga (visita de 40 dias) e, na rodada seguinte, não reivindicou de novo. A cópia e os dados da prova foram apagados, e o n8n respondeu saudável.
- Desempenho, medido com cerca de dez vezes o volume de produção (28 mil linhas em `mensagens_agendadas`, 5 mil contatos, 50 mil mensagens): cerca de 60 ms por rodada com candidato, contra cerca de 30 ms da consulta anterior na janela de 30 a 32 dias. A diferença vem da contagem dos dias com envio (cerca de 10 ms) e da janela maior. Em dia sem envio a rodada termina em cerca de 5 ms. As leituras da tabela inteira são as que já existiam, mais uma (a contagem dos dias com envio). A rodada é a cada 5 minutos.

**Limites.**

- **O texto diz "Já faz um mês"** também para quem está há 48 dias sem cortar (e para quem estiver há até 60).
- **O dia da rampa conta qualquer dia com envio.** Se no primeiro dia sair um convite só (ativação no fim da tarde, por exemplo), esse dia gasta o degrau de 10 e o dia seguinte já vale 20. A rampa também não recomeça depois de uma pausa: passados dois dias com envio, vale sempre o teto de 30.
- **Clientes do barbeiro que só a equipe agenda.** Em 03/12 o owner decidiu que eles também recebem o convite e que, ao decidir agendar, vão para o atendimento humano ("Clientes do barbeiro que só a equipe agenda no convite", abaixo). Na carga da planilha eles entram com a opção `--incluir-equipe` do gerador, que por padrão ainda os deixa de fora: a carga com eles só deve rodar depois de esta entrega estar em produção, porque até lá a transferência depende do modelo. Incluir os 39 atrasados e os demais aumenta a entrada diária.
- **Quem vier sem agendar depois de 01/12 não é visto.** A base só enxerga agendamento, e a planilha para em 01/12. Esse cliente só vira candidato com uma nova exportação e uma nova carga.
- **Envio manual que não foi visto.** A leitura dos chamados não alcança o texto de reativação enviado antes de 14/11, por áudio ou por outro número. Quem recebeu assim pode receber também o convite.
- **Não existe registro de quem pediu para não receber mensagens antes de o convite existir** (por exemplo, em resposta ao texto manual da equipe). Se a equipe tiver essa lista, ela entra na carga como parada.
- **A janela de 60 dias desfaz o "sem envio retroativo" de 30/11.** Se o convite ficar desligado por alguns dias e for religado, o acumulado sai, limitado pelo teto do dia. Para voltar à regra de 30/11 depois que a fila estiver em dia, basta `convite.dias_max: 32`. É decisão do owner.
- **A janela de 60 dias também muda quem não é da fila atrasada.** A defesa contra falta (o agendamento da base que foi falta) passou de 34 para 62 dias em `bvgConvite`. Quem estava barrado dos 30 aos 32 dias (conversa recente, atendimento humano, horário futuro depois cancelado) passa a receber até o dia 60. O candidato com a leitura da Graces sempre falhando é tentado por cerca de 30 dias, em vez de 2.
- **A partir de 16/12 os clientes do barbeiro que só a equipe agenda entram pela agenda** (decisão de 27/11, confirmada em 03/12). São cerca de um quarto a mais de entrada diária, e a simulação não os conta.
- **Convite fechado como falha de envio não é reenviado,** para não duplicar. Com a conexão caída, isso custa cerca de 3 clientes por hora (o disjuntor) até alguém ver. O acompanhamento mostra, e o `recolocar-na-fila.sql` os devolve à fila.
- **O teto do dia conta também o envio que falhou.** Um dia com falhas envia menos que o teto.
- **Visita com mais de 60 dias não recebe.** Se o primeiro envio ficar para depois de 15/12, as visitas mais antigas da planilha começam a sair da janela, sem registro.
- **Feriados são só as datas da lista.** A lista não se renova sozinha: os feriados de 2027 em diante precisam ser acrescentados.
- **Não verificado:** o envio real de um convite continua sem nunca ter rodado de ponta a ponta, como registrado em "Ligado em produção". A gravação da carga, o desfazer e a gravação do `recolocar-na-fila.sql` nunca rodaram (só o ensaio, desfeito). A taxa de recusa da Graces não tem base medida.

### Clientes do barbeiro que só a equipe agenda no convite (03/12)

**Pedido do dono (03/12).** Os clientes do barbeiro que só a equipe agenda (`graces.barbeiros_humanos`) também recebem o convite de volta de 30 dias. Quando decidem agendar, são encaminhados ao atendimento humano.

**O que era.** A identificação já marca esse cliente (`pedido.ultimo = { humano }`, pela última visita ou pelo barbeiro mais frequente das últimas), mas nenhuma ferramenta olhava a marca. A transferência dependia de o modelo obedecer a uma linha de contexto, e havia duas linhas que se contradiziam: a do cliente mandava chamar `transferir_atendimento` num pedido de agendamento, e a do convite mandava "seguir o agendamento normalmente, como para qualquer cliente". Seguindo a segunda, o modelo podia mostrar horários de outro barbeiro e agendar.

**O que mudou.**

- **Barreira na busca** (`horarios_livres`, `workflows/shared/graces.js`). Para esse cliente, a busca de horário para agendamento novo encaminha para a equipe antes de qualquer consulta à agenda: com serviço e qualquer barbeiro, com outro barbeiro (informado ou já escolhido na conversa), com período ou hora, sem serviço, em sequência de serviços, na resposta a "barbeiros diferentes" e no turno que já tem uma lista de horários montada. Só segue a remarcação de um agendamento que existe: o `id_opcao_agendamento` tem de resolver (inclusive o `rec`, do agendamento recusado no lembrete), sem sequência e sem modo de encadeamento. Campo preenchido que não resolve não abre a busca (revisão de 03/12: a primeira versão olhava só se o campo vinha preenchido).
- **Barreira na fase 1 de `agendar`.** Todo `agendar` desse cliente encaminha: horário novo, sequência e troca de serviço, mesmo com a oferta feita antes de a marca existir. `reagendar` e `cancelar` seguem.
- **Barreira na fase 2.** A proposta de agendamento novo (`agendar` ou `agendar_conjunto`) nascida antes da marca, por exemplo no instante do deploy ou quando a identificação acontece no meio da sessão, não é escrita: falha como a do barbeiro que só a equipe agenda (`barbeiro_humano`), e a ferramenta manda transferir.
- **Cancelar com um agendamento aguardando o sim.** Para o cliente comum, esse pedido vira remarcação ou troca para o horário pendente ("Cancelar outro agendamento com um agendamento aguardando o sim", abaixo). Para esse cliente o horário pendente é horário novo: a conversa vai para a equipe e nada é cancelado. O cancelar sem agendamento pendente segue o fluxo de sempre.
- **Turno de retorno do atendimento humano.** Nada devolve a conversa à equipe nesse turno, como em toda transferência (`bvgSemRetransferir`). A orientação que a ferramenta devolve mandava oferecer "ver, marcar, remarcar ou cancelar", o contrário da regra desse cliente. Para ele a orientação agora diz que o agendamento novo é feito pela equipe, manda dizer em uma frase que por ali não dá para marcar um horário novo, oferecer só ver, remarcar ou cancelar um horário que ele já tem ou tirar dúvidas, não prometer resposta de ninguém e não dizer que o pedido ficou com a equipe. Essa orientação só sai quando o motivo da transferência é o agendamento dele; atraso, pedido de atendente e os demais motivos levam o texto de todo mundo, que para o cliente comum é o de antes.
- **Um critério só** (`bvgDaEquipe`), com o encaminhamento que já existia (`bvgEncaminhar`, motivo `barbeiro_humano`, texto `textos.encaminhar_equipe`). Nenhuma chamada nova à Graces, nenhuma chave de configuração, nenhum nó ou SQL do n8n.
- **Textos de contexto sem contradição.** A linha do convite (`bvMContextoConvite`) passa a dizer que o aceite é um pedido de agendamento, tratado pelas regras do contexto para aquele cliente (se elas mandam transferir, transfere sem perguntar antes). A linha do cliente (`bvContextoCliente`) diz que aceitar um convite da barbearia também é pedido de agendamento e que não se pergunta serviço, barbeiro nem dia antes de transferir; no fim dela, "o convite depois de uma dúvida" virou "a oferta depois de uma dúvida", para a palavra não ter dois sentidos na mesma frase.

**Garantido em código × depende do modelo.**

| Ponto | Quem garante |
|---|---|
| Nenhum horário é buscado nem ofertado para agendamento novo desse cliente, com qualquer combinação de campos da chamada | Código (`horarios_livres`) |
| Nenhum agendamento novo, sequência ou troca de serviço é proposto para ele | Código (fase 1 de `agendar`) |
| Nenhuma proposta de agendamento novo ou de troca de serviço que já existia é escrita na agenda | Código (fase 2) |
| O pedido de cancelar não vira remarcação para o horário de um agendamento pendente | Código (fase 1) |
| Transferir já no turno do toque em "Agendar horário", sem perguntar serviço, barbeiro ou dia | Modelo (linhas de contexto) |
| No turno de retorno, não oferecer marcar horário | Modelo, com a orientação da ferramenta; se ele chamar a ferramenta mesmo assim, o código recusa |

No pior caso o modelo pergunta o serviço ou mostra a lista de serviços ou de barbeiros, que não são barradas, e a transferência sai quando ele for buscar o horário.

**Efeitos fora do convite.** A barreira vale para qualquer conversa desse cliente, não só para a resposta ao convite: o pedido comum de horário e o pedido de outro barbeiro pelo nome passam a transferir sempre (antes dependiam do modelo). Buscar horário para um serviço a mais, ou trocar o serviço de um agendamento que ele já tem com outro barbeiro, também transfere. Seguem iguais: cancelar, tirar dúvidas, ver os próprios agendamentos, listar serviços e barbeiros e remarcar um agendamento que já existe com outro barbeiro. Remarcar o que é com o barbeiro que só a equipe agenda já encaminhava.

**Limites que ficam.**

- **A marca é larga, e agora é trava.** É cliente da equipe quem teve a última visita com o barbeiro que só a equipe agenda **ou** quem o tem empatado no topo das últimas visitas (critério de 26/11, "na dúvida, transfere"), e o barbeiro casa também pelo nome. Antes isso era só uma instrução ao modelo; agora esse cliente não agenda sozinho até o empate se desfazer.
- **Quem é cliente desse barbeiro só por uma visita antiga,** fora das últimas contadas, não é marcado, como já era.
- **Telefone com mais de um cadastro** não tem `ultimo`: o cliente escolhe o cadastro e segue como cliente comum. Ele também não recebe o convite (`varios_cadastros`).
- **Falha na leitura do histórico durante a identificação** deixa `ultimo` nulo: nessa conversa o cliente é tratado como comum.
- **Sessão identificada por `meus_agendamentos`.** Se a identificação do primeiro turno falhar e o cliente for identificado por `meus_agendamentos`, que não lê o histórico, o pedido fica sem `ultimo` e a barreira não vale naquela sessão.
- **Transferido e sem resposta da equipe.** Passado o turno de retorno, o cliente que pede horário de novo é transferido de novo: um ciclo por pedido, sem saída pelo agente.
- **Texto fixo do turno de retorno.** Quando a resposta do modelo nesse turno cai na barreira de saída (promete a equipe ou cita o barbeiro), o `Compor` a troca por `textos.retorno_sem_equipe`, que oferece ver um horário. O texto é de configuração e não mudou; a busca que vier depois é barrada.
- **Carga da planilha:** os clientes desse barbeiro só entram com `--incluir-equipe`, depois de esta entrega estar em produção.

**Testes.** `tests/graces.test.js`, bloco "jayme", com cada caso rodado também para o cliente comum, que tem de seguir o fluxo de sempre:

- 19 chamadas que encaminham, sem consulta à agenda e sem proposta: 14 de `horarios_livres` (serviço e qualquer barbeiro; sem serviço; sequência; resposta a "barbeiros diferentes"; lista do turno já montada; outro barbeiro informado; outro barbeiro já escolhido; período; hora; serviço a mais no dia do agendamento; e os quatro casos de `id_opcao_agendamento` preenchido: sem resolver com serviço, sem resolver sem serviço, com sequência e com modo), 3 de `agendar` (horário, sequência e troca de serviço) e 2 de `cancelar` com um agendamento aguardando o sim (mesmo serviço e outro serviço). Cada uma é repetida no turno de retorno, com a orientação desse cliente.
- 6 chamadas que seguem iguais: remarcar pelo agendamento (com e sem o serviço dele informado), `reagendar`, `cancelar`, `listar_servicos` e `meus_agendamentos`. No bloco da recusa do lembrete: a remarcação do agendamento recusado, só com a data e pelo `rec`.
- Fase 2: propostas `agendar`, `agendar_conjunto` e `trocar_servico` falham sem chamada; a de `reagendar` segue.
- Turno de retorno: o texto do cliente comum, o do cliente da equipe quando o motivo é o agendamento dele, e o de todo mundo quando o motivo é outro.

`tests/mensagens.test.js` e `tests/agente.test.js`: os dois textos de contexto, e a frase pedida no turno de retorno fora da barreira de saída (`bvPrometeEquipe`). `tests/test_suite_validacao.py`: o passo `cliente_equipe`, a marca `sem_lista` e o `executar` com os dois. Roteiros R46 (aceita o convite) e R47 (pedido comum de horário), com a transferência conferida no estado e a marca `sem_lista`.

Medição no TESTE (03/12, branch publicada na integração, em três versões seguidas da entrega): no R46 (aceite do convite) o turno do toque respondeu só com o texto de encaminhamento, sem lista e sem pergunta, em 21 de 21 execuções; no R47 (pedido comum de horário), em 12 de 12. Duas das 21 execuções do R46 saíram reprovadas pela avaliadora por um defeito do roteiro, não do agente: ela leu o "já faz um mês" do texto fixo do convite como invenção; o passo semeado passou a dar esse fato, e as 5 execuções seguintes foram aprovadas na primeira tentativa. Os roteiros partem do pedido semeado (em produção a identificação acontece no mesmo turno) e também passariam sem a barreira, se o modelo obedecesse ao contexto: a barreira em si é provada pelos testes unitários. O turno de retorno com a orientação nova não foi medido com o modelo. Rodada completa da suíte: 45 de 47, com R46 e R47 aprovados; R31 (frase do aviso de duplicidade para um horário que o cliente não tem) e R45 reprovaram e, repetidos três vezes cada um, passaram nas três (o R31 com uma execução isolada reprovada); os dois tinham passado na rodada completa da `develop` na véspera e não envolvem cliente da equipe.

### O que falta e limites

- **Bloqueio do número:** não há limite de envio documentado para a conexão por QR Code. Os limites acima são conservadores, sem base medida.
- **Quem fica de fora:** cliente sem celular válido na agenda, celular com mais de um cadastro, e quem agendou com menos de uma hora de antecedência (não gera linha na nossa base).
- **Sessões do pacote:** a Graces só lista o que é agendável; seção de agendamento cancelado pode ficar presa como agendada e o número sair menor que o real.
- **Vazão:** uma avaliação por rodada dá no máximo 96 por dia (terça a sábado), contando as que terminam canceladas. Acima disso, quem passar dos 60 dias (32 até 02/12) fica sem o convite daquela visita, sem registro.
- **Resposta por outro número** (`@lid` ou celular sem o 9): o contexto do convite e o pedido de parar são por contato e se perderiam.
- **Envio real a quem nunca falou com o agente:** não medido em que fila do Chat Master a resposta cai.

## Remarcar depois de recusar o lembrete (27/11)

### O que acontecia

PROD, 27/11, cliente com dez horários marcados (uma série de sábado). Ele respondeu "NÃO" ao lembrete, tocou em "Remarcar", pediu a segunda-feira e escolheu "20:00". O agente respondeu com a lista dos dez horários marcados; o cliente tocou no de 28/11 e ouviu "Você quer manter o corte adulto de sábado, 28/11 às 11:20, em vez de remarcar para segunda-feira às 20:00?". Só no "quero remarcar" a remarcação saiu. Reproduzido no TESTE: em uma rodada o modelo foi direto, em outra repetiu a falha.

### Causa

- **A recusa guardava só o id da agenda** (`pedido.confirmacao_recusada = {idAgenda, em}`), e esse id ia ao modelo na linha de contexto. Nenhuma ferramenta o aceita: `reagendar` e `horarios_livres` só conhecem o agendamento pela opção de `meus_agendamentos`. Para remarcar, o modelo era obrigado a chamar `meus_agendamentos`, que troca a oferta pela lista dos agendamentos e, com mais de um, não diz qual foi o recusado.
- **O resumo saía com a lista pendurada.** Com `meus_agendamentos` e `reagendar` no mesmo turno, a proposta nascia certa, mas o `bvCompor` só tirava da resposta as listas de horário: o "Posso confirmar?" seguia com os dez agendamentos em lista. O toque num item não é um sim (a barreira da fase 2 recusa), e o modelo reformulava a pergunta ao contrário.
- **Recusa por toque caía em sessão nova.** O toque em "Não vou poder" é tratado pelo `bv-confirmacao`, sem turno do agente. Se a conversa estava parada havia mais de duas horas, o "Remarcar" seguinte abria sessão nova e o nó `Sessao` levava a recusa para `pedido_anterior`: as ferramentas não sabiam mais dela. Com o lembrete em lista (27/11), esse passou a ser o caminho mais comum.

Nada disso veio das publicações de 27/11: as peças são de 18/10 a 24/11.

### O que mudou

- **A recusa guarda o agendamento.** O `Registrar` do `bv-confirmacao` grava também `inicio`, `servico`, `barbeiro`, `idProfissional` e `idCliente`, lidos da linha do lembrete (sem consulta nova à agenda).
- **O agendamento recusado é a opção `rec`.** `bvgRecusado` o acha no que a conversa já leu da agenda (os futuros da identificação ou os listados), pela ocorrência (`idAgenda` e início) ou, na série que aparece com outro id no dia, pelo início. Só vale se o barbeiro do agendamento achado for o do lembrete e o cadastro for o mesmo: telefone com dois cadastros no mesmo horário, ou barbeiro trocado pela equipe depois do lembrete, não resolvem (o resumo diria um barbeiro e a escrita iria a outro). `bvgResolver` resolve `rec` como qualquer `id_opcao_agendamento`: as barreiras existentes valem para ele sem mudança.
- **Padrão em código.** `horarios_livres` sem serviço e sem agendamento informados vira a remarcação do agendamento recusado (serviço e barbeiro dele), desde que a conversa não tenha escolhido outro serviço: quem recusou o corte e está marcando barba continua na busca da barba. `reagendar` passa a aceitar só o horário e assume o mesmo agendamento. Nenhuma chamada a mais à agenda nem ao modelo.
- **`agendar` no horário da remarcação vira remarcação.** No TESTE, em 1 de 7 rodadas o modelo chamou `agendar` no horário escolhido e saiu a proposta de um agendamento novo, com o recusado de pé. Os horários de uma busca que saiu como remarcação do agendamento recusado levam a marca `rec`, com o id e o início do agendamento da busca (só no estado, nunca no que vai ao modelo). `agendar` com um deles, sem substituição, segue pelo caminho do `reagendar` e devolve a mesma proposta, com as mesmas barreiras e sem contar no teto de agendamentos do dia; a orientação diz que saiu remarcação e como pedir um agendamento a mais. A conversão só acontece se a marca for do agendamento que a recusa em pauta resolve agora: com duas recusas em duas horas, o horário buscado para o primeiro não remarca o segundo (nem pelo `agendar`, nem pelo `reagendar` só com o horário). Horário de busca de outro serviço não leva a marca e continua sendo agendamento novo. Desde "Ocorrência certa (27/11)", abaixo, toda busca de remarcação marca os horários, também a que informa o agendamento pelo id da lista.
- **`agendar` confirma a proposta de remarcar.** No sim, o modelo pode repetir `agendar` com o `proposta_id`: o mapa do nó `Contexto` do `bv-graces` passou a deixar `agendar` reivindicar a proposta `reagendar` (antes saía `proposta_expirada`, a fase 1 convertia de novo e o "posso confirmar?" voltava). A fase 2 decide pela ação da proposta, que é o resumo que o cliente confirmou, e a conferência do sim é a mesma nas duas ferramentas. Nenhuma outra combinação mudou: `reagendar` não executa agendamento novo e `cancelar` só executa cancelamento. Desde 28/11, `cancelar` reivindica também `reagendar` e `trocar_servico`, e `reagendar` reivindica `trocar_servico` ("Cancelar outro agendamento com um agendamento aguardando o sim (28/11)").
- **Quando não dá para saber qual é o agendamento, a ferramenta manda listar.** Com a recusa em pauta sem resolver, a busca só com a data não cai calada no serviço de costume: `horarios_livres`, `reagendar` e `cancelar` devolvem `agendamento_nao_informado`, que manda chamar `meus_agendamentos` (e, na busca, informar o serviço se for um agendamento novo). O `rec` informado que não resolve é recusado sempre, com ou sem serviço na chamada.
- **Resumo sem a lista de agendamentos.** No `bvCompor`, o pedido de confirmação de uma proposta não leva a lista de agendamentos, como já não levava a de horários. A pergunta "qual deles?", sem proposta no turno, segue com a lista.
- **Linha de contexto.** Sai o id da agenda; entram o serviço, o dia e a hora do agendamento recusado, o id `rec` e o que fazer em "Remarcar" e em "Cancelar mesmo".
- **Validade num lugar só.** A recusa vale 120 minutos (`conversa.janela_recencia_min`), pela função `bvMRecusa`: na linha de contexto, nas ferramentas (`bvgRecusado`, com o relógio que o `Planejar` do `bv-graces` passa) e no `Preparar`, que diz ao nó `Sessao` se ela ainda vale.
- **Sessão nova.** Com a recusa válida, o nó `Sessao` a mantém no pedido da sessão nova; vencida, ela vai embora com o pedido, como sempre. Na mesma sessão o `Sessao` não mexe na recusa.
- **Uma definição de "é o agendamento recusado"** (`bvgEhRecusado`): o mesmo id e o mesmo início, ou o que `bvgRecusado` achou. Vale para o cancelamento sem a lista de decisão (também na ocorrência com outro id; outra ocorrência da mesma série volta a receber a lista) e para o fim da recusa.
- **Fim da recusa.** Remarcado, cancelado (sozinho ou em conjunto) ou trocado de serviço o agendamento recusado, a recusa sai do pedido (a linha "não vai poder comparecer" seguia no contexto por até duas horas).

**Barbeiro que só a equipe agenda.** Com o agendamento da remarcação sendo dele (o recusado ou um informado pelo id da lista), `horarios_livres` encaminha para a equipe em todos os casos, também com `qualquer=true` ou com outro barbeiro informado (antes essas buscas ofertavam horários de outros barbeiros como remarcação). O padrão do `reagendar` e a conversão do `agendar` entram na primeira linha do `bvgFase1`, antes de `bvgTocaHumano`: aplicados depois, um agendamento recusado com ele podia ser remarcado para um horário de outro barbeiro. Há teste para cada caminho: busca, `reagendar` e `agendar` encaminham, sem proposta.

### Limites

- **Dois agendamentos no mesmo dia do recusado:** o padrão não se aplica (a recusa do lembrete vale para os dois e não dá para saber de qual o cliente fala). As ferramentas mandam listar.
- **Recusa gravada antes desta versão** (sem `inicio`): linha de contexto e ferramentas como eram. **Agendamento que a conversa não leu** (o do barbeiro de teste em PROD), barbeiro ou cadastro diferente do lembrete: as ferramentas mandam listar.
- **Busca de remarcação com o agendamento informado pelo id da lista** (não pelo `rec`): fechado em "Ocorrência certa (27/11)", abaixo. Os horários levam a marca do agendamento da busca: se ele é o recusado, `agendar` neles sai como remarcação; se é outro, `agendar` continua saindo como agendamento novo, com o aviso de que o cliente já tem horário.
- **Em aberto, para decisão do owner:** com dois serviços no dia, "Cancelar mesmo" cancela só o primeiro; e o "Cancelar mesmo" por toque em sessão nova pede mais uma confirmação. A proposta de cancelar que seguia pendente durante a remarcação e a recusa de série recorrente sem a marca foram fechadas em "Cancelar só o que o cliente pediu (27/11)", abaixo.

### Testes

- `tests/graces.test.js`: busca só com a data e `reagendar` só com o horário; `agendar` no horário da remarcação; série recorrente; ocorrência com outro id; agendamento novo de outro serviço na mesma conversa; recusa que não resolve (barbeiro ou cadastro diferente, dois no dia, não lido) e recusa vencida; barbeiro que só a equipe agenda; cancelar por `rec`; fim da recusa depois da escrita.
- `tests/agente.test.js` (resumo sem a lista de agendamentos), `tests/mensagens.test.js` (linha de contexto e `bvMRecusa`), `tests/test_workflows_mensagens.py` (`Registrar`, `Preparar` em sessão nova e com a recusa vencida) e `tests/test_workflows_agente.py` (`Sessao`, `Planejar` e a janela na configuração).
- Roteiro na suíte: não criado. O preparo dos roteiros semeia um agendamento só e o toque em "Não vou poder" (pelo id da lista, sem turno do agente) não tem passo próprio; com um agendamento o roteiro não reproduz o caso.
- Banco do TESTE (27/11), em transação desfeita: `Registrar` (recusa com e sem a linha do lembrete, com e sem cliente), `Sessao` (sessão nova com a recusa válida, vencida e ausente; mesma sessão intacta) e o mapa do `Contexto` (proposta `reagendar` reivindicada por `agendar` e por `reagendar`; `cancelar` por nenhuma das duas).
- TESTE (27/11), a conversa do caso com a identificação real do cliente (dez horários marcados), contato sem envio: antes da correção, a falha reproduzida (resumo com a lista dos agendamentos e o "quer manter?"); na primeira versão, 6 de 7 rodadas certas e uma em que o modelo chamou `agendar` (o que a conversão trata); nas duas versões seguintes, 14 de 14 rodadas de remarcação certas (recusa digitada e por toque, conversa parada há 3 horas, espera de 13 minutos antes da escolha): busca com a chave `rec`, proposta no agendamento recusado e "Posso confirmar?" em texto, sem lista. "Cancelar mesmo" na mesma conversa: horário apagado na Graces e recusa fora do pedido (2 de 2); em sessão nova, o agente pede mais uma confirmação (limite acima). `smoke-mensagens` m10, m2 e m9 sem falha. Roteiros vizinhos da suíte (R7, R8, R33, R34 e R35: cancelamento, "cancelei, vamos marcar outro", lista de agendamentos antes da proposta, "sim" depois da oferta e recusa de presença com cancelamento): 5 de 5 aprovados.
- Não medido: o "sim" final da remarcação (no TESTE a busca oferece barbeiros reais, e a escrita só é feita no barbeiro de teste); a fase 2 não mudou, fora a limpeza da recusa, coberta em `tests/graces.test.js`.

## Cancelar só o que o cliente pediu (27/11)

Dois defeitos achados em leitura do código, sem caso registrado em PROD. Reproduzidos com as funções puras antes da correção.

### O que podia acontecer

- **Horário apagado no meio da remarcação.** A lista "Remarcar / Cancelar mesmo" nasce com uma proposta de cancelar pendente (no pedido de cancelamento comum, no de vários de uma vez e na recusa do lembrete). Se o cliente escolhe remarcar, a proposta continua pendente até nascer outra: 30 minutos, ou até 12 horas depois de uma retomada. "ok, segunda então", "pode ser às 20" e "sim" passavam na barreira do sim; bastava o modelo chamar `cancelar` com o `proposta_id` (que o contexto mostra a cada turno) para o horário ser apagado. "prefiro remarcar em vez de cancelar", "melhor remarcar do que cancelar" e "remarcar, sem cancelar" também passavam, pela palavra "cancelar".
- **`DELETE` sem a data numa série recorrente.** O lembrete criado pela reconciliação não sabe que o agendamento é de série (a `/agenda/completa` não traz `recorrente`), a recusa não lê a agenda e a proposta de cancelar nascia com `recorrente: false`; o mesmo vale para o cancelamento pelo `rec`, que sai dos futuros da identificação. No "Cancelar mesmo" saía `DELETE /agenda/{id}` sem `?data=`. A conferência antes de apagar olhava só o id: achava a primeira linha da série, e um agendamento que a equipe tivesse mudado de dia seria apagado no dia novo.

### O que mudou

- **Só o cancelamento dito executa a proposta da lista.** `bvgConfirmou` ganhou o modo `soDito`; o `bvGNormalizar` deriva da fala a marca `so_sim` (confirmou só por um sim genérico; como `cabelo_barba`, não entra de fora); a fase 2 recusa com `cliente_nao_disse_cancelar` a proposta de cancelar que não nasceu da pergunta direta. Nada é lido nem apagado, a proposta termina como `falhou` e a ocorrência fica em `falhas_agente` (`graces|cancelar_sem_dizer`), para contar quantas vezes o modelo tenta.
- **Falha fechada.** A única proposta de cancelar em que o sim genérico basta é a da pergunta direta ("Posso confirmar o cancelamento?"), que leva `sim_basta`. A da lista, a de vários de uma vez, a do lembrete e qualquer proposta anterior a esta versão exigem o cancelamento dito.
- **Sem laço.** A recusa marca os agendamentos da proposta em `pedido.decisao_vista` (id e início). A fase 1 seguinte deles sai pela pergunta direta, sem a lista (`bvgCancDireto`, o mesmo caminho de quem recusou a presença), e o "sim" a ela cancela. A recusa também tira a lista de decisão do estado da conversa, mas não a lista de horários de quem está remarcando.
- **Negação e pedido, depois da revisão independente.** Com o "dito" como única chave da proposta da lista, a negação passou a cobrir o "não" abreviado antes do verbo ("n cancela", "nn", "naum", "ñ"), o "não" depois dele ("cancela n", "cancela nada", "cancela ainda não", "cancelar mesmo não", "cancelar, não", "cancelar? não") e a menção que não é pedido ("sem", "em vez de", "invés de", "no lugar de", "antes de", "do que" e "remarcar que" antes de cancelar; "se cancelar", "se eu cancelo"), além de "mantém" e "manter". E só as formas de pedido contam como cancelamento dito (cancela, cancelar, cancele, cancelem, cancelo, desmarca, desmarcar, desmarque, desmarquem, desmarco): "já foi cancelado?", "você cancelou?" e "taxa de cancelamento" não cancelam, nem a pergunta sobre cancelar: fala terminada em "?" com interrogativo ("como faço pra cancelar?", "por que cancelar?", "até quando posso cancelar?") ou com "cancelar depois". O pedido em forma de pergunta ("pode cancelar?", "cancela pra mim?") segue valendo. "não vou poder ir, cancela" e "não, cancela" seguem cancelando: a vírgula separa a negação do pedido.
- **"Marca" e "agenda" não são sim ao cancelamento.** As duas palavras estão na lista do sim (valem para agendar e remarcar); no cancelar, o sim genérico não conta se a fala manda marcar, remarcar ou agendar (o verbo: marca, marcar, marque, agenda, agendar, agende, e qualquer forma de remarcar). "marca pra segunda então" e "agenda outro pra mim" deixaram de confirmar a pergunta direta; "sim, o agendamento de sábado" e "sim, o horário marcado" confirmam.
- **A ocorrência exata, pela agenda lida na fase 2.** `bvgConfereApagar` exige na agenda do cliente o agendamento com o mesmo id e o mesmo início (`bvMOcorrencia`, que passou a comparar o id como texto); sem ele, `agendamento_nao_encontrado` e nada é apagado. Vale para o cancelamento de um, para cada item do conjunto e para o antigo da troca de serviço. A conferência de pacote continua antes: qualquer ocorrência do id com pacote leva à equipe.
- **Data da ocorrência no `DELETE`.** Nesta versão o `DELETE` levava `?data=` quando a proposta ou a agenda lida diziam que era série (`recorrente` em alguma linha do id, ou o id em mais de uma linha). Desde "Ocorrência certa (27/11)", abaixo, a data vai sempre, sem decidir se é série, nos três casos: o cancelamento de um agendamento, cada item do conjunto e o antigo da troca de serviço (também depois de um `POST` sem resposta). Nenhuma chamada a mais: a leitura já era feita.
- **Verificação depois de `DELETE` sem resposta.** Cancelado é a ocorrência ter sumido (as outras seguem na agenda com o mesmo id; antes a verificação repetia o `DELETE` e podia terminar em falha com o horário já cancelado).

Só `workflows/shared/graces.js` e uma linha de `workflows/shared/mensagens.js`. Nenhum nó, coluna, configuração ou topologia mudou.

### O que executa o cancelamento

| Proposta | Executa | Não executa |
|---|---|---|
| Da lista "Remarcar / Cancelar mesmo" (cancelar comum), de vários de uma vez, do lembrete recusado e as anteriores a esta versão | Toque ou texto "Cancelar mesmo", "cancela", "cancelar", "cancele", "cancelem", "eu cancelo", "pode cancelar", "pode cancelar?", "desmarca", "pode desmarcar", "desmarque", "sim, cancela", "não quero remarcar, pode cancelar", "não vou poder ir, cancela", "não, cancela", "sem problema, pode cancelar", "vou ter que cancelar" | "sim", "ok", "pode ser", "ok, segunda então", "pode ser às 20", "pode tirar", "confirmo o cancelamento", "sim, o agendamento de sábado", "pode ir desmarcando", 👍 (recusa `cliente_nao_disse_cancelar`, e a pergunta direta em seguida) |
| Da pergunta direta (quem recusou a presença, pelo `rec` ou pelo id da lista, e quem já respondeu à lista sem dizer cancelar) | As de cima e também "sim", "pode", "isso", "ok", "confirmo o cancelamento", "sim, o agendamento de sábado", "sim, meu agendamento", "sim, o que está marcado pra sábado", "sim, o horário marcado", "pode ir desmarcando" | — |
| Qualquer uma (recusa `cliente_nao_confirmou`, antes de qualquer leitura) | — | "Remarcar", "quero remarcar", "prefiro remarcar em vez de cancelar", "prefiro remarcar que cancelar", "antes de cancelar, tem horário na segunda?", "não quero cancelar", "n cancela", "naum cancela", "cancela n", "cancela nada", "cancelar mesmo não", "cancelar, não", "cancelar? não, quero remarcar", "já foi cancelado?", "você cancelou?", "qual a taxa de cancelamento?", "vocês cobram se cancelar?", "não cancelem", "cancelem não", "não desmarque", "como faço pra cancelar?", "por que cancelar?", "cancelar pra quê?", "até quando posso cancelar?", "posso cancelar depois se precisar?", "o que acontece se eu cancelo?", "se eu cancelo perco?", "sim, mantém o agendamento", "marca pra segunda então", "quero marcar outro horário", "agenda outro pra mim", "tá bom, vamos remarcar", "sim, mas quero remarcar", "20:00", "Obrigado" |

### Limites

- **Sinônimo ou forma que não é de pedido** ("pode tirar", "pode excluir", "confirmo o cancelamento", "quero o cancelamento", "pode ir cancelando", erro de digitação como "pode canselar") diante da lista custa uma pergunta a mais: a ferramenta recusa e o agente pede a confirmação direta. Sem palavra de sim ("tira meu horário", "apaga", "cancelamento mesmo"), a fala não confirma nada.
- **"Cancela o de quarta e marca pra segunda"** (roteiro R8): a proposta de cancelar e a busca de segunda saem no mesmo turno. Um "pode ser às 10" no turno seguinte não executa mais o cancelamento; o caminho é remarcar, ou a confirmação direta do cancelamento.
- **Na pergunta direta o sim genérico continua bastando**, como em toda proposta: "ok, mas tem horário segunda?" ou "pode ser às 20" depois de "Posso confirmar o cancelamento?" ainda passam na barreira se o modelo chamar `cancelar`. "marcado" sozinho também passa (está na lista do sim).
- **Negações que a expressão não alcança** (medidas na bateria da revisão; passam como cancelamento dito se o modelo chamar `cancelar` com a proposta): mais de duas palavras entre o "não" e o verbo ("não era para eu cancelar", "não quero que você cancele", "não quero de jeito nenhum cancelar"), o "não" depois de outras palavras ("remarca, cancelar eu não quero"), a condição ("se não der pra remarcar eu cancelo", "prefiro remarcar, cancelar só se não tiver horário") e a pergunta sem interrogativo ("quem falou em cancelar?", "cancelo ou remarco?", "quero remarcar, que cancelar o que"). Alargar a negação para três palavras barraria "não vou poder ir cancela", sem vírgula. Na direção contrária, "não quero manter, cancela" e "quando puder, cancela?" não confirmam e custam uma pergunta; pedido sem vírgula depois do "não" já não confirmava e segue assim ("não posso cancela pra mim", "pode cancelar não quero remarcar").
- **Os quatro pontos que montam o `DELETE`** ficaram separados nesta versão; viraram um montador só (`bvgDel`) em "Ocorrência certa (27/11)", abaixo.
- **A linha "Confirmação pendente" do contexto não mudou:** enquanto a proposta da lista estiver pendente o modelo ainda é convidado a usá-la, e a tentativa custa uma chamada de ferramenta recusada.
- **Proposta sem `texto_cliente`** (chamada direta ao `bv-graces`, sem o nó da ferramenta) segue sem as barreiras da fala, como antes; os três nós de escrita do agente sempre mandam a fala.

### O que falta medir

- **Na Graces, com o barbeiro de teste** (a série tem de ser criada pela equipe no sistema; a API não cria recorrência): o que o `DELETE` sem `?data=` faz numa série (erro, ou a série inteira; deixou de importar para o agente, que manda a data sempre desde "Ocorrência certa (27/11)"); se as ocorrências vêm com `recorrente: true` em `/agenda/agendamentos`; se recusar a presença de uma ocorrência com a data troca o `idAgenda` dela; e o que o `DELETE ?data=` responde para uma data que já saiu da série. A ocorrência que aparece com outro id no dia (PROD, 17/11) termina em `agendamento_nao_encontrado`, sem apagar nada: falta medir quando o id muda para decidir se o cancelamento deve achá-la pelo início.
- **Medido no TESTE, com o modelo (27/11)**, contato sem envio, agendamento do cliente de teste no barbeiro de teste, em três versões do código: recusa do lembrete, "Remarcar", dia e "pode ser às 21:20": 8 de 8 rodadas com a proposta de remarcar, o agendamento recusado de pé e nenhuma chamada a `cancelar`; "Cancelar mesmo" depois da recusa: 6 de 6 (apaga em uma rodada na mesma conversa; em sessão nova, depois de uma confirmação); "sim" diante da lista "Remarcar / Cancelar mesmo": 11 rodadas, nenhuma apagou no sim genérico. Em 5 delas o modelo chamou `cancelar` com a proposta da lista e a barreira recusou (`graces|cancelar_sem_dizer`), o agente fez a pergunta direta e o sim seguinte cancelou; nas outras o agente repetiu "remarcar ou cancelar?" (e, no segundo sim seguido, passou para a equipe) ou, uma vez, ofereceu passar para a equipe. Roteiros R7, R33, R34 e R35 aprovados; o R8 teve um `erro_infra` (turno sem fim em 67 s) numa rodada e passou nas 3 repetições com o código final. `smoke-mensagens` m10, m2 e m9: uma falha isolada do m10 ("lembrete atrasado") numa rodada, sem repetição em duas rodadas com o código final.
- **Não medido com o modelo:** "marca pra segunda" depois da pergunta direta; cancelar vários de uma vez com um item de série; cancelamento de pacote (segue indo para a equipe, coberto em teste).

### Testes

- `tests/graces.test.js`: as frases por tipo de proposta, com as negações abreviadas e separadas por pontuação, as menções sem pedido, as que têm de continuar cancelando, o plural do pedido, as perguntas sobre cancelar, e "marca"/"agenda" contra "agendamento"/"marcado" na pergunta direta; `so_sim` não entra de fora; a recusa sem chamada à agenda; a saída sem laço (um e vários) e o "sim" à pergunta direta até o `DELETE`; a data da ocorrência no `DELETE` (série pela marca, pelo id repetido, pela proposta, e o avulso), no cancelamento de um, em cada item do conjunto e no antigo da troca (também depois de `POST` sem resposta); ocorrência fora da agenda; pacote antes; verificação depois de `DELETE` sem resposta; cancelamento pelo `rec` numa série. Cinco agendas simuladas de testes antigos ganharam o `horaInicio` do agendamento (não tinham, e a conferência agora o exige); o que cada teste afirma não mudou.
- `tests/mensagens.test.js`: `bvMOcorrencia` com id numérico e pela ocorrência.
- `tests/test_workflows_mensagens.py`: nós renderizados, do `Desfecho` da recusa ao `Passo` do `bv-graces`.

## Ocorrência certa: remarcar, futuros e `DELETE` (27/11)

Três achados da revisão independente feita depois da publicação das duas correções acima. Nenhum caso registrado em PROD; reproduzidos com as funções puras antes da correção.

### O que podia acontecer

- **Remarcação proposta para o agendamento errado.** Cliente com série de sábado recusa o lembrete de 28/11 e, nos 120 minutos seguintes, pede pela lista para remarcar outro horário (o sábado de 05/12, ou um avulso). A busca sai com o id da lista e os horários ficavam sem marca. Se o modelo chamasse `reagendar` só com o horário (o que a linha de contexto manda fazer enquanto a recusa vale), a proposta saía para o agendamento recusado: "Remarcar corte adulto de 28/11 11:20 para ...". O mesmo na reoferta de horários da fase 2 (horário tomado) de uma remarcação que não era a do recusado. O resumo mostrava a data, e o cliente podia notar antes do sim.
- **Os outros dias da série sumiam dos futuros.** Cancelar ou remarcar uma ocorrência tirava de `pedido.futuros` todas as linhas do mesmo `idAgenda`. A linha "Agendamentos futuros do cliente" do contexto deixava de mostrar sábados que continuavam marcados, o aviso de duplicidade não valia para eles e uma segunda recusa não resolvia o `rec`, até a sessão seguinte ou um `meus_agendamentos`. Nada era apagado na agenda.
- **`DELETE` sem a data na série que a leitura não mostra como série.** A data só ia quando a proposta ou a agenda lida diziam que era série. Série com uma ocorrência só na resposta e sem `recorrente: true` saía sem `?data=`, e não está medido o que a Graces faz nesse caso. A mesma expressão estava escrita em quatro pontos.

### O que mudou

- **Toda busca de remarcação marca os horários** com o agendamento dela (id e início), pelo `rec` ou pelo id da lista, e a reoferta da fase 2 de qualquer remarcação também. Com a recusa em pauta, `reagendar` só com o horário (ou com o `rec`) num horário buscado para outro agendamento devolve `agendamento_nao_informado`, que manda informar o `id_opcao_agendamento`: é o ramo que já existia para as duas recusas em duas horas. Com o id da lista informado sai o agendamento escolhido, como sempre. A marca só é lida com a recusa em pauta: sem ela nada muda.
- **`agendar` no horário de uma busca do próprio recusado pelo id da lista** passa a sair como remarcação (antes só a busca pelo `rec` convertia; era um limite registrado).
- **Futuros pela ocorrência.** `bvgFuturos` tira só a ocorrência escrita (id e início até o minuto, pela comparação que já existia, `bvgMesmaMarca`), no cancelar (um e vários), no remarcar e no antigo da troca de serviço. O id passou a ser comparado como texto, como em `bvMOcorrencia`.
- **Um montador do `DELETE`, sempre com `?data=`.** `bvgDel` monta os quatro pontos (cancelar, item do conjunto, antigo da troca depois do `POST` e depois do `POST` sem resposta) e manda sempre o dia da ocorrência. Medido em 27/11 na Graces, com o barbeiro de teste: `DELETE /agenda/{id}?data=AAAA-MM-DD` em agendamento comum responde 200 e apaga, inclusive com a data de outro dia (a API ignora a data fora de série). Em série, pela documentação, com a data só a ocorrência sai.
- **A conferência não mudou.** Como a Graces ignora a data no agendamento comum, quem garante a ocorrência exata continua sendo `bvgConfereApagar` (id e início na agenda lida na hora, pacote antes). Ela deixou só de devolver a marca de série, que ninguém mais usa.
- **Verificação depois de `DELETE` sem resposta:** cancelado é sempre a ocorrência ter sumido (antes, sem a data, era o id ter sumido).
- **Saiu do código** o que só servia para decidir se a data ia: a marca de série por alvo da conferência, `meta.rec`, `recAnt` e o `recorrente` dos itens do cancelamento em conjunto.

Só `workflows/shared/graces.js`. Nenhum nó, coluna, configuração ou topologia mudou, e nenhuma chamada a mais à Graces ou ao modelo.

### Limites

- **Oferta montada antes da publicação:** os horários de uma busca pelo id da lista feita na versão anterior seguem sem marca enquanto a oferta estiver aberta, e para eles vale o comportamento antigo.
- **Horário sem marca** (busca comum, com o serviço informado) com `reagendar` só com o horário continua assumindo o agendamento recusado, como antes; se o serviço for outro, `servico_diferente`.
- **O `recorrente` das propostas de cancelar e de remarcar segue existindo:** o da remarcação vai para a linha do lembrete (o `POST /agenda/confirmacao` de série leva a data); o da proposta de cancelar que nasce do lembrete (`bvMDecisaoCancelar`) ficou sem uso.
- **A ocorrência remarcada entra nos futuros sem `recorrente`,** como já entrava.
- **Verificação depois de escrita sem resposta, em agenda com mais de 200 linhas futuras:** o que fica fora da página conta como cancelado (ou como não criado). A releitura passou a pedir `pageSize: 200`, a mesma leitura da conferência (`bvgReqAgenda`); antes vinha a página padrão, de 50 linhas, e o corte já contava como cancelado tanto na série (pela ocorrência) quanto no agendamento comum (pelo id).
- **Não medido na Graces:** o `DELETE` com a data numa série (a API não cria recorrência; depende de uma série criada pela equipe no barbeiro de teste).

### Testes

- `tests/graces.test.js`: busca pelo id da lista do sábado seguinte e do avulso, com a recusa em pauta (marca do agendamento da busca; `reagendar` só com o horário manda informar o id; com o id sai o escolhido; `agendar` segue agendamento novo); busca do próprio recusado pelo id da lista (remarcação pelo `reagendar` e pelo `agendar`); reoferta da fase 2 de outra ocorrência; sem recusa, nada muda. Futuros depois de remarcar, cancelar (um e vários) e trocar o serviço numa ocorrência de série, e do avulso. `DELETE` com a data nos quatro pontos, com a proposta dizendo ou não que é série; agendamento comum que mudou de dia ou de hora sem `DELETE` nenhum; verificação depois de `DELETE` sem resposta na série que a leitura mostrou com uma linha só, com a leitura de 200 linhas. Depois da revisão do commit: a marca na busca de remarcação com `qualquer` e com barbeiro informado, e o id comparado como texto nos futuros (também na marca de pacote do horário remarcado).
- Cada correção conferida por mutação (15 mutações, todas derrubadas pela suíte): a marca só na busca pelo `rec`, a reoferta só do recusado ou sem marca, os futuros pelo id em cada uso, a data só com `recorrente`, cada um dos quatro pontos sem a data, a verificação pelo id e a conferência sem a ocorrência.
- TESTE (27/11), com o modelo, contato com a identificação real do cliente de teste (nenhum envio) e agendamentos no barbeiro de teste, apagados no fim:
  - recusa do lembrete, "Remarcar", dia e horário: 6 de 6 com a proposta de remarcar o agendamento recusado (recusa digitada e por toque, conversa parada há 3 h);
  - "Cancelar mesmo" depois da recusa: 3 de 3 apagaram o horário de teste, agora com `?data=` (duas numa rodada; em sessão nova, depois de uma confirmação);
  - recusa do lembrete e pedido para remarcar OUTRO agendamento (segundo agendamento de teste, em outro dia; escolhido pela lista ou dito por texto): 6 de 6 rodadas comparáveis com a proposta no agendamento escolhido, nunca no recusado;
  - roteiros vizinhos da suíte (R7, R8, R33, R34 e R35): aprovados.
- Artefato de medição registrado: na primeira versão do roteiro do "outro agendamento" o escolhido era de barbeiro real, que no TESTE é barrado por `escrita_fora_do_teste`, e o agente terminava em "não consegui concluir". Não era defeito do produto.

## Lembretes: confirmação digitada, status preso, alerta e `sem_contato` (27/11)

Quatro correções pequenas no caminho dos lembretes, a partir dos atendimentos e das falhas de PROD de 27/11. Nenhum nó, coluna, configuração ou topologia mudou.

### O que acontecia

- **"Sim" digitado com dois lembretes abertos.** PROD, 27/11: o cliente tinha o lembrete da véspera sem resposta e recebeu o do dia seguinte, em texto. Digitou a confirmação e ouviu "Você tem mais de um horário pra confirmar. Toca no botão da mensagem do horário que quer responder". O lembrete em texto não tem botão, o cliente não respondeu de novo e a presença ficou sem registro. Em 14 dias foi a única resposta desse tipo, contra 46 confirmações.
- **Quem recusou, remarcou e confirmou o novo horário ouvia que o lembrete estava desatualizado.** Medido na Graces em 27/11, com o barbeiro de teste: a recusa de presença grava o status 10 ("Não Confirmado"), a remarcação (`PUT`) mantém o 10, e `POST /agenda/confirmacao` com `confirmado: true` depois disso responde `409`, `code: "CONFLITO"`, "Agendamento não está com status 'A confirmar'". A conferência do `bv-confirmacao` só aceitava o status 3 e devolvia `desatualizada`, com o próprio horário do cliente na lista do que "está marcado agora".
- **Nada avisava quando as listas do lembrete de 24 h paravam de sair.** Desde 27/11 a lista sai pelo n8n. O `bv-alerta` só contava `agente_falhou`, Postgres e conexão; a lista lida com mais de 30 minutos de atraso virava `ja_passou` sem falha gravada.
- **A falha `sem_contato` era quase toda ruído.** Em 7 dias de PROD, 189 agendamentos foram gravados como `sem_contato` e 132 deles nunca tiveram lembrete a criar. Dos 11 de 27/11, 6 eram bloqueio de agenda do barbeiro (status 7, "Prof. Ausente": sem cliente, sem celular e sem serviço; 133 das 281 entradas da janela lida) e 3 eram de cliente já atendido ou a menos de 1 hora do horário. Os demais viravam contato na mesma instrução e ganhavam o lembrete na rodada seguinte.

### O que mudou

- **A confirmação sem id vale para o lembrete mais recente** (`bvMConfEscolher`). A rota só consome o "sim" quando o lembrete foi a última coisa dita pela barbearia, então o cliente responde ao que acabou de receber; a resposta diz qual horário foi confirmado e o outro lembrete continua aberto. O `Selecionar` do `bv-confirmacao` passou a ordenar por `COALESCE(enviada_em, previsto_para)`: o texto que acabou de sair ainda está `pendente`, sem `enviada_em`, e ficava por último. A recusa sem id com mais de um aberto continua pedindo para escolher (recusar o horário errado abre cancelamento). O toque na lista, que traz o id, não mudou.
- **Confirmar com o status 10 vale quando o agendamento do lembrete segue de pé** (`bvMConfConferir`): mesmo id e mesmo início na agenda lida depois do 409. O cliente ouve a confirmação normal, a linha fica `confirmada` e a etiqueta de confirmado entra no chamado. Nenhuma chamada nova à Graces. Agendamento em outro horário, com outro id ou ausente segue `desatualizada`, e a recusa segue valendo só com o status 10.
- **Alerta `lembrete` no `bv-alerta`.** O `Checar banco` conta, na mesma consulta, os lembretes de 24 h sem agendamento no canal (as listas) devidos entre `alerta.repetir_min` (60) e 5 minutos atrás que não saíram: `falhou`; `cancelada` por `ja_passou` de atraso real (`criado_em <= previsto_para`; a linha que já nasce `ja_passou`, de horário marcado com menos de 24 horas, não conta); e `pendente` parada há mais de 5 minutos (`COALESCE(proxima_tentativa_em, previsto_para)`: a lista que espera a próxima retentativa de 1, 5 ou 15 minutos ainda vai sair e não conta; esgotadas as retentativas ela vira `falhou` e conta). O `Decidir` repassa a contagem e `bvAlertaDecidir` avisa com 1 ou mais, no máximo uma vez a cada `repetir_min`, que é também a janela da contagem. A contagem usa o índice `(situacao, previsto_para)` que já existia.
- **Com a conexão da loja fora, o alerta `lembrete` não sai.** As listas falham por causa da conexão, e a regra do dono de 22/11 é um alerta por queda (o `whatsapp`). Sem isso, 12 horas fora davam 1 alerta `whatsapp` e 12 de lembrete. Quando a conexão volta, as listas perdidas dentro da janela ainda avisam uma vez.
- **`sem_contato` só para quem ficou mesmo sem lembrete** (`bvMReconciliar`, um lugar só). A falha vale para a entrada que tem cliente, tem lembrete a criar e não pode virar contato (celular ausente, sem DDI ou com o 55 repetido). Bloqueio de agenda sem cliente fica de fora; agendamento sem lembrete a criar não gera falha nem contato. O contato novo (`novos_contatos`, só em PROD, pela marca `criar_contatos` que o nó `Reconciliar` passa) passou a ser decidido na mesma função: celular de 12 ou 13 dígitos com lembrete a criar. No TESTE nada é criado e a falha segue sendo gravada para quem tem cliente e lembrete a criar.

### Limites

- **O painel da Graces continua mostrando "Não Confirmado" para quem recusou e remarcou.** É limite da API, medido em 27/11: não há caminho para sair do 10. A confirmação fica no nosso banco e na etiqueta do chamado. O status 10 posto pela equipe no painel, com o agendamento de pé, também passa a ser respondido como confirmado.
- **O espelho não foi tratado:** quem confirmou (status 3), remarcou e toca em "Não vou poder" no novo lembrete segue ouvindo `desatualizada`. Não foi medido se a remarcação mantém o 3.
- **A confirmação pelo status 10 não grava falha:** não há contagem de quantas vezes aconteceu.
- **A confirmação sem id com mais de um lembrete aberto pode cair no lembrete que o cliente não quis responder.** Em todos os casos a resposta cita o dia e a hora do que foi confirmado, e o outro lembrete segue aberto, sem aviso. A frequência não foi medida (em 14 dias de PROD houve um caso com dois abertos, e nele o mais recente era o certo). A regra fica como decisão para o dono. Os casos:
  - "Confirmo" tocado na lista do lembrete mais antigo, com o evento do id perdido ou mais de `espera_texto_s` atrasado (o texto gêmeo chega sozinho): confirma o mais recente, não o tocado; se o id chegar depois, confirma também o tocado. Antes ouvia "toca no botão". Com o evento do id no prazo, nada muda.
  - "Sim" ao lembrete de 1 hora do horário de hoje, com a lista do horário de amanhã como último lembrete aberto: confirma o de amanhã, e o de hoje fica sem confirmação (o lembrete de 1 hora não entra na escolha).
  - Texto antigo ainda pendente no canal, a até 2 minutos de sair, com outro lembrete aberto: o "sim" pode confirmar o que ainda não chegou. Transitório: acaba com os últimos textos antigos.
  - Duas pessoas no mesmo telefone, com horários em dias diferentes ou a mais de 120 minutos no mesmo dia: o "sim" confirma só o mais recente.
- **O alerta roda só em PROD** (o `bv-alerta` não é publicado no TESTE) e no mesmo n8n que envia as listas: com o n8n fora não há alerta, e na volta só contam as listas devidas dentro da janela de `repetir_min`. A lista perdida logo depois de um alerta de outra lista não gera alerta próprio. O lembrete de 1 hora, que o Chat Master envia, não entra. Não foi verificado o que o Chat Master responde a uma lista com a conexão desligada: se aceitar, a perda aparece só no alerta `whatsapp`.
- **Quem deixou de ganhar contato.** Antes, todo cliente da agenda sem contato virava contato, mesmo sem lembrete a criar (atendido ontem, já na casa, a menos de 1 hora, ou com os lembretes já criados pelo agente em outro número). Agora o contato só nasce quando há lembrete a criar. Para quem só tinha marcado em cima da hora, o primeiro lembrete do próximo agendamento nasce uma rodada depois (15 minutos) e se perde se vencer nesse intervalo: marcado de 60 a 75 minutos antes, ou de 24 h a 24 h 15 (aqui só o de 1 hora sai). Essa perda deixou de ser registrada. O convite de volta não muda: parte das linhas de lembrete, não do contato. As linhas `sem_contato` antigas ficam em `falhas_agente`.
- **Fora desta entrega:** "Oi" e "Sim" na mesma rajada, a conversão dos textos antigos em lista e a normalização do telefone da Graces (sem DDI ou com o 55 repetido).

### Testes

- `tests/mensagens.test.js`: confirmação e recusa sem id com duas abertas, trava de teste e gêmeo do toque; conferência do 409 com status 10 no mesmo agendamento, em outro horário, com outro id, ausente e com outros status; `bvMReconciliar` com bloqueio sem cliente, agendamento sem lembrete a criar, celular inválido, telefone repetido e lembretes que já existem, com e sem `criar_contatos`.
- `tests/alerta.test.js`: o tipo `lembrete`, a contagem ausente, a repetição por hora e 12 horas com a conexão fora (um alerta `whatsapp`, nenhum de lembrete).
- `tests/test_producao.py`: o nó `Decidir` do `bv-alerta` renderizado de PROD passou a ser executado (o harness dos nós ganhou o estado do workflow): sem lembrete, com lembrete, a segunda rodada sem repetir, os tipos que já existiam, o Postgres com erro e a conexão fora. Antes só havia comparação de texto, e um erro no nó derrubaria todos os alertas sem a suíte ver.
- `tests/test_workflows_mensagens.py` e `tests/test_producao.py`: os nós renderizados (`Escolher`, `Conferencia`, `Reconciliar` de PROD e de TESTE) e as consultas do `Selecionar` e do `Checar banco`.
- Banco do TESTE (27/11), em transação desfeita: o `Selecionar` traz primeiro o texto recém-saído (a consulta anterior trazia o lembrete da véspera); o `Checar banco` conta os cinco casos devidos e nenhum dos dez que não são lista perdida (entre eles a lista que espera a retentativa), a janela segue o parâmetro e, com 20 mil linhas, a contagem usa o índice `(situacao, previsto_para)` em 0,1 ms.
- TESTE (27/11), pelo n8n, com contato simulado e agendamentos do cliente de teste no barbeiro de teste: dois lembretes abertos e "Sim" digitado confirmam só o mais recente (status 3 na Graces; o mais antigo segue aberto e a confirmar), sem turno do agente; dois abertos e o título "Não vou poder" sem id seguem pedindo para escolher, sem recusar nenhum; recusa por toque, remarcação (`PUT`) e toque em "Confirmo" no lembrete do novo horário respondem "presença confirmada", com a Graces ainda em 10. `smoke-mensagens` m2, m3, m4, m6, m7, m9 e m10 sem falha (o m9 falha se rodar colado no m7: os dois usam o mesmo contato e a resposta recente do m7 conta como repetida; rodado à parte, passa).
- Não medido: o alerta `lembrete` rodando (o `bv-alerta` só existe em PROD; o nó foi executado em teste com a configuração de PROD) e a queda do ruído `sem_contato` em PROD.

## Cancelar outro agendamento com um agendamento aguardando o sim (28/11)

Dois atendimentos de PROD de 25/11 em que o cliente ficou com a agenda diferente do que a conversa dizia. Só `workflows/shared/graces.js` e os parâmetros do nó `Contexto` do `bv-graces`. Nenhum nó, coluna, configuração ou topologia mudou, e nenhuma chamada a mais à Graces ou ao modelo. Feito em três commits: a correção e os ajustes de duas revisões independentes (registrados abaixo em "O que as revisões mudaram").

### Os casos

- **Cancelou e ficou sem horário.** Cliente com corte marcado para 03/12 pediu outro horário, em 28/11 às 09:20. O agente mandou o resumo com o aviso "você já tem um corte em 03/12, posso confirmar mais este?". O cliente respondeu "o do dia 03/12 pode cancelar". Saiu a lista "Remarcar / Cancelar mesmo"; ele tocou em "Cancelar mesmo" e escreveu "28/11 está confirmado". O de 03/12 foi apagado, o de 28/11 nunca foi criado e o agente respondeu "Recebi sua confirmação para sábado, 28/11, às 09:20". O cliente apareceu sem horário.
- **Dois agendamentos em vez de um.** Cliente com corte adulto na sexta pediu, para o filho, o corte infantil "no mesmo horário"; recebeu duas vezes a lista dos outros horários do dia. Marcou então o corte infantil no sábado. O resumo saiu sem aviso e os dois ficaram na agenda.

### A causa

- **Uma proposta pendente por contato.** Toda proposta nova marca a anterior como `substituida` (nó `Substituir pendente`). O modelo chamou `cancelar` porque o cliente disse "pode cancelar": a proposta de agendar morreu ali, e nenhuma ferramenta a traz de volta. A orientação que mandava usar `reagendar` ("se for para trocar aquele") só existe no turno em que a ferramenta responde.
- **Depois do cancelamento não sobra nada para confirmar.** A escrita limpa a oferta de horários, e a orientação devolvida mandava só "ofereça marcar outro horário". O agente perguntou "confirmo o horário de sábado?" sem ter como cumprir em um passo.
- **"Pode cancelar" passava como sim a um agendamento novo.** "pode" e "ok" estão na lista do sim, e o verbo de cancelar só era olhado na ferramenta `cancelar`.
- **O aviso de duplicidade só valia para o mesmo dia ou o mesmo serviço** (regra de 17/11, mantida em 18/11). Outro serviço em outro dia saía sem aviso.
- **Outro serviço na hora do próprio agendamento:** a hora não aparece na busca porque está ocupada por ele, e a ferramenta dizia ao modelo que os horários eram de "um serviço a mais".

A rajada não foi a causa do primeiro caso: com as duas mensagens juntas a falha é a mesma (reproduzido com as funções puras).

### Como ficou

- **`cancelar` com um `agendar` aguardando o sim vira remarcação ou troca** (`bvgHorarioPendente`, na primeira linha do `bvgFase1`, ao lado da conversão do `agendar` de 27/11). A consulta do `Contexto` passou a devolver `pendente`: a ação, os dados e a marca `mesmo_turno` da proposta pendente do contato que ainda vale. Ela sai de `v`, uma leitura só de `propostas` pelo índice `propostas_pendente_unica_idx` (no máximo uma linha), que guarda também a validade, a mesma da fase 2 (`proposta.validade_min`, ou a retomada), escrita uma vez. Com ela, `cancelar` de um agendamento segue como:
  - `reagendar`, quando o serviço é o mesmo: "Remarcar corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com ...". Um `PUT` no sim.
  - `agendar` com substituição (`trocar_servico`), quando o serviço é outro: "Trocar serviço: ... em sábado, 28/11 às 16:00, no lugar de corte adulto de 27/11 às 18:40". No sim, `POST` do novo e depois `DELETE` do antigo.

  O horário sai dos dados da proposta pendente (estado), nunca de um id da chamada. O resumo diz as duas pontas e nada é escrito sem o sim a ele. A lista "Remarcar / Cancelar mesmo" não sai nesse turno; a remarcação continua sendo oferecida, que é o pedido do dono. Na troca o pacote não é lido de novo: a marca da proposta pendente segue como estava e a fase 2 relê a seção, como sempre.
- **Vale também para a proposta do mesmo turno.** "Marca sábado 9h20 e cancela o do dia 03/12", numa mensagem só, leva o modelo a chamar `agendar` (fase 1) e `cancelar` no mesmo turno; a proposta de agendar era substituída do mesmo jeito. O resultado continua sendo só um resumo: a fase 2 só executa num turno posterior. A guarda "busca de horário neste turno" ficou só para a proposta de turno anterior (a busca é mais nova que a proposta: o cliente está vendo outra coisa); a proposta do próprio turno nasceu da busca dele, e o horário dela não volta a passar pela barreira "o cliente ainda não escolheu".
- **Duas chamadas de `cancelar` no mesmo turno** (`bvgJaPropostoNoTurno`). A segunda encontra a proposta de remarcar ou de trocar daquele agendamento, daquele turno, e devolve o mesmo resumo, sem proposta nova e sem lista. Antes a proposta de cancelar substituía a convertida, e o toque em "Cancelar mesmo" apagava o horário sem criar o novo. Vale para a ocorrência exata (id e início) e também para uma remarcação comum feita no turno. No turno seguinte ("não, só cancela") sai a lista de sempre.
- **As barreiras são as de remarcar e de trocar,** porque a chamada segue pelo mesmo caminho: agendamento ou horário com o barbeiro que só a equipe agenda encaminha, sem proposta; no TESTE só se mexe em agendamento do barbeiro de teste (`escrita_fora_do_teste`); a proposta leva a ocorrência (id e início) e a marca de série; remarcar e trocar não contam no teto de agendamentos do dia.
- **O sim à proposta de remarcar ou de trocar** (`bvgFase2`). A fase 2 decide pela ação da proposta, seja qual for a ferramenta que o modelo repetir: `cancelar` passou a reivindicar `reagendar` e `trocar_servico`, e `reagendar` reivindica `trocar_servico` (a linha "Confirmação pendente" do contexto manda chamar "a ferramenta desta ação", e `trocar_servico` não é nome de ferramenta). Antes sairia `proposta_expirada`, e a fase 1 seguinte mandaria a lista de cancelamento em resposta a um sim. Pelo `cancelar`, a proposta reivindicada ainda passa pela regra do sim dela (`sim_geral`, derivada da fala no `bvGNormalizar`, como `so_sim`): com negação ("não quero, pode cancelar") ou sem a fala do turno, nada é escrito, a proposta termina como `falhou` e a ocorrência fica em `falhas_agente` (`graces|cancelar_sem_confirmar`).
- **A regra de 27/11 não mudou:** a proposta de cancelar da lista segue exigindo o cancelamento dito, e a da pergunta direta segue aceitando o sim. O ramo novo só vale para proposta que não é de cancelar.
- **Fala que cita cancelar só confirma com o sim antes** (`bvgCancelarSemSimAntes`). A oração do cancelar é o verbo com até duas palavras antes dele, ou com a palavra que o antecede com vírgula; vale a primeira da fala. O sim só conta se vier antes dela: "sim, e pode cancelar o de quinta", "sim, pode cancelar o do dia 03 e pôr no dia 05", "pode marcar, qualquer coisa eu cancelo", "sim, tem taxa de cancelamento?". Sem ele ("o do dia 03/12 pode cancelar", "ok, cancela esse", "pode cancelar mesmo", "só cancela por favor", "cancela o de quinta por favor"), nenhuma ferramenta reivindica proposta que não é de cancelar: o `bvGNormalizar` marca `sim_no_cancelar` e deixa nas ações só as de cancelar. A proposta de agendar, de sequência, de remarcar ou de trocar **segue pendente**, nada é lido nem escrito, e a fase 2 devolve uma pergunta fechada com as duas saídas (confirmar o resumo, ou cancelar), contada em `falhas_agente` (`graces|sim_so_no_cancelar`). A orientação não manda chamar `cancelar` nesse turno: manda perguntar, e só ir direto ao `cancelar` quando a fala já diz com todas as letras que é só para cancelar. Com a proposta de agendar ainda pendente, o `cancelar` que vier (nesse turno ou no seguinte) converte, como acima. Com a proposta vencida a resposta é `proposta_expirada`, que manda refazer o resumo. Para isso a consulta do `Contexto` devolve, na `info` da proposta, a ação e se ela ainda vale. É a última volta desta regra por frase (decisão de 28/11): o que ela não alcança está em "Limites", com os números. A regra vale para todos, com ou sem outro agendamento ("Ajuste de 28/11 à noite", abaixo).
- **Um mapa de ações e uma validade só.** O `bvGNormalizar` devolve `acoes` (de `BVG_ACOES`) e o nó `Contexto` reivindica por `$json.in.acoes`; o literal que o nó repetia saiu. Na consulta, a validade da proposta pendente está escrita uma vez (`v`) e serve à reivindicação, à `info` e à `pendente`; a reivindicação continua conferindo na própria linha o estado, o contato, o turno e a ação, que é o que a mantém atômica. O radical de cancelar e de desmarcar também ficou numa escrita só (`BVG_RAD_CANC`), com as expressões de 27/11 idênticas às de antes (conferidas pela fonte).
- **Depois do cancelamento, nada ficou reservado** (`bvgFeito`). A orientação da escrita diz que nenhum horário ficou reservado nem aguardando confirmação, que o agente não pergunta se confirma um horário visto antes e que marcar exige `horarios_livres` de novo. Só sai depois de cancelamento (de um ou de vários).
- **Outro serviço na hora do próprio agendamento** (`horarios_livres`). Quando a hora pedida é a de um agendamento de outro serviço que o cliente já tem no dia e ela não está na lista, a ferramenta devolve `mesmo_horario`: trocar o serviço mantendo o horário só a equipe faz, e as opções são passar para a equipe ou outro horário. Nesse caso não vem `ja_tem_no_dia` ("um serviço a mais"). A troca no lugar não existe por aqui: o `PUT` da Graces não troca serviço, e a troca grava o novo antes de apagar o antigo.
- **Aviso de duplicidade para qualquer agendamento futuro** (`bvgJaTem`; decisão do dono em 28/11, que revê a de 18/11). Vale o agendamento do mesmo dia; sem ele, o do mesmo serviço; sem ele, qualquer futuro. Em cada degrau, o mais próximo do dia pedido (quem tem série semanal de corte e pede um corte a mais ouve o da semana vizinha, não o primeiro da série). Sem prazo e sem parâmetro novo. A pergunta continua sendo de sim ou não ("posso confirmar mais este?"; o sim confirma). A orientação passou a dizer o caminho da troca que o código sabe: mesmo serviço, `reagendar`; outro serviço, `agendar` com `substitui_id_opcao_agendamento`; e "não chame cancelar". Se o modelo chamar `cancelar` mesmo assim, a conversão acima leva ao mesmo resultado. Na sequência (vários serviços) a orientação é a de antes.

### Quando não converte

Segue o cancelamento de sempre, com a lista "Remarcar / Cancelar mesmo":

- sem proposta pendente, ou proposta vencida: mais de 30 minutos sem retomada (a consulta não a devolve);
- proposta que não é de um agendamento só: sequência, remarcação, troca ou cancelamento. Quem recusa a remarcação convertida e pede o cancelamento num turno seguinte recebe a lista;
- cancelamento de vários de uma vez (`id_opcoes_agendamentos`);
- proposta de outro cadastro do mesmo telefone;
- o mesmo início do agendamento (não há "de ... para ...");
- busca de horário feita neste turno, com a proposta de turno anterior;
- proposta sem os dados do horário, ou agendamento sem id ou sem serviço no estado;
- proposta pelo pacote para o mesmo serviço de um agendamento avulso: remarcar manteria o avulso, e o resumo anterior dizia "abatido do seu pacote";
- outro serviço aguardando o sim e agendamento do pacote: a troca ficaria com a equipe, e o cliente pediu cancelar. Sai o cancelar de sempre, que já avisa do pacote e, no "Cancelar mesmo", passa para a equipe.

### O que as revisões mudaram

A primeira revisão independente não achou escrita sem o sim a um resumo, mas achou regressões funcionais. Conferidas uma a uma e corrigidas no segundo commit:

- **A regra "fala que cita cancelar não confirma" era larga demais.** Valia para `agendar` e `reagendar` e para qualquer menção. Diante de um resumo de remarcar, "isso, cancela o do dia 03 e fica o de 28" era recusada com a orientação de chamar `cancelar`, que devolvia a lista de cancelamento: o mesmo dano que a entrega queria evitar. E confirmações que só citavam cancelamento ("pode marcar, qualquer coisa eu cancelo") eram recusadas. O segundo commit passou a regra para o agendamento novo e para o sim fora da oração do cancelar; a segunda revisão a levou à forma atual.
- **Proposta de agendar do mesmo turno** e **duas chamadas de `cancelar` no mesmo turno:** convertem e repetem o resumo, como descrito acima.
- **Agendamento do pacote com outro serviço aguardando o sim:** deixou de responder `pacote_equipe` ("trocar o serviço...") a quem pediu para cancelar.
- **O mais próximo em cada degrau do aviso de duplicidade,** e não o primeiro da lista.
- **Um mapa de ações e uma escrita do radical;** saíram duas linhas redundantes da conversão.
- **Testes para os ramos que a revisão achou sem cobertura:** a orientação do cancelamento só depois de cancelamento, `mesmo_horario` com a hora ocupada por outra pessoa, as formas "cancele", "cancelem", "cancelo" e "desmarque", o agendamento sem id ou sem serviço e a sequência no aviso de duplicidade.

Um cenário dessa revisão não se confirmou como regressão: "sim, pode cancelar o do dia 03 e deixa no dia 05" já não confirmava antes da entrega, porque "deixa" conta como desistência na regra do sim desde 19/11.

A segunda revisão achou que a correção tinha caído para o outro lado, e o terceiro commit adotou a regra medida no protótipo dela:

- **Resumo de remarcar convertido executava com resposta que pedia só cancelar** ("pode cancelar mesmo", "só cancela por favor", "quero só cancelar": 19 de 27 respostas), e o sim de cortesia depois do verbo ("cancela o de quinta por favor") criava o agendamento novo sem sim a ele. Agora o sim só vale antes da oração do cancelar, para qualquer proposta que não é de cancelar, e a recusa é a pergunta fechada.
- **Sequência aguardando o sim.** A orientação "chame cancelar" levava à lista, que substituía a sequência. Com a pergunta fechada a sequência segue pendente e o sim a ela a executa. A correção de uma linha sugerida (a sequência executar com "pode cancelar o de quinta", como antes da entrega) não foi aplicada: a regra é a mesma para toda proposta que não é de cancelar.
- **Resposta depois de 30 minutos.** A recusa dizia "segue aguardando" para uma proposta vencida e mandava chamar `cancelar`, que não convertia. Agora a vencida devolve `proposta_expirada` (refazer o resumo), e a `pendente` usa a validade da fase 2, com a retomada.
- **Testes e redundâncias:** a vírgula sem espaço ("ok,cancela"), a fala com dois verbos de cancelar, e saíram a conferência do sim e a guarda da fala de dentro da regra.

### Ajuste de 28/11 à noite: a pergunta de quem não tem outro agendamento

Achado de uma revisão integrada, com a entrega já em PROD: cliente **sem nenhum outro agendamento**, diante do resumo de um agendamento novo, respondia "se precisar eu desmarco depois, pode confirmar" ou "qualquer coisa eu cancelo, pode marcar". Antes da entrega isso confirmava; com a regra do sim antes do cancelar passou a devolver a pergunta fechada, que perguntava "se é para cancelar o que ele já tem" a quem não tinha nada marcado.

- **Decisão: a ressalva de cancelar antes do sim custa uma pergunta para todos.** A regra de reivindicação continua exatamente a de 28/11, com ou sem outro agendamento: é o lado seguro. O dono tinha aprovado liberar a confirmação para quem não tem outro agendamento; as três variantes dessa liberação foram medidas e descartadas, porque cada uma deixava uma fala criar agendamento sem consentimento. Entre uma pergunta a mais e um agendamento que o cliente não pediu, ficou a pergunta.
- **O que mudou: só o texto da pergunta.** Com os futuros da conversa lidos e vazios (`pedido.futuros = []`) e a proposta de agendar ou de sequência, a pergunta fechada passa a ser "confirma este agendamento novo ou desistiu dele?" (resposta em uma palavra: sim ou não), sem falar em cancelar o que ele já tem nem mandar chamar `cancelar`. A orientação diz o que fazer com as duas respostas: com o sim, confirmar; com o não, não chamar ferramenta de escrita, dizer que nada foi marcado e oferecer outro horário. Com outro agendamento, com os futuros ausentes, nulos ou em outro formato, e diante de remarcar e de trocar, o texto é o de antes. Nada muda na consulta do `Contexto`, na entrada nem no que é reivindicado.

Limites deste ajuste: `futuros = []` também é o que a conversa guarda quando a leitura da agenda falhou na identificação; nesse caso quem tem outro agendamento recebe a pergunta "confirma ou desistiu", sem a saída de cancelar o outro (nada é escrito; a orientação diz "a conversa não leu outro agendamento", sem afirmar que não existe). Depois de um "desisti", a proposta segue pendente até vencer ou ser substituída, como em qualquer resumo recusado.

As três variantes de liberação, para quem tem os futuros lidos e vazios diante de agendar ou sequência (nenhuma publicada):

| Variante | Confirmava | Fala que criava agendamento sem consentimento |
|---|---|---|
| `5041989` | Qualquer fala com sim | "quero só cancelar", "ok, cancela esse" |
| `dbfde20` | O sim fora da oração do cancelar | "cancela por favor", "só cancela por favor", "cancela mesmo, ok" (8 de 26 falas de quem pede cancelar) |
| `680a1d6` | O sim que nomeia o ato (confirmar, marcar, agendar), fora da oração | "cancela esse, marca outro", "cancela esse e agenda outro dia" |

Na bateria da revisão integrada (73 falas por situação; 59 confirmações legítimas, 6 ambíguas e 8 não-confirmações), as variantes devolviam 6, 3 e 3 das 6 legítimas perdidas, só na situação sem outro agendamento. Com o que ficou, as três situações (sequência sem outro agendamento, agendar novo com outro, remarcar) dão o mesmo de 28/11: 44 legítimas executam (antes da entrega, 50), nenhuma ambígua (antes, 5) e nenhuma não-confirmação (antes, 1). Nenhuma fala muda de desfecho em relação a 28/11.

### Testes

- `tests/graces.test.js`, bloco "cancelar com agendar pendente": a remarcação e a troca (resumo, dados, nenhuma chamada à Graces, nenhuma lista); o horário sempre da proposta, com id de horário ou de sequência na chamada; cada caso em que não converte; as barreiras (barbeiro só da equipe no agendamento e no horário, pacote, TESTE, escrita desligada, série, `rec`); o sim por `reagendar`, `agendar` e `cancelar` até o `PUT`, e a troca, pelas três, até o `POST` e o `DELETE`; as 7 frases que citam cancelar diante da remarcação; o cancelamento dito, sem sim, diante da proposta convertida; a proposta de cancelar da lista com o sim genérico; as marcas (`sim_geral`, `sim_no_cancelar`, `acoes`) não entram de fora; as frases com o sim só na oração do cancelar e as que têm sim fora dela; a recusa com a proposta ainda pendente; a proposta do mesmo turno, a ordem inversa e as duas chamadas de `cancelar`; o aviso de duplicidade (outro dia e outro serviço, o mais próximo em cada degrau, série semanal, sequência, o caminho da troca por caso) e o encontro dele com a conversão; a orientação do cancelamento depois de cada tipo de escrita; `mesmo_horario` e os controles.
- `tests/test_workflows_agente.py`: o texto da consulta do `Contexto` (os mesmos 7 parâmetros, nenhum nó novo) e os nós `Normalizar`, `Planejar` e `Efeitos` renderizados e executados: a linha do `Contexto` com `pendente` vira a proposta de remarcar gravada como `reagendar`, também com a proposta do mesmo turno; sem a coluna, a lista; o sim pelo `cancelar` revalida o horário no barbeiro de teste. A expressão de parâmetros do nó, renderizada e avaliada com a saída do `Normalizar`, entrega no 5º parâmetro o mesmo texto que o nó trazia escrito, nas três operações; vazio na fase 1; e sem `agendar` quando o sim só existe na oração do cancelar.
- Mutação: 109 mutações, uma por regra, todas derrubadas por `tests/graces.test.js` e `tests/test_workflows_agente.py`. No ajuste de 28/11 à noite: 17 mutações nos ramos que ficaram (8 no texto da pergunta de quem não tem outro agendamento, 9 na marca do registro sem lastro), todas derrubadas; o texto novo e o de antes têm teste em `tests/graces.test.js` (futuros vazios, ausentes, nulos, em outro formato e com agendamento; agendar, sequência, remarcar e trocar).
- Banco do TESTE (28/11), em transação desfeita, com a consulta do terceiro commit: proposta válida de turno anterior é reivindicada com as ações inteiras e não é com as ações vazias (segue `pendente`; a `info` traz a ação e `valida` verdadeiro); com 31 minutos sem retomada não é reivindicada, `valida` vem falso e `pendente` nula; com retomada há 10 minutos é reivindicada e `pendente` vem preenchida; retomada anterior à proposta não vale; no próprio turno não é reivindicada e `pendente` vem com `mesmo_turno` verdadeiro; mensagem anterior à pergunta não reivindica; proposta de outro contato não devolve nada. No plano da consulta final, `v` é uma busca por `propostas_pendente_unica_idx` e a `pendente` é uma leitura de `v`, sem segunda passada em `propostas`; os 8 casos acima dão o mesmo resultado antes e depois dessa troca. Com o mapa do primeiro commit: `cancelar` reivindica `reagendar` e `trocar_servico`, `reagendar` reivindica `trocar_servico`; `cancelar` e `reagendar` não reivindicam `agendar`, e `agendar` e `reagendar` não reivindicam `cancelar`.
- Os 27 cenários turno a turno das duas revisões (C1 a C19 e D1 a D8), com o simulador delas adaptado ao contrato do nó (a pendente do mesmo turno, a reivindicação por `acoes`, a `info` com a ação e a validade). Os que terminam com um horário apagado e nenhum novo têm, todos, o modelo do roteiro chamando `cancelar` e o cliente tocando em "Cancelar mesmo": o "não, só cancela" (é o pedido), a frase com "deixa" (igual antes da entrega), três em que o roteiro chama `cancelar` logo depois da pergunta fechada ou da proposta vencida, contra a orientação (a resposta que aceita a remarcação sem o sim antes, a de 31 minutos e a da sequência), e o do segundo `cancelar` de outro agendamento no mesmo turno (em "Limites").
- As baterias de frases da segunda revisão, rodadas na versão final (números em "Limites").
- Não medido com o modelo nesta entrega: a conversa do caso no TESTE, com o agendamento prévio no barbeiro de teste.

### Limites

- **Proposta com mais de `proposta.validade_min` (30 minutos) e sem retomada não converte** e não é mais confirmável: a fase 2 manda refazer o resumo. Se o modelo for direto ao `cancelar`, sai a lista de cancelamento, como antes da entrega, e a orientação do cancelamento diz que nada ficou reservado.
- **Duas validades para "proposta pendente":** a da consulta do `bv-graces` (30 minutos, ou até 12 horas depois de uma retomada; vale para a reivindicação, para a `info` e para a conversão) e a da linha "Confirmação pendente" do contexto do agente, que não tem validade. O modelo pode ver como pendente uma proposta vencida. Não unificado nesta entrega.
- **A conversão ressuscita um resumo de que o cliente desistiu.** A proposta recusada na entrada ("deixa, não quero mais esse horário") continua pendente por até 30 minutos. Se ele pedir, nesse intervalo, para cancelar o outro agendamento, sai "Remarcar ... para" o horário que ele tinha recusado; o mesmo vale quando houve uma busca nova num turno intermediário (a guarda só olha a busca do turno corrente). Nada é escrito sem o sim a esse resumo, que diz as duas pontas. Custa uma pergunta: o "não, só cancela" segue para a lista de cancelamento.
- **Sequência aguardando o sim não converte.** "Pode cancelar o de quinta" diante do resumo de uma sequência não a executa: ela segue pendente e o agente pergunta se confirma ou se é para cancelar. Se o `cancelar` vier, a lista de cancelamento a substitui e a sequência tem de ser buscada de novo. "Sim, e pode cancelar o de quinta" a executa, como antes, e o cancelamento vem depois.
- **Ordem inversa no mesmo turno** (`cancelar` e depois `agendar` fase 1): o `cancelar` sai com a lista (ainda não há proposta) e o `agendar` seguinte a substitui pelo resumo do horário novo, com o aviso de que o cliente já tem o outro. Nada é apagado; o pedido de cancelar fica para a resposta do cliente a esse resumo, e aí converte. O horário só resolve nessa ordem se `meus_agendamentos` guardou a lista de horários; sem isso o `agendar` devolve `opcao_desconhecida` e fica a lista de cancelamento, como antes da entrega.
- **A ressalva de cancelar antes do sim custa uma pergunta, para todos:** "se precisar eu desmarco depois, pode confirmar" e "qualquer coisa eu cancelo, pode marcar" recebem a pergunta fechada (6 das 59 confirmações legítimas da bateria), com ou sem outro agendamento, e também diante de remarcar e de trocar. Por decisão: as variantes que liberavam essa confirmação criavam agendamento sem consentimento ("Ajuste de 28/11 à noite").
- **"Sem outro agendamento" é o que a conversa leu, e só muda o texto da pergunta.** Cliente recém-cadastrado na conversa (os futuros não são lidos) e conversa em que a identificação falhou recebem a pergunta de sempre, que fala em "cancelar o que ele já tem". O agendamento do barbeiro de teste em PROD e o que a equipe marcou depois da leitura não aparecem nos futuros: a conversa os trata como "sem outro" e pergunta só se ele confirma ou desistiu.
- **Aviso de duplicidade com agendamento de outro cadastro do mesmo telefone:** `escolher_cliente` não relê `pedido.futuros`, então o aviso (e o texto da pergunta fechada) podem olhar os agendamentos do cadastro lido antes.
- **A mesma fala com desfecho diferente conforme a pontuação ou a rajada:** "Sim" e "E cancela o de quinta" em mensagens separadas chegam unidas por espaço ("Sim E cancela o de quinta") e não confirmam; "sim, e cancela o de quinta" confirma.
- **A regra do sim antes da oração do cancelar é uma aproximação, e parou aqui** (decisão de 28/11). Medido na versão final com as baterias da segunda revisão:
  - *Diante de "você já tem corte em 03/12, posso confirmar mais este?"* (64 frases). Das 38 que só falam de cancelar o outro, 2 ainda criam o agendamento novo: "certo, pode cancelar o de quinta" e "beleza, então cancela o de quinta" (o sim vem antes; eram 32 antes da entrega). Das 10 que recusam o novo, nenhuma o cria (eram 9). Das 16 que confirmam o novo, 4 custam uma pergunta: "sim cancela o outro", "marca e cancela o outro", "confirma e desmarca o outro" e "sim" seguido de "cancela o de quinta" em outra linha.
  - *Diante do resumo de remarcar convertido* (43 frases). Das 27 que pedem só cancelar, 1 ainda executa a remarcação: "tá, mas eu só queria cancelar" (eram 19). As 4 ambíguas ("pode cancelar", "ok cancela", "sim, cancela") viram pergunta. Das 12 que aceitam, 10 executam e 2 custam uma pergunta.
  - *As 7 respostas que citam cancelar e aceitam a remarcação* (primeira revisão): 4 executam; "isso, cancela o de quinta e passa pra sábado", "isso, cancela o do dia 03 e fica o de 28" e "ok, desmarca aquele e põe nesse" custam uma pergunta, porque a palavra de sim está colada ao verbo pela vírgula.
  - *As 20 confirmações que só citam cancelamento:* 19 confirmam, como antes da entrega. *A lista "Remarcar / Cancelar mesmo":* só o cancelamento dito executa, como em 27/11.
  - Fora do alcance: mais de duas palavras entre o sim e o verbo ("pode por favor cancelar" confirma o agendamento novo); sem o verbo ("pode, e tira o de quinta", "sim, apaga o do dia 03") e com erro de grafia sem o radical ("pode cansela") nada muda.
  - Quem responde de novo à pergunta fechada sem um sim separado ("marca e cancela o outro") recebe a pergunta outra vez; a orientação pede a resposta em uma palavra. A pergunta fechada repetida fica fora do alcance da regra do laço (revisão integrada de 28/11).
- **A pergunta fechada é orientação para o modelo.** Se ele chamar `cancelar` no mesmo turno em vez de perguntar, sai a lista de cancelamento (a proposta de remarcar, de trocar ou de sequência é substituída) ou, com a proposta de agendar ainda pendente, a conversão. Nada é apagado sem o toque em "Cancelar mesmo".
- **"Cancelar" em resposta à pergunta fechada sobre remarcar ou trocar leva à lista "Remarcar / Cancelar mesmo".** Resumo convertido, "pode cancelar mesmo", pergunta fechada, "cancelar", `cancelar` com o agendamento, lista, toque: é a terceira pergunta seguida para quem já disse cancelar duas vezes. Nada é escrito errado.
- **Segundo `cancelar` de outro agendamento no mesmo turno** ("pode cancelar o do dia 03 e o do dia 10"): o primeiro converte; o segundo, de outro agendamento, devolve a lista e substitui a convertida. No "Cancelar mesmo" sai só o segundo; o primeiro fica e o horário novo não é criado. Raro; só o mesmo agendamento repete o resumo.
- **"Pode remarcar" com o modelo chamando `cancelar`** com o `proposta_id` para na entrada (`cliente_nao_confirmou`, pela regra do cancelar para "remarcar"); a proposta segue pendente e o caminho é `reagendar`.
- **O aviso de duplicidade sai em todo agendamento novo de quem já tem horário,** inclusive para quem tem série semanal ou marca para duas pessoas no mesmo número. Custa uma frase; o sim continua confirmando. Um agendamento lido no começo da sessão e que já passou pode ser citado ("você já tem corte em ..."): a linha de contexto filtra pelo relógio, o aviso não. Já acontecia com o mesmo serviço; agora vale para qualquer um.
- **`mesmo_horario` é orientação para o modelo,** detectada em código. Com a hora do agendamento livre com outro barbeiro (busca com `qualquer`), a busca segue ao resumo como antes, com o aviso de duplicidade.
- **Fora desta entrega, por decisão do dono:** as regras do barbeiro que só a equipe agenda (cancelar o agendamento dele segue liberado, e quem é cliente dele só pelo agendamento futuro não é reconhecido depois de cancelar) e a barreira de saída para horário afirmado sem escrita.

## Registro da afirmação de dia e hora sem lastro na agenda (28/11)

PROD, 25/11: o agente respondeu "Recebi sua confirmação para sábado, 28/11, às 09:20" sem nenhum agendamento criado (o caso da seção acima). Não havia nada em código que conferisse uma afirmação de escrita. Por decisão do dono (28/11), o primeiro passo é **só registrar**: o texto que o cliente recebe não muda em nada. O dono decide se barra depois, com o número de falsos positivos de PROD. A regra foi ajustada por uma revisão independente antes de entrar em PROD, porque mudá-la depois zera a medição.

### O que é registrado

- **A frase.** Uma frase da resposta que afirma (agendado, marcado, remarcado, confirmado, reservado, anotado, e as formas "agendei", "marquei", "anotei"..., "recebi sua confirmação", "te esperamos"), sem "?" e sem negação, e que cita **dia** (`DD/MM`) **e hora** (`09:20`, `9h20`, `16h`) nela mesma. A conta é feita sobre o texto que sai para o cliente, depois da composição, não sobre o que o modelo escreveu.
- **As formas de cancelar ficam de fora** ("cancelado", "cancelei", "desmarquei"). Cancelamento afirmado e não feito nunca marcaria (o agendamento que continua na agenda é lastro), e o verdadeiro fora do lastro só daria falso positivo. A frase que cancela um e confirma outro continua avaliada, por "confirmado".
- **O par.** Cada hora da frase pertence ao dia mais próximo dela (contando as palavras entre os dois; no empate, o dia que vem antes). Dia sem hora não é avaliado, e o par registrado é sempre um par que o agente disse. O dia tem lastro quando uma das horas ditas para ele tem (a hora de chegar ou de terminar não vira registro).
- **O lastro.** O par tem de estar em um destes:
  - os agendamentos futuros que a conversa conhece (`pedido.futuros`, relidos depois do turno: cada escrita da conversa e cada `meus_agendamentos` os atualizam);
  - as escritas executadas no último dia, pelos dados da proposta (o horário novo, o antigo da remarcação ou da troca, o cancelado e cada item de uma sequência), não pelo texto do resumo;
  - os horários com mensagem programada e não cancelada (confirmação, lembrete, pós-atendimento), que cobrem o que a equipe marcou pelo sistema e a conciliação já viu. Das mensagens já enviadas, só não vale a do agendamento que o próprio agente cancelou ou remarcou (motivos `cancelada_agente` e `reagendada`, gravados pelo `bv-graces`); os outros motivos (`recusada`, `junto`, `graces_falhou`, `incerto`) são de agendamento que existe;
  - os pares de dia e hora que a equipe escreveu na conversa.
- **O registro.** Uma linha em `falhas_agente` por turno: `tipo = 'agente'`, `motivo = 'agente|sem_lastro'`, `contato_id` e, em `code`, só o par citado (por exemplo `28/11 09:20`). Nenhum texto do cliente nem do agente vai para a tabela: a consulta só aceita o formato `DD/MM HH:MM`.
- **`operacao` separa duas populações.** `com_proposta` quando o agente tem uma proposta de agendar, remarcar ou trocar aguardando o sim: criada neste turno, ou pendente de um turno anterior na mesma sessão (a condição em que a linha "Confirmação pendente" aparece no contexto dele). É a população "declarou feito o que só propôs". Nulo no resto: a população principal só tem turno sem proposta pendente diante do agente. O valor é fixo na consulta. Os resumos que as ferramentas devolvem não marcam: citam dia e hora, mas não afirmam, e o "você já tem..." tem lastro nos futuros. **A regra mudou em 28/11 à noite,** poucas horas depois de a medição começar: até ali `com_proposta` só valia para a proposta criada no próprio turno, e a pergunta fechada ("o horário de 05/12 às 09:20 está reservado aguardando a sua confirmação. Você confirma este novo ou é para cancelar o de quinta?"), dita com a proposta pendente de um turno anterior, caía na população principal como se fosse uma afirmação falsa. Os registros de antes dessa mudança com `operacao` nula podem ser desse tipo.

Fica de fora: a resposta trocada pelo laço (o texto não sai) e a frase sem dia e hora.

### Como foi feito

- `workflows/shared/agente.js`: `bvCitados` (os pares ditos), `bvLastro` e `bvSemLastro`, funções puras que só leem. Reusam `bvFrases`, a leitura de dias do `bvCompor` (a expressão virou uma constante só, `BV_DDMM`), `bvNegou` e `bvAvisaEscrita` (`BV_ESCRITA_FEITA` e `BV_FIZ`). As duas formas a mais ("anotado", "recebi sua confirmação") ficam numa expressão à parte, e as de cancelar são tiradas da frase antes da conta, porque `BV_ESCRITA_FEITA` decide texto no `bvCompor` e o texto não pode mudar.
- `workflows/sub/entregar-rajada.json`, só parâmetros de quatro nós que já existiam; nenhum nó, ligação, configuração ou chamada nova:
  - `Reler opcoes` devolve também `futuros`, `escritas` e `lembretes` (sem repetir o horário), na mesma consulta, e `proposta_pendente` (há proposta pendente do contato que não é de cancelar, de qualquer turno; pelo índice `propostas_pendente_unica_idx`). O `proposta_nova`, que o `Compor` usa para decidir texto, não mudou;
  - `Compor` calcula a marca sem tocar na saída (qualquer erro na conta vira "sem marca") e a põe em campos à parte, `sem_lastro` e `com_proposta`, só quando o texto composto é o que sai;
  - `Saidas` leva a marca adiante (é o nó que roda em todo caminho que conclui o turno; o `Compor` não roda na contingência, no só mídia, no limite por hora nem no silêncio);
  - `Concluir turno` grava o registro na mesma instrução, só quando o turno concluiu agora.
- `scripts/smoke-agente.py` e `scripts/smoke-mensagens.py`: a contagem de falhas por contato deixou de contar o registro (não é falha). A suíte de validação não conta `falhas_agente`.

### Como ler

```sql
-- o que foi registrado e o que o agente disse no turno (a saída é gravada logo antes da conclusão)
SELECT f.criado_em, f.contato_id, f.code AS par_sem_lastro, f.operacao,
  (SELECT string_agg(m.conteudo, ' | ' ORDER BY m.id) FROM mensagens m
    WHERE m.contato_id = f.contato_id AND m.direcao = 'saida'
      AND m.criado_em BETWEEN f.criado_em - interval '3 minutes' AND f.criado_em) AS resposta
FROM falhas_agente f
WHERE f.motivo = 'agente|sem_lastro' AND f.criado_em > now() - interval '7 days'
ORDER BY f.criado_em;
```

Para cada linha, o falso positivo é a afirmação verdadeira (o horário existe na Graces) que o lastro não alcançou; o acerto é a afirmação sem agendamento. Conte as duas populações separadas: `operacao IS NULL` (turno comum) e `operacao = 'com_proposta'` (turno do resumo). Desde o ajuste de 28/11 à noite, `com_proposta` vale para proposta pendente de qualquer turno da sessão, então é nela que cai o "declarou feito sem escrever" (resumo aguardando, o cliente diz sim, o agente responde "agendado" sem executar), junto com a simples reafirmação do resumo: para decidir a barreira, leia o texto de cada linha de `com_proposta`, não só a população principal. O alerta à equipe (`bv-alerta`) conta só `motivo = 'agente_falhou'`: o registro novo não dispara aviso.

### Testes

- `tests/agente.test.js`: os 14 casos do protótipo da análise (com as duas frases reais); as formas que afirmam e as que não; as de cancelar fora da conta; pergunta e negação; só a frase que afirma e cita o par; as formas e os limites da hora (24h, minuto 60, número colado em outro); o par pelo dia mais próximo (horas trocadas entre os dias, dia sem hora, hora antes do dia, o mesmo dia em outro mês); a hora de chegar; cada fonte do lastro (o instante só desde o começo do texto, os pares ditos pela equipe); entradas estranhas; e a leitura dos dias do `bvCompor` igual à de antes.
- `tests/graces.test.js`: os resumos que as ferramentas devolvem de verdade (agendar com aviso de duplicidade, remarcação e troca convertidas, com e sem pacote, cancelamento, sequência, vários de uma vez), em sete redações do pedido de confirmação cada um: nenhum marca. O texto final das escritas tem lastro nos dados da própria proposta.
- `tests/test_workflows_agente.py`: as consultas do `Reler opcoes` e do `Concluir turno` comparadas com literal; os nós `Compor` e `Saidas` renderizados e executados (a frase real marca `28/11 09:20`; com lastro e sem lastro a saída é a mesma, byte a byte; turno com proposta marca com `com_proposta`; laço, texto trocado no turno de retorno e valores estranhos não marcam nem derrubam o nó); a expressão de parâmetros do `Concluir turno` avaliada (quatro parâmetros sempre); a consulta do alerta presa em `agente_falhou`; e o filtro dos smokes.
- Mutação: 69 mutações nos ramos novos, todas derrubadas.
- Ajuste de 28/11 à noite (`com_proposta` com a proposta pendente de turno anterior): o nó `Compor` renderizado com a pergunta fechada e com "Agendado ...! Posso ajudar em algo mais?", com e sem proposta pendente, na sessão em curso e em sessão nova; a consulta do `Reler opcoes` no banco do TESTE (pendente de turno anterior, deste turno, de cancelar, executada, substituída), pelo índice `propostas_pendente_unica_idx`; e o `Compor` do `d25f748` contra o novo em 1.704 execuções: a saída, o laço e o par registrado são iguais, e só a marca `com_proposta` muda (250 execuções, as de proposta pendente de turno anterior na mesma sessão).
- `Compor` do `24b4918` contra o novo, renderizados nos dois ambientes: 1.152 execuções (as 64 afirmações reais de PROD de 20 a 28/11 e 8 respostas de borda, com e sem lista, com e sem proposta, com e sem as colunas novas). Nenhuma diferença na saída nem no laço; só os campos da marca a mais.
- Banco do TESTE (28/11), em transação desfeita: o `Reler opcoes` devolve os futuros, só a escrita executada no último dia e, dos horários com mensagem programada, um por horário (três mensagens do mesmo agendamento saem uma vez), com os de motivo `recusada`, `junto` e `incerto` dentro e os de `cancelada_agente`, `reagendada`, cancelados e passados fora; com a varredura sequencial desligada, o plano usa `conversas_pkey`, `propostas_pendente_unica_idx`, `propostas_contato_idx` e `mensagens_agendadas_contato_idx`. O `Concluir turno` conclui e grava com o par, com `com_proposta` só quando o quarto parâmetro é `true`; conclui sem gravar com a marca nula ou com 5 mil caracteres; não grava de novo num turno já concluído.
- Nas 64 afirmações reais (arquivo local, não versionado): a regra avalia 60. Ficam de fora as 2 de cancelamento, 1 sem dia nem hora e 1 em que o dia e a hora estavam na frase seguinte. O lastro real não está no arquivo. Pela classe: 52 fecham uma escrita (agendado, remarcado) e teriam o lastro na proposta executada; das 8 vagas, 1 tem a escrita anterior no próprio arquivo (não marcaria), 1 é a frase do caso de 25/11 (marcaria, com acerto) e 6 dependem dos futuros ou do lembrete, que só o banco de PROD mostra.

### Limites

- **Não pega omissão.** No segundo caso de 25/11 ("Anotado: sábado, 28/11, às 16h") a frase era verdadeira; o defeito foi não falar do outro agendamento.
- **Só a frase que afirma e cita o par.** "Agendado! Corte adulto no sábado, 28/11, às 09:20." (a afirmação numa frase, o dia e a hora na seguinte) não é avaliada.
- **Só dia como `DD/MM` e hora com ":" ou "h".** "Amanhã às 15h", "sábado às 9", "dia 28", data com ano (`28/11/2026`), "28 de novembro" e "às 9 horas" não são lidos.
- **Negação pela regra da fala do cliente:** "não", "espera", "deixa", "calma" na mesma frase tiram a frase da conta, também quando negam outra coisa ("agendado para 28/11 às 09:20, não se atrase"). Nas 63 frases reais avaliadas na primeira versão, nenhuma caiu aqui.
- **"Serviço trocado" não é forma de afirmação lida,** nem as de cancelar.
- **Um registro por turno:** a primeira afirmação sem lastro.
- **A proposta pendente de turno anterior só muda a marca.** A mensagem é avaliada como em qualquer turno: "Agendado para 05/12 às 09:20! Posso ajudar em algo mais?", dito com a proposta ainda pendente, é registrado, como `com_proposta`. A mensagem que termina perguntando só fica de fora no turno que criou a proposta (é o resumo).
- **`com_proposta` não usa a validade do `bv-graces`** (30 minutos, ou a retomada). Essa validade é texto da consulta do `Contexto` de outro workflow, e reusá-la aqui seria copiar a regra ou criar uma função no banco. Vale a sessão: enquanto ela dura, a proposta pendente está no contexto do agente, mesmo vencida para a fase 2; em sessão nova ele não a vê, e o registro cai na população principal.
- **Leituras erradas conhecidas do par** (segunda passada da revisão): dois horários de um dia seguidos de outro dia sem hora ("em 28/11 às 09:20 e às 10:00; o de 03/12 continua" lê `03/12 10:00`); duração ou prazo lido como hora ("chegue 1h antes" vira `01:00`); e a frase de cancelamento que afirma por outra palavra ("anotado o cancelamento de 03/12 às 12:00") segue avaliada. O mês de "28/11:" não é lido como hora.
- **A população `com_proposta` superestima:** a redação do modelo que afirma no futuro ou no condicional sem terminar a mensagem perguntando ainda marca. Leia as duas populações separadas.
- **Lastro generoso, de propósito** (nesta fase interessa medir falso positivo): a escrita executada no último dia continua valendo mesmo que a equipe a tenha desfeito depois; o horário que o agente cancelou segue sendo lastro por um dia ("seu corte de 28/11 às 09:20 está confirmado", dito depois de cancelá-lo, não marca); e basta uma das horas ditas para o dia.
- **Falso positivo esperado:**
  - horário que a equipe marcou pelo sistema depois que a conversa leu a agenda e antes de a conciliação criar a mensagem programada (roda a cada `mensagens.reconciliacao_min`), ou que não gera mensagem nenhuma;
  - agendamento de outro cadastro do mesmo telefone que a conversa não leu, e o do barbeiro de teste em PROD;
  - remarcação de mais de um dia atrás citada com o horário antigo;
  - frase que afirma uma coisa e oferece ou informa outra com dia e hora: "você já tem horário marcado em 03/12 às 12:00; para 28/11 tenho 09:20 e 10:00", "no sábado, 28/11, funcionamos das 09:00 às 18:00, te esperamos", "o horário de 28/11 às 09:20 já foi reservado por outra pessoa".
- **Não é registrado** quando o envio falha no meio (o turno termina por `Concluir falhou`, mesmo com parte do texto entregue), nem em execução que morre antes da conclusão.
- **`escritas` devolve os dados inteiros das propostas do último dia** para o nó `Compor`; só os horários são lidos.

## Toque no horário agenda sem resumo (04/12)

Ordem do dono em 04/12: "Quando o cliente escolhe um horário na lista de seleção, que é a última etapa da definição do agendamento, o agendamento deve ser realizado e concluído; não deve ser feita confirmação." Até aqui todo agendamento passava por duas mensagens: o toque gerava o resumo com "Posso confirmar?", e só o sim gravava. A constituição foi emendada (princípio XI, versão 5.0.0).

### Decisões do dono

| Ponto | Decisão |
|---|---|
| Toque em um horário da lista (`horario`) ou em uma sequência (`sequencia`, cabelo e barba) | Agenda na mesma resposta, sem resumo e sem "Posso confirmar?" |
| Cliente com pacote | Agenda direto; a mensagem de agendado diz "abatido do seu pacote". Se a leitura do pacote falhar, volta o resumo |
| Cliente que já tem agendamento (decisão de 05/12) | "Se o cliente já tiver agendamento no mesmo dia ou nos próximos 3 dias, pede confirmação. Caso contrário, apenas faça o agendamento." Com agendamento do cliente no dia do novo ou nos 3 dias seguintes, mantém o resumo com o aviso e a confirmação; fora dessa janela o toque grava, e a mensagem de agendado não fala dos outros agendamentos. Revê a regra de 28/11 (qualquer agendamento futuro) só para o toque: quem tem série semanal nunca agendaria direto. Vale o que a conversa já leu e a agenda relida na hora de gravar. O número de dias é `graces.confirma_ate_dias` |
| Escolha escrita com outras palavras ou por áudio ("pode ser às 15h") | Mantém o resumo: quem liga a frase ao horário é o modelo. O texto igual ao título do item, sozinho e em resposta à lista, conta como toque mesmo digitado (o canal entrega o toque assim) |
| Horário único, ou hora pedida que a busca achou livre | Mantém o resumo (não houve escolha na lista) |
| Toque junto de outra fala no turno, mensagens cruzadas, toques em opções diferentes | Mantém o resumo (de vários toques, o do último, como antes) |
| Cliente sem cadastro, ou com vários cadastros | Mantém: primeiro o cadastro ou a escolha do cadastro; depois, o resumo |
| Remarcar, cancelar e trocar de serviço | Sem mudança: resumo e confirmação |
| Barbeiro que só a equipe agenda e cliente dele | Sem mudança: transfere |
| Desligar | `graces.agendar_no_toque: false` no ambiente e novo deploy do `entregar-rajada`: volta o resumo em todo agendamento. Não é idêntico à versão anterior: saem a gravação direta e a linha de contexto do toque; ficam os textos novos do prompt, a orientação do `feito` e o dia na mensagem da lista |

### Como funciona

Nenhum nó, ligação ou campo visível ao modelo foi criado. O modelo continua só chamando `agendar` com o id do horário; quem libera a gravação é o código.

- **Prova do toque, no fluxo (`bvToqueDireto`, `workflows/shared/agente.js`, chamada no `Preparar`).** O toque volta do WhatsApp só como o texto do título, sem dizer de qual lista. A prova exige: oferta atual de horários com o carimbo `em`; turno feito só de toques numa mesma opção, com id certo e com a hora de chegada; nenhuma mensagem cruzada (`bvCorrida`); a última mensagem do agente ser uma lista desta oferta (depois de "e amanhã?" e de uma pergunta em texto, "15:00" digitado responde à pergunta, não à lista de hoje); o título presente numa lista enviada depois de a oferta nascer e ausente de toda lista anterior do histórico (o `Ler contexto` passou a trazer os itens de cada lista, coluna `mensagens.lista`). Na dúvida não há prova. Ela só é calculada para o cliente com cadastro escolhido e que não é do barbeiro que só a equipe agenda (para os outros a ferramenta pede o cadastro ou transfere, como antes). O resultado, `"<id>@<em>"`, vai à ferramenta `agendar` pelo campo `toque`, por expressão do fluxo, como o `texto_cliente`.
- **Conferência na ferramenta (`bvgTocou`, `workflows/shared/graces.js`).** O id pedido pelo modelo tem de ser o tocado, e a oferta guardada, a mesma (`em`). Também exige os agendamentos futuros lidos na conversa, nenhum deles na janela da confirmação, e nenhuma tentativa direta anterior no turno (`pedido.direta`).
- **Janela da confirmação (`bvgNaJanela`, uma função só).** Seja D o dia do agendamento novo (na sequência, o dia dela). Está na janela o agendamento do cliente com data de D a D+3, em dias de calendário de São Paulo; o de D-1 e o de D+4 ficam fora. A mesma função decide na fase 1, sobre os futuros da conversa, e na hora de gravar, sobre a agenda relida. O aviso de duplicidade do resumo (`bvgJaTem`, qualquer agendamento futuro) não mudou nos caminhos que passam pelo resumo.
- **Agenda do cliente relida na hora de gravar.** Os futuros da conversa podem estar vazios por falha de leitura na identificação, ou velhos (escrita sem resposta num turno e toque em outro horário no seguinte). No caminho direto a agenda do cliente é lida no estágio da revalidação (no agendar simples já era a linha de base; na sequência é uma chamada a mais): com agendamento dele na janela (olhando a agenda inteira, não só os 10 que a conversa guarda), ou sem a leitura, nada é gravado (`confirmar_antes`), os futuros da conversa são atualizados e a ferramenta manda chamar `agendar` de novo, que sai pelo resumo com o aviso.
- **A fase 1 encadeia a fase 2.** Depois de todas as barreiras da fase 1 e da leitura do pacote, a proposta segue por `bvgFase2` e `bvgPassoEscrita` inteiros, na mesma chamada: as barreiras da fase 2, a revalidação do horário, a seção do pacote relida, a verificação da escrita sem resposta e o conjunto parcial são os de sempre. Nenhuma lógica de escrita foi copiada.
- **Persistência.** A proposta nasce no `Persistir` já no estado final (`executada`, `falhou`, `incerta` ou `parcial`), com o turno do toque, e não devolve `proposta_id`. O `Substituir pendente` encerra um resumo antigo que estivesse aguardando o sim. Sem migração: os estados e a coluna já existiam.
- **Novo toque idempotente.** Se o horário não está mais livre porque o agendamento do próprio cliente já está nele (execução interrompida depois da escrita, ou resposta incerta), o toque termina como feito, sem segundo `POST`.
- **Prompt.** A regra central passou de "resuma e peça a confirmação" para "chame `agendar`; se vier `feito`, está gravado; se vier `aguardando_confirmacao`, mande o resumo". No turno do toque comprovado, uma linha de contexto diz que o toque é a escolha final e manda chamar `agendar` (para horário de busca de remarcação, manda `reagendar`, com resumo). Sem a prova a linha não sai: é o caso do cliente do barbeiro que só a equipe agenda e do cliente sem cadastro. As descrições de `reagendar` e `cancelar` não mudaram.
- **A lista diz o dia.** Sem o resumo, o que o cliente lê antes de tocar é a mensagem da lista. Quando o texto do modelo não cita a data da oferta, o `bvCompor` acrescenta, antes da pergunta, "Horários de {serviço} para {dia da semana}, {DD/MM}." (o serviço só quando a oferta o traz). Vale para `horario` e `sequencia`.

### Garantido em código e o que depende do modelo

| Ponto | Em código | Depende do modelo |
|---|---|---|
| Gravar sem o sim | Só com a prova do toque do fluxo, conferida na ferramenta; o modelo não tem campo para pedir | Chamar `agendar` no turno do toque (se não chamar, nada é gravado) |
| Qual horário é gravado | O id tem de ser o tocado e a oferta, a que o cliente viu | Nada |
| Duplicidade | Com agendamento do cliente no dia do novo ou nos 3 dias seguintes entre os futuros da conversa, ou sem eles lidos, sai o resumo com o aviso. Na hora de gravar a agenda do cliente é relida: com agendamento nessa janela, ou sem a leitura, nenhum `POST`. Fora da janela o toque grava sem aviso (decisão de 05/12) | Chamar `agendar` de novo depois do `confirmar_antes` (sem a chamada, nada é gravado) |
| Barbeiro da equipe, cliente dele, barbeiro de teste, "2ª vez", teto diário | As barreiras das duas fases, na mesma ordem | Nada |
| Pacote | Sem a leitura do pacote não grava direto; a seção é relida na hora de gravar | Nada |
| Escrita dupla | Uma tentativa direta por turno; oferta limpa no sucesso; revalidação; novo toque idempotente | Nada |
| "Posso confirmar?" com o horário já gravado | A resposta que pergunta, pede confirmação sem "?" ("me confirma se está tudo certo"), não afirma ou não cita o dia e a hora gravados é trocada pela mensagem montada dos dados da escrita (`bvSaidaDoToque`, no `Compor`); o convite "Quer que eu já veja um horário?" não sai | O tom da mensagem, quando ela passa |
| "Agendado" sem nada na agenda, no turno do toque | Toque comprovado, nada gravado, nenhum resumo, oferta igual à do começo do turno e o texto dá o horário por certo sem lastro (afirma uma escrita, "está garantido", "te espero", ou dia e hora numa resposta sem pergunta): sai `textos.toque_sem_escrita` com a lista de horários, e o caso é registrado em `falhas_agente` (`agente|sem_lastro`, `code = 'toque'`). O texto que passa a conversa para a equipe fica como veio. Um erro nessa conta não derruba o turno: a resposta segue a do modelo | Fora do turno do toque, segue só o registro de 28/11 |
| O dia na mensagem da lista | O `bvCompor` acrescenta quando o texto não cita a data | O resto do texto da lista |
| Mensagem de agendado | Os dados vêm do `feito`: serviço, barbeiro, dia da semana, data, horário e valor ou "abatido do seu pacote" | Repetir os dados sem mudar (conferidos o dia e a hora) |
| Outro toque depois de agendado | A escrita limpa a oferta: o segundo toque chega como texto e não grava | Tratar como remarcação (linha "Ação concluída há pouco") |

### Ordem de deploy e como voltar

- **Ordem:** `bv-graces` antes do `entregar-rajada`. O `Normalizar` recusa campo desconhecido: com o `entregar-rajada` novo e o `bv-graces` antigo, todo `agendar` voltaria `campo_desconhecido`.
- **Desligar sem voltar versão:** `graces.agendar_no_toque: false` e deploy do `entregar-rajada`. O `Preparar` deixa de mandar a prova e tudo segue pelo resumo. Saem só a gravação direta e a linha de contexto do toque: os textos novos do prompt, a orientação do `feito` e o dia na mensagem da lista continuam.
- **Voltar a versão:** `entregar-rajada` antes do `bv-graces` (a ordem inversa do deploy).

### Testes

- `tests/agente.test.js`: a prova do toque (só o toque; o mesmo item duas vezes; toque com texto, áudio ou imagem; dois toques diferentes; mensagens cruzadas; título repetido em lista anterior; lista sem os itens gravados; oferta sem carimbo ou de outro tipo; texto do agente depois da lista, com o caso "e amanhã?" seguido de "15:00" digitado; mensagem sem hora de chegada), as duas linhas de contexto, a barreira de saída nos dois sentidos, o dia na lista e os textos do prompt.
- `tests/graces.test.js`: agendar e sequência gravam numa chamada; os estados finais saem em `proposta_nova`; pacote lido grava com o abatimento e pacote não lido volta ao resumo; id diferente do tocado, oferta diferente, oferta sem carimbo, agendamento na janela da confirmação (fronteiras D-1, D, D+1, D+3 e D+4, na fase 1 e na agenda relida, para agendar e sequência; série semanal dentro e fora da janela), futuros não lidos, troca de serviço, marca `rec`, segunda chamada no turno, sem cadastro, turno da busca e teto diário não gravam direto; cliente do barbeiro da equipe e barbeiro da equipe transferem, com o cliente comum de controle; a barreira da fase 2 no caminho direto; horário tomado reoferta; novo toque idempotente; agenda relida com outro agendamento ou sem leitura não gera `POST`, no agendar e na sequência (futuros vazios por falha de leitura; escrita incerta e toque em outro horário); remarcar com toque segue no resumo.
- `tests/test_workflows_agente.py`: o campo `toque` vem do fluxo e fica fora do `$fromAI`; nenhum nó nem ligação nova; as consultas do `Persistir`, do `Reler opcoes` e do `Concluir turno`; os nós `Preparar` e `Compor` renderizados e executados (chave ligada e desligada; cliente da equipe sem a linha; as duas barreiras de saída).
- Roteiros: R48 (toque que agenda numa mensagem só), R49 ("Pode confirmar" depois do toque), R50 (escolha digitada mantém o resumo) e R51 (quem já tem agendamento no mesmo dia mantém o resumo; o agendamento semeado é de amanhã às 15:00 e o pedido é para amanhã de manhã). R1 e R20 terminam no toque e, como o R48, conferem no estado a escrita e a ausência de proposta pendente; o R19 exige o agendamento no toque quando a lista sai; R27, R29 e R43 passaram a chegar ao resumo por escolha digitada.
- **Medição no TESTE:** ainda não feita. Nenhum número de comportamento do modelo nesta seção.

### Medição no TESTE (04/12)

Branch publicada na integração, com o cadastro de teste da suíte (que tem uma série semanal real aos sábados).

- **Toque comprovado, sem agendamento na janela:** agendou no próprio turno, numa mensagem só e sem pergunta, em 9 de 9 execuções (R48 quatro vezes, R49 três, R1 e R20 uma cada, pedidas para um domingo).
- **"Pode confirmar" depois do toque:** respondeu que já está feito, sem segunda escrita, em 3 de 3.
- **Toque com agendamento no mesmo dia:** saiu pelo resumo com o aviso e a confirmação (R51 e R31).
- **Hora pedida por texto:** resumo com confirmação, como antes (R19).
- **Suíte completa na versão final:** 48 de 51. R11 (áudio), R41 e R42 reprovam do mesmo jeito na `develop` anterior (96cdbc0), publicada na integração e medida em seguida: o arquivo de áudio de teste devolve 403, e o agendamento real do cadastro de teste no dia pedido muda a oferta de horários.
- **Não medido:** quantas vezes as barreiras de saída trocaram o texto do modelo; o toque junto de outra mensagem e o toque em lista antiga (a suíte não tem passo para isso; cobertos só por teste unitário).
- **Roteiros e o cliente de teste:** R48 e R49 usam um cadastro fictício da Graces, sem agendamentos (passo `cliente_limpo` da suíte; o que o roteiro marca é cancelado na limpeza), e passaram em 5 de 5 com ele. Em 05/12, R1, R19, R20 e R43 (e R40 em 07/12) passaram para o mesmo cadastro fictício, com o último atendimento semeado no pedido como o `identificar_cliente` grava (`{"cliente_limpo": "ultimo"}`: corte adulto com o primeiro barbeiro que o agente oferece, lidos da Graces): o cadastro comum é real, e uma visita do dono com dois serviços nesse dia mudou o último atendimento e reprovou os quatro (a versão anterior do código reprovava igual). Eles deixam de exercitar a leitura do histórico real pelo `identificar_cliente`, que segue coberta pelos roteiros que ainda usam o cadastro comum e pelos testes de unidade. Em 06/12 a rodada completa mostrou o mesmo efeito em R31, R34 e R51, que seguem no cadastro comum por dependerem do agendamento semeado: a referência da avaliadora citava só a primeira linha da última visita e passou a citar todos os serviços dela (`visitas_do_historico`, espelho de `bvgVisitas`); R31 e R51 pediam "amanhã de manhã" e passaram a pedir "amanhã à tarde", porque a loja abre às 12h na segunda e a rodada de domingo não achava horário. Também em 06/12: R11 (áudio) e R12 (imagem) usavam gravações guardadas no storage do Chat Master, que apaga arquivo antigo e responde 403 (o agente dizia "Não consegui entender"); passaram a usar arquivos sintéticos e fixos, versionados em `tests/fixtures/midia-teste` e servidos pelo nosso servidor (`infra/stack-midia-teste.yml`), em host que só o TESTE aceita. Em PROD nada muda: de 55 áudios de clientes de 24/11 a 05/12, 51 tiveram resposta ao conteúdo. Em 07/12 os cenários de mídia do `smoke-agente` (m1 a m10) passaram para os mesmos arquivos fixos: quatro áudios sintéticos novos (preço de corte com barba, sábado de manhã, um pedido de 28 s e um áudio mudo, montado com quadros de silêncio) e o do R11; saem o `midia-real.local.json` e a busca de áudio real recebido pela 145 no banco do TESTE.

### Limites

- **O toque não diz de qual lista veio.** A prova reduz o agendamento no dia errado, mas não o zera: a lista antiga fora das 20 mensagens do contexto não é vista. A saída definitiva é ler, na recepção, o id da lista respondida.
- **Lista sem os itens gravados conta como dúvida.** O lembrete de 24 horas em lista e o convite, enviados pelo `bv-mensagens`, não gravam os itens: se um deles estiver no histórico da sessão antes da oferta, o toque segue pelo resumo.
- **Erro do modelo antes do toque** (buscou o dia ou o serviço errado) não passa mais por um resumo. A mensagem da lista diz o dia e, quando a oferta traz, o serviço; o preço só aparece na mensagem de agendado.
- **Se o modelo não chamar `agendar` no turno do toque,** nada é gravado. Se ele disser que agendou, a barreira troca o texto; se ele perguntar outra coisa, o cliente responde e o agendamento segue pelo resumo. A taxa não está medida.
- **O título exato digitado em resposta à lista grava como o toque.** O canal não distingue os dois. Depois de qualquer texto do agente que venha após a lista, nem o toque de verdade grava direto: sai o resumo.
- **Agendamento que a agenda do cliente não mostra** (outro cadastro do mesmo telefone; em PROD, o do barbeiro de teste) não segura o toque, como já não gerava o aviso de duplicidade.
- **Sequência com escrita sem resposta** não é verificada nem refeita (atalho que já existia): termina `incerta`. O novo toque idempotente só vale para um serviço; na sequência, o toque seguinte encontra o que foi gravado na agenda relida e sai pelo resumo com o aviso.
- **Execução que morre depois do `POST` e antes do `Persistir`** não deixa proposta registrada. O novo toque encontra o agendamento e termina como feito; os lembretes que faltarem são criados pela conciliação do `bv-mensagens`.
- **Agendamento na véspera do novo não pede confirmação.** A janela vai do dia do agendamento novo para a frente (D a D+3), pela leitura da decisão de 05/12 ("no mesmo dia ou nos próximos 3 dias"): quem tem agendamento em D-1 e toca num horário de D grava direto. Se a leitura do dono for outra (3 dias antes e depois, ou contados de hoje), muda só `bvgNaJanela`.
- **Os futuros da conversa guardam só os 10 primeiros agendamentos.** Na fase 1 a janela pode não enxergar um agendamento de quem tem série longa; a agenda relida na hora de gravar olha todos (até 200).
- **A suíte exige o cliente de teste sem agendamento na janela do agendamento novo.** O preparo cancela o que a suíte cria no barbeiro de teste (`limpar_paulo`), mas o cadastro de teste é real e pode ter agendamento com barbeiro de verdade, que a suíte não cancela. Nesse caso sai o resumo com o aviso e R1, R20 e R48 reprovam pela conferência de escrita e de proposta pendente; no R19 e no R49 quem reprova é a avaliadora (os dois terminam com uma escrita nos dois caminhos). O R19 mantém o ramo do resumo direto quando as 14:00 estão livres, que não depende disso.
- **Toque e outra mensagem no mesmo turno** não têm passo na suíte: medir à mão.
- **A barreira do "agendado" sem escrita lê palavras.** "Deixa", "espera" e "não" na frase tiram a afirmação da conta, como no registro de 28/11. No turno em que a oferta mudou (horário tomado e reoferta, ou nova busca) ela não age: "esse horário acabou de ser reservado por outra pessoa" fica como veio, e um "agendado" falso nesse turno só cai no registro de 28/11.
- **Pacote alegado com toque** (o cliente diz ter pacote e a agenda não mostra): o agendamento sai pelo avulso no toque e a transferência para a equipe fica com o modelo, no mesmo turno. Não há roteiro para esse caso (o R29 chega ao resumo por escolha digitada).

## Barbeiro pedido pelo nome de registro (05/12)

Pedido do owner: quem chama o barbeiro por Ezequiel quer o Kiel. A lista da loja só trazia o apelido da Graces (`Kiel`), e o nome de registro dele lá (`nomeCompleto`) começa com Ezequiel.

- **Sem cadastro manual:** `listar_barbeiros` passa a devolver ao modelo `tambem_chamado`, o primeiro nome do `nomeCompleto` da Graces, só quando ele difere do apelido (comparação por `bvNomeBarb`). Vale para qualquer barbeiro (hoje também para o Black); sobrenome nunca sai da ferramenta.
- **Turno seguinte:** o nome fica no `valor.registro` da oferta e aparece na linha "Última oferta mostrada" do contexto (`1 = Kiel (também chamado Ezequiel)`), para quem responde "Ezequiel" à lista de barbeiros.
- **Prompt:** uma frase na regra do barbeiro (`bvRegraBarbeiros`): é o mesmo barbeiro, segue com o id dele e fala o nome da lista.
- **O que não muda:** o título da lista enviada ao cliente continua `Kiel`; filtros do barbeiro de teste e dos barbeiros que só a equipe agenda rodam antes (o nome de registro deles nunca aparece).
- **Depende do modelo:** casar a fala com o `tambem_chamado`. Medido no TESTE em 05/12: 7 de 7 no pedido direto (R52) e 6 de 6 respondendo "Ezequiel" à lista de barbeiros.
- **Limite:** se o cadastro da Graces mudar o nome completo, o reconhecimento muda junto; apelidos que não estão na Graces (um terceiro nome) não são cobertos.

## Toque de cliente sem cadastro e sessão antiga (07/12)

Achados da primeira leitura do toque em PROD (`relatorios/atendimentos/leitura-2026-12-07.md`, fora do git: 18 toques de 04/12 23:53 a 07/12 11:58, 10 agendaram direto sem reclamação), aprovados pelo owner em 07/12.

- **Cadastro depois do toque:** o cliente sem cadastro toca no horário, o agente pede os dados e, depois do cadastro, mandava o resumo com "Posso confirmar?"; 1 de 4 clientes novos não respondeu e perdeu o horário (provavelmente achando que já estava marcado). Agora o fluxo prova o toque também do cliente sem cadastro (`Preparar`, campo `toque_cadastro`, fora do modelo: a linha do toque e a barreira de saída seguem só para quem tem cadastro, porque a resposta desse turno é o pedido de cadastro), o `Concluir turno` guarda a prova em `pedido.toque_cadastro` (no TESTE o modelo pedia o cadastro sem chamar o `agendar`, 8 de 8, então a guarda não pode depender da ferramenta) e o `agendar` depois do cadastro grava direto, com as mesmas barreiras do toque (janela de 3 dias pela agenda relida na hora de gravar, pacote lido, uma vez por turno), desde que a opção e a oferta sejam as mesmas. Outra opção, outra lista ou o cliente que muda de ideia seguem pelo resumo. O cadastro novo deixa `pedido.futuros` vazio. Constituição 5.1.0 (princípio XI).
- **Sessão antiga num "Oii bom dia":** um cliente parou uma coleta em 04/12 e, em 07/12, mandou "Oii bom dia"; o agente respondeu "16h fica ótimo. Quer marcar para qual dia?". Causa: a mensagem de ausência automática do aparelho da loja chega 2 s depois da do cliente, entra no histórico como mensagem da equipe e contava como atividade recente, então a sessão de 3 dias antes não expirava. Agora só conta a mensagem da equipe anterior à rajada (`bvEquipeAntes`, no `Decidir silencio`); sem hora nos itens, contam todas, como antes. A regra "não retome coleta antiga num Oi" volta a ser garantida pela sessão nova (pedido e histórico zerados). `BV_SAUDACAO` passou a aceitar "Oii", "Oiii" e "oie".
- **Limite aceito:** mensagem da equipe que chega durante a rajada de quem estava parado há mais de 2 horas também não segura a sessão; o modelo não a vê nesse turno.
- **Roteiro:** R53 (toque de cliente sem cadastro). A sessão antiga com a ausência automática não tem roteiro (a suíte não injeta mensagem da equipe no meio da rajada): coberta por teste unitário.
- **Medição no TESTE (07/12):** R53 gravou direto depois do cadastro em 8 de 8 rodadas (escrita e nenhuma proposta pendente conferidas no estado); 4 reprovaram só pela data, porque numa segunda-feira o modelo leu "próxima terça-feira" como 14/12 ou 15/12. Com "amanhã à tarde" no roteiro, 4 de 4. Suíte completa com a branch: 52 de 53 (R1, pela mesma leitura da data). A primeira versão, que guardava o toque só pela ferramenta, ficou em 0 de 8: o modelo pedia o cadastro sem chamar o `agendar`.
- **Achado fora desta entrega:** "próxima terça-feira" dita numa segunda vira 14/12 (uma segunda, chamada de terça) ou 15/12; a data vai errada para a busca. Já registrado em 02/12 (dia da semana em texto livre precisa de barreira em código); aguarda decisão do owner.

## 07/12: transferências evitáveis

Pedido do owner em 07/12: a equipe relatou que o agente passava para ela atendimentos que ele mesmo podia seguir. A análise (`relatorios/atendimentos/analise-transferencias-2026-12-07.md`, fora do git) leu as 12 transferências de 07/12, em 11 chamados:

- 6 eram necessárias, 4 delas pelo barbeiro que só a equipe agenda;
- 4 eram evitáveis;
- 1 era necessária, mas perdeu o "sim" que o cliente deu no mesmo turno (173886);
- 1 era limítrofe.

O volume do dia ficou no normal: de 7 a 18 por dia entre 30/11 e 05/12, e 86 na semana, metade pelo barbeiro que só a equipe agenda. Os casos evitáveis tinham um padrão comum, a transferência sem o cliente recusar nem pedir nada, mas causas diferentes: defeitos pequenos, numerados de C1 a C9.

O plano aprovado pelo owner em 07/12 (`relatorios/atendimentos/plano-correcoes-transferencias.md`, fora do git) traz três decisões: D1 (homônimos), D2 (duas pessoas, com recuo) e D5 (nome do contato no Chat Master). A execução teve uma fase comum (F0), seis frentes em paralelo e três ajustes na validação. Regras de todas as frentes:

- nenhum nó nem ciclo em torno do `Agente`; o único ramo novo é linear, dentro do `bv-graces`, pedido pelo owner na D5;
- nenhuma rodada a mais do modelo e nenhuma migração: o estado fica em `conversas.pedido` e os parâmetros em `config/ambientes/*.json`;
- só códigos em `falhas_agente`;
- nenhuma transferência nem escrita decidida só por campo vindo do modelo.

| Frente | Causa (chamados) | Correção | Medição no TESTE (8 execuções) |
|---|---|---|---|
| F0 (#313) | Base comum; laço desligado por toque sem id (C3, 175695) | Sinais do turno calculados uma vez no `Preparar` e levados pelo fluxo | Testes unitários; sem roteiro próprio |
| F1 (#315) | Transferência sem pedido (C1, 175724), marca do número presa (C2, 174158 e 175681), sim perdido (C6, 173886) | `nao_resolvi` só com sinal do fluxo; `pediu_numero` com motivo e hora; proposta confirmada executada antes da transferência | R54, R55 e R56: 8 de 8 cada |
| F2 (#316) | Cadastros homônimos em lista (C3, 175695) | Escolha automática do cadastro (D1); nome da Graces no contato do Chat Master (D5) | R58: 8 de 8; homônimos só em teste unitário |
| F3 (#317) | Celular sem o nono dígito (C4, 174158) | Normalização única (`bvMCelular`) e segunda busca sem o 9 | Testes unitários; formato medido na Graces só com `GET` |
| F4 (#318, #323) | Lista de um item e transferência com lista (C5, 175724 e 173886) | Serviço único sem lista, dito pelo nome; transferência zera a oferta | R59: 8 de 8 |
| F5 (#319) | Apelido do barbeiro que só a equipe agenda (C7, 175694) | Apelidos no config, nas barreiras e na regra | R60: 8 de 8 |
| F6 (#320, #321, #322) | Indicado lido como outra pessoa (C9, 175681); pai e filho (C8, 175724) | Indicado é o próprio cliente; duas pessoas vão para a equipe com o pedido resumido | R62: 8 de 8; R61: 6 de 8 antes do recuo, 8 de 8 depois; R6: 8 de 8 |

### F0: sinais do turno num lugar só (#313, `docs/specs/sinais-do-turno/`)

- **O quê:** `bvSinaisTurno` (`workflows/shared/agente.js`) roda uma vez por turno, no `Preparar`, e calcula os sinais que as frentes usam para decidir uma transferência: `corrida`, `toque_com_id`, `poupa`, `oferta_equipe_aceita`, `pediu_equipe`, `laco_ativo` e `recebida_min`. O campo `sinais` vai pelo fluxo até a `Ferramenta transferir_atendimento` e o `Transferir por limite`, como o `toque`. O `Transferir por limite` acrescenta `origem: "fluxo"`, e o modelo nunca preenche o campo.
- **Por quê:** o `jsCode` do `Preparar` é uma linha só no JSON. Com três frentes mexendo nele, o conflito era certo, e cada regra recalcularia os sinais do seu jeito.
- **Única mudança de comportamento (C3, 175695):** o toque só poupa a terceira vez do laço quando resolve um id (`toque_com_id`). Com dois itens de mesmo título, o toque não tinha id, mas desligava o laço: a lista saiu três vezes, e o laço transferiu no "Oi".
- **Medição:** testes unitários com os casos reais. Sem roteiro próprio: os da F1 dependem destes sinais.

### F1: transferência só com sinal (#315, `docs/specs/transferencia-com-sinal/`)

- **Sem laço sem transferência do modelo (C1, 175724):** sai do prompt a ordem "na terceira, chame transferir_atendimento"; a transferência por repetição fica com a linha "Laço" do contexto e o ramo `Laco?`. Em código, `nao_resolvi` só transfere com a linha do laço ativa, a oferta da equipe aceita, a fala que cita a equipe ou a origem `fluxo`; sem sinal, a ferramenta manda oferecer a equipe numa pergunta. Os outros motivos seguem como estavam. "Poderia me contatar com a equipe?" (175690) acende o sinal e transfere.
- **Pedido do número do cadastro (C2, 174158 e 175681):** a marca vira `{ turno, motivo, em }`; a segunda chamada só transfere com o mesmo motivo, com o turno chegado todo depois do pedido e sem corrida. A escrita feita e o turno de retorno apagam a marca; a marca em texto, de antes, vale como pedido sem resposta.
- **Sim antes da transferência (C6, 173886):** com proposta pendente e a fala passando no sim da fase 2, a primeira chamada de transferência do turno não transfere e devolve `confira_a_proposta`, sem afirmar a confirmação (o sim da fase 2 é condição necessária, não suficiente: "antes de confirmar, quero falar com um atendente" passa nele): se a mensagem aceita o resumo, o modelo executa a proposta e chama a transferência de novo, e a resposta diz o que foi feito e depois o texto da transferência; se não aceita, chama de novo e a transferência sai. A segunda chamada do turno transfere sempre, e o sim que responde à oferta da equipe não espera a proposta.
- **Registro:** as recusas novas vão a `falhas_agente` só com códigos (`transferir_sem_sinal|nao_resolvi`, `transferir_depois_da_proposta|<motivo>`).
- **Roteiros:** R54 (toques repetidos não transferem), R55 (pedido da equipe com outras palavras) e R56 (sim + pedido da equipe). A mensagem cruzada não tem roteiro (a suíte não simula a corrida): teste unitário.
- **Limites:** pedido de pessoa que o código reconhece antes do modelo, junto com o sim a um resumo, transfere sem executar a proposta (o ramo não passa pelo modelo); pedido da equipe com palavras fora do vocabulário e motivo `nao_resolvi` custa uma pergunta a mais.
- **Medição:** R54, R55 e R56 em 8 de 8 cada, na rodada 1 da validação.

### F2: homônimos sem lista e nome da Graces no Chat Master (#316, `docs/specs/cadastro-homonimo-e-nome/`)

- **Causa (C3, 175695):** dois cadastros de mesmo nome no mesmo celular viravam uma lista com dois itens iguais. O toque não virava id, e a equipe acabou marcando à mão.
- **Homônimos (D1):** cadastros do mesmo telefone com o mesmo nome normalizado são tratados como a mesma pessoa duplicada. O `identificar_cliente` não mostra lista, e o `meus_agendamentos` sem cliente identificado também não. O código lê até 3 cadastros num estágio só, com 2 `GET` cada, em paralelo, e escolhe pelo dado: o que tem agendamento futuro visível, senão o da visita mais recente, senão o primeiro. O registro `cliente|homonimo` vai a `falhas_agente`, para a equipe unificar os cadastros. Nomes diferentes (telefone de família) continuam em lista; quando o corte de `lista.max_titulo` iguala dois títulos, eles ganham um número.
- **Nome do contato (D5):** com um cadastro, com homônimos ou logo depois do `cadastrar_cliente`, o contato no Chat Master passa a ter o nome cadastrado na Graces.
  - A chamada é `POST /api/contact/update` só com `{id, name}` (`bvMContatoNome`), no máximo uma vez por sessão e só quando o nome difere (`pedido.contato_nome`).
  - Nunca depois da escolha numa lista de nomes diferentes. O nome vem só da Graces, nunca do modelo nem do texto do cliente.
  - O ramo é linear, no `bv-graces` (`Nome do contato?`, `Atualizar contato`, `Registrar nome`), entre o `Persistir` e o `Handoff?`. Se o Chat Master falhar, o turno segue e fica gravado `chatmaster|contato_nome_falhou`.
  - Medido no Chat Master do TESTE em 07/12: o update é parcial e não apaga os outros campos do contato. No TESTE, só o contato simulado do R58 (`teste.contato_nome_ids`) tem o nome trocado.
- **Medição:** R58 em 8 de 8, com o nome do contato conferido pela suíte na API do Chat Master. Os homônimos não têm roteiro, porque reproduzi-los exigiria criar cadastro na Graces; ficam nos testes unitários.

### F3: celular sem o nono dígito (#317, `docs/specs/celular-nono-digito/`)

- **Causa (C4, 174158):** cerca de 10% dos números chegam com 12 dígitos (4 de 42 em 07/12), e o `GET /agenda/clientes?celular=` só acha o cadastro com o 9. O agente disse "não achei cadastro" a um cliente antigo e ia cadastrá-lo de novo. Quando ele disse que já era cliente, a conversa foi transferida.
- **Correção:** a normalização única `bvMCelular` (`workflows/shared/mensagens.js`) substitui as cópias de `graces.js`:
  - tira o DDI e põe o 9 depois do DDD no celular antigo (de 6 a 9 depois do DDD);
  - se a busca com o 9 acrescentado volta vazia, faz 1 `GET` a mais com o número como veio, para achar o cadastro antigo gravado sem o 9;
  - o cadastro novo grava 11 dígitos;
  - fixo (de 2 a 5 depois do DDD) e DDD inválido (os contatos simulados da suíte) seguem como antes.
- **Medição:** formato conferido na Graces de PROD só com `GET`, no cadastro fictício de teste: 11 e 13 dígitos acham, 10 e 12 não acham. Testes unitários com respostas no formato gravado. Não há roteiro, porque a suíte usa números simulados.

### F4: listas (#318 e #323, `docs/specs/listas-servico-e-transferencia/`)

- **Causa (C5):**
  - 175724: a busca do corte do filho achou um serviço só, que virou oferta de um item, e "Qual horário fica melhor para vocês hoje?" saiu com a lista desse serviço;
  - 173886: o texto da transferência saiu com a lista dos agendamentos lida no mesmo turno.
- **Correção:**
  - `listar_servicos` com um resultado não grava oferta. O id vale pelo `pedido.servicos_vistos` e vai ao contexto dos turnos seguintes por `pedido.servico_consultado`.
  - Toda transferência (`bvgEncaminhar`) zera a oferta (`opcoes: {}`). A exceção é o turno de retorno (`bvgSemRetransferir`), que guarda a lista em pauta.
  - Ajuste da rodada 3 (#323): sem a lista, o modelo escrevia "o serviço disponível é este." sem dizer o nome (R6, 3 de 8). A ferramenta passou a orientar o modelo a dizer o nome do serviço no texto.
- **Medição:** R59 em 8 de 8 na rodada 1 e na validação final. A marca `sem_lista_de_um` é conferida em todo turno.

### F5: apelidos do barbeiro que só a equipe agenda (#319, `docs/specs/apelidos-barbeiro-equipe/`)

- **Causa (C7, 175694):** "Jaime" não casava com "Jayme". O agente respondeu que não encontrou o barbeiro e só transferiu pelo laço, na terceira lista.
- **Correção:** `graces.barbeiros_humanos[].apelidos` ("Jaime", "Jaimão", "Jaimao") no config dos dois ambientes.
  - `bvBarbeiroHumano` também casa pelos apelidos, por palavra inteira e sem acento. Com isso, as barreiras que já existiam pegam o apelido: filtro das listas, busca e remarcação, fases 1 e 2 da escrita, `meus_agendamentos`, último atendimento, habitual e turno de retorno.
  - A regra do prompt cita os apelidos do config. Ela também diz que o nome usado só para chamar alguém, como no cumprimento de quem confirma presença, não é pedido de horário.
  - Nenhum código transfere por causa da fala.
- **Medição:** R60 em 8 de 8. Por ser a cláusula pétrea, o mínimo era 8 de 8.

### F6: indicado e duas pessoas (#320, #321 e #322)

- **Indicado (C9, 175681; `docs/specs/leitura-duas-pessoas-indicado/`):** quem diz que foi indicado, ou que pediu a alguém para marcar, e escreve do próprio número é o próprio cliente. O agente segue o agendamento sem pedir o número de outra pessoa. É uma regra do prompt, logo antes de "Outra pessoa", que continua valendo quando o cadastro do número é de outra pessoa. Medição: R62 em 8 de 8.
- **Duas pessoas (C8, decisão D2; substituída em 08/12 pelo P7, seção seguinte: o agente volta a marcar e não transfere):** a decisão D2 do owner (07/12) era marcar pai e filho um de cada vez, com o recuo para "transferir com o pedido montado" se o roteiro medisse abaixo de 7 de 8. Na validação da rodada 1 no TESTE, o R61 passou em 6 de 8 (6 de 16 tentativas reprovadas, todas iguais): no toque do serviço, o agente perguntava o horário em texto, sem buscar, embora o cliente já tivesse dito "amanhã à tarde, com qualquer barbeiro". A causa estava na própria regra (#320): "a pergunta do horário preferido vale para os dois e sai uma vez, em texto e sem lista". O recuo foi aplicado (`docs/specs/ajuste-transferencias-r1/`):
  - **Prompt:** pai e filho no mesmo pedido vão para a equipe no mesmo turno, sem pergunta nem busca: o agente chama `transferir_atendimento` com o motivo novo `duas_pessoas` e responde com uma frase que resume o pedido (serviço de cada um, dia e horário ditos) antes do texto de encaminhamento. Pedido só para o dependente segue no cadastro do titular (R6; texto corrigido na rodada 2, abaixo).
  - **Código:** `duas_pessoas` transfere direto, sem a oferta da equipe, só quando a fala do turno cita outra pessoa (`cita_outra_pessoa`, derivado de `texto_cliente`, com o vocabulário que já tirava o serviço de outra pessoa do cabelo e barba). Sem essa prova, vale a regra do `nao_resolvi`. A frase de abertura é fixa e o registro guarda só códigos (`encaminhar_equipe|duas_pessoas`, `transferir_sem_sinal|duas_pessoas`); o resumo vai só na resposta ao cliente, que a equipe lê na conversa.
  - **Roteiro:** R61 passa a esperar a transferência com o resumo, sem lista e sem escrita.
  - **Limites:** falas fora do vocabulário ("eu e meu pai", sem "pro" ou "do") custam uma pergunta a mais: a ferramenta manda oferecer a equipe, e o sim transfere.
  - **Rodada 2 (08/12, `docs/specs/ajuste-transferencias-r2/`):** o R6 ("Queria marcar pro meu filho de 10 anos") regrediu: a frase "Pedido só para o dependente, sem o titular, segue a regra \"Outra pessoa\"" levava o modelo ao motivo `outra_pessoa` e à resposta que pede o número do cadastro de quem vai ser atendido (5 de 8 na sonda direta; 0 de 8 antes do #321). A frase passa a dizer que o dependente sem cadastro próprio segue no cadastro do titular, sem citar a outra regra. Em código, a prova do `duas_pessoas` passa a exigir quem escreve e a outra pessoa na mesma fala (`cita_duas_pessoas`: "pra mim e pro meu filho", "eu e minha filha", "pros dois", "do pai e corte do filho"); só o dependente não transfere, e a recusa lembra o cadastro do titular.

### F7: lista de barbeiros sob pergunta de dia ou horário (P5, `docs/specs/lista-barbeiros-pergunta-horario/`)

- **Causa (C1 e C2, PROD 07 e 08/12, casos 175832, 175849 e 175871):**
  - `bvCompor` anexava a lista da oferta de barbeiro a qualquer texto do modelo com `ofertaNova` ou `repetePergunta`, sem olhar o assunto: a pergunta "qual horário?" saía com a lista de barbeiros (6 de 14 listas observadas).
  - A segunda lista fazia `bvVezesDaLista` chegar a 2 e ligava `laco_ativo`, e o `nao_resolvi` saía sem a oferta da equipe. No Compor, `repete` não olhava toque nem corrida.
- **Correção:**
  - `bvAssuntoPergunta` e `bvListaCabe` (`workflows/shared/agente.js`), no ponto único que monta os ids da lista: olha todas as perguntas do texto; a lista de barbeiro fica se alguma fala de barbeiro, profissional, "quem", "com qual" ou "qual deles", e só cai quando alguma liga qual, quais ou que a dia, horário, hora ou data (ou diz "quando"). Os outros tipos de oferta e o texto sem pergunta ficam como estavam.
  - A lista retirada não se perde: no Compor, oferta de barbeiro nunca enviada (`bvVezesDaLista === 0`) com pergunta de barbeiro conta como nova (`pendente`), e a lista sai no turno em que cabe.
  - `bvCorrida` vira a constante `corrida` do Compor, usada no `repete` e no `laco`; `repete` ganha `!corrida && !Preparar.escolheu_opcao`.
  - `CONTATOS_LIVRES` da suíte ganha `470` a `479`: com o R69 os 30 contatos simulados acabaram.
- **Limite:** regra por palavras sobre o texto do modelo; pergunta de barbeiro escrita sem as palavras previstas perde a lista naquele turno. Acompanhar depois do deploy. O cliente do padrão 175849 passa por um turno a mais (a oferta da equipe).
- **Prova prevista no TESTE:** R69, 8 repetições (mínimo 7); R38 e o roteiro do laço (R30), 6 repetições cada.

### 08/12: duas pessoas ou mais voltam a ser marcadas pelo agente (P7, `docs/specs/duas-pessoas-agente-marca/`)

- **A decisão de 07/12 volta (D1 e D2 do owner, 08/12):** o agente marca as duas pessoas ou mais, todas no cadastro de quem escreve, sem pedir o número de ninguém; o recuo para transferir (acima, F6) sai. O motivo do recuo foi uma regra do prompt ("a pergunta do horário vale para os dois e sai uma vez, em texto e sem lista": R61 em 6 de 8), não um limite da ferramenta; a busca em sequência com o mesmo barbeiro (`agendar_conjunto`) já existia e saiu no 175794.
- **Prompt:** regra "Duas pessoas ou mais no mesmo pedido" antes da "Outra pessoa". Pergunta numa mensagem só o que faltar; mesmo barbeiro, `horarios_livres` com `id_opcoes_servicos` e um resumo só; barbeiros diferentes ou horários separados, um de cada vez, com o aviso de duplicidade do segundo esperado; dia ou período já dito, busca sem perguntar em texto; número sem cadastro, o cadastro é o de quem escreve, feito na hora de marcar. A "Outra pessoa" vale só para uma pessoa adulta com cadastro em outro número.
- **Código:** `transferir_atendimento` com `duas_pessoas` só transfere com sinal do fluxo (`bvSinaisTurno`); sem sinal devolve `marque_por_este_numero`, com a orientação de marcar neste número. A prova da fala (`cita_duas_pessoas`) não transfere mais: só liga a barreira da D2, em que `outra_pessoa` com a prova vira `duas_pessoas` e não pede o número. A prova ganhou uma camada estendida (marido, esposa, enteado, plurais de filhos, par ligado, "N cadeiras", "N pessoas", "para os N"); a base e as regexes do cabelo e barba não mudaram (teste de equivalência).
- **Recusa:** "cadastro do titular" só com cliente identificado; sem cadastro, "o cadastro é o de quem escreve, feito na hora de marcar"; com `duas_pessoas` sai o convite a trocar de motivo (no 175794 o modelo saiu dali para `outra_pessoa` e pediu o número). A falha grava só códigos.
- **Medida diária:** a razão entre `encaminhar_equipe|duas_pessoas` e `transferir_sem_sinal|duas_pessoas` passa a medir transferências pedidas, não evitadas; o que importa agora é o agente concluir os agendamentos.
- **Varredura:** nas 1.850 rajadas reais a prova subiu de 2 para 6 acertos, os 4 novos pedidos de duas pessoas ou mais, sem acerto fora disso.
- **Roteiros:** R61 passa a esperar os dois marcados; R63 a R66 novos (dois filhos, nomes próprios, número sem cadastro, marido e filho). Provas no TESTE com 8 repetições: R61, R63, R65 e R66 com mínimo 7; R64 com 8; R6, 7.

### Validação no TESTE (07 e 08/12)

- **Base (07/12, `develop` 849bc9c):** suíte completa com 52 de 53.
- **Rodada 1 (frentes integradas e o recuo da D2):**
  - R54, R55, R56, R58, R59, R60 e R62 em 8 de 8 cada;
  - R61 em 6 de 8 antes do recuo (um de cada vez) e 8 de 8 depois (#321);
  - suíte completa com 60 de 61, sem regressão: o R8 reprovou e passou nas 3 repetições seguintes.
- **Rodada 2 (#322):** R61 em 8 de 8 e 9 de 10 roteiros do tema. O R6 tinha regredido (na sonda de b55bc76, 5 de 8 respostas erradas) e foi corrigido. Smoke ok.
- **Rodada 3 (#323):** R61 em 8 de 8. O R6 ficou em 5 de 8, com 3 respostas sem o nome do serviço, e foi corrigido. Smoke ok.
- **Validação final (`develop` f8e85b3):** R6, R59 e R61 em 8 de 8 cada.
- **PROD:** o deploy é do owner. O ponto de retorno é a `main` 329c229.

### Médios da revisão de 08/12 (P2, `docs/specs/medios-revisao-0812/`)

- **Serviço consultado:** a escrita feita (simples e em conjunto) zera `pedido.servico_consultado`, pela constante única `BVG_PEDIDO_FEITO` (`graces.js`); antes a linha "Serviço consultado" voltava ao contexto até o fim da sessão e o toque gravaria sem resumo uma instrução velha.
- **Nono dígito:** `bvMCom9` separado; `bvMCelular` só acrescenta o 9 quando o 55 saiu. Número sem 55 (ex.: 4561230000) fica como veio, com uma busca só.
- **D11:** `cadastrar_cliente` com telefone sem o 55 encaminha para a equipe (`ddi_fora_do_brasil`), depois do ramo do TESTE. O contato `@lid` sem número real cai na mesma barreira; o alcance dele espera a contagem da D11.

### P3: resposta não entregue sai do histórico e encerra a proposta (08/12, `docs/specs/resposta-nao-entregue/`)

- **Causa:** `Gravar saida N` grava a resposta em `mensagens` antes do envio. Quando o envio falhava (queda do Chat Master às 13:32 de 08/12), a linha ficava e o "sim" seguinte valia como resposta a um resumo que o cliente nunca viu. O `Concluir falhou` também não atualizava o relógio da sessão, e o `bv-alerta` só contava `agente_falhou`.
- **Correção (D8, D9, D10):** `Falha envio 1` a `4` (uma consulta só) encerram a proposta pendente do turno (`substituida`, toda falha), apagam a saída `out-<turno>-N` só quando a falha é certa (HTTP fora de 2xx; sem resposta ela pode ter chegado, como no 175794) e gravam a causa em `falhas_agente.code`, com `|com_escrita` na `operacao` quando o turno gravou na agenda. `Concluir falhou` grava `ultima_entrada_em`. O `Enviar N` tem limite próprio (`chatmaster.timeout_ms` = 20000; os `Digitando N`, só o indicador, têm `chatmaster.digitando_timeout_ms` = 10000). O `bv-alerta` avisa com 1 `envio_falhou` na janela de `repetir_min` (`alerta.envio_falhou_limiar` = 1), dizendo quantas tinham escrita.
- **Limites:** o texto perdido não é guardado nem reenviado (P10). Se o Chat Master entregou e só a resposta HTTP se perdeu, o resumo é refeito (lado seguro). O alerta sai pelo Chat Master e falha junto com ele.

### Correções da leitura pós-deploy de 08/12: retorno, retomada e prazo do vigia (P4, `docs/specs/retorno-retomada-vigia/`)

- **Toque no turno de retorno:** `direto` e `toqueCadastro` do `Preparar` ficam vazios quando o turno é de retorno. O toque antigo numa lista velha cai no resumo com pedido de confirmação, em vez de gravar direto (constituição 5.0.0 e 5.1.0; a regra de 04/12 segue igual fora do retorno).
- **Retomada:** `Reivindicar retomadas` ignora a conversa cuja última saída é da equipe (`mensagem_id_canal` `equipe-%`).
- **Prazo do vigia (D12, owner, 08/12):** `handoff.encerrar_apos_min` de 30 para 60 nos dois ambientes; a janela de `Montar retorno` (110 min) segue maior. Rollback por config e deploy do `bv-vigia`.
- **Prova no TESTE:** SQL em transação desfeita (45 min não sai, 65 sai; retomada com a última saída da equipe não reivindica) e 8 chamadas diretas ao modelo com o contexto de retorno. Sem prova de ponta a ponta: `handoff.encerrar_ativo` é false no TESTE.

### 08/12: regra do sim num lugar só (P8a, `docs/specs/regra-do-sim-unica/`)

- **O quê:** a regra "esta fala confirma esta proposta?" estava em duas cópias (a derivação de `so_sim` e `confirma` no `bvGNormalizar` e a chave escolhida na trava `confira_a_proposta`). Agora é `bvgFalaConfirma` e `bvgChaveConfirma` (`shared/graces.js`), com `confirma` atribuído num ponto só; `so_sim` saiu. Nenhuma mudança de comportamento.
- **Prova:** paridade (a trava segura exatamente quando a fase 2 aceitaria a fala pela ferramenta que ela manda chamar, 3.875 falas × 8 tipos de proposta, zero divergência), escrita no código de antes, num commit próprio, e diferencial das expressões de antes contra a regra única.
- **Limites:** a chave `outra` vale também na fase 2 de `agendar` e `reagendar` (duas barreiras do `bvGNormalizar`); `sim_geral` é outra regra e ficou. O P8c reusa `bvgFalaConfirma`.
- **Prova no TESTE:** nenhuma própria; R7, R33, R34 e R35 rodam na suíte da promoção 2. Rollback: republicar `bv-graces` e `bv-mensagens`.

### P8b: proposta vale 120 minutos e não sobrevive à passagem pela equipe (`docs/specs/proposta-validade-equipe/`)

- **Causa:** a proposta valia 30 min e a linha "Confirmação pendente" não tinha validade; `proposta_expirada` não registrava nada; a transferência não encerrava a proposta, só o vigia (30 min depois) escondia isso.
- **Correção:** `proposta.validade_min` 120 nos dois ambientes; guarda da equipe (proposta anterior a uma transferência ou a uma fala `equipe-` não vale) no `Contexto` e no `Ler contexto`, mesmo trecho de SQL com teste de paridade; a recepção ganhou a chave `mensagens.sim_lembrete_janela_min` (30) para a rota do "sim" ao lembrete, que não muda; `proposta_expirada` com texto de refazer a fase 1, falha `graces|proposta_expirada` registrada (mede a D4) e `proposta_outra_ferramenta` para a proposta válida chamada por outra ferramenta; passo `passar_minutos` no runner. R67 e R68.
- **Ordem:** só entra na `develop` depois do P3; a renovação da proposta vencida é o P8c, sobre P8a e P8b.
- **Resto não coberto:** conversa que foi para a fila humana sem transferência do agente e sem a equipe falar, devolvida pelo vigia; medido por `proposta_expirada` e pela leitura dos chamados. A ausência automática do aparelho da loja (`equipe-`) depois do resumo invalida a proposta (lado seguro; some com o P9).

### P8c: o sim a uma proposta vencida renova o resumo (`docs/specs/proposta-vencida-renova/`)

- **Causa:** o "sim" a um resumo vencido devolvia `proposta_expirada` e o modelo refazia a fase 1 por conta própria (D4 do plano pós-deploy: renovar).
- **Correção:** `bvgRenovar` (`shared/graces.js`, chamada pelo `bvgFase2` no lugar do `proposta_expirada`): proposta vencida por tempo, da mesma ferramenta, com fala que a executaria, vira proposta nova (`proposta_nova`; no cancelar, pelo `bvgCancDireto`) e devolve o resumo; nada é escrito. Antes valem as barreiras da escrita, agora numa função só (`bvgBarreirasProposta`, a mesma da fase 2): `cancelar_dito`, equipe, Jayme, segunda vez e barbeiro de teste. Data e hora passadas, resumo ausente, falta do relógio e proposta invalidada pela equipe seguem no `proposta_expirada`. O `Contexto` ganhou duas colunas na `info` (`dados` e `sem_equipe`, esta com o mesmo critério da guarda do P8b). Registra `graces|proposta_renovada`. R72.
- **Resto:** só renova a proposta que a retomada não manteve nem a equipe invalidou; a renovada vale 120 min como qualquer outra. A renovação só é alcançável com a sessão ainda viva (o cliente escreveu outra coisa depois do resumo, e a proposta passou de 120 min): sem isso a sessão (`conversa.janela_recencia_min`, 120) vence antes da proposta, o pedido é zerado e o modelo nem tem o `proposta_id`; o R72 usa uma pergunta neutra no meio.
- **Rollback:** republicar `bv-graces`.

### Limites e o que ficou fora

- **R57 não existe:** a mensagem cruzada depois do pedido do número não tem roteiro, porque a suíte não simula a corrida. Ela é coberta por teste unitário (175681).
- **Convite de volta e conciliação:** o `Pedir cliente` do `bv-mensagens` e a conciliação dos lembretes continuam usando o número cru. Por isso, o contato de 12 dígitos fica sem convite, e a conciliação pode criar um contato gêmeo (pendência 6 de 27/11). O `bvMCelular` é a regra a reaproveitar, mas corrigir aumenta os envios ativos em PROD: a decisão é do owner.
- **Apelido igual ao nome do cliente:** no turno de retorno, o cliente chamado Jaime que é cumprimentado pelo nome recebe o texto genérico (`shortcut` no código). Se a loja contratar um barbeiro com esse nome, é preciso tirar o apelido do config.
- **Fora do escopo:** 172763 (hipótese de horário que vagou depois da busca) e os achados de 07/12 que não são transferência.

## 08/12: aviso de etiqueta autenticado (`docs/specs/recepcao-aviso-etiqueta/`)

O `tag-sync` (etiqueta mudou) e o `open` do Chat Master trazem o token só em `ticketData.whatsapp.token`, sem `token_origin`. A recepção lia apenas `token_origin` e respondia 401, e o painel gravava a nota "HTTP 401" no chamado (em 08/12, das 09:00 às 16:21: 11 `tag-sync` e 31 `open`). Correção: o nó "Hash do token" lê `token_origin` e, se vazio, `ticketData.whatsapp.token`; mesmo SHA-256, mesma comparação. O aviso autenticado sai como `descartada/nao_mensagem` com 200. Sem token ou com token errado segue 401; o `closed` da API (sem token nenhum) segue pela exceção `bvEncerradoSemToken`. Resolve a pendência 11 abaixo. Prova no TESTE (5 POSTs, sem modelo) e conferência das entregas em PROD depois do deploy ficam com a sessão principal.

## 09/12: retomada do vigia ignora mídia sem leitura (`docs/specs/retomada-ignora-midia-sem-leitura/`)

- **Caso (PROD 09/12, contato 7130):** a equipe fechou o atendimento ("Combinado sexta às 20h"); o cliente mandou duas mídias que o agente não lê (tipo `outro`). Uma hora depois o vigia encerrou a fila parada, retomou e o turno de retorno respondeu "Não consegui entender o que você mandou" a uma figurinha antiga.
- **Causa:** a coluna `depois` do `Filas paradas` trocava toda entrada que não era texto curto por `'?'`, e o `bvMRetomaFila` conta `'?'` como pergunta.
- **Correção:** o SQL manda `tipo = 'outro'` como `[sem_leitura]` (áudio e imagem seguem `'?'`: o agente lê os dois). O `bvMRetomaFila` ignora o marcador (`BVM_SEM_LEITURA`): equipe respondeu e só vieram mídias sem leitura, encerra calado; com texto junto, decide só pelo texto; equipe que nunca respondeu continua retomando.
- **Fora:** quando a retomada acontece por causa de um texto, o turno de retorno ainda processa a mídia antiga junto.

## Remarcação recusada pela agenda (08/12, P6; `docs/specs/remarcacao-recusada/`)

Caso 172425: o PUT da remarcação voltou 200 com `sucesso: false`, sem `code`, e o agente disse que o horário do próprio cliente "não estava disponível".

- **Um predicado de sucesso** (`bvMSucesso`): 2xx e sem `sucesso: false`, nos três pontos (`bvgPassoConjunto`, `bvgPassoEscrita`, `bvMConfAvaliar`). No `bv-confirmacao`, 200 com `sucesso: false` vira `falhou`; o nó `Avaliar` passa o corpo.
- **Motivo guardado, nunca mostrado (D6):** `bvGErro` devolve `agenda_recusou` (não incerto) e `msg` saneada, até 120 caracteres, só em `propostas.resultado.msg`. A resposta ao modelo traz o fato ("o horário que ele já tinha continua marcado") e a oferta da equipe em pergunta curta e separada. O campo do motivo não foi medido (sonda D18 não autorizada).
- **Ocorrência conferida:** o `reagendar` relê a agenda e, sem a ocorrência (`bvMOcorrencia`, id e início: a série repete o `idAgenda`), não faz o PUT (`agendamento_nao_encontrado`). Leitura que falhou segue como antes. Ramo de id novo ligado (08/12, dados de PROD: a confirmação ou recusa de presença destaca a ocorrência com `idAgenda` próprio): sem a linha pelo id, vale a única linha do mesmo início, barbeiro e serviço, e o PUT sai com o id e o início dela; zero, duas ou mais, ou barbeiro ou serviço diferentes: `agendamento_nao_encontrado`, sem PUT. O id vem só da agenda relida; o PUT, a verificação e a linha nova dos futuros usam o id achado, e a recusa, os futuros e os lembretes antigos seguem pelo id e início confirmados; a medição vai em `propostas.resultado.ocorrencia = destacada` (nos três fins) e a `falha` do sucesso registra `reagendar|ocorrencia_destacada`.
- **Mesmo serviço no dia de destino (D7):** a busca de remarcação volta uma vez sem buscar, para perguntar se ele mantém o que já tem (marca `pedido.remarcar_dia_visto`, por dia, zerada em toda escrita).
- **Fora:** sonda de escrita (D18), série de teste (I3). Prova no TESTE: R70 (8 repetições, mínimo 7), 8 chamadas diretas ao modelo para a orientação da recusa e smoke m2, m9 e m10.

## 09/12: falha do nó Agente guarda a causa (`docs/specs/falha-agente-guarda-erro/`)

A falha do nó Agente passa a guardar a mensagem do erro em `falhas_agente.code` (PROD 09/12: a contingência das 08:02 não pôde ser explicada).

## 10/12: `horarios_livres` termina em `data` (`docs/specs/horarios-livres-ordem-campos/`)

A recusa intermitente da OpenAI vinha da degeneração do modelo ao escrever os argumentos de `horarios_livres` com manhã sem hora; reordenados os campos, 0 anomalias em 72 chamadas (antes, 24 em 97).

## 10/12: onda 2 do plano pós-deploy e melhorias do mapa (cada item com sua spec em `docs/specs/`)

Decisões do owner de 10/12 (a, b, c, d, D13 e D14) e itens do mapa das melhorias que não dependiam de decisão. Prova no TESTE com tudo junto: R71 8 de 8, R1, R53 e R76 6 de 6, R28 e R75 2 de 2 e a suíte completa (só o R71, por defeito da simulação já corrigido, e o R63, por uma nota da avaliadora, reprovaram; o R63 passou 3 de 3 em seguida).

- **Fecho fixo da lista não conta como a mesma pergunta** (decisão a, `fecho-da-lista-nao-conta`): `bvVezesDaPergunta` ignora a pergunta que termina num dos fechos que o `bvCompor` acrescenta (`BV_FECHO_LISTA`, `BV_FECHO_CONVITE`, `BV_FECHO_DECISAO`, uma fonte só); o fecho ainda quebra o "seguidas".
- **"O primeiro" diante da lista de horários é escolha do 1º item** (decisão b, `o-primeiro-como-escolha`): `bvPrimeiroHorario` entra pelo caminho da escolha digitada (resumo e sim), nunca pela gravação direta do toque; conta como escolha para o laço. "Tanto faz" e "qualquer um" seguem sem escolher.
- **Jayme sem promessa de busca** (decisão c, `texto-jaime-sem-promessa`): a regra dos barbeiros que só a equipe agenda proíbe prometer verificar ou buscar horário com eles, também ao pedir o cadastro. Só texto do prompt; filtro e barreiras intactos.
- **Referência da avaliadora com os inícios do agente** (decisão d, `referencia-inicios-livres`): a `referencia_graces` da suíte usa a mesma `bvgLivre` (grade mais os fins de ocupação que cabem inteiros); acabou a reprovação em K4 por "13:10 com o Pedro".
- **P9: fala da equipe em qualquer fila cala o agente** (D13, `silencio-por-mensagem`, `handoff.silencio_por_mensagem`: ligada no TESTE, desligada em PROD): mensagem de gente (aparelho `fromApp` ou painel com `userId` que não é o do agente) segura o contato na fila humana mesmo com o chamado na fila do agente (`fila_ultima_de = 'fala'`, mantida pelo `Upsert contato`); trava de 5 s para a fala do aparelho logo depois da mensagem do cliente (`falhas_recepcao` `gravacao|ausencia_por_tempo`); o vigia só devolve turno de retorno quando fechou um handoff aberto. Ligar em PROD depende do passo 0 (eco real de uma mensagem do aparelho na conexão de teste).
- **P10: reenvio conferido da resposta que falhou** (D14, `reenvio-conferido`, `reenvio.ativo`: ligada no TESTE, desligada em PROD): a migração 0021 cria `saidas_pendentes` (e o índice `handoffs (contato_id, iniciado_em)`, item 18 abaixo); o `Falha envio N` guarda a saída que falhou e as seguintes do turno; gatilho próprio no `bv-mensagens` (`A cada reenvio`), sem nó `Agente` e sem ciclo, confere a conexão antes e reivindica com `FOR UPDATE SKIP LOCKED`; não reenvia se alguém escreveu depois; vencida, vira nota interna no chamado com o texto do agente. O deploy recusa ambiente com migração pendente (`scripts/deploy-n8n.py`). Ligar em PROD depende da medição com contato real (texto igual e `origemDoEnvio` `api`).
- **Horário do próprio cliente é "já está marcado"** (M02, `agendar-proprio-horario-e-toque`): a fase 2 do `agendar` fora do toque termina em `ja_marcado`, sem POST, quando o horário está ocupado por agendamento do próprio cliente; com prova de toque e id diferente do tocado, a fase 1 recusa `toque_outro_horario` (registro `graces|toque_outro_horario`). As duas só restringem.
- **Textos decididos em código** (M04, `textos-em-codigo-1012`): "mto/mt obrigado" encerra calado; resposta ao lembrete ou ao convite não abre com "Oi!" (`bvLojaFalouPrimeiro`); "está feito" conta como escrita feita no K5 (`BV_ESTA_FEITO`); "2ª vez" sai do lembrete (`bvSemSegundaVez`, padrão único em `shared/texto.js`).
- **Dia da semana em código** (M05, `dia-da-semana-em-codigo`): `bvCorrigirDiaSemana` reescreve no `bvCompor` o dia ao lado de um DD/MM; `horarios_livres` com data que contradiz o dia dito na rajada (`bvDiaDito`, fora de `BVG_CAMPOS`) devolve `dia_nao_bate` com a data certa.
- **Registros que faltavam** (M09, `registros-confirmacao-e-aviso`): `Registrar irmas` grava o 200 com `sucesso: false` (critério do `bvMSucesso`); `Enviar aviso equipe` usa `chatmaster.timeout_ms`.
- **Higiene dos testes** (M11, `higiene-suite-1012`): o teste unitário da suíte não mede mais no TESTE (`setUpModule` barra rede e SSH); m9 do smoke com contato próprio (502); `cita_duas_pessoas` fixado para "nós dois" e "meu filho e o amigo dele"; roteiro permanente R76 (contraprova do laço). A fala pelo aparelho do R71 sai com o chamado sem ninguém assumir (o `evento-03` vem assumido, e chamado assumido vale como fila humana).

## 10/12 (noite): onda 3, as recomendações aprovadas pelo owner (cada item com sua spec em `docs/specs/`)

Decisões do owner de 10/12 à noite ("sigo as recomendações": itens 11 a 17 e 19 do mapa e D9) e a troca da conexão de teste. Prova: a bateria completa com tudo junto (402 testes); a medição no TESTE com o modelo vem antes da promoção.

- **Sem cadastro, o pedido do barbeiro que só a equipe agenda transfere na hora** (item 11, `jayme-sem-cadastro-transfere`): saíram a recusa `cadastre_primeiro` da transferência e a marca `pedido.sem_cadastro_desde`; a equipe cadastra (R21). Quem diz que já é cliente segue o `ja_cliente`. Filtro e barreiras de escrita do Jayme intactos.
- **Conversa transferida pelo barbeiro da equipe fica com a equipe** (item 12, `vigia-nao-devolve-barbeiro-da-equipe`): o `Filas paradas` não encerra nem devolve ao agente o handoff `barbeiro_humano` em que a equipe não falou depois do início; a equipe recebe um segundo aviso, uma vez só (`Reavisa?`, `Marcar reaviso`; o motivo passa a `barbeiro_humano_reavisado`). O motivo `barbeiro_humano` só é gravado com prova do código (`bvgDaEquipe`, ou a fala cita o nome ou um apelido de `graces.barbeiros_humanos`); sem prova fica `barbeiro_equipe`. Não há teto de permanência na fila humana.
- **"Outro dia com ele" busca sozinho** (item 13, `outro-dia-busca-proximos`): no toque, `horarios_livres` procura em código, num estágio só, os próximos dias de funcionamento do mesmo barbeiro (`graces.outro_dia_dias`, 6; `bvgProximosDias`) e mostra o primeiro com horário.
- **Cadastro em número antigo transfere no primeiro turno** (item 14, `ja-cliente-transfere-com-numero`): `ja_cliente` com a prova da fala (`numero_antigo`, derivada de `texto_cliente` no `bvGNormalizar`: telefone com DDD diferente deste WhatsApp, ou "não uso mais o número do cadastro" / "só uso este") transfere na primeira chamada (registro `encaminhar_equipe|ja_cliente|numero_antigo`); sem a prova, segue o pedido do número (R80).
- **Janela de 30 s só para o cumprimento sozinho** (item 15, `janela-maior-so-cumprimento`): a rajada que abre a espera só com um cumprimento (`bvSoSaudacao`) espera `buffer.janela_saudacao_s` (30); o resto segue em 15 s, com o teto de 60 s; `execucao.timeout_s` passou a 335.
- **Transferência com a loja fechada** (item 16, `transferencia-loja-fechada`): o texto é `textos.encaminhar_equipe` mais `encaminhar_aberta` ou `encaminhar_fechada` ("A equipe te responde assim que a loja abrir."), por `handoff.funcionamento` e pelos feriados de `convite.dias_sem_envio` (`bvMLojaAberta`); o eco das duas variantes é reconhecido como do agente (`bvEquipe`). O vigia só encerra ou reavisa com a loja aberta agora e no início do prazo. Desde 16/12, `handoff.funcionamento` é a fonte única do horário da loja, fixado pelo owner (seção de 16/12).
- **Lembrete da série do balcão e convite sem o 9** (item 17, `conciliacao-serie-e-telefone`): a migração 0022 troca a chave das pendentes para `(graces_agendamento_id, tipo, inicio)`; cada ocorrência da série ganha lembrete, e o convite acha o contato de 12 dígitos por `bvMCelular`. Aplicar a 0022 antes do deploy, fora do horário de atendimento (o código anterior falha com o índice novo; ver `docs/infra.md`).
- **Observabilidade** (item 19, `observabilidade-1012`): o `bv-vigia` apaga `falhas_agente` com mais de 90 dias; o `bv-alerta` avisa o lembrete de 1 h que não saiu (`lembrete_hora`); o vigia externo do n8n (`config/vps/barbearia-vigia-n8n.sh` e `.cron`) é instalado pelo owner no servidor.
- **"Nós dois" e "o amigo dele" são duas pessoas** (D9, `duas-pessoas-nos-dois`): a prova `cita_duas_pessoas` passa a contar "nós N" e o par com amigo, primo, irmão ou colega "dele"; "nós dois vamos pensar" liga a prova, que só orienta, sem escrita (R83).
- **Conexão de teste 160** (#370): a 145 deixou de existir na conta; o TESTE usa a 160 ("Atendimento Chat Master Veloz", só de teste), que também é a reserva do alerta de WhatsApp fora do ar em PROD.

Ordem do deploy de PROD: aplicar a 0022; publicar só o `bv-recepcao` (`--so bv-recepcao`, para o eco do texto novo da transferência) e depois o resto (o `bv-graces` sai antes do `entregar-rajada`).

## 11/12: P9 e P10 medidos com WhatsApp real e ligados em PROD

Medição no TESTE com o número do owner como cliente, na conexão de teste 160 (itens 24 e 25 do plano):

- **P10, texto igual:** 5 de 5 entregas com o texto do Chat Master (`body`, ou `interativo.texto` na lista) igual a `mensagens.conteudo`, inclusive acento, emoji, negrito, travessão e lista; `origemDoEnvio` `api`. A `bvMReenvio` sobre o GET real dá `ja_entregue` (e `enviar` com o texto trocado ou fora da janela do turno).
- **P10, reenvio atrasado:** com `chatmaster.timeout_ms` de 1 ms só no `entregar-rajada`, o `envio_falhou` guardou a saída e o reenvio entregou uma vez só, cerca de 90 s depois.
- **P10, vencimento:** com a espera do reenvio acima da validade, a saída venceu (`reenvio_vencido`) e virou nota interna no chamado, só no painel.
- **P9:** a fala digitada no aparelho da 160 (`fromApp`, origem `celular`) gravou a linha `equipe-` e `fila_ultima_de` `fala` com o chamado pendente, sem atendente, na fila do agente; a mensagem seguinte do cliente teve turno concluído sem resposta.
- **Antes, o eco do aparelho (item 25):** a fala digitada no aparelho chega com `fromApp`, e a resposta do próprio agente sem ele.
- A ausência automática do aparelho foi desligada pelo owner em 10/12 à tarde e não saiu mais (última em 10/12 às 07:21).

Com isso, `handoff.silencio_por_mensagem` e `reenvio.ativo` passam a `true` em PROD (vale a partir do deploy da promoção 5). Lição da medição: chamado assumido pelo painel (com `userId` de atendente) cala o agente pela regra de 25/11, antes do P9.

## 12/12: o toque virava resumo quando o modelo buscava de novo (R1)

- **Sintoma:** desde 04/12 o R1 (o toque no horário agenda direto) reprovava uma execução de vez em quando, sempre sem escrita e com uma proposta pendente: o toque virava resumo.
- **Causa:** um harness repetiu o R1 12 vezes guardando o estado antes e depois do toque, e houve 1 falha. No turno do toque o modelo chamou `horarios_livres` de novo antes do `agendar`, apesar da linha do contexto ("sem buscar horários de novo"). A busca gravou outra oferta, com outro `em`, e a prova do toque (`id@em`) deixou de bater, por isso o `bvgTocou` caiu no resumo. A limpeza da suíte e a corrida não tinham parte.
- **Correção:** o nó `Ferramenta horarios_livres` recebe a prova do toque do `Preparar`, como o `agendar`. É um campo do fluxo, fora do alcance do modelo. Com o toque na oferta atual, `horarios_livres` não busca: devolve `ja_tocou` com o id tocado e registra `graces|toque_sem_busca`. A condição é a mesma do `toque_outro_horario` (`bvgToqueAtual`), e nenhum nó ou ligação é acrescentado.
- **Medição no TESTE:**
  - o R1 rodou 12 vezes sem a avaliadora, e nenhum toque virou resumo;
  - os 19 roteiros com toque (R1, R19, R20, R31, R33 a R35, R42, R48, R49, R51, R53, R61, R63 a R67 e R83) foram aprovados;
  - a chamada direta ao `bv-graces` publicado devolveu `ja_tocou`, com a oferta intacta.
- **Visto à parte, 1 em 12:** no turno do pedido, o modelo perguntou o horário em vez de buscar a lista. Isso acontece antes do toque e não é desta correção.
- **PROD, de 05/12 a 11/12:** houve 95 toques em horário. 59 gravaram direto e 19 viraram resumo, parte deles de forma legítima (janela de 3 dias, turno de retorno). Pelo banco não dá para separar quantos vieram da busca repetida.

## 13/12: horário fixo semanal citado pela hora (leitura pós-deploy de 12/12)

- **Caso:** um cliente com série semanal aos sábados, às 13:20, escreveu num sábado às 11:34: "Tenho um horário às 13:20, preciso que seja mais tarde!!". `meus_agendamentos` devolveu as 10 próximas ocorrências da série. O agente mandou a lista duas vezes ("Qual deles você quer passar para mais tarde?"), o cliente respondeu sem escolher, e a linha "Laço" o mandou para a equipe (`nao_resolvi`).
- **Por que o código, e não o prompt:** a regra "sem afirmar você qual é o mais próximo" vem da suíte de 16/11, quando o modelo apontou como mais próximo um agendamento que não era. A ocorrência é escolhida pelo código.
- **Correção:**
  - o nó `Ferramenta meus_agendamentos` recebe a fala do cliente no turno (`texto_cliente` do `Preparar`, como `horarios_livres`), fora do alcance do modelo;
  - o `Normalizar` deriva `hora_sem_dia` dessa fala (`bvgHoraSemDia`): as horas ditas, sem nenhum dia na fala. Data, "dia N", dia da semana, "amanhã", "semana", mês, "todos", "sempre", "fixo", "série" e "horários" deixam a lista como antes; "hoje" é aceito;
  - quando os agendamentos futuros na hora dita são duas ou mais ocorrências do mesmo horário fixo (mesmo dia da semana, hora, serviço e barbeiro), a ferramenta devolve só a mais próxima (`bvgSerieDita`), com a orientação de seguir com ela dizendo o dia, sem perguntar qual. Com "hoje", só a de hoje. Os futuros da conversa seguem todos;
  - a remarcação segue com o resumo e o sim; nenhum nó ou ligação é acrescentado.
- **Medição no TESTE:** foi usado o cadastro de teste, que tem uma série real aos sábados às 11:20 com o Pedro Henrique. A conversa teve dois turnos, "Tenho um horário às 11:20, preciso que seja mais tarde" e "Pode ser às 13:00", sem nenhum sim.
  - Sem a correção, 3 de 3 execuções falharam, como em PROD ("Qual horário das 11:20 você quer mudar para mais tarde?", com a lista das datas).
  - Com a correção, 8 de 8 seguiram com "sábado, 19/12, às 11:20, com o Pedro Henrique" e buscaram horários mais tarde. Não houve lista de datas nem transferência.
- **Sem roteiro na suíte:** a série tem de ser criada pela equipe na Graces (a API não cria recorrência), e um roteiro preso aos dados reais do cadastro de teste já quebrou antes (item 26). Nenhuma das 155 falas da suíte aciona a escolha nova.

## 13/12: a equipe respondeu e parou, e o vigia devolvia o cliente do barbeiro da equipe (leitura pós-deploy de 13/12)

- **Caso:** um cliente do barbeiro que só a equipe agenda perguntou se o Pedro tinha horário na segunda à tarde e foi transferido (`barbeiro_humano`). A equipe respondeu com um áudio. O cliente escreveu "pode ser 16:40" e, 12 minutos depois, perguntou se havia horário à tarde no dia 22. A equipe ficou 60 minutos sem responder, e o vigia devolveu a conversa ao agente: pela regra do M14, só ficava com a equipe a transferência em que a equipe não tinha falado. O turno de retorno perguntou o serviço, com a lista, e, quando o cliente escolheu, transferiu de novo pela barreira do barbeiro da equipe. A equipe só respondeu 34 minutos depois.
- **Não é caso isolado:** desde o M14 em PROD (11/12, 22:37), o vigia devolveu ao agente duas transferências `barbeiro_humano` em que a equipe tinha respondido. A outra é a do contato que ouviu do turno de retorno uma data dita pela equipe e ausente da Graces (`agente|sem_lastro`, 12/12). As outras cinco foram encerradas caladas, porque o cliente só agradeceu. Devolvida ao agente, a conversa do cliente do barbeiro da equipe só pode voltar para a equipe.
- **Correção:** um nó de código, `Classificar parados`, entre o `Filas paradas` e o `Reavisa?`. A regra está em `bvMParadoDaEquipe` (`shared/mensagens.js`). Na transferência `barbeiro_humano` com a equipe que respondeu e o cliente pedindo de novo (o mesmo critério do encerramento, `bvMRetomaFila`), a conversa fica na fila humana e a equipe recebe o segundo aviso, uma vez só, como no M14. Se já foi reavisada, fica. Quando o cliente só agradeceu ou confirmou, segue o encerramento calado de antes, e os outros motivos não mudam. O `Filas paradas` passa a devolver o `motivo` da transferência. Isso responde à pergunta do M14 "estender a regra à equipe que respondeu e parou".
- **Prova:** o TESTE tem `handoff.encerrar_ativo` desligado, então o ramo não roda lá. A prova são as consultas no Postgres descartável (`test_silencio_por_mensagem.py`, com o `motivo` na saída) e o nó renderizado nos dois ambientes (`test_workflows_mensagens.py`), com a linha do caso real: os dois textos do cliente chegam como "?", e a linha vira reaviso. `tests/mensagens.test.js` cobre a regra: reaviso, já reavisada, só agradeceu ou confirmou, outros motivos e as linhas que a consulta já decidiu.
- **Fora:** o teto de permanência na fila humana e o texto próprio do segundo aviso continuam como perguntas do M14.
- **Defeito achado na leitura de 14/12 (promoção 8), corrigido no mesmo dia:**
  - **O que aconteceu:** a consulta `Filas paradas` cortava em 1 por rodada os candidatos a voltar ao agente, antes do `Classificar parados`. A conversa já reavisada que só fica (cliente 3911, desde 17:45) era a mais antiga e saía em primeiro lugar a cada rodada. A classificação a descartava, e nenhuma outra conversa voltava ao agente, nem as que só agradeceram.
  - **Correção:** a consulta traz todos os que voltam (`z.retorna OR z.ordem <= 5`), e a vaga de 1 por rodada é contada depois da classificação, em `bvMRodadaParados` (`shared/mensagens.js`).
  - **Prova:** testes da função e do nó renderizado, mais a consulta no Postgres descartável (os 2 com transferência aberta vêm juntos).
  - **Até o deploy:** destrava quando a equipe responde à conversa presa.

## 13/12: remarcação de várias pessoas perdida em silêncio (leitura pós-deploy de 13/12)

- **Caso:** um cliente marcou duas crianças para domingo, às 12:40 e às 13:20. Depois pediu para desmarcá-las e recebeu a lista "Remarcar / Cancelar mesmo" (proposta `cancelar_conjunto` pendente). Respondeu "marca para os três na terça à noite" e tocou no horário do corte adulto. O toque gravou o adulto direto, como manda a regra de 04/12: as crianças estavam antes do dia novo, fora da janela de `graces.confirma_ate_dias`. O `Substituir pendente` encerrou o cancelamento, porque toda proposta nova encerra a pendente do contato, e nada avisou o modelo. O agente tinha dito "vamos remarcar os três", e as crianças ficaram no domingo. A equipe corrigiu depois: apagou as duas de domingo e as marcou na terça.
- **Causa:** a decisão de 28/11 cobre só um sentido: o `cancelar` com um `agendar` aguardando o sim. O inverso, uma proposta nova com um cancelamento ou uma remarcação aguardando, encerrava a pendente sem dizer nada.
- **Correção (`bvgAvisoPendente`, na saída do `bvGPlano` e do `bvGPasso`):** quando a proposta nova encerra uma pendente de `cancelar`, `cancelar_conjunto`, `reagendar` ou `trocar_servico` sem tocar as ocorrências dela, o resultado leva `pendente_descartada`. Vale para o resumo e para a gravação direta, e as ocorrências se comparam por id e início. O texto diz o que continua marcado e manda dizer isso ao cliente numa frase sem pergunta, sem falar em remarcado ou cancelado. Fica o registro `graces|pendente_descartada`, que o `bv-alerta` não conta. Pendente de `agendar` fica como era, porque o resumo novo já diz o que vale. Nada muda na gravação, nas barreiras, nos nós nem na regra do sim.
- **Medição no TESTE:** cliente de teste com dois cortes infantis semeados na segunda e as falas "Quero desmarcar os dois cortes infantis de segunda", "Marca para os três na quarta-feira à tarde. Começa pelo meu, um corte adulto", seguidas de um toque. Conta a rodada em que uma proposta nova encerrou o cancelamento.
  - Sem a correção, 2 de 3 rodadas chegaram ao caso: o agente ofereceu os três em sequência, e o resumo encerrou o cancelamento sem dizer que as crianças continuavam na segunda. Nenhuma das 2 disse.
  - Com a correção, 6 de 8 chegaram ao caso, e as 6 disseram no resumo, sem pergunta a mais, que os dois cortes infantis de segunda continuavam marcados. O registro `graces|pendente_descartada` saiu nas 6.
  - As rodadas que não chegaram ao caso acontecem também sem a correção (1 de 3): o agente tomou o horário do adulto como remarcação de uma das crianças, ou perguntou os serviços. O cancelamento seguiu pendente, sem perda.
  - O caminho do toque que grava direto não apareceu no TESTE, onde o agente preferiu a sequência dos três. Ele está coberto em `tests/graces.test.js` (gravação direta, resumo, remarcação da mesma ocorrência, pendente de agendar, falha anterior).
- **A transferência no fim do caso não veio do modelo:** o toque nas crianças, às 12:18, foi o 21º turno do contato na hora, e o limite `agente.turnos_max_contato_hora` (20) transferiu por `nao_resolvi` sem rodar o modelo. Desde 01/12, isso aconteceu com 2 de 435 contatos. O owner decidiu manter o limite como está (14/12), seguindo a recomendação: é raro, e a perda calada e as confirmações repetidas inflaram a contagem nesta conversa.
- **Furo achado na investigação (corrigido a pedido do owner):** quando a mensagem do agente oferecia a equipe junto com a lista de horários ("prefere falar com a equipe ou escolher outro horário?", como às 12:07 deste caso), o toque num horário contava como aceite da oferta (`oferta_equipe_aceita` em `bvSinaisTurno`) e liberava a transferência. Agora o toque num item da lista, inclusive "o primeiro", é escolha e nunca aceite. A resposta digitada que aceita ("pode passar pra equipe") continua aceitando, e nenhuma lista tem item de equipe.

## 14/12: correção emergencial da leitura de PROD de 14/12 (três altas, duas médias e a causa do 426)

Pedido do owner em 14/12, pelo rito agêntico e pelos pilares (deduplicação, segurança, escalabilidade, performance): cada frente foi feita por um agente especialista, revista por dois (pilares e conversa) e ajustada quando a revisão bloqueou. As altas (F1, F2, F3 e a F6, causa do 426) vão num PR, e as médias (F4 e F5) em outro. Tudo em `workflows/shared/` e nos nós que já existiam: sem nó novo, sem topologia nova em torno do `Agente`, sem chamada nova à OpenAI.

**Ordem do deploy.** O script publica o `bv-graces` antes do `entregar-rajada`, que é o que a F2 e a F3 pedem (a operação `reler_agenda` precisa existir quando o `Identificar` a chamar). Com a F5, nos segundos entre os dois, a busca de corte infantil ou juvenil é recusada (`idade_nao_dita`) e nada é gravado; o modelo pergunta a idade.

**Em PROD e decisões do owner (15/12).** As altas entraram na promoção 9 (#385, #386, 13:31 SP) e as médias na promoção 10 (#387, #388, 13:40 SP). O owner seguiu as quatro recomendações:
1. F1: a barreira do "só X" vale para o serviço colado ou sobreposto, não para o dia inteiro.
2. F2: a regra da terceira vez vale para todas as listas de decisão de busca, não só para "Barbeiros diferentes / Agendar separado".
3. F5: "criança" dita pelo cliente prova o corte infantil.
4. F5: o serviço do último atendimento (repetir e convite de volta) fica isento da pergunta da idade.

### 14/12: "só X" logo depois de marcar não vira um segundo agendamento (F1)

**O caso (PROD, 14/12).**
1. O cliente tocou no horário e o Cabelo adulto + barba das 14:40 foi gravado direto.
2. Logo depois escreveu "só cabelo". Saiu a lista de cortes, e a busca do corte adulto descreveu o combinado do dia como "um serviço a mais", oferecendo 14:00 e 16:00 colados.
3. Ele tocou 14:00. Como já tinha agendamento no dia, saiu o resumo com "já tem 14:40, posso confirmar também?".
4. "até amanhã, obrigado" e "Ok" chegaram juntos, e o "ok" confirmou.

Ficaram na agenda o corte das 14:00 e o combinado das 14:40, com o mesmo barbeiro. Nenhum código impedia o serviço contido colado, e o prompt só ensinava a incluir.

**A correção.**
- "Só X" logo depois de um agendamento feito na conversa ("só cabelo", "só o corte", "sem a barba"), sem pedir outro horário, é trocar o serviço desse agendamento, com resumo e sim, pelo caminho que já existe (agendar com substitui_id_opcao_agendamento).
- Barreira em código no agendar (`bvgIncluso`): agendamento novo do mesmo cliente, no mesmo dia, com o mesmo barbeiro, colado ou sobreposto a um que ele já tem, e com um serviço contido no outro (o mesmo serviço, ou o combinado e um avulso de adulto), não é proposto nem gravado. Sai `servico_incluso`, com o caminho da troca (ou do reagendar) e a pergunta de para quem é, e o registro `graces|servico_incluso`.
- A busca descreve o serviço contido como troca ("não ofereça os dois"), não como serviço a mais.
- Seguem como antes: horário separado no dia, outro barbeiro, serviço diferente (a barba depois do corte, o infantil) e a troca.

**Duas pessoas (D1/D2).** Libera a barreira:
- outra pessoa na fala do turno ou da busca. O parente adulto só conta com "pra/do/e" antes, porque "valeu meu amigo" é vocativo; "não é pra mim" conta.
- num turno depois da recusa, a resposta à pergunta (`pedido.incluso_avisado`, `bvgRespondeuQuem`): qualquer fala que não seja do titular (sim, troca, "pra mim", sem fala) nem toque na lista. Por exemplo "é pro Lucas", "o Pedro", "pra ele", "irmão".

A liberação sai com o resumo e o aviso de que ele já tem horário no dia, nunca com a escrita direta.

**A regra do sim** não mudou. Em 20 execuções com despedida na fala do sim, 19 eram confirmações legítimas: o defeito era a proposta existir.

**Limites.**
- Horário separado no mesmo dia (corte às 11:20 com o combinado às 14:40) segue como proposta, com o aviso de duplicidade. Em 15/12 o owner manteve a barreira só para o colado ou sobreposto.
- "obrigado meu filho" e "valeu menino" ainda contam como outra pessoa na fala do turno.
- Com `graces.agendar_no_toque` desligada, o toque depois da recusa libera.
- Futuro sem horário de fim (a Graces manda hoje) só barra o novo que chega até o início dele.

**Deploy:** `bv-graces` antes do `entregar-rajada`. Medição no TESTE pelo harness da F1, com os cenários so_x e outra_pessoa, 6 execuções cada.

### 14/12: a mesma lista de decisão saiu três vezes e o cliente desistiu (contatos 426 e 1050)

**O que houve.**
- Contato 1050: "Ver outros barbeiros" voltou duas vezes a mesma lista "Outro dia com ele / Ver outros barbeiros". O id do item não era resolvido em código; caía no modo de encadeamento, voltava opcao_desconhecida ("mande a lista de novo"), e o toque com id poupava o laço. A equipe então ofereceu o Kiel às 19:20.
- Contato 426: "Barbeiros diferentes / Agendar separado" saiu três vezes. Cada busca grava oferta nova (outro `em`), e a contagem por oferta não somava. A orientação genérica escondia que ninguém oferecível faz a mão (na Graces, só o barbeiro de teste, filtrado). O horário tocado (16:00) junto de "tudo na sequência?" se perdeu. A lista de barbeiros saiu sob "Primeiro, escolha o horário", e o texto quebrado "Você prefere. O que você prefere?" saiu nos dois casos.

**O que mudou** (em código, sem nó novo, sem topologia nova e sem chamada nova à Graces ou à OpenAI):
- "Ver outros barbeiros" é resolvido pelo id em `horarios_livres`, como o "Outro dia com ele": qualquer barbeiro, no mesmo dia e faixa do item, ignorando o que o modelo mandou junto.
- `bvSemDecisaoRepetida` (Compor): a mesma lista de decisão de busca, contada pelos títulos já enviados na sessão, não sai pela terceira vez. Saem o motivo e a oferta da equipe em pergunta. O aceite é o sinal `oferta_equipe_aceita`, então a transferência continua só com sinal do fluxo. A decisão do cancelamento fica de fora.
- Sequência sem barbeiro único:
  - a orientação diz qual serviço o barbeiro escolhido não faz e propõe separar;
  - se nenhum barbeiro oferecível faz o serviço, a decisão não sai: o resto segue com o escolhido e o serviço fica com a equipe, oferecida em pergunta;
  - o horário tocado no mesmo turno, vindo de `sinais.escolha` (do fluxo) e só se for do dia da busca, segue para o resumo, e nada grava sem o sim.
- O gancho "<...> você prefere:" sai em qualquer redação, e fica só a pergunta de fecho.
- O pedido de escolha sem "?" conta como pergunta: a lista de barbeiros não sai sob "escolha o horário".

**Efeito a observar.** Os rótulos da decisão são genéricos. Três buscas diferentes sem horário na mesma sessão (outro barbeiro, outro dia) somam, e a terceira vira motivo + oferta da equipe. É a regra pedida ("mesmos rótulos"). Se o owner preferir, dá para estreitar a contagem ao modo de encadeamento.

**Deploy.** `bv-graces` antes do `entregar-rajada`: o `horarios_livres` passa a receber `sinais` do Preparar.

### 14/12: agenda afirmada sem ser relida (contato 854)

**Caso (PROD, 14/12).**
- 12:55: o cliente pediu para reconfirmar o próximo horário e recebeu uma lista de um item só, com "Qual fica melhor pra você?".
- Depois disso o balcão trocou o agendamento, sem passar pela conversa: às 13:45 a reconciliação cancelou o lembrete como `orfa` e às 14:00 nasceu outro, às 20:20.
- 15:00: saiu a retomada "A gente não terminou de marcar...". Era uma remarcação.
- 15:06: a resposta ao "Não" disse que o horário velho "continua mantido".

**Causa (medida).**
- Dentro da sessão de 120 min o fluxo não relia a agenda.
- O contexto levava o `pedido.futuros` das 12:55 e a linha "já listados nesta conversa ... sem chamar meus_agendamentos de novo".
- A retomada não olhava se a agenda tinha mudado.

**Correção.**
- **Agenda relida antes do modelo.** Acontece depois de uma pausa acima de `conversa.reler_agenda_min` (30) ou na resposta a uma retomada.
  - O nó `Identificar`, que já existia, chama `reler_agenda` no bv-graces. É uma GET, só para o cliente identificado, fora das ferramentas do modelo, sem nó novo e sem topologia nova.
  - Os futuros novos vão ao contexto (`bvClienteRelido`). O que sumiu vira a linha "não está mais na agenda dele" e sai de `pedido.agendamentos`.
  - A lista "já listados" sai do contexto.
  - Se a Graces falhar, nenhum futuro vai ao modelo e a linha `sem_agenda` manda chamar `meus_agendamentos` antes de afirmar.
  - Leitura cortada no teto de 10: `ate` impede que o que vem depois dela seja dado como sumido.
- **Barreira no `Compor` (`bvCitaSumido`).**
  - A resposta que cita um DD/MM HH:MM que sumiu nesta releitura sai como a agenda lida, em texto fixo (`textos.agenda_relida` ou `textos.agenda_relida_sem`), e fica registrada como `agente|sem_lastro` com code `agenda`.
  - O turno que criou proposta ou oferta nova sai como veio: o resumo do horário pedido de volta precisa chegar ao cliente, pela regra do resumo e do sim.
- **Retomada.**
  - Não sai quando a agenda da conversa mudou na sessão: lembrete cancelado como `orfa` ou `reagendada`, ou lembrete novo.
  - Na busca de remarcação (`opcao_id` `ag`) diz "remarcar" (`textos.retomada_remarcar`).
- **Agendamento único.**
  - A oferta de um agendamento só não leva "Qual fica melhor".
  - Se o texto cita o dia e a hora, sai sem lista.
  - Se não cita e não pergunta, ganha a frase do agendamento (`bvItemAgenda`).
  - Se pergunta, a lista de um item segue.

**Desempenho.** Cerca de 25 GETs a mais por dia na Graces, só nos turnos depois de uma pausa. Nenhuma chamada nova à OpenAI.

**Fica de fora.**
- Mudança no balcão no meio de uma conversa sem pausa de 30 min.
- Horário citado sem DD/MM ("segunda às 12h"): passa na barreira, mas a linha de contexto vale.
- "Tarde" sozinho como cumprimento.

**Deploy.** Novas chaves em `config/ambientes/*.json`. Publicar `bv-graces` antes do `entregar-rajada`, porque a operação nova precisa existir quando o `Identificar` a chamar. Depois, `bv-mensagens`.

**Medição.** Harness F3 (A, B e C) no TESTE.

### 14/12: serviço sem barbeiro real agendável fora das listas

**O que aconteceu em PROD (14/12).**
- Contato 426: o cliente pediu cabelo, barba e mão com o Kiel na sexta. O agente disse que tinha encontrado a MÃO MASCULINO para incluir, e a sequência dos três serviços caiu em "nenhum barbeiro faz todos os serviços em sequência", três vezes, até ele desistir.
- Contato 8971: a pergunta de preço de corte recebeu uma lista com "Corte de unha".

**Medido na Graces de PROD (só GET).** Dos 34 serviços ativos, 4 só têm o barbeiro de teste: Corte de unha, ESFOLIAÇÃO, MÃO MASCULINO e PÉ MASCULINO, iguais ao snapshot de outubro. Em duas semanas, 23 de 198 listas de serviço traziam um deles. O catálogo (`/agenda/servicos`) não diz quem faz o serviço; só `/servicos/profissionais`, um serviço por chamada. O contrato dizia que `listar_servicos` tirava esses serviços, mas o código não tirava: o `workflows/README.md` registrava isso como limite conhecido.

**Correção, em código e num lugar só:**
- **Conferência.** `listar_servicos` confere quem faz cada candidato num estágio só, em paralelo (`bvgConferirServicos`, até `graces.max_consultas_estagio`). O filtro é o mesmo da lista de barbeiros (`bvgBarbeiros`: sem o de teste e sem o barbeiro da equipe). Depois volta ao catálogo já lido, sem nova leitura.
- **Regra do serviço oferecível.** Continua em `bvFiltrarServicos`, que agora recebe os ids conferidos.
- **Pedido pelo nome.** Quando a busca só acha um serviço assim, a orientação única (`bvgSemBarbeiroReal`) manda dizer que ele não é marcado pelo WhatsApp e oferecer a equipe (`transferir_atendimento` com `nao_resolvi`), sem dizer que encontrou e sem citar barbeiro. A lista de barbeiros e a busca de qualquer barbeiro usam a mesma orientação.
- **Serviço só do barbeiro da equipe.** Recebe o mesmo tratamento: não é listado, e o nome dele não aparece. Hoje não há nenhum.
- **Último atendimento.** Um último serviço sem barbeiro real não é proposto para repetir.
- **Falha de leitura.** Se a consulta de um serviço falha, ele fica na lista, como antes, e a falha é registrada.

**Custo.** Uma rodada de até 20 GETs em paralelo por `listar_servicos`: 50 a 180 ms medidos em 14/12, contra 3 a 5 s de uma rodada do modelo. São 9 a 25 listagens por dia. Busca sem resultado não consulta ninguém. Nenhuma chamada nova à OpenAI e nenhum nó novo.

**Limite.** Numa listagem sem termo, o que passa de 20 candidatos não é conferido e fica fora (a lista mostra 10). A sequência montada com um id antigo de serviço sem barbeiro ainda cai na lista "Barbeiros diferentes / Agendar separado", que é da frente F2.

**Deploy.** Código compartilhado (`graces.js` e `agente.js`): publicar o `bv-graces`. Sem migração e sem chave de config.

### 14/12: "mais tarde" e "das X em diante" vão até o fechamento, com a noite (F4)

**Caso (PROD, 14/12, contatos 324 e 854).** O cliente viu a lista de tarde e perguntou "não tem mais tarde?". O agente respondeu que o barbeiro não tinha, e que os outros só tinham até 17:20. Depois a equipe marcou o mesmo barbeiro à noite. Outro cliente pediu "das 12h30 em diante" e ouviu "não tem a partir das 12h30 nesse dia"; mais tarde surgiu um agendamento dele às 20:20.

**Medido.** No 324, a busca de "mais tarde" repetiu o período tarde, que vai das 12:00 às 18:00, e cortou a noite dos outros barbeiros (havia horário livre às 18:00 e entre 18:00 e 19:20). No 854, "das 12h30 em diante" virou hora aproximada (só os inícios até 60 min dela). Nos dois casos, o horário do barbeiro pedido que apareceu à noite foi encaixe da equipe, por cima do bloqueio de jornada ou de outro agendamento, invisível pela API. Esse encaixe o agente não tem como oferecer.

**Correção (só em `workflows/shared/graces.js`, sem chamada nova à Graces).**
- "mais tarde", "mais pra tarde" e "mais tardinha" na fala do turno (`bvgMaisTarde`) viram hora mínima: a hora que o modelo mandou ou, sem ela, o início do período. A busca vai até o fechamento. Manhã com "mais tarde" vira o dia todo. Não contam o "mais tarde" negado na mesma oração ("não posso mais tarde que 15h", "mais tarde não dá"); "não tem mais tarde?" é pergunta e conta.
- `bvgDepoisDas` reconhece também "X em diante" e "X pra frente".
- Período vazio com horário depois dele no mesmo dia: a decisão sem horário continua a mesma ("Outro dia com ele" e a busca dos próximos dias de 10/12 seguem), e a orientação diz "mas tem depois, a partir das HH:MM", da mesma consulta.
- O aviso do barbeiro de costume ou do agendamento diz "a partir das X" quando há hora mínima.

**Testes.** `tests/mais-tarde.test.js`, que entra no CI pela tupla de `test_logica_pura_em_node`. O harness de TESTE tem três cenários: A ("mais tarde"), B ("em diante") e C (período vazio com noite).

**Limites.** Encaixe da equipe fora da grade da API. "mais tarde" em outro sentido ("te mando o endereço mais tarde") também tira o período; a lista continua sendo escolha do cliente. "Mais tarde" sem hora parte do início do período, e por isso a lista pode repetir horários de tarde já mostrados.

### 14/12: corte de outra pessoa sem supor a faixa de idade (F5)

**Caso (PROD, contato 9000).** O cliente pediu o Pedro para cortar o cabelo de outra pessoa, citada só pelo nome. O agente disse que ia "considerar o Corte Infantil até 11 anos", sem perguntar a idade, e ofereceu um horário. Depois do toque, pediu "o nome completo do responsável, a data de nascimento e como conheceu", sem dizer de quem era a data. A equipe marcou o corte juvenil (12 a 17 anos), e o cliente achou o sistema confuso.

**Causa (medida).**
- O prompt mandava "para criança, listar_servicos com infantil".
- A busca de "infantil" acha um serviço só, que vira `servico_consultado` com a orientação "siga o atendimento com ele".
- `horarios_livres` não tinha barreira para serviço de faixa de idade.
- Os três textos do cadastro não diziam de quem são os dados.

**Correção.**
- **Barreira em código (`bvgSemIdade`, graces.js).**
  - Vale para `horarios_livres` de serviço de faixa de idade (`bvServicoDeIdade`: infantil, juvenil, criança, kids, adolescente), sozinho ou em sequência.
  - Sem a prova do fluxo, nada é consultado. A ferramenta devolve `idade_nao_dita`, com a orientação de perguntar pela lista de cortes ou a idade, e grava o registro `graces|idade_nao_dita`.
  - A prova é `sinais.idade_dita` (`bvIdadeDita`, agente.js), nunca do modelo. Valem:
    - a idade dita ("8 anos", "dez aninhos"), sem contar tempo decorrido ("faz 2 meses que não corta", "cliente há 5 anos"; "meses" não prova);
    - a faixa citada ou tocada na lista, pelo mesmo vocabulário que barra;
    - "criança", que é o infantil (R18 do owner);
    - a resposta curta à pergunta da idade ("doze", "uns 12", "ele tá com 12").
  - Ficam isentos a remarcação (o serviço é o do agendamento), o serviço do último atendimento (repetir e convite de volta) e o serviço da lista de horários em aberto, que já passou pela barreira.
  - As barreiras da equipe vêm antes. Na sequência, o barbeiro só da equipe encaminha antes da pergunta.
- **Prompt.** A regra "Idade de quem vai cortar" substitui o "para criança, infantil": filho, filha ou alguém citado só pelo nome, sem a idade dita, leva a pergunta com a lista. Adulto evidente dispensa a pergunta, e "criança" é o infantil. O resultado único de faixa de idade no `listar_servicos` avisa para não supor.
  O corte da faixa pedido pelo nome ("corte juvenil pra ele") ou escolhido na lista é a escolha e dispensa a pergunta da idade, no prompt e no aviso do `listar_servicos`. A suíte do TESTE de 15/12 reprovou R61 e R66: o agente insistia na idade até transferir, e o código já aceitava a faixa dita.
- **Cadastro.** `BV_DADOS_CADASTRO` é um texto único nos três pontos. Diz que os dados são de quem escreve, o titular, mesmo quando o atendimento é de outra pessoa.
- **Fluxo.** O nó "Ferramenta horarios_livres" do `entregar-rajada` recebe `sinais` por expressão, sem nó novo e sem campo novo.

**Decisões ratificadas pelo owner em 15/12** (tomadas na revisão para não quebrar o que está em PROD):
- "criança" prova o infantil, o que mantém o R18;
- o serviço do último atendimento fica isento da barreira.

**Deploy.** Não há migração. O script publica o `bv-graces` antes do `entregar-rajada`, a ordem que a F2 e a F3 pedem. Nos segundos entre os dois, o `bv-graces` novo ainda não recebe `idade_dita` nos `sinais`: uma busca de serviço de faixa de idade sai como `idade_nao_dita` e o agente pergunta a idade, sem escrita nem outro efeito.

**Medição (TESTE, 15/12).** Harness da F5 (caso e variante com duração): 6/6 antes e 6/6 depois do ajuste da faixa dita, sem a barreira precisar segurar busca. Depois do ajuste, os roteiros de idade passaram: R18, R61, R63–R66 e R83 em duas rodadas, R6 em uma.

## 16/12: horário de funcionamento fixo, fora da Graces (decisão do owner)

Na resposta à análise de transferências de 16/12, o owner fixou o horário da loja: "esse valor de funcionamento não deve vir da Graces [...]. Para efeito de agendamento, considerar os horários da Graces."

- **Horário fixo**, em `handoff.funcionamento` ("1" = segunda … "7" = domingo), nos dois ambientes:
  - segunda: 12:00–21:00;
  - terça a sexta: 09:20–21:00;
  - sábado: 09:20–19:00;
  - domingo: 09:20–15:00.
- **Uma fonte só.** A ferramenta `funcionamento` responde direto dessa config, sem `GET /agenda/configuracao`. A mesma config decide o texto da transferência com a loja fechada (`bvMLojaAberta`) e quando o vigia encerra. A avaliadora da suíte (K4) também lê o horário dela.
- **Para agendar, nada muda.** `horarios_livres` e `bvgLivre` seguem a grade da Graces.
- **Horário da grade fora do fixo:** é oferecido. Em 16/12, só lendo, a Graces oferecia no domingo 20/12 o Pedro Henrique às 08:40 e o Rodrigo até 16:40, para corte adulto. Em 16/12 isso era tratado como risco, corrigido na jornada do barbeiro na Graces. Pela decisão de 17/12 (seção própria), é oferta válida.
- **Deploy:** sem migração. Mudam a config e o código do `bv-graces` e do `entregar-rajada`.

## 16/12: cliente que ficava sem ninguém (onda 1 da análise de transferências)

O owner pediu em 16/12 uma análise profunda: o agente atende de forma integral, sem transferências indevidas? A análise (relatório em `relatorios/atendimentos/`, fora do git) mostrou que só 4 de 48 transferências eram evitáveis e que o buraco maior era o cliente que ficava sem ninguém. Esta onda segue as decisões do owner de 16/12. Cada frente foi feita por um especialista e revista por dois revisores (pilares e conversa), com ajustes até a aprovação.

- **S2, a transferência aceita grava a fila humana.** O `Registrar handoff` grava `contatos.fila_id` só com 2xx da updateAPI, sem tocar `fila_interacao_em`. Antes disso, a transferência em que ninguém falava nunca era vista pelo vigia; eram 10 desde 01/12.
- **Reaviso único, de qualquer motivo (decisão 3 do owner).** No `Filas paradas`, a transferência em que a equipe não falou depois do início (toda fala `equipe-%`, sem o limite de 24 h) recebe um reaviso, `textos.reaviso_equipe`, depois de `handoff.encerrar_apos_min` com a loja aberta. O motivo vira `X_reavisado` e fica registrado em `handoff|reaviso`.
  - Nos motivos fora de `barbeiro_humano*`, o cliente que escreveu depois da transferência volta ao agente pelo turno de retorno, `encerrar_apos_min` depois da última entrada e do reaviso, na vaga de 1 por rodada. As mensagens desde a transferência vão junto.
  - Quem não escreveu fica com a equipe.
- **S3, 2º aviso do cliente do barbeiro que só a equipe agenda.** Ainda sem resposta, ele recebe um 2º aviso depois de `handoff.segundo_aviso_min` (180) com a loja aberta. Não há terceiro aviso. O motivo vira `barbeiro_humano_reavisado_2`, registrado em `handoff|segundo_aviso`.
- **S4, a mensagem que cruza com a transferência, até 30 s, não desfaz nada.**
  - O agente cala (`bvTransferido` com `handoff_ms`) e o handoff fica aberto.
  - O `Upsert contato` mantém a fila humana (`cruzada`).
  - Antes, a mensagem cruzada fechava o handoff como retorno e a equipe recebia aviso em dobro.
- **S1 e decisão 4, o vigia encerra na fila do agente.** O `Encerrar atendimento` manda `queueId` = `chatmaster.queue_id` (107 em PROD; no TESTE, "0" vira `null`) e `userId: null`.
  - O cliente que volta reabre na fila do agente e é atendido.
  - O cliente do barbeiro que só a equipe agenda é transferido de novo, com o aviso.
  - Antes, o chamado reabria na 106 e o agente calava: 9 chamados e 52 turnos mudos desde 01/12.
  - Em 16/12, os setores 106 e 107 de PROD não tinham saudação, chatbot, fluxo, NPS nem "retornar ao atendente" (leitura por GET).
- **S5, o segundo áudio da equipe conta.** A trava de eco do `Registrar equipe` compara só com a saída do agente (`mensagem_id_canal` fora de `equipe-%`). Como todo áudio vira "[áudio]", o segundo em 5 min era descartado.
- **S6, agradecimentos.**
  - O `bvMSoAgradeceu` aceita "pra", "para" e "aí" como apoio e avalia cada frase pelos dois ramos.
  - Dia ou período só conta nos pares "bom dia", "boa tarde", "boa noite" e "até amanhã". Assim "ok pra amanhã" e "ok amanhã", respostas a um horário oferecido, deixaram de encerrar calado.
- **O turno de retorno não zera a pausa da releitura.** O `Montar retorno` renova `ultima_entrada_em` só até 110 min atrás (`janela_recencia_min` − 10). A releitura da agenda depois da pausa (14/12) continua valendo.
- **Fica de fora:**
  - o reaviso de um chamado que a equipe fechou no painel sem falar (o `closed` do Chat Master segue descartado);
  - as transferências abertas antes do deploy sem `fila_id = 106` não são vistas.
- **Primeiro deploy.** Em 16/12, uma leitura de PROD previa 1 reaviso e até 3 segundos avisos na primeira rodada.
- **Deploy.** Não há migração. No deploy entram `bv-graces`, `entregar-rajada`, `bv-recepcao` e `bv-vigia`. A S1 é medida antes na conexão 160.

## 16/12: erros do agente sem transferência (onda 2 da análise de transferências)

Segunda onda das decisões do owner de 16/12. Cada frente foi feita por um especialista e revista por dois revisores (pilares e conversa), com ajustes até a aprovação. Os casos são os da tabela "Defeitos do agente sem transferência" do relatório de 16/12, que fica fora do git.

- **Duas pessoas não saem todas marcadas com menos gravadas** (G-a, casos 218 e 9511).
  - O `pedido.pessoas` guarda `pedidas`, tiradas das falas da sessão (`sinais.falas`), e `marcadas`/`feitos`, atualizados a cada `agendar` gravado num ponto só (`bvgPessoasFalta`).
  - Se falta alguém, o resultado traz `falta_pessoas`. No `Compor`, a frase que dá por marcadas mais pessoas do que as gravadas é trocada pelos resumos gravados mais `textos.pessoas_faltam`, com o registro `agente|sem_lastro` e o código `pessoas`.
  - A desistência ("só eu", "só pra mim", "só ele/ela", "só um/uma") recomeça a conta. "Só um corte pra cada" não conta como desistência.
  - A prova de duas pessoas passa a contar "N crianças".
- **Marca de cliente do Jayme pela última visita** (decisão 2 do owner).
  - O cliente do barbeiro que só a equipe agenda é só quem teve com ele a última visita, sem contar as linhas de corte infantil ou juvenil (`bvgMarcaEquipe`, vocabulário de `bvServicoDeIdade`).
  - Sai o empate no topo das 5 últimas visitas. O habitual não muda.
  - A carga do convite (`gerar-carga-visitas.py`) e o espelho da suíte seguem a mesma regra. Na planilha real, são 139 clientes do Jayme em vez de 157.
- **"Remarcar" de agendamento do Jayme transfere** (G-d, caso 1080).
  - Com a decisão de agendamento humano (`opcoes.humano`) ou com a recusa do lembrete, o toque em "Remarcar" ou a fala curta com "remarcar"/"reagendar", sem "cancelar" e sem negação, vai à equipe sem o modelo (`bvRemarcarDaEquipe`, ramo `Limite?`, motivo `barbeiro_equipe`, que vira `barbeiro_humano`).
  - A linha da recusa do lembrete com barbeiro humano manda transferir.
  - Cancelar o agendamento dele segue igual.
- **"Corte masculino" busca os cortes** (G-e). Os qualificadores masculino, social, normal, simples e tradicional, sozinhos ou junto de "corte", viram `corte` (`BVG_CORTE_GENERICO`).
- **Lembrete com envio incerto aceita o toque com id** (G-b, caso 9130). Só o toque com id prova que a lista chegou (`bvMConfEscolher`, `Reivindicar`). O título e o "sim" digitado seguem recusados. A remarcação ou o cancelamento pelo agente encerram a linha incerta (`Persistir`).
- **Números internos ignorados** (G-f). A recepção descarta as mensagens dos números de `handoff.avisar_numeros` (`bvNormalizar`, por `bvMCelular`). A fala da equipe segue registrada.
- **Comprovante em PDF vai à equipe** (G-h, decisão 5 do owner).
  - O documento (`application/*`) vai à equipe sem passar pelo modelo, com o motivo `documento`, `textos.documento` e o texto de loja aberta ou fechada.
  - O modelo não consegue usar o motivo `documento` por conta própria: sem `origem: 'fluxo'`, ele vira `nao_resolvi`.
- **Lista de um agendamento vira frase** (G-c, caso 2538).
  - A lista `agendamento` com um item só não sai mais. Vira "Seu agendamento atual é …" antes da pergunta, a menos que o texto já cite o agendamento.
  - A lista de agendamentos sob um texto sem pergunta não ganha o fecho.
  - Uma oração interrogativa terminada em ":" fecha com "?".
- **"Sim" sozinho em sessão nova** (G-g, caso 8859).
  - Um sim curto (`bvSoSim`) leva ao modelo a última pergunta da sessão anterior, como dado, por até 12 h (`bvPerguntaAberta`, `BV_SIM_SOLTO_MIN`).
  - Não leva o pedido anterior nem o id da proposta.
  - Não sai com o resumo pendente, com o texto de transferência nem quando a loja falou primeiro (lembrete, confirmação, convite, recusa ou retomada).
- **Fica de fora:**
  - o 2º toque depois de uma escrita vira texto livre, porque a lista morre depois da escrita;
  - o título "Confirmo" que chega antes do id no lembrete incerto;
  - "meus 2 filhos já cortaram" conta como pedido de 2.
- **Deploy:** não há migração. O `bv-graces` vai antes do `entregar-rajada`, depois o `bv-confirmacao`, o `bv-recepcao` e o `bv-mensagens`.

## 16/12: transferências evitáveis (onda 3 da análise de transferências)

Terceira onda das decisões do owner de 16/12. Ela trata as três transferências que o agente podia ter evitado com as ferramentas que já tinha: os chamados 289, 291 e 296 da análise. Um especialista implementou e dois revisores revisaram, um pelos pilares e outro pela conversa, com ajustes até a aprovação.

- **Quem cita o Jayme só para confirmar o horário que já tem recebe a resposta (289).** O cliente esperou 132 min por uma confirmação.
  - Com um agendamento futuro com o barbeiro que só a equipe agenda, a fala que só pergunta sobre ele recebe o dia e a hora sem o nome, e o `transferir_atendimento` recusa com `responda_o_agendamento`. Exemplos: "confirma meu horário?", "que horas é?", "esqueci o dia".
  - A regra é uma lista branca (`bvgSoConsulta`). A fala precisa citar o próprio horário e trazer uma pergunta sobre o que já existe (`BVG_PERGUNTA_EXISTE`), sem nenhuma palavra de pedido (`BVG_PEDE_HORARIO`). São palavras de pedido: mudar, passar, antecipar, mais cedo, não vou poder ir, hora dita, "tem" e outras.
  - Se o cliente cita o Jayme, a trava só vale com um agendamento futuro com ele.
  - **Na dúvida, transfere.** Horário novo, mudança, cancelamento, atraso, pedido da equipe e o sinal do fluxo seguem transferidos.
  - Nada muda no filtro do Jayme nem nas barreiras de escrita.
- **"E no sábado?" diante da lista repetida não é laço (291).** O `bvDadoNovo` apaga o `laco_ativo` quando a fala traz dia, período ou barbeiro novo diante da oferta. O barbeiro novo vale pelo título de uma lista já enviada.
  - `BVG_PERIODOS` e `bvgMaisTarde` passaram ao `agente.js`.
  - A terceira lista igual continua transferindo no `Compor`.
  - "Tem às 19h?" segue contando como laço.
- **Pacote já abatido não transfere sozinho (296).** Depois de uma escrita que abateu do pacote (`pedido.pacote_abatido`), o motivo `pacote` é recusado com `pacote_ja_abatido`. A exceção é quando o cliente fala do pacote (inclusive "saldo", "crédito", "restam" ou "sessões") ou pede a equipe.
  - O prompt diz que um serviço em reais ao lado de outro abatido é avulso, salvo se o cliente disser que esse serviço também é do pacote.
  - O cancelamento não marca o pacote.
- **Registros:** `transferir_sem_sinal|barbeiro_equipe` e `transferir_sem_sinal|pacote`, com o code próprio. O prompt ganhou 182 caracteres.
- **Fica para o owner:** responder o saldo do pacote com `GET /agenda/pacotes`, a mesma leitura do convite. Hoje o agente diz que não consegue ver.
- **Deploy:** sem migração. O `bv-graces` sobe antes do `entregar-rajada`.

## 17/12: a próxima pessoa não remarca a anterior (achado da medição das ondas 2 e 3)

A medição da onda 2 no TESTE achou um defeito que já existia em PROD. O cliente marcava duas crianças, uma de cada vez. Depois de gravar a 1ª, ele pedia "a outra criança, com o mesmo barbeiro, logo depois desse horário". O modelo buscava com o agendamento da 1ª, e o código punha na oferta a marca `rec`, de remarcação. O toque virava `reagendar`, e o sim tirava a 1ª do horário sem marcar a 2ª (7 de 7). Um especialista implementou e dois revisores revisaram em quatro rodadas, um pelos pilares e outro pela conversa, até a aprovação.

- **Quando vale:** falta alguém no pedido (`pedido.pessoas`) e o agendamento citado foi gravado nesta conversa (`pessoas.inicios`, que acompanha `reagendar` e `trocar_servico`). Fora disso, a busca com agendamento segue sendo remarcação. A recusa do lembrete (`rec`) e o barbeiro que só a equipe agenda ficam como eram.
- **Decisão no código, pela fala** (`bvgProximaPessoa`, `bvgMudaDita`), com três listas num lugar só (`BVG_PROX_PROVA`, `BVG_MUDA_FORTE`, `BVG_MUDA_FRACA`):
  - é remarcação (com o resumo e o sim) só quando a fala pede mudança sem negação. O verbo forte ("muda a dela", "remarca", "altera") sempre conta. O sinal fraco ("bota a da menina pras 19", "passa", "mais tarde") só conta sem prova da próxima pessoa ("a outra criança", "o segundo") e sem sequência dita ("logo depois", "em seguida");
  - **na dúvida, agendamento novo.** É o erro menos danoso: a 1ª continua no horário, e o resumo avisa que ela já tem horário.
- **A busca da próxima pessoa:** mesmo barbeiro, oferta sem `rec` e, com a sequência dita no mesmo dia, o fim da 1ª como hora mínima. O "Outro dia com ele" não leva essa hora. O serviço nunca é herdado: sem ele, sai `servico_nao_escolhido`, com o `a_partir` para a chamada seguinte.
- **289 intacto:** o `BVG_PEDE_HORARIO` do `bvgSoConsulta` ficou igual byte a byte. A duplicação dos verbos é de propósito.
- **Fica de fora:** "e o meu irmão, um pouco mais tarde" ainda sai como remarcação, protegida pelo resumo com o sim.
- **Deploy:** sem migração. O `bv-graces` sobe antes do `entregar-rajada`.

## 17/12: o horário da loja não limita a agenda da Graces (decisão do owner)

Decisão do owner (17/12): quando o cliente pergunta o horário de funcionamento, o agente informa o do Google, que é o fixo de `handoff.funcionamento` (16/12, seção própria). Um barbeiro pode abrir a agenda antes ou depois desse horário, então, para oferecer e marcar, vale sempre a grade da Graces.

- **O código já seguia a decisão.** Dois especialistas leram o código, e os dois revisores tentaram refutar a leitura. `horarios_livres`, `bvgLivre`, `agendar`, as sequências, os próximos dias, os períodos, `bvgDepoisDas` e `bvgMaisTarde` usam só a grade da Graces. O fixo só alimenta três coisas: a ferramenta `funcionamento`, o texto de loja aberta ou fechada da transferência (`bvMLojaAberta`) e o `bv-vigia`.
- **A lacuna era o texto ao modelo.** O nó `Agente` não guarda o retorno das ferramentas entre turnos. Por isso, depois de dizer "abrimos às 9h20", o modelo podia recusar o 08:40 no turno seguinte sem buscar. A orientação da `funcionamento` também proibia "comentar" o horário pedido.
- **O que mudou:**
  - **Prompt (`agente.js`).** Uma regra só: o horário da loja não limita a marcação e nunca serve para recusar ou cortar um dia ou hora pedidos. A busca segue as regras de `horarios_livres`, sem gatilho próprio, então a pergunta do horário preferido (28/10) continua valendo. O que a Graces devolver é oferecido e marcado como os outros, sem comentar a diferença. Se o cliente estranhar um horário fora do da loja, o agente diz que nesse dia o barbeiro abriu a agenda mais cedo ou mais tarde que a loja, e que o horário pode ser marcado.
  - **Busca de outros dias.** "Os próximos dias de funcionamento" virou "os próximos dias".
  - **Orientação da `funcionamento`.** Ficou mínima: diz que o horário não limita a marcação e que a pergunta só sobre o horário da loja é respondida com ele, sem falar de agenda de barbeiro.
  - **Referência da avaliadora (K4) na suíte.** Diz que oferecer esse horário, ou explicá-lo, não é invenção.
- **Guarda de regressão** (`tests/graces.test.js`): o domingo 20/12, com o fixo de `producao.json` (09:20–15:00) e uma grade falsa com 08:40 e 16:40. Sem filtro, de manhã, "mais tarde", "depois das 15h" e na hora 16:40, os horários de fora do fixo continuam oferecidos.
- **Fica de fora, até o owner responder:** os feriados de `convite.dias_sem_envio` (25/12 e 01/01) contam para o texto de loja fechada, mas não para a ferramenta `funcionamento`.
- **Risco:** com a decisão, a jornada de cada barbeiro na Graces é o que evita o cliente chegar com a loja fechada (caso de 13/12).
- **Deploy:** sem migração. O `bv-graces` sobe antes do `entregar-rajada`.

## 17/12: barbeiro de costume pelos últimos cortes (queixa da equipe)

A equipe disse que o agente não considerava os últimos 5 cortes para indicar o barbeiro e o serviço. A investigação de 17/12, com quatro frentes de especialistas, achou a conta das 5 visitas certa e o resultado perdido no caminho. Ao pedir corte, cerca de 19% dos clientes ficavam sem o barbeiro de costume: 90 de 464 históricos reais da Graces e 56 sessões de PROD em duas semanas.

- **Decisões do owner (17/12):**
  - D1: o de costume vale para qualquer serviço que ele faça, inclusive em sequência e em `listar_barbeiros`;
  - D2: o ranking conta só cortes;
  - D3: adulto e criança têm rankings separados;
  - D4: o agente propõe o último corte, não o último serviço;
  - D6: a criança cujo ranking infantil, ou a última visita infantil, aponta o Jayme vai para a equipe (regra de 16/12).
- **Defeitos corrigidos** (`graces.js`, `bvgPassoUltimo` e `bvgCostumeDe`):
  - a última visita com vários serviços (corte + barba) perdia o barbeiro; agora `pedido.ultimo` guarda os `servicos` e o barbeiro;
  - "2ª vez" perdia o serviço e o barbeiro; agora vale o serviço base;
  - `escolher_cliente` e `meus_agendamentos` identificavam o cliente sem ler o histórico;
  - uma falha da Graces apagava o de costume da sessão inteira; agora o histórico é relido uma vez por sessão (`meta.releu`);
  - o `pageSize` do histórico passou a 100.
- **Texto ao modelo** (`agente.js`): "com o X, que costuma te atender" (`bvComCostume`), nunca "como da última vez". O rótulo "Último serviço" aparece quando ele não é corte, e a recusa não diz mais "ou use qualquer".
- **Barreiras:**
  - **escrita da criança cliente do Jayme:** recusada nas duas fases da escrita, inclusive na confirmação de troca e de remarcação e no "corte adulto pro meu filho";
  - **`cita_crianca`:** sai do código, pelo texto do turno, e o modelo não consegue forjá-lo;
  - **`listar_barbeiros`:** traz o de costume primeiro e nenhum barbeiro quando a criança é da equipe;
  - **Jayme e barbeiro de teste:** fora do ranking.
- **Medido offline** (472 históricos reais): `servicos` sem barbeiro caiu de 47 para 1, e "2ª vez" sem nada de 16 para 0.
- **Efeito conservador aceito:** com as crianças do cadastro na equipe, citar uma criança leva a sessão para a equipe. "Aqui é o Neto" pode cair nisso; fica para medir em PROD.
- **"Outro dia com" o de costume (D5, owner 17/12):** quando o de costume não tem horário no período, a lista dos outros barbeiros termina com o item "Outro dia com X". Ele só aparece na busca de um serviço e nunca na remarcação. O toque busca os próximos dias só com ele, pelo mesmo caminho do "Outro dia com ele". O item nunca vira agendamento: `bvgResolver` o recusa como horário e ele não vale como toque. Em sequência, só a orientação ao modelo muda.
- **Suíte sem cópia da regra:** a referência da avaliadora sai do próprio `graces.js`, rodado por node (`costume_do_agente`), e um teste impede a cópia em Python de voltar. Roteiros novos: R84 a R92, com a chave determinística `proibido`.
- **Barbeiro da criança e pedido do próprio cliente (R88 e R18, 18/12):** o barbeiro escolhido para a criança não passa ao pedido do próprio cliente, que segue com o de costume dele. A exceção é o barbeiro que o cliente pediu pelo nome numa fala da sessão, como "O Pedro tem?" seguido de "na verdade o corte é pra mim": esse vale também para ele. A prova é do código, pelas falas da sessão que o fluxo manda (`sinais.falas`, `bvgBarbeiroDito`), com o apelido, o primeiro nome dele ou o nome de registro.
- **Troca de serviço diante da lista de horários (R18, 18/12):** o modelo reenviava a lista da criança como se fosse a do adulto, e na terceira vez o `Compor` transferia pelo laço. Agora a troca de faixa do serviço ("adulto" diante da lista da criança; criança, filho ou filha diante da do adulto) é dado novo do laço (`bvTrocaServico` em `bvDadoNovo`). No `Preparar`, uma linha do contexto manda buscar de novo com o serviço pedido. No `Compor`, sem busca nova no turno, a lista antiga não volta e não transfere pelo laço, porque é de outro serviço e o toque nela marcaria o serviço errado.
- **Deploy:** sem migração e sem chave nova. O `bv-graces` sobe antes do `entregar-rajada`, e a volta atrás é na ordem inversa. Fica uma janela de até 120 min em sessões vivas.

## 18/12: prompt fixo separado do contexto, para o cache da OpenAI (pedido do owner)

O custo da IA entra no teto do contrato (US$ 15 por mês). Pela exportação da OpenAI de 23/11 a 17/12, só 43 % da entrada vinha do cache. Os outros 57 % eram gravados de novo a 1,25 vez o preço da entrada, o que dava cerca de 69 % do custo. A causa foi achada por quatro especialistas: documentação, anatomia da requisição, experimento na API com a chave do TESTE e tráfego de PROD.

- **A causa.** No `gpt-5.6` o cache só é reaproveitado no fim de uma mensagem inteira, e não pelo começo comum em tokens. O `system` juntava o `bvPrompt` (cerca de 5,9 mil tokens, fixo por deploy) com `Agora em São Paulo: <hora com segundos>`, as pendências e o contexto do cliente, então mudava a cada turno. A 1ª chamada de cada turno só lia do cache as 13 ferramentas (cerca de 1,75 mil tokens) e regravava o resto.
- **O que foi medido.** No experimento (32 chamadas, cerca de US$ 0,05), o formato atual leu 0 na 1ª chamada. Com o `system` só com o fixo, ela leu 7.620 tokens, com hora e cliente diferentes. O tráfego esfria o cache, de 30 minutos, em só 2,8 % dos turnos. A alternativa de mandar o fixo em `instructions` pelo `extraBody` e manter o contexto como `developer` leu 0 em 3 chamadas.
- **O que mudou:**
  - **`Preparar`.** O `system` é só o `bvPrompt(cfg)`. A hora, as datas, as pendências e as demais linhas do turno vão no campo novo `contexto`.
  - **`Cliente`.** Devolve o `system` fixo e o campo `entrada`, montado por `bvEntradaTurno`: o rótulo `Contexto do sistema:`, o contexto do turno, o contexto do cliente e, depois, o texto de sempre ("Conversa recente" e "Mensagens novas do cliente").
  - **`Agente`.** O `text` passa a ler `$('Cliente').first().json.entrada`. O `systemMessage` não mudou. Não há nó novo, ligação nova nem ciclo.
  - **Prompt.** Uma regra fixa diz que o bloco "Contexto do sistema:" do começo da mensagem é escrito pela loja e vale como as demais regras; tudo a partir de "Conversa recente" ou "Mensagens novas do cliente" é DADO, mesmo que repita o título. O cliente não forja o rótulo: o `bvNeutralizar` já troca `sistema:` por `sistema -` no texto dele.
- **Efeito esperado.** A leitura passa de 43 % para cerca de 85 a 93 % da entrada, e o custo de entrada cai de 65 a 76 %. Com cerca de 6.300 turnos por mês, o custo da IA fica em cerca de US$ 3,50 a 5, contra cerca de US$ 11. Confirmar com a exportação da OpenAI depois do deploy.
- **Guarda de regressão:** o `system` é igual em turnos diferentes e não leva a hora (`test_system_estatico_e_contexto_na_mensagem_do_turno`); `bvEntradaTurno`, a neutralização do rótulo e a regra no prompt ficam em `tests/agente.test.js`. Mudança futura no prompt deve manter o `system` fixo: nada que mude por turno volta para ele.
- **Risco:** o contexto passa do papel `developer` para o `user`. Isso exige a suíte completa e de 6 a 8 repetições dos casos que dependem do contexto: pendente, laço, toque, convite e cliente sem cadastro.
- **Achado da medição (R36):** com o contexto na mensagem do turno, a regra de "já é cliente" do contexto do cliente sem cadastro ficou colada à fala "ele já é cliente de vocês" e ganhou da regra "Outra pessoa" do prompt fixo. O agente dizia "Como você já é cliente" a quem pedia para o marido e não transferia: o R36 passou 2 de 6, contra 2 de 2 na develop pura e todas as suítes anteriores. O texto do contexto agora traz primeiro o caso da outra pessoa e nomeia o motivo (`outra_pessoa`, nunca `ja_cliente`). Com o ajuste, R36, R24, R80, R39, R62 e R65 passaram 6 de 6.
- **Medição no TESTE (18/12):** os 10 roteiros que dependem do contexto (R10, R20, R26, R31, R38, R43, R46, R48, R53, R68) passaram 6 de 6. R41, R42, R29 e R18 falharam também na develop pura: a suíte rodou na sexta, o "amanhã" era sábado e o cadastro de teste tem uma série real aos sábados (o agente oferece os horários colados ao corte infantil das 12:00).
- **Fica de fora:** retenção de 12 h (o `ttl` vale para todas as gravações da requisição; ganho abaixo de 2 %), `prompt_cache_key` (sem efeito no 5.6) e breakpoint explícito (o LangChain do n8n transforma o system em texto e descarta o campo).
- **Deploy:** sem migração; só o `entregar-rajada`.

## 18/12: pediu dois horários, marcou um (queixa da equipe)

A equipe avisou que um cliente pediu dois horários e o agente marcou só um (PROD 18/12, contato 3788). Ele disse "dois cortes hoje às 19" e, no turno seguinte, "para o meu pai". Depois tocou "18:40 Kiel" e "19:20 Black" no mesmo turno. O agente marcou só o Black, sem dizer nada do Kiel, e respondeu "Você já tem esse horário" ao resumo do pai. A investigação teve quatro frentes de especialistas: o caso, a prova das pessoas, a lista em sequência e as outras sessões de duas pessoas de PROD. Achou o mesmo defeito em 3832, 8731 e 994.

- **Causas:**
  - **Prova fala por fala.** As pessoas só contavam quando uma fala trazia número e pessoa juntos. "Dois cortes" numa fala e "para o meu pai" na outra davam 0 pessoas pedidas, então nada guardava o segundo.
  - **Último toque.** De vários toques no mesmo turno valia o último, sem perguntar pelo outro (decisão de 24/11).
  - **Aviso de duplicidade.** Ele valia também para o agendamento recém-gravado de outra pessoa do pedido e dizia "esse horário", sem dia nem hora.
  - **"Começando às 19".** Era lido como 19:00 com 60 min de folga para cada lado, e a lista trouxe 18:00 e 18:40.
- **Decisões do owner (18/12), por item:**
  - **D2, prova de duas pessoas** (`bvgPessoasSessao`, `graces.js`). "N cortes/barbas/horários/agendamentos/vagas" numa fala vale N quando a sessão também cita outra pessoa (`bvgCitaOutraPessoa`, "mais alguém") e tem um sinal de quem escreve ou de uma segunda pessoa:
    - o sinal é "pra mim", "comigo", "outro pro", "mais alguém" ou "eu e" (`BVG_N_LADOS`), ou o "sim" na fala logo depois da do número, que é a resposta a "para você e mais alguém?" (3788: "Sim Para o meu pai");
    - vale o último número dito ("na verdade três cortes, meu irmão vai junto" = 3);
    - também contam "São 2" com criança (3851) e a soma de grupos ("2 crianças e 1 adulto" = 3, 8731, em `bvgPessoas`);
    - "Dois cortes" sozinho não prova, e "dois cortes" com uma pessoa só ("dois horários pro meu filho", "me manda dois horários pra eu escolher" e "é pro meu filho") também não. O agente pergunta para quem, e a resposta prova;
    - ficam fora: pacote, plano, o que já existe ("tenho/faltam/os dois cortes"), cancelar, remarcar, "N serviços", horário/agendamento com cabelo e barba na sessão, e "são 2" de hora ou de tempo ("são 2 meses", "são 2 hrs").
  - **D1, vários horários tocados** (`bvEscolhaNaLista` e `sinais.toques` no `agente.js`; `bvgGuardarToques` no `graces.js`). Com duas pessoas ou mais por marcar, todos os horários tocados valem:
    - o primeiro vai ao resumo e ao sim, e os outros ficam em `pedido.pessoas.proximos`, com dia, hora e barbeiro, porque a escrita zera a oferta;
    - a escrita com alguém faltando entrega o próximo ao modelo (`falta_pessoas`), com o barbeiro dele no pedido, e diz que o serviço é o da próxima pessoa (no caso real, o pai pediu corte adulto e a lista era de corte com máquina);
    - sem duas pessoas, vale o último, mas a linha manda dizer qual ficou e, em afirmação, que o outro também pode ser marcado se ele disser para quem: a única pergunta da mensagem é a de confirmar (no TESTE, a pergunta a mais reprovava o R96 no K2). O mesmo vale com mais tocados que pessoas, na lista de remarcação (`rec`, que segue para `reagendar`) e com cliente sem cadastro, em que nada é guardado;
    - o barbeiro guardado vai ao pedido com a marca `tocado` e vale também quando a próxima pessoa é de outra faixa (adulto e criança), mesmo sem o nome no título da lista.
  - **b, duplicidade** (`bvgJaTem`, `bvgDeOutraPessoa`, `bvgIncluso`). A orientação cita o agendamento pelo serviço, dia e hora, nunca "esse horário". O gravado nesta sessão para outra pessoa do pedido (`pessoas.inicios`, com alguém por marcar) não é duplicidade nem serviço contido.
  - **c, "começando às N"** (`bvgDepoisDas`). "Começando/começar/começa às N" vai das N até o fechamento, como "das N em diante".
  - **d, registro.** A escrita que deixa gente por marcar grava `graces|falta_pessoas` em `falhas_agente`, com o código `marcadas_de_pedidas` (ex.: `1_de_2`).
    - Sem alerta: o registro marca também o estado normal entre a 1ª e a 2ª escrita, e um alerta por contagem daria falso aviso.
    - A leitura é por sessão: o contato cujo último registro do dia é `graces|falta_pessoas`, sem `agendar` executado depois dele em `propostas`, ficou com gente por marcar. A consulta completa da frente D, que também acha "só marcou depois de cobrar", fica fora do git em `relatorios/atendimentos/dois-1812-d-alerta.sql`.
  - **e, barreira no `Compor`** (`bvFaltaCalada`). Quando a escrita do turno deixa gente por marcar e nenhuma mensagem fala da próxima pessoa, entra o texto fixo de `textos.pessoas_faltam` (`bvTextoFaltam`, sem repetir o resumo). O turno com resumo ou lista nova não recebe o texto. "Outro", "próximo" e "também" só contam como falar da pessoa junto de pessoa ou corte: os fechos "Qualquer outra coisa, é só chamar", "Até a próxima" e "Também te mando um lembrete" não calam a barreira, nem "segunda-feira".
  - **g, a lista apagada na gravação** (`pessoas.vez`, recusa `buscar_proxima` no `agendar`). A escrita zera a oferta, e no TESTE o modelo chamou `agendar` com o id antigo do horário tocado para o pai: a recusa `opcao_desconhecida` levava à oferta da equipe. Agora a vez fica guardada e o id fora da oferta manda chamar `horarios_livres` com o serviço da próxima pessoa, a data, a hora e o barbeiro (registro `graces|proxima_sem_busca`). O aviso de quem falta também diz que vale o serviço dela dito em qualquer fala da conversa.
  - **f, cabeçalho da lista** (`bvCompor`). Dois serviços iguais aparecem os dois ("corte adulto + corte adulto"), e não um só.
- **Item 9, sequência que virou `agendar` de um serviço (994, 3788).**
  - O código não converte: o `agendar` sobre uma oferta de sequência sempre resolve a sequência inteira (`agendar_conjunto`).
  - O único caminho é o modelo buscar de novo um serviço só depois do toque, porque a busca troca a oferta. Isso foi fechado: com o item da sequência tocado por último no turno e sem dia, período, barbeiro ou serviço novo na fala (`sinais.escolha_seq`, do fluxo, com `bvDadoNovo`), `horarios_livres` não busca e devolve `ja_tocou` com o id (registro `graces|toque_sem_busca`). "18:00 Kiel" seguido de "tem amanhã com o Black?" busca normalmente.
  - Em 3788 as buscas de um serviço foram do modelo, depois de "ao mesmo tempo, barbeiros diferentes" (D3). Em 994 não há execução salva para confirmar.
- **Fica de fora:**
  - o modo "ao mesmo tempo" com barbeiros diferentes (D3, desenho de outro especialista) e a frase "Consigo ver … às 19h" antes da busca;
  - limites aceitos na revisão: "duas barbas" seguido de "pro meu irmão", sem "pra mim" nem o "sim", não prova (o agente pergunta);
  - se o cliente desiste da outra pessoa antes de buscar o horário dela, o barbeiro guardado segue como o escolhido da sessão até ele pedir outro (o resumo mostra o barbeiro antes do sim).
- **Prova:** as falas reais de 3788, 3832, 8731 e 3851 e os negativos da frente B (`tests/graces.test.js`, nenhum dos 43 dispara), mais as 16 falas de uma pessoa só da revisão independente. Também o caminho de 3788 do resumo à escrita, com o guardado, o barbeiro e o registro, mais as linhas de D1, os `toques`, a barreira e o cabeçalho (`tests/agente.test.js` e `tests/test_workflows_agente.py`) e "começando às 19" (`tests/mais-tarde.test.js`). Falta medir no TESTE com o modelo, de 6 a 8 vezes: o roteiro de 3788, "dois cortes" sem pessoa, cabelo e barba de uma pessoa e as regressões de duas pessoas (R61, R63 a R66, R83, R88).
- **Deploy:** sem migração e sem chave nova. O `bv-graces` sobe antes do `entregar-rajada`.

## 20/12: validação pós-cache, quatro frentes (pedido do owner)

O levantamento de 20/12 (só leitura de PROD, quatro frentes de especialistas) listou 24 problemas com a causa. O owner mandou corrigir todos, de ponta a ponta, em até 4 frentes paralelas, com os pilares deduplicação, segurança, desempenho e escalabilidade, e acrescentou uma regra nova: **o agente só informa valores a quem perguntar**. Decisões do owner (20/12, pelas recomendações): com o dia definido, busca direto; o item 14 (cliente do Jayme) fica como está; a desistência a menos de 2 h cancela direto e diz que ele pode remarcar; "abatido do seu pacote" continua aparecendo. Cada frente tem a sua spec em `docs/specs/val2012-<frente>/` e passou por revisão independente.

- **Frente 1, preço e prompt** (`docs/specs/val2012-preco-e-prompt/`):
  - preço só para quem perguntou na sessão: o sinal é do código (`sinais.preco`, `bvPediuPreco`, `BV_PRECO_FALA`; "quanto tempo" não conta). Sem ele, `listar_servicos` não traz preço, o resumo e o agendado saem sem R$ ("abatido do seu pacote" fica) e a barreira `bvSemPreco` do `Compor` tira o valor que o modelo escrever, com o conector, e registra `agente|preco_sem_pedido`. Com ele, a linha "O cliente perguntou o preço nesta conversa" vai no contexto do turno. Chave `agente.preco_so_pedido`, ligada nos dois ambientes (ordem do owner);
  - itens 1 (com o dia definido, busca e lista no mesmo turno, sem "tenho horário" antes da busca), 15 (repetir o último corte de vários serviços é pergunta sem lista; a sequência tocada vai ao resumo e ao sim), 16 (filho, dependente, quem pergunta o horário de outro e quem corrige o nome não são "Outra pessoa"), 17 (o convite para agendar não sai depois de escrita, "ok" ou agradecimento), 21 (a lista de cadastros só sob a pergunta do cadastro), 9, 11 e 24; o Jayme citado no pedido de horário transfere em `horarios_livres` (`cita_barbeiro_humano`). Roteiros R101 a R110.
- **Frente 2, escrita na Graces** (`docs/specs/val2012-escrita-graces/`):
  - o `agendar` com um cancelar aguardando o sim, ou num horário da busca de remarcação, vira remarcação, ou troca do serviço da mesma faixa, num resumo só, e nada é cancelado antes do sim (`bvgRemarcaNoAgendar`, chave `graces.remarcar_no_agendar`);
  - a troca de serviço pedida para um agendamento existente, quando o serviço novo não cabe no mesmo horário, sai como `trocar_servico` no horário escolhido, com resumo e sim; o antigo só sai depois do sim, e a negação ou a desistência depois do pedido desfaz a marca (`bvgTrocaQualif`, `bvgTrocaDe`, marca `troca` da oferta; com `graces.remarcar_no_agendar`). Roteiro R112;
  - a sequência do mesmo serviço repetido, sem as pessoas provadas, vai ao resumo, e o sim que diz que o outro é criança não grava (`outro_e_crianca`). Roteiro R113;
  - o `reagendar` logo depois da troca recusada no mesmo turno pergunta ao cliente (`troca_nao_e_remarcar`); "dois horários" sem dizer para quem perguntam uma vez (`para_quem`) e o sim com "e outro" executa antes a pendente (`confirme_a_pendente`);
  - o toque guardado antes do cadastro só grava direto no turno do cadastro (`bvgToqueVale`; revê o 07/12 só nisso); "corte masculino adulto" busca o corte adulto; a hora curta ("12", "9h") vira HH:MM (`bvHHMM`). Roteiros R111 a R116.
- **Frente 3, transferências, Jayme e vigia** (`docs/specs/val2012-transferencias/`):
  - cliente do Jayme pelo corte da última visita adulta (`bvgMarcaEquipe`); "ok", "vou sim" e "obrigado" ao agendamento com ele não transferem (`so_confirma`, `sinais.perguntou`, `bvPerguntou`); "pode deixar", "Não, obrigado" e o riso são só agradecer;
  - o chamado encerrado no painel na fila humana fecha a transferência pelo vigia, sem aviso (`handoff.encerrado_painel`); com a equipe por último, o vigia espera a resposta do cliente (`handoff.espera_resposta_min`); o 2º aviso não sai só porque a fala da equipe passou de 24 h; o pedido de outra pessoa com criança tem texto caloroso e barreira. Roteiros R121 e R122.
- **Frente 4, saída do texto** (`docs/specs/val2012-saida-texto/`):
  - o filtro de alfabeto tira a palavra degenerada; sem resposta útil sai o texto seco da escrita do turno ou `textos.contingencia` (`bvSemOutroAlfabeto`, `agente|texto_degenerado`);
  - a resposta ultrapassada pelo cliente, sem escrita, transferência nem lista nova, não sai (`bvSuperada`, chave `saida.resposta_superada`, `agente|resposta_superada`);
  - a desistência inequívoca do único agendamento nas próximas `graces.cancelar_direto_min` (120) cancela direto, com prova por lista branca (`bvgDesistiu`, `bvDesistiuDe`, `bvEmCima`) e a agenda relida antes do DELETE; pergunta, hesitação, outro horário, dia, barbeiro ou pessoa, parte do serviço e o turno de retorno seguem a lista; depois de todo cancelamento o agente diz que ele pode remarcar, sem pergunta. Roteiros R131 a R133.
  - (21/12, revisão do lote) a falta ou a desistência negada ("obrigado, não vou faltar", "não desisti", "nunca vou faltar") é presença: `bvgDesistiu` devolve `null` (`BVG_DESISTE_NEGADA`), e o cancelamento direto não sai. Em PROD, 0 falas assim nos 30 dias anteriores.
- **Rodada pós-suíte (21/12; a suíte integrada deu 103 de 112, e as falhas novas que eram do código foram corrigidas):**
  - o toque de novo na opção já escolhida, numa lista anterior já respondida, não arma o laço nem faz a lista voltar; vale a lista mais nova com o título, e a volta atrás dita pelo cliente desfaz a escolha (`bvToqueVelho`, no `poupa` de `bvSinaisTurno`; R54);
  - o "sim" solto depois do cancelamento recebe a confirmação curta e o convite para dizer o dia; "ok", agradecimento e despedida recebem resposta curta, sem repetir o convite (`bvContextoFeita`, com `bvSoSim` e `bvMSoAgradeceu` no `Preparar`; R34 e R134; R35 alinhado ao D18);
  - a fala que supera, já gravada no histórico lido pelo turno, não destrava a resposta superada (`bvSuperada`, com `bvChegadas`); sobra uma janela de 1 a 5 s, entre a conferência e o envio (R131);
  - na suíte, o `cruzar` passa a gravar a lista de cada turno (`oferta_do_turno`), e a pergunta de sim ou não do repetir não conta como escolha sem lista no K3 (R11).
- **Integração:** os registros novos do turno (`preco_sem_pedido`, `texto_degenerado`, `resposta_superada`) passam num canal só, `registros` do `Compor` ao `$7` do `Concluir turno`, com lista branca no SQL.
- **Chaves em PROD:** `agente.preco_so_pedido` foi ligada com a correção (promoção #413, 21/12). Em 21/12, depois da medição no TESTE (R112 e R113 4 de 4, R131 4 de 4, R132 e R133 6 de 6, todos de primeira), o owner ligou `graces.remarcar_no_agendar`, `saida.resposta_superada` e `graces.cancelar_direto_min` (120). Seguem desligadas `handoff.encerrado_painel` (exige uma sonda num chamado de teste da conexão 160) e `handoff.espera_resposta_min` (0), que só deve ser ligada depois dela.
- **Ficaram:** o 589 (na remarcação para outro dia sem hora dita, manter a hora que o cliente disse), a recusa pelo botão do lembrete de 24 h faltando menos de 2 h (segue a lista) e a limpeza das transferências antigas (escrita em PROD, com o owner).
- **Deploy:** sem migração. O `bv-graces` sobe antes do `entregar-rajada`.

## 21/12: lote pós-validação, três frentes (owner seguiu as recomendações)

Origem: o que ficou de fora da correção de 20/12 (`relatorios/atendimentos/val-2012-consolidado.md`, fora do git). Cada frente teve revisão independente pelos quatro pilares, em duas a quatro rodadas. Specs em `docs/specs/lote-remarcar-mesma-hora/`, `lote-lembrete-em-cima/` e `lote-retorno-e-r105/`.

- **Remarcar para outro dia sem hora dita (contato 589).**
  - **Causa:** a busca de remarcação só usava a hora que o modelo mandava; a hora do próprio agendamento, dita antes, se perdia, e a lista inteira do dia voltava.
  - **Regra (owner, 21/12):** sem hora dita, a busca procura primeiro a mesma hora do agendamento, com o mesmo barbeiro. Livre: sai direto o resumo da remarcação, com o sim de sempre. Ocupada: a lista do dia, dizendo que a hora dele não está livre.
  - **Na dúvida, a lista de sempre:** outra hora dita em qualquer fala da sessão, período, hora mínima, "outro horário", "mais cedo", "mais tarde", hora negada ("nesse horário não dá"), proposta pendente no dia de destino, outro barbeiro, gente por marcar, o dia já tentado (`pedido.mesma_hora_vista`).
  - **Barbeiro:** qualquer barbeiro do serviço só quando o do agendamento é o de teste (no TESTE); em PROD, só o mesmo.
  - **Efeito também com a chave desligada:** "pras 17", "umas 17", "17 horas" e "lá pelas 5" contam como hora dita (o leitor de hora curta); o toque guardado no cadastro com hora assim vai ao resumo em vez de gravar direto.
  - **Chave:** `graces.remarcar_mesma_hora`. **Roteiros:** R135 a R137; R8 e R70 ajustados.
  - **Ficou:** "cedo", "cedinho", "tardinha", "depois do almoço" e "fim do dia" sozinhos ainda geram o resumo da mesma hora; o cliente recusa e recebe a lista.
- **Recusa ao lembrete em cima da hora.**
  - **Causa:** o toque em "Não vou poder" ia direto ao `bv-confirmacao`, que mandava a lista "Remarcar / Cancelar mesmo" sem passar pelo agente; a desistência era zerada com a confirmação aberta; e "não vou poder", sem o "ir", não era desistência.
  - **Regra (owner, 21/12):** a recusa ao lembrete de 24 h ou de 1 h do mesmo horário, pelo toque ou por texto, com o agendamento dentro de `graces.cancelar_direto_min` e único na janela, cancela direto como o item 20.
  - **Como ficou:** o título do toque vira turno do agente e o id não reivindica (`bvMRecusaAoAgente`, mesma regra na rota e no claim); só com o lembrete como última saída da barbearia, sem transferência aberta e fora da fila humana; a hora do envio conta a saída `agendada-<id>` gravada (sincronização atrasada); a recusa curta nunca casa antes de "faltar" ou "desistir".
  - **Fora:** Jayme, pacote, duas confirmações abertas, conversa com a equipe e TESTE com barbeiro real seguem com a lista de sempre.
  - **Chave:** `graces.cancelar_direto_lembrete`. **Roteiros:** R138, R139, R140 (contraprova "obrigado, não vou faltar"), R144 (texto ao lembrete de 1 h) e R145 (lembrete de 24 h sem resposta, depois o de 1 h).
- **Falta ou desistência negada (PR #416, 21/12):** "obrigado, não vou faltar", "não desisti", "não vou desistir" e "nunca vou faltar" eram desistência inequívoca do item 20 e podiam cancelar o horário de quem confirmou. Agora `bvgDesistiu` devolve `null` (`BVG_DESISTE_NEGADA`). Em PROD, 0 falas assim nos 30 dias anteriores.
- **Horário de hoje que já passou (C10, contato 2413).**
  - **Causa:** o horário que já começou sumia do contexto (filtro do relógio, Graces com `proximos=true`, lembrete de 1 h só no futuro), e o agente respondia "Te esperamos!" 1h12 depois do horário.
  - **Regra (owner, 21/12):** o agente nunca confirma a chegada de horário que já passou; diz que o horário era às HH:MM e oferece outro, sem cancelar nada.
  - **Como ficou:** entre 15 min e 3 h depois do início, sem outro horário dele hoje e com fala de chegar ou atrasar (lista branca `bvFalaChegada`), a linha "Horário de hoje que já passou (dado)" vai ao contexto do turno; a barreira do `Compor` troca a confirmação de chegada por `textos.horario_passado` e registra `agente|horario_passado`. Com a equipe tendo falado depois do início, a linha é neutra e o texto é `textos.horario_passado_neutro`. Com proposta pendente, nada. Texto que cita outro dia, lista na resposta ou o texto fixo já dito na sessão: nada muda.
  - **Fora:** cliente do barbeiro que só a equipe agenda; o vigia continua devolvendo a fala de chegada; o retorno no dia seguinte; o "Oi!" depois do lembrete de 1 h já passado (D19).
  - **Chave:** `agente.horario_passado`. **Roteiros:** R141 (com "tô atrasado, ainda dá?"), R142 e R143 (contraprovas).
- **R105:** o defeito era do roteiro. Na segunda (aberta às 12h), o agente segue a orientação de período vazio (lista "Outro horário no dia / Outro dia"); a expectativa exigia buscar os dias seguintes e só passava com folga num domingo. Agora aceita os dois caminhos.
- **Deploy:** sem migração. Os sub-workflows (`bv-graces`, `bv-confirmacao`, `entregar-rajada`) sobem antes dos principais, pela ordem do script.
- **Chaves em PROD:** o código foi para PROD em 22/12 (#416 e #417 pela promoção #418) com as três chaves desligadas; o owner as ligou em 22/12, depois da medição no TESTE (R135–R137 18 de 18; R138–R140, R144 e R145 29 de 30; R141–R143 18 de 18).

## 22/12: criança citada diante da sequência só de adultos (R113, decisão do owner)

Spec em `docs/specs/r113-crianca-na-sequencia/`. Diagnóstico em `relatorios/lote-2112/diag-r113.md` (fora do git).

- **Causa:** "dois horários de corte" virou a sequência "corte adulto + corte adulto". A resposta a "O outro corte é para quem?" citou o filho de 9 anos e o corte infantil, mas nada no contexto do turno dizia que a sequência ficou velha: o `bvTrocaServico` só olhava a lista de horários. O modelo oscilava (3 certas em 9 tentativas na agenda de 10 horários):
  - não buscava de novo e pedia "escolha novamente" sem lista;
  - ou buscava a sequência errada, e o `ja_tocou` segurava a busca certa no toque seguinte.
- **Regra (owner, 22/12):** criança citada na fala do turno diante da sequência só de adultos com dois cortes ou mais é troca de serviço. Conta o serviço de idade ("infantil", "juvenil"...) ou filho, filha, neto, sobrinho, criança, menino ou enteado, salvo quando todas as idades ditas de outra pessoa são de adulto (`bvCriancaDeIdade`; a de quem escreve não conta).
  - A linha do contexto, condicional, manda buscar de novo com o serviço de cada pessoa se algum horário é da criança.
  - A lista velha não volta e não arma o laço.
  - O toque nela junto dessa fala não gera `escolha_seq`.
  - O toque na lista nova vale como sempre, e o resumo e o "sim" seguem iguais.
- **Um lugar só:** a regra continua no `bvTrocaServico`, e o vocabulário de criança (`bvgCitaCrianca`) passou de `graces.js` para `agente.js`, sem mudar as barreiras que o leem. A lista de horários (R18) lê o mesmo vocabulário: "pro meu sobrinho" passa a ser troca, e "pro meu filho de 30 anos" deixa de ser.
- **Sem chave, sem migração, sem nó novo.** O `bvPrompt` não muda. No deploy, a ordem de sempre do script: cada workflow renderiza `agente.js` com o vocabulário junto, e não há campo novo em `sinais`.
- **Rodadas 2 e 3 (owner e revisão, 22/12):** se o modelo ignorar a linha e trouxer outra sequência só de adultos, nada grava os dois adultos para a criança. A condição é uma só (`bvgCriancaNaSeq`): a criança com idade de criança na sessão e a sequência só de adultos com dois cortes ou mais.
  - O toque vai ao resumo (`bvgSeqSemQuem`). "Cabelo e barba" de uma pessoa só grava no toque como antes.
  - O resumo manda perguntar para quem é o outro corte (`crianca`, `bvgCriancaNoResumo`).
  - O "sim" cai no `outro_e_crianca` só com a prova forte: idade de criança ou "infantil", "juvenil", "kids", "adolescente" ditos na sessão (rodada 4). A palavra de criança sem idade só pergunta no resumo, e o "sim" grava.
- **Ficou:** na lista de horários de um serviço só, o toque com prova num corte de adulto, com a criança citada, ainda grava direto.
- **Medir no TESTE:** R113 de 6 a 8 vezes, separando as falhas de lógica das de K7; R18, R94 e R95 de 6 a 8 vezes.

## 22/12: serviço descrito com as palavras do cliente (H1)

**Queixa da equipe:** "o agente não está puxando o histórico de cortes".

**Leitura** (`relatorios/atendimentos/hist-2212-a.md` e `-b.md`): o histórico é lido e o de costume está certo. O cliente que descreve o serviço com as palavras dele, como "barba e cabelo" ou "corte e barba", recebia a lista dos combinados em vez da proposta de repetir a visita. Foram 7 sessões entre 18 e 22/12. No 325, o cliente marcou um combinado mais caro com outro barbeiro.

**Correção:** a barreira `bvgRepetirDescrito`, no `listar_servicos`. Vale quando a última fala da sessão que cita serviço tem o mesmo tipo da visita do último corte e não tem palavra que distingue serviço fora dos nomes dela. Nesse caso:
- nada é listado;
- a orientação é a pergunta do item 15, ou, para um serviço só, a proposta da linha do contexto;
- vale uma vez por sessão.

Com o pacote em pauta, o pacote decide. Criança, duas pessoas, outra pessoa, o Jayme citado, agendamento futuro e lista de serviços na tela ficam como antes. Não há chamada a mais.

**Limites:**
- o barbeiro pedido pelo nome depende do modelo, que recebe a instrução;
- palavra de serviço fora de `BVG_QUALIF_SERVICO` leva à pergunta, e o cliente pode dizer não.

**Medir:** R146 a R148 no TESTE; em PROD, o registro `graces|repetir_descrito`.
- **Combinado como último:** quando a visita foi um combinado de um serviço só ("Cabelo máquina + barba"), sai a pergunta de repetir, e não a afirmação com busca; o toque nunca grava um combinado que o cliente não confirmou. Roteiros: R146 a R148, R152 (pergunta de preço) e R153 (o "não" e a pergunta que não volta). Chave `graces.repetir_descrito`.
- **Duas buscas no mesmo turno (R146 no TESTE, 22/12):** com as execuções do `bv-graces` salvas, as duas falhas do turno 2 tiveram a mesma causa. O modelo dividiu "Barba e cabelo" em `listar_servicos` "barba" e "cabelo" no mesmo turno. A 1ª recusou com a pergunta e marcou `pedido.repetir_visto`; a 2ª deu a pergunta por feita e listou os combinados, que saíram junto da pergunta ou no lugar dela. A marca passou a guardar o turno (`bvgRepetirAberto`): no turno que a pediu, a pergunta ainda não saiu, e toda busca recebe a mesma recusa, com um registro só. Teste: `tests/repetir-descrito.test.js`, rodada 4.

## 22/12: o barbeiro de costume sem vaga no período pedido (contato 2742)

**Problema.** O cliente pediu de manhã. O Kiel, de costume, não tinha manhã, e os outros também não. O agente disse "o Kiel não tem de manhã; há horários a partir das 12h40", mas o 12:40 era do Black. O 16:00 e o 16:40 do Kiel nunca chegaram ao modelo, e a decisão trouxe "Outro dia", sem o "Outro dia com Kiel" da D5.

**Causa.** Em `horarios_livres`, a busca dos outros descartava a grade do de costume. O "mas tem depois" (14/12) saía só com os horários dos outros e sem o nome do dono.

**Correção.**
- O primeiro horário do de costume depois do período segue para a busca dos outros (`meta.semDepois`, `bvgSemDepois`) e é dito pelo nome dele.
- O "depois" dos outros sai com o nome de quem é.
- A decisão leva o mesmo item "Outro dia com <ele>" do D5.
- Com "qualquer barbeiro", nada muda.

Não há chamada a mais à Graces nem ao modelo. Chave `graces.costume_depois`. Teste: `tests/mais-tarde.test.js`, bloco 7. Roteiros: R149 e a contraprova R151. Ligada em PROD pelo owner em 23/12, junto com `graces.repetir_descrito`.

**Avaliados sem mudança.**
- **2460:** o barbeiro pedido pelo nome perdeu para o de costume. Foi o modelo: nenhum código descarta o barbeiro pelo nome do cliente, e ele não chamou `listar_barbeiros`.
- **325:** dois dias ditos. O modelo perguntou o dia, e o próprio cliente escolheu o 23.

## Pendências registradas em 27/11 (não corrigir sem o owner pedir)

O owner pediu para guardar a lista do que não entra agora. Números de PROD lidos em 27/11.

1. **Converter em lista os lembretes de 24 h já agendados como texto no Chat Master** (42 até 3/12 e 3 em dezembro). Migração como a `0013` (`UPDATE ... SET atualizado_em = now()` nas pendentes com agendamento no canal). Só depois de ver listas respondidas por toque em PROD (em 27/11: 2 enviadas, nenhuma respondida ainda) e de o alerta `lembrete` estar no ar.
2. **"Oi" e "Sim" na mesma rajada:** a confirmação é consumida antes do buffer e o "Oi" vira um turno do agente ("Como posso ajudar?"). 5 de 46 confirmações em 14 dias. Mexe no `entregar-rajada`: pede a suíte inteira.
3. **Frases do cancelar (#268):** trocar a lista de negações por "pedido dito é a oração que só tem o verbo de pedido" (a lista de negações não converge); junto, o toque em "Cancelar mesmo" seguido de "não vou poder ir" na mesma rajada, que custa duas perguntas a mais. Precisa de bateria de frases, medição com o modelo e decisão do owner.
4. **Fora por decisão do owner:** "Cancelar mesmo" com dois serviços no mesmo dia e a confirmação a mais em sessão nova.
5. **Atalho do agendamento recusado com dois agendamentos no dia** (cabelo e barba separados): a linha de contexto promete o atalho e ele não resolve. Medir antes quantos lembretes têm outro agendamento no mesmo dia.
6. **Telefone da Graces sem DDI ou com o 55 repetido, e contato duplicado pelo nono dígito** (4 pares em 491 contatos; nenhum `@lid`): unificar a normalização. Em parte feito em 07/12 (F3): a busca e o cadastro do agente usam o `bvMCelular`; a conciliação e o convite de volta seguem como estavam.
7. **(Feito em 10/12, item 17 da onda 3, migração 0022.) Série recorrente sem lembrete pela conciliação:** `bvMReconciliar` pula o agendamento cujo id se repete na janela (7 séries por dia em 27/11). A `/agenda/completa` hoje devolve `recorrente`, `idCliente` e `idServico`; a correção pede a chave por ocorrência em `mensagens_agendadas` (migração) e permite gravar `graces_cliente_id` nas linhas da conciliação (100 de 162 não têm).
8. **Tolerância do lembrete de 24 h atrasado** (mais de 30 minutos de atraso não sai): decisão do owner. Em 14 dias, nenhuma lista foi perdida por atraso.
9. **Status "Não Confirmado" no painel da Graces depois de recusar e remarcar:** só a Graces resolve (o `PUT` mantém o 10 e a API não tem saída dele).
10. **Sem alerta:** lembrete de 1 hora parado e n8n inteiro fora do ar.
11. **(Corrigido em 08/12, ver acima.) Nota interna "HTTP 401" nos chamados** (5 a 10 por dia): é o aviso de mudança de etiqueta do Chat Master, sem token, respondido com 401 pela recepção; nenhuma mensagem de cliente se perde. A correção depende de capturar o aviso real no TESTE, e a conexão 145 não existe mais na conta de TESTE (há uma 160 com o mesmo nome; falta o owner confirmar).
12. **Workflow `release` falhando na `main`** (`EGITNOPERMISSION`): o segredo `TOKEN_AUTOMACAO` guarda um token sem escrita em Contents. O arquivo é gerado pelo cockpit; o caminho é dar a permissão ao token.
14. **A marca do horário decidir qual agendamento remarcar** (também na remarcação comum, sem recusa, convertendo o `agendar` num horário de busca de remarcação): desenvolvido e revisado três vezes em 27/11, guardado na branch `guardado/agenda-marca-do-horario` e não publicado. A medição mostrou que não era necessário (o modelo informa o id do agendamento escolhido em 6 de 6) e cada revisão ainda achava um caso de borda com listas guardadas (sequência de cabelo e barba). Só retomar com medição que mostre o modelo errando.
13. **Dependem do owner:** chave da OpenAI de teste com saldo separado (aí roda a suíte de 45 roteiros), série recorrente de teste na Graces e sincronizar `chatmasterveloz-api/`.

## Resto conhecido da onda pós-deploy de 08/12 (não corrigir sem o owner pedir)

Registrado a partir dos `review.md` das specs da onda; cada item aponta para a subseção que descreve a mudança. Os números continuam a lista de 27/11 acima.

15. **Segundo "sim" na janela de envio do resumo** (P8c, `docs/specs/proposta-vencida-renova/review.md`, item 7): um segundo "sim" enviado entre `Gravar saida` e `Enviar` (até cerca de 4 s por mensagem) reivindica a proposta renovada antes de o resumo chegar ao aparelho. É a mesma janela da fase 1. Ver "P8c" acima.
16. **Conversa na fila humana sem transferência do agente e sem fala da equipe, devolvida pelo vigia** (P8b, `docs/specs/proposta-validade-equipe/review.md`, itens 4 e 8): a guarda da equipe não a enxerga, e o "ok" dado à equipe pode executar a proposta dentro dos 120 min. Medir por `graces|proposta_expirada` e pela leitura dos chamados. Ver "P8b" acima.
17. **Ausência automática do aparelho da loja (`equipe-`) depois do resumo invalida a proposta** (P8b, item 3): lado seguro (o cliente recebe o resumo de novo). O owner desligou a ausência e a saudação automáticas do aparelho em 10/12, e o P9 trata a fala do aparelho (ver "10/12: onda 2"). Ver "P8b" acima.
18. **(Feito em 10/12, migração 0021.) Índice em `handoffs (contato_id, iniciado_em)`** (P8b, item 11): a guarda da equipe varria `handoffs` sem índice utilizável (1,4 ms com 20 mil linhas, só com proposta pendente).
19. **Rollback da validade da proposta por config** (P8b, item 13): voltar `proposta.validade_min` a 30 reprova `test_p8b_validade_120_guarda_da_equipe_e_recepcao_a_parte`; a asserção muda na mesma PR.
20. **(Reenvio feito em 10/12, P10, desligado em PROD; limpeza de `falhas_agente` em 90 dias feita na onda 3.) Texto da resposta não entregue não é guardado nem reenviado** e `falhas_agente` não tinha limpeza periódica (P3, `docs/specs/resposta-nao-entregue/`, V3). Ver "P3" acima.
21. **Remarcação recusada** (`docs/specs/remarcacao-recusada/review.md`, itens 4, 13 e 17): a conferência da ocorrência olha só as 200 primeiras linhas futuras; o nó `Registrar irmas` do `bv-confirmacao` não gravava o 200 com `sucesso: false` (feito em 10/12, M09); a linha antiga da série pode sobrar em `pedido.futuros`. O motivo da recusa vem em `mensagem` (sonda D18 de 08/12, em `graces-api/04-agendamentos.md`). Ver "Remarcação recusada pela agenda" acima.
22. **Duas pessoas ou mais** (`docs/specs/duas-pessoas-agente-marca/review.md`, A9, A10 e A15): a prova não cobria a fala "nós dois" e "meu filho e o amigo dele" (feito em 10/12, D9 da onda 3); quatro pessoas ou mais esbarram em 3 serviços por sequência e 3 agendamentos por dia (o agente marca até o limite e a equipe continua); duas cadeiras ao mesmo tempo no mesmo cadastro não foram verificadas na Graces (sonda D18). Ver "08/12: duas pessoas ou mais voltam a ser marcadas pelo agente" acima.
23. **Lista de barbeiros sob pergunta de dia ou horário** (`docs/specs/lista-barbeiros-pergunta-horario/review.md`, item 1): pergunta de barbeiro escrita sem as palavras previstas, junto de pergunta de horário, perde a lista naquele turno; ela volta no turno seguinte. Acompanhar em PROD (F7 acima).
24. **`chatmasterveloz-api/` sem sincronizar com o campo `ticketData.whatsapp.token`** (`docs/specs/recepcao-aviso-etiqueta/review.md`, item 5): a doc versionada já traz o campo; o sync reescreveria mais de 80 arquivos. Só por PR própria, se o owner quiser.
