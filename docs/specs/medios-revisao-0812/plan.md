# Plano

1. `graces.js`: `BVG_PEDIDO_FEITO` exportada; `limpaCom` e a escrita do conjunto a espalham; barreira no `cadastrar_cliente`; homônimo por `bvMCom9`.
2. `mensagens.js`: `bvMCom9`; `bvMCelular` só com o 55 retirado; `bvMDig` e `bvMCom9` exportados (o graces.js os lê como global, como os demais).
3. Testes: `tests/graces.test.js` e `tests/mensagens.test.js`, junto das asserções do tema.
4. Contratos: `celular-nono-digito/spec.md`, `graces-api/05-fluxos-do-agente.md`, `ferramentas-graces.md`, `docs/melhorias-atendimento.md`.

Pilares: uma lista de limpeza e uma regra do 9 (deduplicação); tira do contexto uma instrução velha que o toque gravaria sem resumo (segurança); o estrangeiro faz uma busca em vez de duas (performance); só `shared/` (escalabilidade).
Rollback: republicar. `mensagens.js` entra em 6 workflows.
