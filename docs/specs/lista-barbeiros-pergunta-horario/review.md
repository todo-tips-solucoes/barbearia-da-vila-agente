# Revisão: lista de barbeiros sob pergunta de dia ou horário

Revisão do próprio diff contra os pilares do plano.

| # | Achado | Tratamento |
|---|---|---|
| 1 | Regra por palavras sobre texto do modelo: pergunta de barbeiro escrita sem as palavras previstas, junto de pergunta de horário, perde a lista naquele turno. | Aceito (tabela de um par só); a lista volta no turno seguinte, em que a pergunta é só de barbeiro (`pendente`). Acompanhar depois do deploy. |
| 2 | `pendente` poderia anexar a lista de barbeiros a pergunta alheia. | Exige `bvAssuntoPergunta === 'barbeiro'`, oferta do tipo barbeiro e lista nunca enviada. |
| 3 | A corrida agora zera `repete`; o texto repetido some em `bvSemRepetir` (saída vazia, silêncio), como já era com a corrida. | Coberto em `tests/test_workflows_agente.py`. |
| 4 | O 30º contato simulado da suíte estava ocupado; R69 faltava de contato. | `CONTATOS_LIVRES` ganha 470 a 479. Outro PR da onda que mude essa linha conflita: resolver mantendo as duas faixas. |

Segurança: a mudança só tira lista da saída; nenhuma escrita na agenda, cláusula do Jayme e filtro do barbeiro de teste intactos; nenhum
dado de cliente nos testes (textos sintéticos). Performance: nenhuma chamada nova. Escalabilidade: nenhum nó, ligação, ciclo ou migração.

## Nós a validar pela sessão principal

Nenhum parâmetro de nó Postgres, IF ou Crypto mudou. Mudou só o `jsCode` do nó Compor de `workflows/sub/entregar-rajada.json`
(nó Code, coberto por `tests/harness_code_node.js` e `tests/test_workflows_agente.py`).
