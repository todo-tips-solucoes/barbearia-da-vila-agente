# Tarefas

- [x] Migração 0021 `saidas_pendentes` (aditiva, idempotente).
- [x] `Falha envio N` move a saída (e as seguintes) para `saidas_pendentes` quando `reenvio.ativo`; regra do P3 de apagar intacta.
- [x] Gatilho próprio no `bv-mensagens`: conexão antes da tentativa, reserva na reivindicação, GET antes do POST, fechamento do turno.
- [x] `bvMReenvio` e `bvMReenvioNota` em `workflows/shared/mensagens.js`.
- [x] Validade de 5 min: `reenvio_vencido`, nota interna e alerta pelo `bv-alerta`.
- [x] Config (`reenvio.*`, `alerta.reenvio_vencido_limiar`) e `docs/infra.md`.
- [x] Testes (js e python).
- [ ] **Sessão principal, TESTE:** a mensagem aceita mas ainda não entregue já aparece no GET do chamado? Medir antes de reduzir `reenvio.espera_s`. E, depois de um reenvio, a mensagem seguinte do cliente chega sozinha no turno e o toque na lista reenviada agenda direto.
- [x] Trava no deploy (sessão principal, 10/12): `scripts/deploy-n8n.py` recusa publicar (exit 2, nada enviado ao n8n) enquanto `scripts/migrar.py` acusar migração pendente ou editada no banco do ambiente; sem a 0021 a falha de envio deixaria a proposta `pendente` e o turno em andamento.
- [x] Índice `handoffs (contato_id, iniciado_em)` na mesma 0021 (M12 do mapa de 10/12), para o owner aplicar uma migração só.
- [ ] **Owner:** aplicar a 0021 em TESTE e em PROD antes do deploy (PROD precisa da tabela mesmo com a chave desligada).
- [ ] **Sessão principal, TESTE:** medir de 6 a 8 vezes se o texto gravado pelo Chat Master (`body` / `interativo.texto` no GET) é igual ao
  enviado (texto e lista; acentos, quebras de linha, emoji, markdown). Se diferir, o `bvMReenvio` não casa e o reenvio duplica; ajustar a
  normalização antes de ligar em PROD.
- [ ] **Sessão principal, TESTE:** provar o caminho completo derrubando a conexão de teste (ou simulando 5xx): falha, `saidas_pendentes`,
  conexão fora (nenhuma tentativa gasta), volta, GET sem a mensagem, POST, regravação em `mensagens`, turno `concluido`; e o caso da
  mensagem já na fila (`aguardandoEnvio`): nenhum POST.
- [ ] **Sessão principal, TESTE:** confirmar que `origemDoEnvio` vale `'api'` nas mensagens enviadas pelo `Enviar N` (a leitura de 08/12 só
  trouxe `api`/`app`/agendamento/sistema nos leitores, sem fixture no repositório) e que `contatos.ticket_id` é o chamado que recebe a
  mensagem (ticket reaberto com outro id faria o GET não achar e o reenvio duplicar).
- [ ] **Sessão principal, TESTE:** vencimento (esperar 5 min com a conexão fora): nota interna sem texto do cliente, `reenvio_vencido`,
  alerta pelo `bv-alerta`.
- [ ] Só depois: owner liga `reenvio.ativo` em PROD.
