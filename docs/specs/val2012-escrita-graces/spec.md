# Spec: escrita na Graces (validação de 20/12, frente 2)

Origem: leitura de PROD de 19/12 (`relatorios/atendimentos/val-2012-consolidado.md`, itens 2, 3, 4, 5, 6 e 19). Decisões do owner da validação: preço só para quem pede (frente 1), Jayme sem mudança.

## Item 2: remarcação que saía como agendamento novo (1037, 355)

**Problema.** O cliente pede para cancelar, escolhe "Remarcar" na lista e toca num horário. O modelo chama `agendar`: o toque grava um agendamento novo, o antigo fica e o cancelar pendente sai como `pendente_descartada`, com palavras técnicas ("descartada", "não foi feita") copiadas para o cliente.

**Causa.** A conversão de `agendar` em remarcação só existia para a recusa de presença (`rec` do lembrete). A regra de 28/11 (cancelar com agendar pendente vira remarcação ou troca) não valia na ordem inversa.

**Decisão.** Em `bvgFase1`, `agendar` sem substituição vira remarcação (mesmo serviço) ou troca (outro serviço da mesma faixa, sem pacote) quando:
- o horário é de uma busca de remarcação (marca `rec`) de um agendamento listado na conversa, sem recusa de presença em pauta; ou
- há um `cancelar` aguardando o sim (só o simples, não o `cancelar_conjunto`) de um agendamento listado na conversa ou recusado.

Na dúvida segue agendamento novo: outra pessoa na fala ou na busca, gente por marcar (no pedido ou dita na sessão), o mesmo início, serviço de idade na troca (infantil e juvenil podem ser outra criança). Com recusa de presença de outro agendamento, o horário buscado para o do cancelar (marca `rec` dele) também converte. Nada é cancelado antes do sim: sai o resumo, e a fase 2 é a de sempre. As barreiras (Jayme, barbeiro de teste, pacote, ocorrência) valem como em qualquer remarcação ou troca. O texto de `pendente_descartada` passa a pedir palavras simples, sem falar em confirmação, pendência ou descarte.

**Chave.** `graces.remarcar_no_agendar` (TESTE `true`; PROD `true` desde 21/12, decisão do owner depois da medição).

## Item 3: troca de corte que virava remarcação (10759)

**Problema.** Diante da lista do corte antigo, o cliente pede outro corte da mesma faixa. A troca é recusada (`mesmo_servico`, a busca era do serviço antigo) e o modelo segue com `reagendar` no mesmo turno: o cliente confirma e fica com o serviço antigo em outro horário.

**Decisão.**
- `bvTrocaServico` (agente.js) passa a cobrir a mesma faixa: a fala pede (troca, "na verdade", "quero", "prefiro", "pode ser") e cita um qualificador de serviço (adulto, máquina, simples, pente, degradê, barba...) que o serviço da lista não tem. A pergunta de preço não conta.
- A recusa `mesmo_servico` marca o turno (`pedido.troca_recusada`) só quando a fala pede outro serviço (`qualif_pedidos`, derivado no Normalizar com a regra do `bvTrocaServico`; o qualificador negado, "sem barba", não conta). Aí o texto não sugere remarcar, e o `reagendar` do mesmo agendamento no mesmo turno é recusado (`troca_nao_e_remarcar`) com a orientação de perguntar ao cliente. "Trocar o horário" não marca: o texto manda o `reagendar` e ele passa.

## Item 4: "dois horários" sem dizer para quem (774)

**Problema.** "Dois horários com o Rodrigo"; diante do resumo das 13:20, "Isso, e outro às 12:40". O modelo chamou `agendar` com as 12:40, a proposta nova tomou o lugar da que aguardava o sim e nada foi marcado.

**Decisão.**
- `agendar` novo com a fala que confirma e pede mais um (`sim_e_outro`: "e outro", "e mais um", "também"; fala com "?" não conta) diante de proposta de turno anterior (não de cancelar): recusa uma vez por turno (`confirme_a_pendente`), mandando executar antes a pendente e buscar de novo o outro horário.
- Pedido de N > 1 horários ou cortes sem pessoa que prove N pessoas (`bvgNSemPessoa`; "pra mim", "comigo", "pra eu escolher", "me manda N horários" e outra pessoa citada não contam): na primeira escrita de `agendar` da sessão (toque ou sim; no resumo não, que já pergunta se pode confirmar), a ferramenta manda perguntar uma vez para quem é o outro (`para_quem`, registro `graces|para_quem`). A resposta que cita a outra pessoa e quem escreve prova as duas pessoas e o pedido segue pelo #410. Nada novo no `bvPrompt`.

## Item 5: depois do cadastro, o resumo com outro horário (10900)

**Problema.** O cliente sem cadastro tocou num horário; depois do cadastro, o modelo mandou o id vizinho e o resumo saiu com outro horário.

**Decisão.** A recusa `toque_outro_horario` também lê o toque guardado no cadastro (`pedido.toque_cadastro`), com as mesmas condições da gravação direta (`bvgToqueVale`, uma regra só para a recusa e para o `bvgTocou`):
- só no turno do cadastro (`pedido.cadastro_turno`, gravado por `bvgCadastrado`) e fora do turno de retorno;
- sem hora dita na fala (`hora_dita`: dígitos, "às 13", "das duas e quarenta", "meio-dia");
- até a recusa dele sair no turno (`pedido.toque_outro`). Depois dela, nem o id tocado grava direto: sai o resumo com o sim. Revisão de 21/12: o cliente que diz outro horário sem dígito não pode ter o tocado gravado sem o sim.

Efeito na regra de 07/12: o agendar do toque guardado grava direto só no turno do cadastro; num turno depois, sai pelo resumo.

## Item 6: "corte masculino adulto" (11116)

**Decisão.** `bvgTermosServico` busca "corte adulto" quando a fala junta um genérico (masculino, social, normal, simples, tradicional) e "adulto". Infantil e juvenil nunca entram por aí (a idade só com a idade dita).

## Item 19: "X ou Y", "12" e "Outro horário no dia" (2481, 589)

**Decisão.**
- `hora` e `a_partir` curtos ("12", "9h", "12h30", "18 horas") viram `HH:MM` na entrada e seguem validados.
- A recusa `lista_ja_definida` com outro dia diz qual dia não foi olhado e manda o modelo dizer que pode vê-lo.
- O item "Outro horário no dia" leva a busca (dia, agendamento, qualquer); o id dele em `horarios_livres` busca o dia sem o período e a hora mínima que o esvaziaram (a hora dita vale); com outra data, a busca comum dela. A linha da oferta no contexto manda chamar com o id. Oferta antiga, sem a data no item, segue como era.

**Fora desta frente.** A lista de decisão reanexada à pergunta de horário pelo `bvCompor` (`repetePergunta`) é da saída do texto (frente 4).

## Testes

- `tests/escrita-val2012.test.js` (novo): itens 2, 3, 4, 6 e 19, cada bloco falhando no código de antes.
- `tests/graces.test.js`: hora curta (item 19) e toque guardado no cadastro (item 5); expectativas antigas que descreviam o erro foram trocadas.
- Roteiros R111 a R116 (`tests/roteiros/r111.json` a `r116.json`), um por item, e as marcas deles em `tests/test_suite_validacao.py`.

## Chave desligada (revisão de 21/12, M1)

Com `graces.remarcar_no_agendar` desligada, o item 2 fica como antes, com uma exceção: na conversão da recusa de presença (27/11), o toque em outro id da mesma oferta agora recusa (`toque_outro_horario`), em vez de propor a remarcação com o id errado do modelo. É uma melhora, não grava nada e tem teste (`tests/escrita-val2012.test.js`, M1).

## Rodada 4: R112 e R113 no TESTE (21/12)

**R112 (troca pedida que virava segundo agendamento).** O cliente pediu "trocar o corte adulto pelo corte com máquina"; a busca do serviço novo veio um turno depois (lista de serviços no meio), sem `id_opcao_agendamento` e sem cancelamento pendente, e saiu como "serviço a mais" (`ja_tem_no_dia`). O `agendar` no horário dela não tinha marca nenhuma para o `bvgRemarcaNoAgendar` converter. Agora:

- a normalização da busca deriva `troca_qualif` das 3 últimas falas da sessão com "troca" ou "no lugar" (sem outra pessoa, sem "também/a mais/junto", sem "trocar o horário/dia/barbeiro"), pelos qualificadores do `bvQualifPedidos`;
- `bvgTrocaDe` acha o agendamento que sai: o da busca (`id_opcao_agendamento` com o serviço novo, também em outro dia, que antes dava `servico_diferente`) ou o único futuro do dia (sem nenhum no dia, de todos) em que a fala pede o que o serviço novo tem e ele não; nunca de idade, de pacote ou com barbeiro só da equipe; só com a chave ligada;
- a oferta leva a marca `troca` (como a `rec`), o agendamento marcado sai das âncoras de "serviço a mais" e o resultado leva `troca` ("sai como troca de serviço, com resumo e confirmação");
- `bvgRemarcaNoAgendar` converte o `agendar` no horário marcado em `trocar_servico` (o id listado, ou o futuro em `i.troca_ag`, que passa pelas mesmas barreiras: Jayme, barbeiro de teste, pacote); o `reagendar` no horário marcado, do mesmo agendamento, também vira a troca. Nunca grava no toque: resumo e sim; o antigo só é apagado na fase 2, depois de gravado o novo.

O PUT da Graces não troca serviço (`graces-api/04-agendamentos.md`), por isso a ação gravada é `trocar_servico` (POST do novo, DELETE do antigo): o `escritas` do R112 fica como está.

**R113 ("dois horários de corte" gravados como dois cortes adultos).** O toque na sequência "corte adulto + corte adulto" gravou os dois antes de alguém dizer para quem; o outro era do filho de 9 anos. O `para_quem` só saía depois da escrita, e o item 15 da frente 1 (sequência ao resumo) só vale para quem tem o último corte de vários serviços. Agora a sequência com o mesmo serviço repetido, sem as pessoas provadas (`pessoas.pedidas` ou a fala da sessão), não grava no toque (`bvgSeqSemQuem` em `bvgTocou`): sai o resumo, e `bvgParaQuem` manda perguntar para quem é o outro na mesma mensagem, uma vez na sessão. "Dois horários" sem pessoa continua sem gravar `pedidas` (podem ser dois dias do mesmo cliente); a resposta que cita a outra pessoa prova as duas na ferramenta seguinte.

**Revisão da rodada 4.** O pedido de troca não vale com negação ou hipótese ("não quero trocar", "se eu trocar"; a mesma regra do cancelar, `bvgNaoVerbo`), com pergunta de preço, nem quando ela ou uma fala depois mantém o agendamento ou pede serviço a mais ("esquece", "deixa o adulto", "mantém", "também"). O horário com a marca `troca` que não converte vai ao resumo, nunca grava no toque. Na fase 2, o sim ao resumo de serviço de adulto repetido com criança citada na fala do turno (`crianca_turno`, de `bvgCitaCrianca`) não grava: recusa `outro_e_crianca` e manda buscar o serviço de cada um.

## Chave e risco

Só o item 2 e a troca pedida do R112 ficam atrás de chave (`graces.remarcar_no_agendar`), porque mudam o que é gravado; o resumo da sequência repetida do R113 só tira uma gravação direta. Os outros recusam ou orientam sem gravar nada e não mudam o caminho da escrita. Sem migração, sem nó novo e sem nada que muda por turno no `bvPrompt`.
