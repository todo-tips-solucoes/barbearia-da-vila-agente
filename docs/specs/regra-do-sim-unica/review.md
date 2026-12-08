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

## Verificação adversarial (rodada 2)

| # | Achado | Tratamento |
|---|---|---|
| A1 | Fase 2 do cancelar com `sim_basta` lê `confirma.cancelar` em vez de pular a checagem (baixo). | Confirmado e equivalente: 0 ocorrências em 483.600 casos de `confirma.cancelar` falso após o Normalizar. Sem mudança. |
| A2 | O diferencial compara expressões de antes copiadas à mão (baixo). | Discordo de mudar o teste: a prova independente carregou o `graces.js` de `origin/develop` e o da branch em processos separados (3.880.064 casos, zero diferença, fora a troca `so_sim` por `confirma`). Manter o código antigo no repositório seria uma segunda cópia da regra. |
| A3 | Barreira (linha 161) e `sim_geral` (linha 173) chamam `bvgConfirmou` direto (baixo). | Previsto no plano e documentado (comentário, contrato, spec); paridade vale em 780.784 pares. `bvgFalaConfirma` e `bvgChaveConfirma` ficam exportadas para o P8c. Sem mudança. |
| A4 | `sim_geral` fora da paridade nova (baixo). | Mesmo ponto de A3; coberto pelos testes anteriores e pelo diferencial. Sem mudança. |
| A5 | Comentário da linha 167 citava `so_sim` (baixo). | Corrigido: a referência histórica saiu do comentário e do teste (a nota fica no contrato e no melhorias). |
| A6 | `plan.md` citava `bvConfirmou` e "cerca de 3 mil" falas (baixo). | Corrigido: `bvgConfirmou`, 31 núcleos e 3.875 falas (também no melhorias-atendimento). |
