# Regra do sim num lugar só

Frente P8a do plano de correções da leitura pós-deploy de 08/12 (item F6 c, decisão D5 do owner). Trilha completa. Refatoração:
**nenhuma mudança de comportamento**.

## Problema

"Esta fala confirma esta proposta?" estava escrita em duas cópias em `workflows/shared/graces.js`: no `bvGNormalizar` (a derivação
de `so_sim` para a fase 2 do cancelar e de `confirma` para a transferência) e na trava `confira_a_proposta` do
`transferir_atendimento`, que escolhia a chave de `confirma` por uma expressão própria. Se uma das duas mudasse sozinha, a trava
seguraria (ou soltaria) a transferência em desacordo com o que a fase 2 aceita, e o sim a um resumo poderia morrer pendente.

## O quê

1. `bvgFalaConfirma(texto, tipo)`: a regra, por tipo de proposta (`cancelar_dito`, `cancelar`, `outra`).
2. `bvgChaveConfirma(proposta)`: o tipo que vale para a proposta pendente (só a de cancelar da pergunta direta, `sim_basta`,
   aceita o sim genérico).
3. Uma atribuição só de `confirma` no `bvGNormalizar`, para a transferência e para a fase 2 do cancelar (substitui `so_sim`).
4. A trava e a fase 2 do cancelar leem as duas funções. O P8c (renovação da proposta vencida) reusa `bvgFalaConfirma`.

## Critérios de aceite

- A trava segura exatamente quando a fase 2 aceitaria a fala pela ferramenta que a trava manda chamar, em todos os pares
  fala × tipo de proposta do conjunto de teste (zero divergência).
- O resultado das expressões de antes é idêntico ao da regra única, nas mesmas falas e propostas.
- `confirma` (e o antigo `so_sim`) vindo de fora dá `campo_desconhecido`.
- O toque direto (sem `texto_cliente`) continua sem barreira de fala: `i.confirma &&` na fase 2 do cancelar.

## Fora do escopo

Prompt, nós, config, migração e roteiros. A chave `outra` continua valendo também para a fase 2 de `agendar` e `reagendar`, que
a alcançam por duas barreiras do `bvGNormalizar` (`bvgConfirmou` e `sim_no_cancelar`); `sim_geral` (sim genérico ao resumo de
remarcar ou trocar, lido pelo cancelar) é outra regra e fica como está.
