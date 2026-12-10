# Plano: fala da equipe em qualquer fila cala o agente

- `workflows/shared/rajada.js`: `bvEquipe` ganha o 5º parâmetro `qualquerFila` e devolve `aparelho: true` (só com a chave) para a fala do celular fora da fila humana.
- `workflows/bv-recepcao.json`: `Normalizar` passa a chave; `Upsert contato` mantém a fila humana (`$6`); `Registrar equipe` reescrito (CTEs `nv`, `base`, `reg`, `ins`) com `$6` chave e `$7` aparelho.
- `workflows/bv-vigia.json`: `Filas paradas` (`retorna`, `$5`) e `Gravar encerramento` (`EXISTS (SELECT 1 FROM hf)`, `$7`).
- `config/ambientes/*.json`: a chave. `docs/infra.md`: um item. Roteiro R71 e os passos `equipe_aparelho` e `cliente_calado` da suíte (código só; não rodado).
- Testes: `tests/rajada.test.js`, `tests/test_workflows_mensagens.py`, `tests/test_suite_validacao.py` e `tests/test_silencio_por_mensagem.py` (as consultas reais contra um Postgres descartável em docker; pulado sem a imagem).
- Rodada 2: `Gravar retomada` (bv-mensagens) grava os itens do convite em `mensagens.lista`; `bvEquipe` devolve `fora` (fala fora da fila humana); `Registrar equipe` ($8 `fora`) grava `fala` quando o contato não estava na fila humana (ou já era `fala`) e `equipe` nos demais casos; `Upsert contato` só segura marca `fala` e não segura o toque ($8 `toqueSistema`, do `Normalizar` via `bvMToqueSistema`); `Filas paradas` trata `fala` como `equipe` no `so_respondido`. Sem migração.
- Rollback: chave falsa + deploy de `bv-recepcao`, `bv-vigia` e `bv-mensagens` (`Gravar retomada`); ou republicar a versão anterior.
