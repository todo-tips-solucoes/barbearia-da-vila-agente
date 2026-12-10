# Reenvio conferido da resposta que falhou

Frente P10 do plano de correções pós-deploy de 08/12 (F5, entrega 2). Trilha completa. Decisão D14 do owner: sim, desligado pela chave
`reenvio.ativo` (`false` em PROD; `true` no TESTE, para a prova). I4 (suporte do Chat Master): com a conexão fora a mensagem fica na fila
e não há chave contra mensagem duplicada; por isso vale "confere antes de reenviar".

## O quê

1. **A resposta que falhou fica guardada.** A migração 0021 cria `saidas_pendentes`. Com `reenvio.ativo`, o `Falha envio N` do
   `entregar-rajada` grava a saída que falhou e as seguintes do turno (que nem foram tentadas), na ordem. A regra do P3 de quando a linha
   sai de `mensagens` não muda: só a falha certa (HTTP fora de 2xx) apaga; sem resposta ela fica, porque pode ter chegado.
2. **Gatilho próprio no `bv-mensagens`** (`A cada reenvio`, `reenvio.varredura_min` = 1), sem nó `Agente` e sem ciclo. O giro vazio custa uma
   consulta ao banco (`Ha reenvio?`); com a chave desligada, nenhuma outra.
3. **Estado da conexão antes da tentativa.** `POST /api/whatsapp-status` (mesma leitura do `bv-alerta`, `bvAlertaConexao`). Conexão fora
   (ou consulta que falhou): nada é reivindicado e nenhuma tentativa é gasta; só o vencimento corre.
4. **Reserva na reivindicação.** `FOR UPDATE SKIP LOCKED` e `reservada_em`/`tentativas` gravados na mesma consulta: várias instâncias não
   reenviam a mesma saída. Uma posição por vez em cada turno (a ordem da resposta).
5. **Confere antes de reenviar.** `GET /api/tickets/{ticketId}/messages?limit=50&pageNumber=1` (`contatos.ticket_id`) e a função pura
   `bvMReenvio` (`workflows/shared/mensagens.js`): só casa mensagem com `fromMe` e `origemDoEnvio = 'api'`, não interna, do início do turno
   em diante e com o mesmo texto (lista: `interativo.texto`). `aguardandoEnvio` conta como aceita. Sem GET (sem chamado, erro, fora de 2xx,
   corpo fora do formato), não envia. Casou: `ja_entregue`. Não casou: `POST` pelo `envio` guardado (mesmo caminho e corpo do envio original).
6. **Fecha como o `Concluir turno`.** Uma consulta (`Gravar reenvio`) marca a saída, regrava `out-<turno>-<N>` em `mensagens` (sem duplicar)
   e, na última saída pendente do turno, passa o turno de `falhou` a `concluido` e anda o relógio da sessão (`conversas.ultima_entrada_em`).
7. **Validade de 5 min** (`reenvio.validade_min`), contados da falha. Vencida: registro `reenvio_vencido` em `falhas_agente` (sem texto),
   nota interna no chamado (`POST /api/messages/internal/send`, só texto do agente, nunca do cliente) e alerta pelo `bv-alerta`
   (`alerta.reenvio_vencido_limiar` = 1, tipo `reenvio`, só números).
8. **Resposta velha não sai.** Mensagem nova do contato no banco depois do início do turno (cliente, equipe ou agente; fora as saídas do
   próprio turno) descarta a pendente (`descartada`).

## Fora

- A proposta que o P3 levou a `substituida` não volta a `pendente`: um "sim" ao resumo reenviado não executa; o agente pergunta de novo.
  É o lado seguro (nada é gravado na agenda por um resumo que o cliente viu minutos depois).
- O fechamento pelo reenvio não replica `pedido.toque_cadastro` nem os registros `sem_lastro` e `modelo_reserva` do `Concluir turno`; só estado do turno, relógio da conversa e `processada_em` das entradas.
- Handoff: o reenvio não consulta o atendimento humano; a primeira fala da equipe gravada como `equipe-` descarta a pendente (janela estreita, aceita).
- Mídia e outros tipos de saída (o agente só envia texto e lista).
- Ligar em PROD: depende da medição no TESTE (tasks.md).
