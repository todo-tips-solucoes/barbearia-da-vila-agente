# Tarefas

- [x] `bvEquipe` com `qualquerFila` e a marca `aparelho`.
- [x] `Registrar equipe`: upsert, mensagem primeiro, fila só se inserida, trava de 5 s.
- [x] `Upsert contato` não desfaz a fila humana segurada.
- [x] `Gravar encerramento` só devolve retorno de handoff aberto; `Filas paradas` com a vazão separada.
- [x] Config (TESTE true, PROD false), infra, roteiro R71, passos da suíte.
- [x] Testes: JS, estrutura dos nós e as consultas num Postgres descartável (5 segurados saem juntos; 1 retorno por rodada).
- [x] Rodada 2, decisão 1 (recomendação aplicada, aguarda confirmação do owner): devolução explícita da fila humana real libera na hora; só a marca `fala` segura.
- [x] Rodada 2, decisão 2 (recomendação aplicada, aguarda confirmação do owner): toque em lista do sistema passa e solta a marca; texto livre segue calado.
- [ ] Rodada 2 no TESTE (sessão principal): R28 com a chave ligada; toque em "Remarcar"/"Cancelar mesmo" com o contato segurado.
- [ ] Passo 0 (sessão principal): ler no Chat Master o corpo real do eco de uma mensagem do aparelho com o chamado `pending` e conferir `fromApp` e `userId` (fixture 26 é a única base hoje); sem `fromApp`, a chave não segura nada.
- [ ] Fila do TESTE (sessão principal): R71 (8 repetições; limpar `fila_id` do contato no fim), smoke de mensagens com o contato segurado e o "Remarcar" do lembrete (decisões da rodada 2, recomendação aplicada, aguardam confirmação do owner).
- [ ] Conferir a ausência do aparelho na manhã seguinte (`ausencia-aparelho-2026-12-10.sql`) antes de ligar em PROD.
