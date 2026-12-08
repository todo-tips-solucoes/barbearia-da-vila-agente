# Tarefas: apelidos do barbeiro que só a equipe agenda

- [x] T1 `apelidos` do Jayme em `config/ambientes/integracao.json` e `producao.json`.
- [x] T2 `bvBarbeiroHumano` casa pelos apelidos (sem acento, sem caixa, palavra inteira; apelido vazio ignorado).
- [x] T3 `bvRegraBarbeiros` cita os apelidos e separa o chamamento do pedido de horário.
- [x] T4 Testes:
  - `tests/agente.test.js`: config, casamento, filtro, texto do 175694, prompt e chamamento do 175066;
  - `tests/graces.test.js`: lista e remarcação com barbeiro escrito pelo apelido;
  - `tests/test_workflows_agente.py`: config;
  - `tests/test_suite_validacao.py`: referência e R60.
- [x] T5 Referência da avaliadora com os apelidos (`scripts/suite-validacao.py`).
- [x] T6 Roteiro R60 e `docs/roteiros-atendimento.md`.
- [x] T7 `CMD_LINT` verde.
