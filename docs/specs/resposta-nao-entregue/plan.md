# Plano: resposta não entregue

Só SQL e expressão em nós que já existem. Nenhum nó, ligação, ciclo, migração nem chamada nova no caminho feliz.

## `workflows/sub/entregar-rajada.json`

- `Falha envio 1` a `4`: uma consulta só (CTE com três efeitos), igual nos quatro nós; o N e a causa vão nos parâmetros
  (`queryReplacement`): contato, turno, posição, causa, status.
  - `UPDATE propostas ... estado = 'substituida'` onde `turno_id` é o do turno e `estado = 'pendente'` (nunca a de turno anterior);
  - `DELETE FROM mensagens` só de `out-<turno>-<N>` do contato, e só com status HTTP presente (`$5::text <> ''`); sem resposta a saída fica;
  - `INSERT INTO falhas_agente` com `code` e `operacao = enviar_N[|com_escrita]`.
- `Concluir falhou`: o `UPDATE turnos` vira CTE e um `INSERT INTO conversas ... ON CONFLICT` com a cláusula do `Concluir turno`.
- O turno `falhou` reentregue com o mesmo `turno_id` já não roda de novo: `Registrar turno` devolve `novo = 0` e vai a `Responder repetido`.

## `workflows/bv-alerta.json` e `workflows/shared/alerta.js`

- `Checar banco`: uma subconsulta a mais (`envios = {total, escrita}`), sobre `envio_falhou`, na janela de `repetir_min` (`$2`), como o tipo `lembrete`: a falha entre 10 e 60 min depois de um alerta sai quando ele pode repetir.
- `Decidir` passa `envio_limiar` e `envios`; `bvAlertaDecidir` ganha o quinto parâmetro. Alerta tipo `envio` com `total` >= `envio_limiar` (texto com a contagem com escrita) e com a
  conexão da loja no ar (com ela fora o alerta `whatsapp` já cobre). Repetição pela regra comum (`alerta.repetir_min`).

## Config

`alerta.envio_falhou_limiar` = 1 e `chatmaster.timeout_ms` = 20000 em `config/ambientes/producao.json` e `integracao.json`. Pior caso com 20 s: três `Enviar N` lentos que dão certo (60 s) mais os três `Digitando N` de 15 s (45 s) somam 105 s, e as chamadas ao modelo do turno ocupam o resto de `execucao.turno_timeout_s` (140 s); com 30 s eram 135 s só de envio e o n8n cortava o turno com a proposta pendente. O caso medido levou ~16 s. A primeira falha encerra a entrega.

## Testes

`tests/test_workflows_agente.py` (molde único, apagar e encerrar presos ao turno e à posição, cláusula do relógio igual nos dois
nós de conclusão, turno repetido, alerta, config, timeout, paridade do corte da causa e da lista de estados de escrita), `tests/alerta.test.js` (limiares e linha do tempo). A prova com SQL é da sessão principal no
banco do TESTE, em transação desfeita.
