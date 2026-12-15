# Fala da equipe em qualquer fila cala o agente

Frente P9 do plano de correções pós-deploy de 08/12 (F8; D13 do owner: sim, atrás de chave; I2: o owner desligou a ausência e a saudação automáticas do aparelho da loja em 10/12).

## O quê

1. `handoff.silencio_por_mensagem` (true no TESTE, false em PROD). Com ela ligada, `bvEquipe` (`workflows/shared/rajada.js`) conta a mensagem de gente (aparelho `fromApp` ou painel com `userId` que não é o do agente) em qualquer fila. O eco do próprio agente (API, sem `fromApp` nem `userId` de gente) e o texto de encaminhamento seguem de fora.
2. `Registrar equipe`: cria o contato se não existir, grava a mensagem e só marca a fila humana quando a mensagem entrou (`RETURNING 1 AS gravada`); evento repetido não renova o prazo do vigia.
3. Trava de 5 s, só para o aparelho fora da fila humana: fala que chega até 5 s depois da mensagem do cliente não segura e não entra no histórico; registra `falhas_recepcao` `gravacao|ausencia_por_tempo` (sem texto). Sem `bvMAusencia` nem lista de textos: o aparelho está sem ausência automática.
4. Segurar só no banco, sem nó novo: o `Upsert contato` mantém a fila humana quando o evento do cliente vem na fila do agente (renova a interação, `fila_ultima_de` mantida em `fala`).
5. `Gravar encerramento` (`bv-vigia`) só devolve o turno de retorno quando fechou um handoff aberto.
6. Vazão do vigia: só o cliente por último com handoff aberto conta como "retorno", 1 por rodada; os segurados saem até 5 por rodada. Desde 14/12, a vaga do retorno é contada no `Classificar parados` (`bvMRodadaParados`), depois da classificação do M14; a consulta traz todos os retornos.

7. Rodada 2 (recomendações da sessão principal, aguardam confirmação do owner): a marca da fala é `fila_ultima_de = 'fala'` (sem coluna nova); só ela é mantida pelo `Upsert contato`. A devolução explícita da fila humana real libera na hora (R28). O toque no título de uma lista do sistema (`bvMToqueSistema`, conferido contra a última lista do contato) passa ao agente e solta a marca.

## Fora do escopo

Ler o corpo real do eco do aparelho no Chat Master (passo 0, da sessão principal). `bvMAusencia`, `handoff.ausencia_textos`. Nó, ligação, ciclo ou migração novos. Tocar no Jayme, nas barreiras de escrita ou no barbeiro de teste.
