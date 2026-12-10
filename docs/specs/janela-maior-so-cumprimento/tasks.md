# Tarefas

- [x] Mover `bvSaudacaoRe` e `bvSoSaudacao` para `texto.js`; `agente.js` reusa (`tests/agente.test.js`: mesma função nos dois módulos).
- [x] `Normalizar` marca `msg.soSaudacao` (`tests/test_workflows_mensagens.py`: cumprimento, pedido, "Sim", imagem com legenda "Oi").
- [x] `Esperar janela` escolhe a janela (`tests/test_workflows_recepcao.py`: expressão e invariantes `janela_s <= janela_saudacao_s <= teto_s < 65`).
- [x] Config nos dois ambientes; contas de tempo dos testes usam a janela maior.
- [x] Suíte: `folga_saudacao` e desconto no K7 (`tests/test_suite_validacao.py`).
- [x] Docs: `docs/roteiros-atendimento.md` (K7).
- Fica para o owner: deploy, cenário ponta a ponta do Wait (Oi sozinho a 30 s; Oi + pedido em 20 s numa resposta só) e a suíte.
