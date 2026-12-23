# Spec: serviço descrito com as palavras do cliente (frente H1, 22/12)

Origem: queixa da equipe de 22/12, "o agente não está puxando o histórico de cortes do cliente". Leitura de PROD em `relatorios/atendimentos/hist-2212-a.md` (conversas) e `hist-2212-b.md` (código e Graces). Decisão do owner de 22/12: "se tiver com problema, faça a correção".

## Problema

O histórico é lido e o barbeiro de costume está certo. O que falha é o serviço.

Caso real, contato 325:
- O último corte foi corte com máquina + BARBA EXPRESS, em 7 visitas. O de costume é o Rodrigo.
- O cliente disse "Barba e cabelo".
- O agente mandou a lista "Cabelo adulto + barba | Cabelo máquina + barba".
- O cliente marcou um combinado mais caro, com outro barbeiro.

Entre 18 e 22/12 foram 7 sessões assim: 325, 2460, 3769, 1045 (duas), 1378 e 4423.

## Causa

- `graces.js`, `bvgListarOsDois`: quando o cliente fala em cabelo e barba (`cabelo_barba`), o `listar_servicos` devolve só os combinados. Ele não olha o `pedido.ultimo`.
- `agente.js`, linha do item 15 (20/12): a pergunta "Quer repetir X e Y com o Z?" só vale quando o pedido não diz o serviço. "Barba e cabelo" diz um serviço, então o modelo seguia o fluxo normal, que é a lista do catálogo.

## Decisão (owner, 22/12)

O cliente com histórico às vezes pede um serviço descrito de forma genérica e compatível com a última visita: corte, cabelo, barba, "cabelo e barba", "corte e barba" ou "corte + barba". Nesse caso, o agente propõe repetir os serviços da visita com o barbeiro de costume, como na pergunta do item 15.

- **Sim:** busca os serviços da última visita.
- **Não, ou outro serviço:** recebe a lista de sempre.
- **Serviço específico que não bate com a visita:** segue como hoje. Exemplos: "só a barba" de quem fez corte e barba, "pigmentação", "luzes".
- **Preço:** só se o cliente perguntou (`agente.preco_so_pedido`).

A prova vem do código, nunca do modelo. São duas fontes: as falas do cliente pelo fluxo (`sinais.falas`) e o `pedido.ultimo`.

## Mudança

`workflows/shared/graces.js`:

- **`bvgRepetirDescrito(i, ctx, t, cfg)`**, chamada no `listar_servicos`, devolve a recusa `repetir_ultimo` ou `null`.
  - A fala que decide é a última fala da sessão que cita serviço (`bvgServicoDaFala`). A fala com a palavra negada também cita ("não quero barba").
  - **Compatível** quer dizer duas coisas:
    - O tipo da fala é igual ao tipo da visita. O tipo é cabelo, barba ou os dois. Os dois só valem pela regra de `bvgCabeloEBarba`. O tipo da visita sai de `bvgTipoNome` e `bvgTipoVisita`. Serviço de faixa de idade ou de outro tipo deixa a visita sem tipo.
    - Nenhuma palavra que distingue serviço (`BVG_QUALIF_SERVICO`) fica fora dos nomes da visita (`bvOutroQualif`). Vale para a fala e para o termo da busca do modelo. Exemplo: "máquina e barba" é compatível com quem fez corte com máquina, mas não com quem fez corte adulto.
  - Para um serviço só, a orientação é a regra da linha do contexto (`bvRegraUltimo`): proposta em afirmação e busca no mesmo turno. Para mais de um, é a pergunta do item 15 (`bvRegraRepetir`). As duas regras agora moram num lugar só, em `agente.js`, e o texto da linha do contexto ficou igual.
  - Nada é lido na Graces. Com a leitura do pacote em pauta (cabelo e barba de quem tem cadastro), a decisão fica para depois dela:
    - com pacote, segue o caminho do pacote, porque o combinado não abate a sessão;
    - sem pacote, ou com a leitura falha, sai a pergunta, antes da conferência de barbeiros.

    São as mesmas duas leituras de hoje, sem nenhuma a mais.
  - A recusa marca `pedido.repetir_visto`, uma vez por sessão: o "não" recebe a lista de sempre. Ela também registra `graces|repetir_descrito`, para medir em PROD.
  - **Fica como hoje quando há:**
    - chave desligada;
    - cliente sem histórico, ou da equipe (`ultimo.humano`);
    - lista de serviços na tela;
    - agendamento futuro (pode ser serviço a mais, como no `bvgListarOsDois`);
    - criança na sessão (`cita_crianca`);
    - duas pessoas ou mais;
    - outra pessoa na fala;
    - o barbeiro que só a equipe agenda citado;
    - busca pelo nome exato de um serviço da visita (o sim já dado).
- **`BVG_QUALIF_SERVICO`**: as palavras da troca de serviço (`BV_QUALIF_PALAVRAS`, de `agente.js`) mais as dos nomes do catálogo (express, design, lisa, infantil, juvenil, pezinho, selagem…). A barba é tipo e não entra.

`workflows/shared/agente.js`:
- `BV_QUALIF` passa a ser montada de `BV_QUALIF_PALAVRAS`, numa regex idêntica.
- `bvQualifDitos` é a leitura sem o verbo de pedido. O `bvQualifPedidos` a usa.
- As regras `bvRegraRepetir` e `bvRegraUltimo` foram extraídas da linha do contexto sem mudar o texto. Nada muda no `bvPrompt`, então o cache não é afetado.

`workflows/shared/config.js` e `config/ambientes/*.json`: chave `graces.repetir_descrito`, ligada no TESTE e em PROD (owner, 23/12).

## Convivência

- **Jayme e barbeiro de teste:** o ranking e o de costume já vêm sem eles (`bvgPassoUltimo`). A fala que cita o Jayme fica como hoje.
- **Criança e ranking separado:** ficam como hoje.
- **Duas pessoas:** ficam como hoje.
- **Barbeiro pedido pelo nome:** a orientação manda citar o barbeiro pedido no lugar do de costume.
- **Nenhuma chamada a mais:** nem ao modelo nem à Graces. A recusa substitui a lista na mesma rodada. Nenhum nó ou topologia nova.

## Testes

- `tests/repetir-descrito.test.js` (novo):
  - o 325 falhava (saía a lista dos combinados) e agora passa;
  - formas genéricas, busca parcial do modelo e fala num turno anterior;
  - pacote e leitura com falha;
  - combinado e um serviço só;
  - contraprovas (`só a barba`, pigmentação, degradê, adulto, outra pessoa, negação depois);
  - o que fica como hoje e o sim;
  - regex limitadas.
- `tests/agente.test.js`: o texto da linha do contexto não mudou.
- Roteiros novos:
  - R146: "barba e cabelo" leva à pergunta; com o sim, os horários dos dois serviços com o Rodrigo.
  - R147: contraprova, "só a barba".
  - R148: "barba e cabelo" e depois "não, quero outro" leva à lista.

  Os três estão nos conjuntos de `tests/test_suite_validacao.py`.

## Rodada 2 (revisão independente de 22/12)

A revisão (`relatorios/lote-2112/rev-h1.md`) achou 1 crítico e 6 importantes. A orquestradora decidiu cada um, e a regra agora fica como hoje em mais estes casos:

- **C1, preço ou catálogo:**
  - preço perguntado na sessão (`sinais.preco`, `bvPediuPreco`);
  - pergunta do que existe numa fala da sessão: "quais tipos de corte", "me manda a lista", "vocês fazem barba?" (`BVG_PERGUNTA_CATALOGO`). A pergunta de horário ("quais horários tem amanhã?") não conta.

  Sai a lista, com o preço só para quem perguntou.
- **I1, mudança do serviço:** os verbos de `BVG_MUDA_FORTE` não negados (`bvgNaoNegado`), e o que é novo ou diferente: "outro corte", "corte diferente", "algo novo" (`BVG_SERVICO_NOVO`). "De novo" é repetir e segue na regra.
- **I2, pergunta já feita:** a pergunta de repetir sai uma vez por sessão, venha da ferramenta (`pedido.repetir_visto`) ou da linha do item 15. O fluxo vê a linha do item 15 no histórico (`sinais.repetir_perguntado`, `bvPerguntouRepetir` em `bvSinaisTurno`). Depois do "não", vem a lista de sempre.
- **I3, o sim:** com a pergunta em aberto e a chave ligada, o termo igual ao nome de um serviço da visita não vira os combinados no `bvgListarOsDois` (`bvgRepetirAberto`, `bvgNomeDaVisita`). Assim, "sim, barba e cabelo" é o sim.
- **I4, outro barbeiro:**
  - com o barbeiro escolhido na sessão (`pedido.barbeiro`, o mesmo que a busca usa), a pergunta cita esse barbeiro, sem "costuma te atender" quando ele não é o de costume;
  - com outro barbeiro dito na sessão, a regra fica como hoje (`bvgOutroBarbeiro`). Vale o nome da lista da sessão (`bvgBarbeiroDito`), "com o X" e "o X tem" com X que não é palavra comum, e "qualquer barbeiro" ou "tanto faz", que cobrem o R19.
- **I5, outra pessoa:** outra pessoa em qualquer fala da sessão (`bvgCitaOutraPessoa`, `cita_outra_pessoa`) e "N cortes" sem pessoa (`bvgNSemPessoa`).
- **Deduplicação:** as palavras dos avulsos ditos pelo nome moram em `BVG_NOMEADOS`, usada pelo `BVG_NAO_E_OS_DOIS` (regex idêntica) e pelo `BVG_QUALIF_SERVICO`.
- **R146:** o sim passa a ser "Sim, barba e cabelo".

**Casos reais (I6, leitura de PROD em `relatorios/atendimentos/hist-2212-h1-casos.sql` e `-futuros.sql`):**
- a regra cobre 4 das 5 sessões: 1045 (duas), 1378 e 4423;
- a 3769 fica fora por desenho: só fez barba e pediu barba e cabelo.

Em 1045 (21/12) e 4423, o último foi Cabelo máquina + barba, mas, diante da lista, o cliente escolheu Cabelo adulto + barba. Com um serviço só, a regra propõe em afirmação e busca no mesmo turno. Fica a pergunta ao owner se, para o combinado, vale a pergunta em vez da afirmação.

**Acréscimo (orquestradora, 22/12):**
- Quando o último foi um combinado de um serviço só, como "Cabelo máquina + barba", sai a pergunta de repetir (`bvRegraRepetir`, com a busca do sim em `horarios_livres` sem `id_opcao_servico`), e não a afirmação com a busca na hora. Assim o toque nunca grava um combinado que o cliente não confirmou.
- O corte de um serviço só segue com a afirmação, que é a regra da linha do contexto.
- Roteiros novos: R152 (C1: "quanto tá o corte?" recebe a lista com o preço, sem a proposta de repetir) e R153 (I2: o "não" à pergunta da linha do item 15 recebe a lista, e a pergunta não volta).

## Rodada 3 (R146 no TESTE, 22/12)

**Por que reprovou.** Os dois caminhos que davam nos combinados chegam ao `listar_servicos`. O `horarios_livres` não lista serviço: o nome que não resolve volta como opção inválida, e o avulso de quem pediu os dois volta pelo `BVG_SO_UM`, que manda listar "cabelo e barba".

- **Antes da pergunta:** a busca do modelo pelo nome de um serviço da visita ("corte com maquina") escapava da barreira, porque a isenção do nome valia mesmo sem a pergunta feita.
- **Depois da pergunta:** o sim ("Sim, barba e cabelo" ou só "Sim"), com a busca por "cabelo e barba" ou geral, não era sim para o código.

**O que mudou:**
- **Isenção do nome:** sai da barreira. O sim pelo nome já é tratado pela pergunta em aberto (`bvgRepetirAberto`) e pelo `bvgListarOsDois`.
- **`bvgAceitouRepetir`**, no mesmo ponto do `listar_servicos`, onde os dois caminhos convergem. Vale com a pergunta na última saída do agente (`sinais.repetir_pendente`, `bvSaidaRepetir` em `bvSinaisTurno`, do fluxo) e a fala de sim (`disse_sim`, pela regra do sim `bvgFalaConfirma`). Nada é listado, e a orientação manda buscar os serviços da visita (`BV_BUSCA_REPETIR`, ou `BVG_BUSCA_ULTIMO` para o combinado). Registra `graces|repetir_aceito`. Ficam como antes: o "não", a pergunta antiga seguida de outra pergunta, outro serviço pedido e a chave desligada.
- **Nome do serviço:** a regra da D20 virou `bvNomeMinusc` (nome todo em maiúsculas sai em minúsculas). Ela vale no texto da lista, na pergunta da ferramenta e na linha do contexto ("barba express").
- **R146:** a referência aceita que amanhã não haja os dois serviços em sequência, com o "Outro dia com Rodrigo" valendo. O R148 e o R153 não buscam horário e não dependem da agenda.

## Chave

`graces.repetir_descrito`: `true` no TESTE e em PROD (ligada pelo owner em 23/12, depois da medição).
