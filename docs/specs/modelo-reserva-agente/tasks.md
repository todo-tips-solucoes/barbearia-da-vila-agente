# Tarefas

- [x] `Modelo reserva`, ligação no índice 1, `needsFallback`, `maxTries` 2, retentativas 0.
- [x] Registro `agente|modelo_reserva` no `Concluir turno`.
- [x] Alerta `modelo_reserva` (config, `alerta.js`, `bv-alerta`).
- [x] Testes, smokes (filtro e C13b) e documentação.
- [ ] Provas no TESTE (sessão principal): ordem dos modelos com execução salva (índice 0 principal, 1 reserva); `isExecuted` do sub-nó dentro de um nó Postgres (só vira `respondeu` se a reserva foi usada); C13b; R990; conferir que a reserva não roda quando o principal responde.
