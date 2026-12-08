# Tarefas: leitura do pedido (indicado e duas pessoas)

- [x] T1 Regra "Indicado ou marcado por alguém" no `bvPrompt`, antes da "Outra pessoa" (C9, 175681).
- [x] T2 Regra "Duas pessoas no mesmo pedido" no `bvPrompt` (C8, D2, 175724): um de cada vez, no cadastro do titular; pergunta
  do horário sem lista; agendado do titular sem pergunta; dependente com `qualquer=true` e a hora do titular; o agendamento do
  titular intocado.
- [x] T3 Testes no `tests/agente.test.js`:
  - texto das duas regras e ordem delas antes da "Outra pessoa";
  - a frase do indicado não acende o `pediu_equipe`;
  - a barreira do toque troca a resposta que pergunta (o motivo do agendado sem pergunta).
- [x] T4 Roteiros R61 (pai e filho até os dois agendados) e R62 (indicado), as marcas deles em `tests/test_suite_validacao.py`
  e as linhas em `docs/roteiros-atendimento.md`.
- [x] T5 `CMD_LINT` verde.
- [ ] T6 (fase de validação do plano) R61 e R62 com 8 repetições cada no TESTE, com mínimo de 7. Abaixo disso no R61, vale o
  recuo da D2: transferir com o pedido montado. Reprovação do R61 por `horario_indisponivel` do barbeiro de teste, num
  horário que se sobrepõe ao do pai, é do ambiente e não conta para o recuo (`plan.md`, "Limite do TESTE").
- [x] T7 (revisão) Achados altos tratados: R61 sem sobreposição das duas escritas no barbeiro de teste, a regra das duas
  pessoas respeita o dia, a hora e o barbeiro pedidos para o dependente, e a exceção do indicado não anula a 1ª cláusula da
  "Outra pessoa".
