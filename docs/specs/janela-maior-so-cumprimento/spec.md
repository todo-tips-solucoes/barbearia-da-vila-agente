# Janela de 30 s só quando a primeira mensagem é um cumprimento sozinho

Decisão do owner (10/12/2026, item 15): "sigo as recomendações".

## O quê
- Quando a mensagem que abre a espera é só um cumprimento (`bvSoSaudacao`: "Oi", "Bom dia tudo bem", "." e "?"), o `Esperar janela` do `bv-recepcao` espera `buffer.janela_saudacao_s` (30 s). Nos outros casos segue `buffer.janela_s` (15 s).
- O teto de 60 s (`buffer.teto_s`) não muda; a mensagem seguinte encerra a espera como hoje.
- Ligado nos dois ambientes. Para desligar, pôr `janela_saudacao_s` em 15.

## Por quê
O cliente costuma mandar o "Oi" e, segundos depois, o pedido. Com 15 s o "Oi" é respondido sozinho e o pedido gera uma segunda resposta (resposta dupla). A janela maior dá tempo ao pedido de chegar junto.

## Limites conhecidos
- A regra é por mensagem, não por rajada: um cumprimento que chega com um pedido ainda pendente também espera 30 s (caso raro, 15 s a mais, sem resposta errada). A regra por rajada exigiria nó novo.
- "?" e "." sozinhos contam como cumprimento, porque seguem o predicado do código.
- O predicado é estrito: "Bom dia 🙏", "Oi 😊", "Bom diaa" e "Oiee" (emoji ou letra repetida) não contam e seguem com 15 s; "Opa", "fala" e "🇧🇷" contam. Alargar mudaria também a regra da pergunta em aberto do agente; leia a eficácia em PROD com isso em mente.
- Quem manda só o cumprimento passa a esperar cerca de 15 s a mais pela resposta.
- `execucao.timeout_s` sobe de 320 para 335 s (30 + 150 + 140 = 320 não deixava folga para a limpeza). A chave vale também para `bv-mensagens`, `bv-graces`, `bv-confirmacao` e o `bv-vigia`: só um teto 15 s maior.
