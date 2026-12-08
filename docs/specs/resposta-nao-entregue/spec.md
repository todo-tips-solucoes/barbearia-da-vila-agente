# Resposta não entregue

Frente P3 do plano de correções pós-deploy de 08/12 (F5, entrega 1). Trilha completa. Decisões do owner em 08/12: D8 (a resposta
não entregue sai de `mensagens`), D9 (`alerta.envio_falhou_limiar` = 1 nos dois ambientes), D10 (o turno que gravou só alerta, sem
reenvio) e o ajuste 7.1 (08/12 19h40: só a falha certa apaga). Reenvio da resposta não é deste PR (é o P10).

## O quê

1. **A resposta que não saiu não conta como vista.** Na falha de `Enviar N`, a proposta ainda pendente nascida no turno vai a `substituida` (toda falha, com ou sem resposta HTTP). A linha `out-<turno>-N` só sai de `mensagens` quando a falha é certa
   (HTTP fora de 2xx); sem resposta ela fica, porque pode ter chegado (175794: lista entregue 16 s depois do limite). O resumo que o cliente nunca viu não pode ser aceito por um "sim"
   no turno seguinte (o `Contexto` do `bv-graces` promove a proposta a `executando` pela primeira saída gravada depois dela).
2. **A falha diz a causa.** `falhas_agente.code` recebe o código ou a mensagem do erro do `Enviar N`, reduzida a `[\w.-]` e 60
   caracteres (o corte do `bvGErro`). A `operacao` ganha `|com_escrita` quando uma proposta do contato foi a `executada`,
   `parcial` ou `incerta` desde o início do turno.
3. **O relógio da sessão anda.** `Concluir falhou` grava `conversas.ultima_entrada_em` com a mesma cláusula do `Concluir turno`,
   para o turno seguinte não cair em sessão nova.
4. **O alerta conta a falha de envio.** `bv-alerta` lê `envio_falhou` à parte e avisa a equipe já com 1 `envio_falhou`
   (`alerta.envio_falhou_limiar`, D9), na janela de `alerta.repetir_min`, e o texto diz quantas tinham escrita. Só números.
5. **O envio tem limite próprio.** `chatmaster.timeout_ms` = 30000 só nos `Enviar N` (o `Digitando N` fica em 15 s).

## Por quê

Caso real de PROD (08/12): o resumo não chegou ao cliente (a conexão do Chat Master caiu na atualização das 13:32), mas a linha
ficou no histórico, e o "sim" seguinte valia como resposta a um resumo nunca visto. O furo vale nas quatro posições de envio e
também quando só a mensagem 1 chegou e o resumo ia na 2.

## Fora

Reenvio (P10); limpeza periódica de `falhas_agente` (retenção, anterior a este PR); guardar o texto perdido (o P10 troca o apagar por mover).
