# Apelidos do barbeiro que só a equipe agenda

Frente F5 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, plano aprovado
pelo owner em 07/12). Causa C7. Trilha completa. Parte da fase 0 (`docs/specs/sinais-do-turno/`).

## O quê

1. `graces.barbeiros_humanos[]` ganha `apelidos` no config dos dois ambientes. Para o Jayme: "Jaime", "Jaimão", "Jaimao".
2. `bvBarbeiroHumano` casa também pelos apelidos, do mesmo jeito que casa pelo nome: sem acento, sem caixa e por palavra inteira
   ("Jaimeson" não casa). Com isso, as barreiras de código que já existem pegam o barbeiro escrito pelo apelido:
   - o filtro das listas (`bvFiltrarBarbeiros`);
   - a busca e a remarcação em `horarios_livres`;
   - a fase 1 e a fase 2 da escrita (`bvgTocaHumano`, proposta);
   - o `so_equipe` e o `oculto` de `meus_agendamentos`;
   - o último atendimento e o habitual (`identificar_cliente`);
   - a resposta do turno de retorno que cita o barbeiro (`Compor`).
3. A regra do prompt (`bvRegraBarbeiros`) cita os apelidos do config. Ela diz que o pedido pelo nome ou pelo apelido não é de
   barbeiro desconhecido (o agente não diz que não o encontrou nem oferece outro no lugar). Diz também que o nome usado só para
   chamar alguém não é pedido de horário com ele. O nome continua fora de toda lista.
4. A fala do cliente não ganha atalho. Nenhum código transfere porque a fala contém o apelido.

## Por quê (casos de 07/12)

- 175694: o cliente pediu "Jaime" e o agente respondeu "Não encontrei o Jaime na lista de barbeiros". Ele só foi transferido pelo
  laço, na terceira lista. O modelo acertou o "Jaime" em 2 de 3 atendimentos no dia.
- 175066: "Jaimão, bom dia, confirma meu horário" era um cliente de outro barbeiro confirmando presença. Não pode transferir: por
  isso o apelido não vira regra sobre a fala.

## Critérios de aceite

- Barbeiro da Graces com apelido "Jaime" ou "Jaimão" sai da lista, e a remarcação de um agendamento com ele vai para a equipe
  (`tests/graces.test.js`).
- Prompt com os apelidos do config, sem nome no código (`tests/agente.test.js`).
- O chamamento do 175066 não acende `pediu_equipe` nem `bvPediuPessoa`.
- Roteiro R60 ("Oi! Tem horário com o Jaime amanhã?", cliente conhecido): transfere no turno, sem lista e sem dizer que não o
  encontrou. Pede 8 de 8 na validação (fase 3: cláusula do Jayme).
