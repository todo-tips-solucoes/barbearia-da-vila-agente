# Spec: cliente sem cadastro que pede o barbeiro da equipe é transferido na hora

Decisão do owner (10/12/2026, "sigo as recomendações"): quem não tem cadastro e pede o Jayme (ou outro de `graces.barbeiros_humanos`, inclusive pelos apelidos) é transferido na hora (motivo `barbeiro_humano`), sem pedir cadastro; a equipe cadastra. Base: 3 casos de PROD, com 1 desistência no cadastro.

## Requisitos

- FR-1: `transferir_atendimento` com motivo `barbeiro_equipe` (ou sem motivo) transfere no primeiro turno, mesmo com `cliente_sem_cadastro` e cadastro liberado.
- FR-2: o prompt manda transferir sem pedir cadastro nem dado nenhum nesse caso; `ja_cliente` segue como estava.
- FR-3: o agente continua sem mostrar nem agendar o Jayme (filtro e barreiras de escrita intactos; `agendar` sem cadastro segue `cadastre_primeiro`).

## Fora do escopo

Quem diz "sou cliente do Jayme" segue o caminho `ja_cliente` (R39), decisão de 16/11.
