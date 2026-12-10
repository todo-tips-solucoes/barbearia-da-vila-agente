# Revisão: reenvio conferido

Revisão do próprio diff contra os pilares. Revisor independente e provas no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Duplicar a mensagem é o pior efeito (I4: sem chave de idempotência). | Só envia depois de um GET 2xx com o corpo no formato e sem a mensagem; sem GET, sem chamado, erro ou corpo estranho: `sem_conferencia`, nada enviado. Envio sem resposta libera a reserva e o giro seguinte confere de novo antes de qualquer POST. |
| 2 | A conferência depende de o texto gravado ser igual ao enviado e de `contatos.ticket_id` ser o chamado certo. | Não dá para provar sem o Chat Master: tarefa aberta no `tasks.md` (6 a 8 medições) antes de ligar em PROD. A normalização só junta espaços; data ilegível conta como "já entregue" (pende para não duplicar). |
| 3 | Várias instâncias do n8n. | `FOR UPDATE SKIP LOCKED` e reserva (`reservada_em`, `tentativas`) na mesma consulta da reivindicação; resultado grava só em linha ainda `pendente`. |
| 4 | Ordem das mensagens do turno. | Uma posição por vez por turno (`NOT EXISTS` de posição anterior pendente); a falha e as seguintes são guardadas juntas. |
| 5 | Resposta velha depois de o cliente, a equipe ou o agente falarem. | Mensagem do contato posterior ao início do turno (fora as saídas do próprio turno) descarta a pendente. Entrada que chegou durante o turno também descarta: na dúvida, o próximo turno responde. |
| 6 | Conexão fora gastaria as tentativas. | Estado lido antes; fora ou consulta falha: nada reivindicado. |
| 7 | Disputa entre vencer, descartar e reservar a mesma linha na mesma consulta. | Predicados disjuntos (`validade_em` vencida / mensagem nova / reservável). |
| 8 | A linha guarda texto da resposta e telefone. | Retenção `reenvio.retencao_dias` (7), apagada no giro seguinte (o gate também abre para limpar); nenhuma nota nem alerta leva texto do cliente; o alerta é só número. |
| 9 | Segunda janela: vencida ao mesmo tempo que o POST em curso (< 1 min de reserva contra 5 min de validade). | Registrada; o `Gravar reenvio` só mexe em linha `pendente`, e a mensagem saiu uma vez. |
| 10 | A proposta `substituida` pelo P3 não volta. | Intencional (spec, "Fora"). |
| 11 | Sem `reenvio.ativo`, o `entregar-rajada` ainda consulta `saidas_pendentes` (CTE com `WHERE false`). | A tabela precisa existir em PROD antes do deploy; dito em `plan.md`, `docs/infra.md` e no PR. |
| 12 | Jayme, barbeiro de teste, toque direto, regra do sim. | Não tocados. O reenvio não escreve na Graces nem cria proposta. |

Segurança: o reenvio nunca escreve na agenda e nunca cria nem reativa proposta; credenciais só pelo `credenciais.chatmaster`; sem segredo no repositório.
Performance: um `SELECT` por minuto com a chave ligada e vazio; GET de 50 mensagens só quando há pendente. Escalabilidade: reserva por linha,
`max_por_varredura` (5) por giro, índice por `(situacao, validade_em)`.

## Nós a validar pela sessão principal

`Falha envio 1..4`, `Ha reenvio?`, `Estado da conexao`, `Reivindicar reenvios`, `Ler mensagens`, `Reenviar`, `Enviar nota` e `Gravar reenvio`
(`validate_node_config` pelo MCP não foi usado nesta entrega: sem chamadas à API do n8n).
