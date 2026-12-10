# Plano

Só `workflows/bv-vigia.json`.

1. `Filas paradas`: lateral próprio do handoff aberto (índice único parcial); três booleanos: `volta` (a regra de antes), `da_equipe` (motivo `barbeiro_humano*` e equipe sem resposta desde `h.iniciado_em`, reusando o `e`/`pendente` já calculados), e `retorna`/`fica`/`reavisa`. O filtro `(r.reavisa OR NOT r.fica)` fica no WHERE interno, para a linha parada não ocupar a vaga de retorno; `PARTITION BY r.retorna, r.reavisa`; `reavisa` é a última coluna.
2. Nó `Reavisa?` (IF) logo depois: verdadeiro vai a `Marcar reaviso`, falso segue ao `Encerrar atendimento` como antes.
3. `Marcar reaviso` (Postgres): UPDATE atômico do motivo, devolve contato, telefone e nome; a segunda chamada devolve vazio.
4. `Montar aviso` ganha a entrada do reaviso: `bvMAvisoEquipe` (reuso), `texto: null` (nada gravado em `mensagens` do cliente), mesma cadeia de envio e de registro de falha.

Rollback: republicar o `bv-vigia` anterior. Deploy: só o `bv-vigia`, sem ordem.
