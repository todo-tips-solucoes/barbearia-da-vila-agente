# Spec: lembrete para série do balcão e convite para número sem o 9 (M17)

Decisão do owner (10/12/2026): "sigo as recomendações" para o item 17.

## Problema
1. A conciliação do `bv-mensagens` pulava o agendamento que aparece mais de uma vez na janela de 9 dias (série recorrente marcada no balcão), porque a chave única das pendentes era `(idAgenda, tipo)`. O cliente da série não recebia lembrete.
2. O contato do canal pode ter 12 dígitos (sem o nono dígito). A conciliação comparava os dígitos por igualdade e o convite de volta mandava o telefone cru à Graces, que só acha o cadastro com 11 dígitos: esses clientes ficavam sem lembrete novo e sem convite.

## Requisitos
- FR-1: cada ocorrência da série tem a sua linha pendente por tipo, chave `(idAgenda, tipo, inicio)` (migração 0022, duas instruções, sem mexer em dados).
- FR-2: cancelar, remarcar ou trocar serviço pelo agente e a recusa do lembrete atingem só a ocorrência afetada; proposta antiga sem início segue por idAgenda.
- FR-3: a conciliação casa o contato por `bvMCelular` (12 ou 13 dígitos), preferindo o contato por onde o cliente falou por último.
- FR-4: o convite busca o cadastro por `bvgReqCelular`; não sai convite se outro contato do mesmo celular pediu para parar ou recebeu convite em `convite.dias_min` dias (`cancelada/gemeo`).
- FR-5: o lembrete da série leva `recorrente: true` (a confirmação manda `data` na primeira chamada).

## Fora do escopo
Fundir contatos gêmeos; segunda busca no convite para cadastro gravado sem o 9; preencher `graces_cliente_id` na conciliação (a `/agenda/completa` não traz `idCliente` documentado).
