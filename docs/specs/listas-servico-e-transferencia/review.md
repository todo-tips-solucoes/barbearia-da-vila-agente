# Revisão: listas de serviço e transferência sem lista

Revisão do próprio diff contra os pilares do plano (deduplicação, segurança, performance, escalabilidade).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Sem a oferta de um item, o turno seguinte perde a linha "Última oferta" com o id e o modelo listaria de novo (uma rodada a mais, contra o pilar de performance; o modelo não guarda resultado de ferramenta entre turnos). | `pedido.servico_consultado` e a linha do `bvContextoPedido`. O id é de opção (`s3`), nunca o `idServico`; nada aparece quando o serviço já foi escolhido. |
| 2 | O modelo às vezes manda o nome no lugar do id (vira `servico_nome`); o nome só casava com a oferta, o escolhido e o último atendimento, e o serviço único não está mais na oferta. | `bvgServicoDe` casa também com os `servicos_vistos`, por último (prioridade igual). Testado com o id e com o nome; id nunca listado segue recusado. |
| 3 | `bvgSemRetransferir` espalhava os efeitos da transferência; com o `opcoes: {}` novo, o turno de retorno zeraria a lista que o agente usa. | `opcoes` sai junto com `handoff`, `falha` e `pedido.handoff`. Nenhum caminho monta transferência com oferta de verdade (conferidos os 11 usos de `bvgEncaminhar`). |
| 4 | Três testes antigos dependiam do comportamento velho (oferta de um item; transferência com `opcoes` ausente). | Ajustados com a intenção preservada: o de `listar_barbeiros` resolve pelo `servicos_vistos`; o da busca sem resultado ganhou o caso de dois itens; o do Jayme confere que nenhum horário é ofertado (`{}`). |
| 5 | O ramo do pacote (cabelo e barba) pode, em tese, montar lista de um item quando só há um serviço de um tipo no catálogo. | Fora do escopo: no catálogo real há vários de cada tipo, e o ramo pergunta "qual de barba" com a lista. Fica registrado. |
| 6 | `listar_barbeiros` com um barbeiro só também dá lista de um item (sem "Qualquer barbeiro"). | Fora da C5 (sem caso real nesta análise). A marca `sem_lista_de_um` do R59 pegaria se aparecesse. |
| 7 | IDs dos roteiros: a suíte exige sequência; R54 a R58 são de outras frentes. | O teste lista `R1..R53 + R59`; o integrador junta as frentes na ordem do plano (F4 primeiro). |

Segurança: nenhum registro novo; a cláusula do Jayme e as barreiras de escrita não foram tocadas (o teste da barreira do Jayme
segue e ganhou a conferência da oferta zerada). Escalabilidade: nenhum nó, ligação ou ciclo; estado em `conversas.pedido`;
nenhuma migração. Graces: só uma leitura em PROD (`GET /agenda/servicos?texto=barboterapia`, 1 resultado ativo) para conferir a
premissa do R59.
