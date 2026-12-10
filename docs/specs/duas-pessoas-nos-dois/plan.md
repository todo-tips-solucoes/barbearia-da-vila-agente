# Plano

Só `workflows/shared/graces.js`: constantes `BVG_PAR_COLEGA`, `BVG_LEVA`, `BVG_NUM_EXT`, `BVG_NUM`, `BVG_NOS_N` (uma cópia de cada
lista); o par ligado ganha o ramo do colega (com "um/uma" só antes dele); nova entrada em `BVG_DUAS_ESTENDIDA` para "nós N"; a regex
de contagem vira `new RegExp` com a lista única. `BVG_OUTRA_PESSOA` e a equivalência do cabelo e barba ficam intactos.
Barreira da D2 e recusa `marque_por_este_numero` não mudam. Deploy: `bv-graces` e `bv-mensagens` (incluem `shared/graces.js`);
rollback: republicar a develop anterior; sem migração. Roteiro R83 em `tests/roteiros/r83.json`.
