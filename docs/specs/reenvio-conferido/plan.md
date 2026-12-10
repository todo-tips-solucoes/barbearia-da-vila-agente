# Plano: reenvio conferido

Aditivo e desligado por chave. Um gatilho e um ramo novos no `bv-mensagens` (sem `Agente`, sem ciclo, sem ligação com o `entregar-rajada`);
nenhum nó novo no `entregar-rajada` (só a consulta dos quatro `Falha envio N` cresce, ainda um molde único).

## Migração `db/migrations/0021_saidas_pendentes.sql` (o owner aplica antes do deploy, em PROD e TESTE)

`saidas_pendentes`: uma linha por saída (`turno_id`, `posicao`, `tipo`, `texto`, `lista`, `envio` = `{path, body}` pronto, `desde`,
`validade_em`, `situacao`, `tentativas`, `reservada_em`, `criada_em`, `encerrada_em`). `UNIQUE (turno_id, posicao)`; `CHECK` amarra
`situacao = 'pendente'` a `encerrada_em IS NULL`. Idempotente e só aditiva. O `entregar-rajada` e o `bv-mensagens` referenciam a tabela
mesmo com a chave desligada: **sem a migração aplicada, a falha de envio e o novo gatilho dão erro de SQL**. O efeito real: o `Falha envio N` é uma instrução só (P3 + INSERT), então sem a 0021 ela falha inteira, a proposta fica `pendente` (o "sim" a um resumo nunca visto executa de novo), o `Concluir falhou` não roda e o alerta `envio` não sai. O deploy não confere `schema_migrations`: o owner confere a 0021 antes de publicar `entregar-rajada` e `bv-mensagens` (separar o INSERT em nó próprio criaria quatro nós no `entregar-rajada`; fica para decisão do owner).

## Carência, handoff e retenção (revisão adversarial)

- `reenvio.espera_s` (60): a saída só é reivindicada depois dessa idade, e o POST do reenvio sem resposta mantém `reservada_em` (a `reserva_min` vale como carência antes de nova conferência): o Chat Master pode entregar tarde e o GET não mostraria a mensagem ainda.
- Fechar o turno também marca como processadas as entradas pendentes até `desde` (`p` no `Gravar reenvio`), como o `Concluir turno`: a mensagem já respondida não volta ao modelo e o toque na lista reenviada vira toque direto.
- Vencimento e limpeza correm fora da chave (`Ha reenvio?` sem `reenvio.ativo`); a chave só governa a reivindicação.
- `alerta` `reenvio` tem o `!fora &&` dos demais; o texto não promete a nota interna.

## `workflows/sub/entregar-rajada.json`

`Falha envio 1..4`: uma CTE `s` a mais (INSERT em `saidas_pendentes` com `jsonb_array_elements(...) WITH ORDINALITY` do `reqs` do `Saidas`,
`ord >= N`, `WHERE $6::boolean`), parâmetros `$6` (chave), `$7` (reqs em JSON) e `$8` (validade). O N continua só em `$3` e em
`$('Enviar N')`, então o molde segue idêntico nas quatro.

## `workflows/bv-mensagens.json` (15 nós novos)

`A cada reenvio` → `Ha reenvio?` (gate: chave e existência de pendente ou de linha encerrada para limpar) → `Estado da conexao` →
`Conexao no ar` (reusa `bvAlertaConexao`) → `Reivindicar reenvios` (vence, descarta, limpa e reserva numa consulta) → `Montar reenvio` →
`Vencida?`: nota interna (`Enviar nota`) | `Conferir?` → `Ler mensagens` → `Decidir reenvio` (`bvMReenvio`) → `Reenviar?` → `Reenviar` →
`Resultado reenvio` → `Gravar reenvio`.

## `workflows/shared/mensagens.js`, `alerta.js`, `bv-alerta.json`

`bvMReenvio` e `bvMReenvioNota` (puras). `bvAlertaDecidir` ganha o sétimo parâmetro `vencidos` e `bvAlertaFiltrar` dá ao tipo `reenvio` a mesma
folga de 1 min dos tipos `envio` e `modelo_reserva`; `Checar banco` lê `reenvio_vencido`.

## Config

`reenvio.{ativo, validade_min, varredura_min, max_tentativas, reserva_min, max_por_varredura, retencao_dias}` e
`alerta.reenvio_vencido_limiar`. `ativo`: `false` em PROD, `true` no TESTE (escolha desta entrega, para a prova).

## Testes

`tests/mensagens.test.js` (`bvMReenvio`, `bvMReenvioNota`), `tests/alerta.test.js`, `tests/test_workflows_mensagens.py` (`ReenvioConferido`:
topologia, consultas, Code nodes pelo harness), `tests/test_workflows_agente.py` (molde do `Falha envio N`), `tests/test_esquema.py` (0021).
A prova com SQL, GET e envio reais é da sessão principal, no TESTE.
