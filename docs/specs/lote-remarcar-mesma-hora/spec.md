# Spec: remarcar para outro dia sem hora dita (lote pós-validação de 20/12, frente A)

Origem: leitura de PROD de 19/12 (`relatorios/atendimentos/val-2012-consolidado.md`, item 19; `val-2012-b.md`, B8; contato 589). Decisão do owner de 21/12.

## Problema

O cliente tinha barba na segunda às 15:20 (pacote) e pediu "desmarcar segunda e passar pra terça". A hora 15:20 já tinha sido dita antes, ao escolher a segunda. O agente mandou de novo a lista inteira de terça em vez do resumo da remarcação, e o cliente sumiu.

## Causa

- A busca de remarcação (`horarios_livres` com `id_opcao_agendamento`) só usa a hora que o modelo manda em `hora`.
- No 589 a hora não estava na fala do turno. Era a do próprio agendamento, e o modelo buscou sem ela. Sem hora, o código mostra o dia todo.
- O caminho da hora dita funciona quando o modelo manda `hora`. A hora pedida livre devolve `horario_pedido_livre` e manda chamar `reagendar` com o id. A fase 1 aceita esse id no mesmo turno (`busca.livre`), e o Compor não manda a lista sob o resumo.
- Nada no código lembrava a hora do agendamento.

## Decisão (owner, 21/12)

Na remarcação de um agendamento existente para outro dia, sem hora dita para ela, a busca procura primeiro a mesma hora do agendamento, com o barbeiro dele, no dia de destino:

- **Livre:** sai direto o resumo da remarcação, que só grava com o sim.
- **Ocupada:** sai a lista do dia, como hoje, com uma frase dizendo que a hora dele (HH:MM) não está livre.
- **Hora, período ou hora mínima ditos:** seguem o caminho de hoje.

As provas vêm do código, nunca do modelo.

## Mudança

`workflows/shared/graces.js`:

- **`bvgMesmaHora(i, ctx, cfg, ag)`** devolve a hora do agendamento, ou `null`.
  - A remarcação se prova pela mudança dita numa fala da sessão (`bvgMudaDita` sobre `sinais.falas`, do fluxo) ou pela recusa do lembrete em pauta (`rec`).
  - "Sem hora dita" vale para as falas desde a primeira mudança (na recusa, a sessão toda). Nelas não pode haver hora além da do próprio agendamento (`bvgHorasNaFala`, `BVG_HORA_EXTENSO`), período (`BV_PERIODO_FALA`) nem hora mínima ("mais tarde", "depois das", "a partir das").
  - Fica fora da regra quando há:
    - `hora`, `periodo` ou `a_partir` na chamada;
    - o mesmo dia do agendamento;
    - outro barbeiro escolhido para esta remarcação, ou qualquer barbeiro;
    - os próximos dias ("Outro dia com ele");
    - gente por marcar (`bvgFaltaGente`, a conta que já existia no `bvgRemarcaNoAgendar`, agora num lugar só);
    - outro agendamento dele que começa nessa hora no dia de destino;
    - o dia já tentado (`pedido.mesma_hora_vista`, apagado pela escrita em `BVG_PEDIDO_FEITO`).
  - Sem `sinais.falas`, a regra não vale.
- **Planejamento de `horarios_livres`:** a hora vai em `meta.mesmaHora` nos dois caminhos sem barbeiro pedido.
  - No caminho do barbeiro do agendamento, vale para PROD.
  - Só quando o barbeiro do agendamento é o de teste (o agendamento semeado no TESTE, que não pode ser oferecido), vale para a união dos barbeiros do serviço, com a escrita redirecionada ao de teste como sempre. Qualquer outro barbeiro que o filtro tire fica sem a regra (rodada 2, I5).
  - Com "qualquer barbeiro" dito, a regra não vale.
- **Passo de `horarios_livres`:** a lista do dia não é filtrada.
  - **Hora livre:** o passo chama a própria `bvgFase1` do `reagendar` com o id dela, com todas as barreiras, e devolve o resumo. Leva `proposta_nova` (`dados.mesma_hora: true`, para medir em PROD) e a oferta do dia guardada. O modelo não recebe a lista.
  - **Fase 1 recusa:** sai a lista de hoje.
  - **Hora ocupada:** a orientação começa com "a hora do agendamento dele (HH:MM) não está livre em <dia>: diga isso numa frase…". O dia sem horário nenhum segue com o texto de hoje.

`workflows/shared/agente.js`: o período dito numa fala vira `BV_PERIODO_FALA`, usado pelo `bvDadoNovo` (sem mudança de comportamento) e pela regra nova.

## Convivência com as regras existentes

- **Jayme e barbeiro que só a equipe agenda:** a barreira do plano (agendamento com o Jayme encaminha) vem antes. A fase 1 chamada pelo passo reaplica `bvgTocaHumano`.
- **Barbeiro de teste:** nunca entra na lista nem no resumo. No TESTE o resumo sai com um barbeiro real, e a fase 2 redireciona a escrita.
- **Pacote:** a remarcação mantém a sessão reservada (`dados.pacote`), como no `reagendar`.
- **`remarcar_dia_visto`:** a pergunta única vem antes (nada é buscado). Na segunda chamada a regra vale, salvo outro agendamento dele na mesma hora.
- **`rec` (recusa do lembrete):** a recusa em pauta prova a remarcação. O resumo sai pelo `rec`, como a remarcação de hoje.
- **Duas pessoas ou mais:** a próxima pessoa (`bvgProximaPessoa`) não é remarcação. Com gente por marcar, a regra não vale.
- **Cancelar aguardando o sim** ("Remarcar / Cancelar mesmo"): a proposta nova o substitui, sem aviso de pendente descartada.
- **`lista_ja_definida`:** inalterada.

## Testes

- `tests/remarcar-mesma-hora.test.js`. Antes da correção, falhava no primeiro bloco: sem `meta.mesmaHora`, saía a lista inteira.
- Casos cobertos:
  - o 589;
  - a hora ocupada e o dia vazio;
  - a segunda busca do mesmo dia;
  - a chave desligada;
  - hora, período e hora mínima nas falas;
  - "boa tarde" e hora de antes da remarcação;
  - sem prova de remarcação e sem falas;
  - o mesmo dia;
  - outro barbeiro, qualquer barbeiro;
  - gente por marcar;
  - outro agendamento na mesma hora;
  - o Jayme;
  - a recusa do lembrete;
  - o caminho do TESTE (de teste fora da consulta);
  - o caminho da hora dita (horário livre → `reagendar` aceito no mesmo turno).
- Roteiros novos:
  - R135 (livre → resumo → sim → `reagendar`);
  - R136 (domingo, 15:00 não cabe → lista com a frase);
  - R137 (contraprova com "de tarde" → lista, nenhuma pendente).
- R8 e R70 tiveram a expectativa ajustada para aceitar o resumo da mesma hora.

## Rodada 2 (revisão independente, 21/12)

- **Roteiros na grade (C1):** a grade da Graces é de 40 em 40 min desde as 08:00, e 15:00 nunca é oferecida. A suíte ganha `preparo_hora`: R135 e R137 semeiam às 15:20. R136 semeia às 17:20 de sexta: na Graces o domingo vai até 16:00, e 17:20 não existe nele.
- **Recusa da hora (I1):** "outro horário", "mais cedo" e "mais tarde" vêm do vocabulário da mudança fraca, agora num lugar só (`BVG_OUTRA_HORA`). A hora negada ("nesse horário não dá", "não pode ser no mesmo horário") vem de `bvNegaVerbo`. Com qualquer uma delas, a regra não vale. "Mais tarde" já era período (`BV_PERIODO_FALA`), e as formas do `bvgDepoisDas` sempre trazem uma hora.
- **Hora curta na fala (I2):** "pras 17", "lá pelas 5", "umas 17" e "17 horas" contam. `BVG_HORA_EXTENSO` usa o leitor da hora curta do campo `hora` (`BVG_HORA_CURTA`, `BVG_UNIDADE_HORA`). Isso também deixa mais conservador o `hora_dita` do toque guardado.
- **Hora dita na sessão (I3):** uma hora diferente da do agendamento, em qualquer fala da sessão, desliga a regra. A igual não desliga.
- **Pendente no destino (I4):** com uma proposta que não é de cancelar (agendar, sequência, remarcar, troca) pendente no dia de destino com outra hora, a regra não vale e a pendente segue.
- **Mesmo barbeiro (I5):** a união dos barbeiros vale só para o barbeiro de teste.
- **Menores:**
  - M1: a segunda busca do turno, depois do resumo, manda o resumo.
  - M2: outro agendamento dele no dia de origem desliga a regra.
  - M3: outro barbeiro dito, com a lista de barbeiros lida, desliga a regra; a orientação do resumo manda `listar_barbeiros`.
  - M4: um agendamento que encosta na hora no destino desliga a regra (pela duração do agendamento).
  - M6: depois de um resumo, a regra não volta na sessão (`*` em `mesma_hora_vista`).
  - M7: comentário `shortcut:` e teste da fase 1 que recusa.
  - M8: o teste do 589 com a proposta pendente.

## Chave

`graces.remarcar_mesma_hora`: `true` no TESTE; em PROD, ligada pelo owner em 22/12, depois da medição (R135–R137, 18 de 18). Desligada, tudo fica como antes.
