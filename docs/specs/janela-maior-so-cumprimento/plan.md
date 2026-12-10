# Plano

1. `workflows/shared/texto.js`: recebe `bvSaudacaoRe` (a regex, hoje em `agente.js`) e `bvSoSaudacao` (movida de `agente.js`). `agente.js` usa `bvSaudacaoRe()` e segue exportando `bvSoSaudacao`. Uma regra, um lugar.
2. `bv-recepcao.json`: o `Normalizar` marca `msg.soSaudacao` (só para `tipo` texto, para a legenda "Oi" de uma imagem não contar); o `Esperar janela` escolhe a janela por ela, na forma de expressão do `Aguardar id`. Sem nó, conexão nem SQL novos; `Agente` e `bv-graces` intocados.
3. Config nos dois ambientes: `buffer.janela_saudacao_s` 30 e `execucao.timeout_s` 335. `redis.ttl.ultima_s` (120) já cobre 60 + 30; 30 s fica abaixo dos 65 s em que o Wait do n8n grava a execução no banco.
4. Suíte: os roteiros que abrem com cumprimento sozinho (R1, R10, R44) descontam a folga no K7 (`folga_saudacao`, que chama a `bvSoSaudacao` de `texto.js` por node); os limites não mudam.
5. Testes locais: ver `tasks.md`.

## Para o owner depois do deploy no TESTE
Conferir o `amount` renderizado do `Esperar janela` (`? 30 : 15`), rodar a suíte (atenção a R1, R10, R44) e confirmar na prática que "Oi" e, 20 s depois, o pedido geram uma resposta só.
