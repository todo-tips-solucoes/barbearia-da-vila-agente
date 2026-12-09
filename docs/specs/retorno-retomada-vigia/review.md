# Revisão: toque no retorno e retomada

Revisão do próprio diff contra os pilares do plano. O revisor independente (fase 2) e a prova no TESTE (fase 3) vêm depois.

| # | Achado | Tratamento |
|---|---|---|
| 1 | `limite` já era `!retorno && ...`; só `direto` e `toqueCadastro` ignoravam o retorno. | Mesma constante, mesma forma. Teste: marca de outro turno não conta (retorno já encerrado), toque vale como sempre. |
| 2 | `mensagem_id_canal` pode ser nulo (mensagem sem id do canal). | `coalesce(..., '')`: nulo não é da equipe e a retomada segue como antes. |
| 3 | O consentimento do toque no retorno vem de uma lista antiga. | Sem prova, `bvgTocou` não chega à ferramenta; o agendamento passa pelo resumo e pelo sim. A escrita direta é impossível em código. |
| 4 | Prazo de 60 min contra a janela de `Montar retorno` (110 min). | A janela continua maior; a vazão do vigia não muda. |
| 5 | Verificação adversarial (médio, segurança): `bvgTocou` ainda aceitava `pedido.toque_cadastro` guardado antes da equipe no turno de retorno. Confirmado com a função real. | Causa corrigida em `bvgTocou` (`graces.js`): a prova guardada só vale se `pedido.retorno !== turno_id`. Teste em `tests/graces.test.js`: no retorno sai o resumo; retorno de outro turno não bloqueia. |

Segurança: nenhuma escrita sem o sim a um resumo; cláusula do Jayme e filtro do barbeiro de teste intactos; nenhum dado de cliente. Performance: nenhuma chamada nova. Escalabilidade: nenhum nó, ligação, ciclo ou migração.

## Nós a validar pela sessão principal

- `bv-mensagens`, nó `Reivindicar retomadas` (Postgres), parâmetro `query`: lateral `u` com `m.mensagem_id_canal` e `coalesce(u.mensagem_id_canal, '') NOT LIKE 'equipe-%'`; `queryReplacement` inalterado (placeholders $1 a $10).
- `entregar-rajada`, nó `Preparar` (Code): coberto por `tests/harness_code_node.js` e `tests/test_workflows_agente.py`.
- `bv-vigia`, nó `Filas paradas` (Postgres): o prazo vem de `queryReplacement` (`handoff.encerrar_apos_min`), só mudou o valor da config.
