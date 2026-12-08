# Tarefas

- [x] 1. `Preparar`: `direto` e `toqueCadastro` vazios no retorno.
- [x] 2. `Reivindicar retomadas`: última saída da equipe não conta.
- [x] 3. `handoff.encerrar_apos_min` 60 nos dois ambientes.
- [x] 4. `docs/infra.md` e `docs/melhorias-atendimento.md`.
- [x] 5. Testes unitários (agente e mensagens).
- [ ] 6. Prova no TESTE (sessão principal): `Filas paradas` com contato parado há 45 min (não sai) e há 65 min (sai); retomada com a última saída `equipe-` (não reivindica); 8 chamadas diretas ao modelo com o contexto de retorno e o toque antigo (esperado: resumo com pedido de confirmação, nunca "agendado"). Não há prova de ponta a ponta: `handoff.encerrar_ativo` é false no TESTE.
