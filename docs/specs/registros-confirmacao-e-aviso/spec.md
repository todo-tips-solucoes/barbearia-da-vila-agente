# Registros que faltam: confirmação irmã e limite do aviso à equipe

Item M09 (10/12). Origem: doc resto de 08/12 item 21 e doc "Aviso à equipe".

- FR-1: o nó `Registrar irmas` (`bv-confirmacao`) grava em `falhas_agente` também o 200 com `sucesso: false`, o mesmo critério do `bvMSucesso`.
- FR-2: o nó `Enviar aviso equipe` (`bv-graces`) usa `chatmaster.timeout_ms`, não o limite da Graces.
- Fora de escopo: registrar a falha do aviso (exige nó novo no `bv-graces`; decisão do owner, M10).
