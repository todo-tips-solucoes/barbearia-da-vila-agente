# Plano

- `workflows/shared/graces.js`: apagar a barreira `cadastre_primeiro` do case `transferir_atendimento` e a marca `pedido.sem_cadastro_desde` (só ela a lia). O ramo cai no `bvgEncaminhar` que já existe (mesmo texto, setor e registro `encaminhar_equipe|barbeiro_humano`).
- `workflows/shared/agente.js`: regra `bvRegraBarbeiros` sem o "faça o cadastro antes"; contexto de cliente sem cadastro lista o pedido de barbeiro da equipe entre as exceções.
- Roteiro R21 revisto no lugar (uma fala, `handoff` e `sem_lista` conferidos no estado); sem id novo, sem config, sem nó novo, sem SQL.
- Deploy (owner): `bv-graces` e `entregar-rajada`. Chave `sem_cadastro_desde` que sobrar em sessão aberta é ignorada.
