# Aviso de etiqueta autenticado pelo token do ticketData

Correção F7 do plano pós-deploy de 08/12. Trilha completa.

## Problema

O Chat Master avisa a mudança de etiqueta (`tag-sync`) e a abertura (`open`) sem `token_origin`; o token vem em
`ticketData.whatsapp.token`. A recepção só autenticava por `body.token_origin` e respondia 401, e o painel gravava a nota
"HTTP 401" no chamado. Em 08/12, das 09:00 às 16:21: 11 `tag-sync` e 31 `open`. Nenhuma mensagem de cliente se perde.

## Requisitos

- RF1: o nó "Hash do token" usa `token_origin` e, vazio, `ticketData.whatsapp.token`.
- RF2: `tag-sync` e `open` autenticados saem `descartada/nao_mensagem`, com 200.
- RF3: sem token ou com token errado segue 401; `start` só com o token no `ticketData` é aceito.
- RF4: o `closed` da API (sem token nenhum) segue pela exceção `bvEncerradoSemToken`.

## Fora do escopo

Nenhuma mudança no `Normalizar`, na checagem do hash, no `bvEncerradoSemToken` (só o comentário) nem na topologia.
