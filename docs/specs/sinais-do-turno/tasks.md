# Tarefas: sinais do turno

- [x] T1 `bvSinaisTurno` em `shared/agente.js`, exportada.
- [x] T2 Sim do cliente movido de `graces.js` para `agente.js` (`BV_SIM`, `BV_EMOJI_SIM`, `bvFala`, `bvDisseSim`), sem cópia.
- [x] T3 `Preparar`: sinais calculados uma vez; `poupa` por `toque_com_id`; saída `sinais`.
- [x] T4 `sinais` na `Ferramenta transferir_atendimento` e no `Transferir por limite` (`origem: "fluxo"`).
- [x] T5 `bv-graces`: `sinais` no `Gatilho`, em `BVG_CAMPOS` e no `bvGNormalizar` (`bvgSinais`, parse seguro).
- [x] T6 Testes: `tests/agente.test.js` (175695, 175724, oferta aceita e negada, mensagem cruzada, pedido de equipe,
  `recebida_min`), `tests/graces.test.js` (parse), `tests/test_workflows_agente.py` (encanamento, expressão do
  `Transferir por limite`, `Preparar` rodado com os dois casos reais).
- [x] T7 Contrato `ferramentas-graces.md`.
- [x] T8 `CMD_LINT` verde.
- [x] T9 Achado 10 da revisão: `oferta_equipe_aceita` volta à definição do plano (fala não vazia e sem negação, sem o
  `BV_SIM`); testes com as respostas que o `BV_SIM` recusava.
