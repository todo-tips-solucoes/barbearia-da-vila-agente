# Já é cliente com número antigo transfere no primeiro turno (M28)

Decisão do owner (10/12/2026): quando a própria fala do cliente traz o número antigo (com DDD) ou diz que não usa mais o número do cadastro, ou que só usa este, o agente transfere para a equipe já na primeira chamada de `transferir_atendimento` com motivo `ja_cliente`, em vez de pedir que ele chame pelo número do cadastro.

## Requisitos

- FR-1: a prova nasce em código, da fala (`texto_cliente`), no `bvGNormalizar` (`numero_antigo`); nunca de campo do modelo (de fora, é `campo_desconhecido`).
- FR-2: vale só para `ja_cliente`; `outra_pessoa` segue pedindo o número do cadastro.
- FR-3: as barreiras `confira_a_proposta` e `cadastre_primeiro` continuam antes.
- FR-4: o número dito não é guardado nem buscado na Graces; o próprio número do WhatsApp não conta como antigo.
- FR-5: o registro da transferência leva o sufixo `|numero_antigo`.
- Fora: número ditado por extenso; prova em turno anterior ao da chamada.
