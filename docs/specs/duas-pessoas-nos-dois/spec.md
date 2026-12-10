# Spec: "nós dois" e "meu filho e o amigo dele" contam como duas pessoas (D9)

Decisão do owner (10/12/2026): as falas "nós dois" e "meu filho e o amigo dele", e variações próximas, contam em código como duas
pessoas; o agente marca as duas no cadastro de quem escreve, sem pedir o número de ninguém (D1 e D2 de 08/12,
`docs/specs/duas-pessoas-agente-marca/`).

## Problema

`bvgCitaDuasPessoas` (`workflows/shared/graces.js`) devolvia falso para "nós dois, amanhã à tarde" e "meu filho e o amigo dele, sábado".
Sem a prova, `outra_pessoa` cai no ramo que pede o número do cadastro, o que viola a D2.

## Requisitos

- FR-1: "o amigo/primo/irmão dele/dela" no par ligado conta como segunda pessoa; "pai/mãe/tio/avô dele" segue como acompanhante.
- FR-2: "nos/nós N" conta depois de "pra/para", ou sozinho quando a palavra seguinte não termina em "s".
- FR-3: nada afrouxa o que já era recusado (listas `nao` do teste). Sem config, sem nó, sem mudança de prompt.

## Limites aceitos (fixados em `lacunas` no teste)

"eu e um amigo", "nós dois às 15h", "nós dois queremos cortar", "os amigos dele", "coleguinha": a prova não dispara; quem decide
é o prompt. "nos dois" sem acento sozinho pode ser a contração ("pode ser nos dois?"): o efeito é só orientar a marcar por aqui.

## Aceite

Testes unitários em `tests/graces.test.js`; roteiro R83 (mínimo 7 de 8), rodado pelo owner.
