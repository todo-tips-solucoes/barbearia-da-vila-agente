# Plano: resposta não entregue

Só SQL e expressão em nós que já existem. Nenhum nó, ligação, ciclo, migração nem chamada nova no caminho feliz.

## `workflows/sub/entregar-rajada.json`

- `Falha envio 1` a `4`: uma consulta só (CTE com três efeitos), igual nos quatro nós; o N e a causa vão nos parâmetros
  (`queryReplacement`): contato, turno, posição, causa, status.
  - `UPDATE propostas ... estado = 'substituida'` onde `turno_id` é o do turno e `estado = 'pendente'` (nunca a de turno anterior);
  - `DELETE FROM mensagens` só de `out-<turno>-<N>` do contato;
  - `INSERT INTO falhas_agente` com `code` e `operacao = enviar_N[|com_escrita]`.
- `Concluir falhou`: o `UPDATE turnos` vira CTE e um `INSERT INTO conversas ... ON CONFLICT` com a cláusula do `Concluir turno`.
- O turno `falhou` reentregue com o mesmo `turno_id` já não roda de novo: `Registrar turno` devolve `novo = 0` e vai a `Responder repetido`.

## `workflows/bv-alerta.json` e `workflows/shared/alerta.js`

- `Checar banco`: uma subconsulta a mais (`envios = {total, escrita}`), sobre `envio_falhou`.
- `Decidir` passa `envio_limiar` e `envios`; `bvAlertaDecidir` ganha o quinto parâmetro. Alerta tipo `envio` só com escrita e com a
  conexão da loja no ar (com ela fora o alerta `whatsapp` já cobre). Repetição pela regra comum (`alerta.repetir_min`).

## Config

`alerta.envio_falhou_limiar` = 1 em `config/ambientes/producao.json` e `integracao.json`.

## Testes

`tests/test_workflows_agente.py` (molde único, apagar e encerrar presos ao turno e à posição, cláusula do relógio igual nos dois
nós de conclusão, turno repetido, alerta e config), `tests/alerta.test.js` (limiares). A prova com SQL é da sessão principal no
banco do TESTE, em transação desfeita.
