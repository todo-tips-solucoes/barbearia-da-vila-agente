# Plano: listas de serviço e transferência sem lista

## Como

1. `shared/graces.js`
   - `listar_servicos` (fim do passo): `opcoes` só com `ss.length > 1`; `pedido.servico_consultado` = id do serviço único
     (`null` com dois ou mais; a busca sem resultado não mexe). O ramo do pacote (cabelo e barba) fica como está.
   - `bvgServicoDe`: o nome também casa com os `servicos_vistos`, depois da oferta, do escolhido e do último atendimento
     (a ordem de prioridade não muda).
   - `bvgEncaminhar`: `opcoes: {}` nos efeitos. Chega a todas as transferências (ferramenta, barreiras do Jayme, limite de
     agendamentos, homônimo, fase 2 do pacote por `bvgParaEquipe`, laço e limite pelo `Transferir por limite`).
   - `bvgSemRetransferir`: tira `opcoes` junto com `handoff`, `falha` e `pedido.handoff`.
2. `shared/agente.js` — `bvContextoPedido`: linha "Serviço consultado pelo cliente (dado): s3 = <nome>", só quando o id está
   nos `servicos_vistos` e não é o serviço já escolhido. Sem ela, o turno seguinte não teria o id (o modelo não guarda o
   resultado das ferramentas entre turnos) e listaria de novo: uma rodada a mais.
3. Nada muda no `Compor`: com `opcoes = {}` o `bvCompor` não acha item (`bvResolverOpcao` sem itens) e a oferta nova vazia
   não tem `itens`. Conferido em teste com a função real.
4. Suíte: marca `sem_lista_de_um` (turno com lista de um item só reprova em K3) e R59.

## Deploy

Só código em `workflows/shared/` (bv-graces e entregar-rajada incluem os dois arquivos). Ordem de sempre: `bv-graces` antes
do `entregar-rajada`; a linha nova do contexto lê um campo que só o `bv-graces` novo grava (sem ele, nada sai).

## Riscos

- Sem a lista de um item, o cliente não toca: escreve. O toque num item único era o caminho do erro em 175724.
- A oferta zerada na transferência não volta quando a equipe devolve a conversa: a lista antiga já não valia.
