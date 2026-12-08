# Listas de serviço e transferência sem lista

Frente F4 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, aprovada pelo
owner em 07/12). Causa C5. Trilha completa.

## O quê

1. **Busca que acha um serviço só não vira lista.** `listar_servicos` com um resultado devolve o serviço ao modelo com o id
   (`s<n>`), mas não grava oferta: a oferta em pauta fica como estava, como já era na busca sem resultado. O id continua
   valendo pelo `pedido.servicos_vistos` (ids de serviço valem para a conversa inteira) e vai ao contexto dos turnos
   seguintes numa linha própria (`pedido.servico_consultado`, mostrado pelo `bvContextoPedido`), no lugar da linha
   "Última oferta" que a lista de um item dava. O serviço visto também casa pelo nome quando o modelo manda o nome no lugar
   do id (`bvgServicoDe`).
2. **A transferência sai sem lista.** Toda transferência para a equipe (`bvgEncaminhar`) zera a oferta (`opcoes: {}`); o
   `Compor` não anexa lista com oferta vazia, nem com o bloco `OPCOES` do modelo.
3. **O turno de retorno guarda a oferta.** No turno em que a conversa acabou de voltar da equipe a transferência é recusada
   (`bvgSemRetransferir`): sai também o zerar da oferta, porque o agente segue com o cliente e precisa da lista em pauta.

## Por quê

- 175724 (pai e filho): a busca do corte do filho achou um serviço só, virou oferta de um item, e "Qual horário fica melhor
  para vocês hoje?" saiu com a lista desse serviço. O cliente tocou nela duas vezes e a conversa acabou na equipe (pendência
  16 da memória, agora com caso real).
- 173886: `meus_agendamentos` e `transferir_atendimento` no mesmo turno; o texto da transferência saiu com a lista dos
  agendamentos lida no turno ("Ver opções").

## Critérios

- Testes com os dois casos reais, com as funções reais (`bvGPlano`/`bvGPasso`, a regra do `Persistir` e o `bvCompor`).
- Roteiro R59: preço de um serviço específico e depois o horário; a resposta do preço não traz lista de um item (marca
  `sem_lista_de_um`, conferida pela suíte em todo turno) e a conversa segue até a lista de horários, sem transferir.
  Mínimo 7 de 8.
- Nenhuma rodada do modelo nem chamada à Graces a mais; nenhum nó, ligação ou migração; nenhum dado de cliente em registro.
