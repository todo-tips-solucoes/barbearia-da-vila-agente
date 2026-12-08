# Revisão: regra do sim num lugar só

Revisão do próprio diff contra os pilares. A revisão independente e a suíte da promoção 2 (R7, R33, R34 e R35) vêm depois.

| # | Achado | Tratamento |
|---|---|---|
| 1 | Sem `i.confirma &&` na fase 2 do cancelar, o toque direto (sem `texto_cliente`) passaria a ser recusado: `confirma` não existe sem fala. | `i.confirma &&` na condição; teste do toque direto (`confirma` indefinido). |
| 2 | `so_sim` só existia para o cancelar com `proposta_id`; `confirma` agora também. Quem lia `so_sim`? | Só o `bvgFase2` (grep em `workflows/` e `tests/`). Sai, com o teste migrado para `confirma.cancelar_dito`. |
| 3 | Com `sim_basta`, a chave da fase 2 é `cancelar` e não `cancelar_dito`. | A fala que não confirma `cancelar` já foi recusada no `bvGNormalizar` (`cliente_nao_confirmou`) antes de chegar à fase 2; equivalente ao `!d.sim_basta && so_sim` de antes. O diferencial cobre `sim_basta` presente, ausente e `dados` nulo. |
| 4 | A chave `outra` serve também à fase 2 de `agendar` e `reagendar`, que a alcançam por `bvgConfirmou` mais `sim_no_cancelar`. | Escrito no contrato e no comentário da função; coberto pela paridade (agendar, sequência, troca e remarcar). |
| 5 | `sim_geral` parece outra cópia do sim. | É outra regra (sim genérico ao resumo de remarcar ou trocar, sem a exclusão do cancelar antes dele); fica como está e o motivo está no comentário do `bvGNormalizar`. |
| 6 | O teste de paridade poderia passar vazio. | Afirma mais de 500 casos em que a trava segura; mutação feita à mão (tirar `!bvgCancelarSemSimAntes` de `outra`) derruba o teste. |

Segurança: nenhuma escrita nova nem mais frouxa; nenhum dado de cliente (as falas do teste são frases genéricas); `confirma` segue
fora de `BVG_CAMPOS` (vindo de fora, `campo_desconhecido`). Performance: igual. Escalabilidade: nenhum nó, ligação, ciclo, migração ou chave.

## Nós a validar pela sessão principal

Nenhum. Só `workflows/shared/graces.js` mudou, incluído em `bv-graces` e `bv-mensagens` (nós Code, cobertos por `tests/graces.test.js` e `tests/test_workflows_*.py`); nenhum parâmetro de nó Postgres, IF ou Crypto.
Deploy: `bv-graces` antes do `entregar-rajada`, e `bv-mensagens`.
