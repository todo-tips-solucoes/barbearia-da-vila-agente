# Spec: horário de hoje que já passou e roteiro R105 (lote pós-validação de 20/12, frente C)

Origem: `relatorios/atendimentos/val-2012-c.md`, linha C10 (contato 2413), e a suíte de 21/12 08:01 (R105 reprovado duas vezes). Decisão do owner (21/12) para o item 1; o item 2 é do roteiro.

## Item 1: "Te esperamos!" depois do horário (C10)
**Problema.** O cliente avisou atraso, foi transferido (`atraso`) e escreveu "chego em 2 minutos" na fila da equipe. O vigia devolveu a conversa ao agente 1 h depois: a fala tem número, então não é "só agradeceu" (`bvMRetomaFila`). No turno de retorno, o agente respondeu "Te esperamos!", 1h12 depois do horário marcado.

**Causa.** O turno não sabia que o horário já tinha passado.
- A linha "Agendamentos futuros" filtra pelo relógio (`bvFuturosDe`), então o horário que já começou sai dela.
- A Graces (`proximos=true`) só devolve o que não começou. Assim, a agenda relida depois da pausa e a identificação da sessão nova o perdem.
- O lembrete de 1 h do `Ler contexto` só vale com `inicio > now()`.
- Sem o dado, o prompt manda responder "Te esperamos!" a quem avisa que está a caminho.

**Decisão (owner, 21/12).** O agente nunca confirma a chegada para um horário que já passou. Quando o agendamento de hoje já começou e a fala é sobre chegar, atrasar ou confirmar presença, ele diz que o horário era às HH:MM e oferece ver outro horário, sem cancelar nada. Vale no turno de retorno e no turno comum.

**Mudança.**
- **`Ler contexto`:** passa a trazer `inicios_hoje`, os inícios de hoje com mensagem programada (confirmação, lembrete de 24 h e de 1 h). O predicado é o do lastro do `Reler opcoes`: nem cancelada, nem encerrada por `cancelada_agente` ou `reagendada`. A consulta usa o índice `(contato_id, tipo, inicio)` e não depende de migração.
- **`bvHorarioPassou` (`agente.js`):** acha o horário que já passou a partir de três fontes: os futuros do contexto, os guardados no pedido (o pedido antigo ainda tem o horário que a Graces já não devolve) e `inicios_hoje`.
  - Devolve o último agendamento de hoje que começou há 15 min ou mais (`BV_PASSOU_TOL_MIN`) e há no máximo 3 h (`BV_PASSOU_MAX_MIN`). Depois disso, "tô chegando" é outra visita; o retorno do vigia chega cerca de 1 h depois da última fala da equipe.
  - Não devolve nada se outro agendamento de hoje ainda vai começar ou começou há menos de 15 min, porque a fala pode ser sobre ele.
  - **Por que 15 min:** os atrasos avisados em PROD (5 a 15 min) continuam com a regra do atraso, e a equipe decide. Passado esse tempo, o horário se perdeu.
- **Nó `Cliente`:** acrescenta a linha `bvContextoPassou` ao contexto do turno (nada vai ao `bvPrompt`).
  - A linha diz o serviço e a hora, e que, se a fala for sobre chegar, atrasar ou confirmar, o agente não confirma a chegada nem transfere por atraso: diz a hora e oferece outro horário, sem cancelar nada (texto revisto na rodada 2, abaixo).
  - O nó também devolve `passou` para o `Compor`.
- **Barreira no `Compor`:** vem logo depois da barreira do turno de retorno.
  - Dispara quando há `passou`, o turno não mexeu em nada (`mexeu`: escrita ou transferência), não há lista nova e o texto confirma a chegada (`bvConfirmaChegada`: "te esperamos", "estamos te esperando", "te aguardamos", "pode vir", "até já"); as exceções da rodada 2 estão abaixo.
  - Nesse caso sai o texto fixo `textos.horario_passado`, com a hora vinda do código. Nunca sai vazio.
  - Registra `agente|horario_passado` no `Concluir turno`, que tem lista branca.
- **O que não muda:** nenhuma chamada a mais ao modelo, à Graces ou ao Chat Master. Nenhum nó novo, nenhuma ligação nova, nenhuma migração.

**Fora.**
- O vigia continua devolvendo ao agente a fala só de chegada. Segurá-la exigiria um classificador da fala do cliente e a leitura da agenda no SQL do vigia (ver o relatório).
- O "Oi!" depois do lembrete de 1 h já passado (D19) também fica como está. Ele depende de `bvLojaFalouPrimeiro`, e o novo `inicios_hoje` não entra nessa função.

**Limites.**
- Sem nenhuma das três fontes, a linha não sai. É o caso do agendamento feito no balcão no mesmo dia, sem lembrete e sem conversa anterior.
- O agendamento de hoje cancelado no balcão depois do lembrete continua em `inicios_hoje`, porque o lembrete enviado não muda. A linha diz uma verdade (o horário passou), e a fala de chegada sobre ele é rara.

## Item 2: R105 instável
Em 6 rodadas de 21/12, o agente fez sempre a mesma coisa. Buscou a segunda da semana que vem, que abre às 12h e não tem manhã, e disse "não há horário de manhã na segunda, 28/12; há a partir das 12h". Mandou junto a lista "Outro horário no dia / Outro dia".
- **O comportamento segue o desenho.** É a orientação da ferramenta para período vazio com horário no dia (owner, 14/12), e o prompt do item 24 manda seguir a orientação da ferramenta. A regra "dia sem horário é só aquele dia" foi cumprida, e não houve promessa de aviso de vaga.
- **O defeito é do roteiro.** A expectativa exigia buscar os dias seguintes, como se a segunda não tivesse horário nenhum. Além disso, a referência da avaliadora só traz a agenda de amanhã, e ela leu "há horário a partir das 12h na segunda, 28/12" como invenção.
- **Dependência do dia.** O caso só passava bem quando rodava num domingo, porque amanhã era a segunda buscada.
- **Correção:** o R105 aceita os dois caminhos certos (o próximo dia com manhã, ou a lista de decisão). A referência explica a segunda e a disponibilidade da semana que vem lida na Graces em tempo real. A regra de invenção continua: não pode dizer que a semana ou dias não buscados estão sem horário.
- **Pergunta ao owner:** com "semana que vem" e período vazio no primeiro dia, a busca deve seguir sozinha até o próximo dia com o período? Isso custa chamadas a mais do modelo, ou uma busca por barbeiro e dia na Graces.

## Testes
- `tests/horario-passado.test.js` cobre `bvHorarioPassou`, `bvContextoPassou` e `bvConfirmaChegada`.
- `tests/test_horario_passado.py` cobre os nós renderizados `Cliente` e `Compor`, a chave, o texto, o `Concluir turno` e a consulta do `Ler contexto` num Postgres descartável. Falha antes da mudança e passa depois.
- **Roteiro R141**, preparo `agendamento_passado`: o agendamento de hoje começou há 40 min, e o pedido e o lembrete de 1 h estão só no banco. O cliente diz "chego em 2 minutos". Esperado: sem confirmação de chegada (`proibido`), sem escrita e sem transferência.
- **R105** foi ajustado.

## Chave
`agente.horario_passado`: `true` no TESTE; em PROD, ligada pelo owner em 22/12, depois da medição (R141–R143, 18 de 18). Desligada, a linha não sai e o `passou` fica nulo, então a barreira não age. O texto fixo é `textos.horario_passado`, nos dois ambientes.

## Rodada 2 (revisão independente, 21/12)
- **C1 (barreira).**
  - A barreira só troca a confirmação de chegada do horário que passou (`bvBarraChegada`).
  - Ela não age em quatro casos:
    - o texto cita outro dia (`bvCitaOutroDia`: `BV_DDMM`, os dias de `BV_SEMANA`, "amanhã" e "próxima");
    - há lista na saída ou lista de barbeiros retida (`pendente`);
    - o texto fixo já saiu na sessão (o laço do "já fui atendido");
    - a fala do cliente tem pergunta (a resposta a ela sumiria junto).
  - Os quatro casos da sonda da revisão saem intactos.
- **C1 e I1 (fala).**
  - A linha e a barreira só existem com fala de chegada, atraso ou confirmação, conferida pela lista branca curta `bvFalaChegada`. A lista é a fonte única dessa condição.
  - "Cheguei" fica fora, e a fala que cita outro dia também.
  - Não valem com confirmação de presença aberta: o "confirmo" é dela (`bvPassouDoTurno`, no `Cliente`).
- **I2 (barbeiro que só a equipe agenda).**
  - Nem linha nem barreira quando o horário que passou é com esse barbeiro: `bvBarbeiroHumano` em qualquer fonte da mesma hora, com `idProfissional` vindo em `inicios_hoje`.
  - O mesmo vale quando o cliente é dele (`ultimo.humano`), como no `bvContextoEmCima`.
- **I3 (equipe já falou).** Nem linha nem barreira quando a equipe escreveu na conversa depois do início do horário (`historico` do `Ler contexto`).
- **Texto da linha.**
  - "o agendamento de hoje às HH:MM neste cadastro", sem dizer de quem é (M9).
  - Diz que vale mais que outra linha sobre atraso (M7).
  - Inclui "se ele disser que já está na loja ou que já foi atendido, não fale do horário" (I1).
- **Roteiros de contraprova.**
  - R142: quem só agradece o corte não ouve falar do horário que passou.
  - R143: quem confirma o de amanhã recebe a confirmação normal. Usa o preparo `agendamento_previo` mais `passado_hoje`.
  - Preparos com `hora_passada` e `lembrete_passado`.
- **Menores.**
  - M3: a mensagem diz 00:40.
  - M4: o teste do preparo não depende mais do minuto.
  - M6: a referência do R105 fala da grade da Graces, não do horário da loja.
  - M2: comentário do predicado no SQL.
- **Ficam.**
  - A leitura do relógio repetida em `bvEmCima` (área da frente B).
  - M5: o R141 mede sobretudo a barreira; a linha se mede pelo registro.
  - M8: o registro com a resposta superada, no mesmo `Compor` da frente 4.

## Rodada 3 (revisão da rodada 2, 21/12)
- **R2-C1: a fala da equipe depois do início não tira mais a barreira.** Esse é o próprio caminho do C10. Nenhum "Te esperamos" ou "pode vir" sai para o horário que passou.
  - O `bvPassouDoTurno` marca `equipe`.
  - A linha fica neutra: "Horário de hoje já começado (dado): a equipe já falou com o cliente…; não confirme a chegada e não diga que o horário passou; responda curto; se ele pedir outro horário, ajude".
  - A barreira troca a confirmação pelo texto neutro `textos.horario_passado_neutro`: "Se precisar de outro horário, é só me falar por aqui.".
- **Texto fixo já enviado na sessão:** o mesmo texto neutro sai no lugar dele. A barreira não se cala, e o fixo não se repete.
- **R2-I1:** com proposta pendente (`ctx.pendente`, fora da sessão nova), não sai linha nem barreira. O "confirmo" é do resumo.
- **R2-I2:** a pergunta na fala não solta mais a barreira. A fala já é de chegada ou atraso, e "tô atrasado, ainda dá?" com "Pode vir, te esperamos!" é justamente o que não pode sair. Com isso, a resposta a outra pergunta da mesma mensagem ("posso levar meu filho?") se perde junto, e a linha do contexto continua.
- **R2-M1:** o dia de hoje (DD/MM e dia da semana de `agora`) não conta como outro dia.
- **R2-M2, limites da lista branca de fala.**
  - Ficam fora: "cheguei", "bem-vindo", "vou agora", "5 min" e "já já tô aí". Nesses casos vale o comportamento de antes.
- **R2-M3:** o barbeiro que só a equipe agenda continua sem linha e sem barreira, pela decisão da rodada 2 (I2).
- **R141:** ganhou a segunda fala, "tô atrasado, ainda dá?".
