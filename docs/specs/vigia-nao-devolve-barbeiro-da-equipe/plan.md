# Plano

`workflows/bv-vigia.json` e, para a prova do motivo, `workflows/shared/graces.js` (`transferir_atendimento`).

0. `graces.js`: `bvGNormalizar` deriva `cita_barbeiro_humano` da fala (`bvBarbeiroHumano`, reuso); `transferir_atendimento` só passa `barbeiro_humano` a `bvgEncaminhar` com `bvgDaEquipe(ctx)` ou essa prova.

1. `Filas paradas`: lateral próprio do handoff aberto (índice único parcial); três booleanos: `volta` (a regra de antes), `da_equipe` (motivo `barbeiro_humano*` e equipe sem resposta desde `h.iniciado_em`, reusando o `e`/`pendente` já calculados), e `retorna`/`fica`/`reavisa`. O filtro `(r.reavisa OR NOT r.fica)` fica no WHERE interno, para a linha parada não ocupar a vaga de retorno; `PARTITION BY r.retorna, r.reavisa`; `reavisa` é a última coluna.
2. Nó `Reavisa?` (IF) logo depois (e `Marcar reaviso` abaixo de `Encerrar atendimento` no canvas, para o fluxo já provado rodar primeiro): verdadeiro vai a `Marcar reaviso`, falso segue ao `Encerrar atendimento` como antes.
3. `Marcar reaviso` (Postgres): UPDATE atômico do motivo, devolve contato, telefone e nome; a segunda chamada devolve vazio.
4. `Montar aviso` ganha a entrada do reaviso: `bvMAvisoEquipe` (reuso), `texto: null` (nada gravado em `mensagens` do cliente), mesma cadeia de envio e de registro de falha.

Rollback: republicar o `bv-vigia` anterior. Deploy: só o `bv-vigia`, sem ordem.
