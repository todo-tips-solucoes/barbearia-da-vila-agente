# Spec: o barbeiro de costume sem vaga no período pedido (frente H2, 22/12)

Origem: leitura de PROD de 22/12 sobre a queixa "o agente não puxa o histórico de cortes" (`relatorios/atendimentos/hist-2212-a.md` e `hist-2212-b.md`; contatos 2742, 2460 e 325).

## Problema

O cliente do 2742 pediu horário de manhã. O barbeiro de costume (Kiel) não tinha vaga de manhã, e os outros barbeiros também não. O agente disse "o Kiel não tem de manhã; há horários a partir das 12h40", sem dizer que o 12:40 era do Black. O Kiel tinha 16:00 e 16:40 nesse dia, e esses horários nunca chegaram ao modelo. A lista de decisão trouxe "Outro horário no dia / Outro dia", sem o "Outro dia com Kiel" da D5 (17/12).

## Causa (código)

Em `horarios_livres` (`bvgPassoUm`), quando o de costume não tem horário no pedido:

- o passo vai aos outros barbeiros (`ag_prof`, com `semId` excluindo o de costume) e descarta a grade do dia dele (`todas`);
- o "mas tem depois, a partir das HH:MM" (14/12) é calculado só com os horários dos outros e sai sem o nome de quem é;
- quando os outros também não têm o período, a decisão leva "Outro dia", e não o "Outro dia com <ele>";
- quando só o de costume faz o serviço, o texto dizia "não tem horário nesse dia", mesmo com horário dele mais tarde.

## Regra

Quando o de costume não tem vaga no período pedido:

- o agente diz isso e diz o primeiro horário **dele** depois do período, no mesmo dia, pelo nome dele;
- oferece o item "Outro dia com <ele>", também na lista de decisão;
- o horário de outro barbeiro, quando citado, vai com o nome desse barbeiro e nunca como se fosse do de costume.

Com "qualquer barbeiro" nada muda. O barbeiro escolhido pelo cliente já tinha o "depois" dele desde 14/12.

## Mudança

`workflows/shared/graces.js`, só no passo de `horarios_livres`. Tudo vale só com a chave ligada e nunca para o barbeiro do agendamento (`doAg`, serviço a mais ou próxima pessoa no dia de um agendamento), que segue com o texto de antes.

- **Busca do de costume sem horário:** o `depois` dele (o mesmo cálculo de 14/12, da mesma consulta) segue para a busca dos outros em `meta.semDepois`.
- **`bvgCostumeSemPeriodo(meta, outro, lista, item)`:** o texto único do caso (revisão de 22/12, I3).
  - Os fatos vêm curtos: ele não tem horário no período (e nenhum outro barbeiro tem, quando os outros foram consultados e não há lista deles, R2-2); o primeiro horário dele mais tarde, no mesmo dia; o primeiro de outro barbeiro, com o nome do dono, só se vem antes do dele.
  - Segue um exemplo com os nomes reais ("De manhã, o Kiel não tem horário, mas ele tem a partir das 16:00. Se preferir mais cedo, o Black tem às 12:40.").
  - Fecha com uma instrução só: buscar de novo com a hora escolhida, **sem periodo**. Para a hora do de costume, sem `qualquer`; para a do outro, com `qualquer=true`.
  - Nada de "que não é Kiel".
- **A decisão sem horário no período:**
  - leva o mesmo item "Outro dia com <ele>" do D5 (`odcItem`, o mesmo valor `outroDia`) no lugar de "Outro dia";
  - quando o texto promete o horário do de costume, "Outro horário no dia" busca o dia dele (`qualquer: false`), e não o de qualquer barbeiro, em que a fila da vez podia dar o 16:00 a outro (I2);
  - quando os outros não têm nada no dia e ele tem horário mais tarde, sai a mesma decisão, e não "dia lotado" (I1).
- **Os outros com horário no período:** a lista é a deles com "Outro dia com <ele>", e o texto diz também o primeiro horário dele no dia.
- **Só o de costume faz o serviço, com horário mais tarde:** a mesma decisão, com a lista do dia dele (M1). Antes era uma escolha em texto.

O "mas tem depois" de 14/12 (`tambem`) ficou como era, e o texto novo não o repete.

Nenhuma chamada a mais à Graces nem ao modelo; o `bvPrompt` não muda. As barreiras do Jayme e do barbeiro de teste estão antes e não mudam.

## Chave

`graces.costume_depois`: ligada no TESTE (`integracao.json`) e em PROD (`producao.json`, pelo owner em 23/12, depois da medição). Desligada, o passo é o de antes.

## Testes

- `tests/mais-tarde.test.js`, bloco 7 (roda no CI por `test_logica_pura_em_node`):
  - **7a, o caso do 2742:** o texto exato; o toque em "Outro dia com Kiel" busca os próximos dias só dele.
  - **7b (I2):** o Black também tem 16:00 e vem antes; "Outro horário no dia" mostra só o dia do Kiel. O horário do outro depois do dele não é citado.
  - **7c (I1):** os outros sem nada no dia; sai a decisão, sem "lotado".
  - **7d:** os outros com manhã.
  - **7e:** o de costume sem nada no dia.
  - **7f (M1):** só ele faz o serviço.
  - **7g:** a chave desligada, igual a antes.
  - **7h (M2):** o barbeiro do agendamento, igual a antes com a chave ligada.
  - **7i:** qualquer barbeiro, igual a antes.
- Suíte:
  - **R149:** de costume sem manhã e com horário depois; toca "Outro dia com"; tem o `proibido` do dia lotado (o padrão do revisor, R2-1: "a manhã está lotada" não reprova).
  - **R151:** só contraprova, com "qualquer barbeiro" (o código novo não é exercitado); tem o `proibido` só do rótulo do item.
  - A semente `$sem_manha` (`sem_horario_no_periodo`, a mesma de R90, com o período manhã) escolhe na hora o barbeiro real sem manhã e com horário depois dela.

## Fora do escopo (avaliado)

- **2460 (barbeiro pedido pelo nome, cliente homônimo):**
  - nenhuma leitura de nome descarta o barbeiro pelo nome do cliente: `bvgBarbeiroDito` só confere o barbeiro já escolhido na sessão (`pedido.barbeiro`);
  - o modelo não buscou o Rodrigo (o id só vem de `listar_barbeiros`) e propôs o de costume;
  - é desvio do modelo, sem mudança aqui.
- **325 (dois dias ditos):**
  - o cliente escolheu "amanhã fim de tarde" antes da busca, e o modelo tinha perguntado o dia em vez de buscar;
  - o código não cortou o segundo dia;
  - olhar os dois dias exigiria ler os dias da fala e um estágio novo; não é barato.
