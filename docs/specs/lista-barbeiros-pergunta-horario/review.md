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

## Achados da revisão e da verificação adversarial (08/12)

| # | Achado | Tratamento |
|---|---|---|
| 5 | Baixo: assert duplicado de "Os barbeiros são:" no teste P5. | Corrigido: ficou o `deepEqual`. |
| 6 | Baixo: `pendente` do Compor não excluía corrida nem toque. | Corrigido: exige `!corrida` e `!escolheu_opcao`; teste em `tests/test_workflows_agente.py`. |
| 7 | Médio: "Qual é o melhor horário?" e "Qual seria o melhor horário para você?" mantinham a lista (regex aceitava só 2 palavras entre qual e horário). | Corrigido na causa: `qual/quais` aceitam até 4 palavras antes de dia, horário, hora ou data (`que` segue com 2, para não pegar "Quer que eu veja os horários?"). Testes em `tests/agente.test.js`. |
| 8 | Médio: "Qual seria o melhor dia e horário pra você?" e "Qual a sua preferência de horário?" escapavam. | Mesma correção do 7, com os dois casos nos testes. |
| 9 | Baixo: "Qual horário fica bom? Quem sabe de manhã?" classificava como barbeiro. | Corrigido: `quem` não casa quando seguido de "sabe". Teste. "Qual horário? Com quem?" segue barbeiro (pergunta mista mantém a lista, como no plano), também testado. |
| 10 | Baixo: oferta de barbeiro legada sem `em` virava `pendente` em todo turno. | Corrigido: `pendente` exige `em` válido na oferta. Teste. |

Nenhum parâmetro de nó Postgres, IF ou Crypto mudou nesta rodada; segue só o `jsCode` do Compor.

## Nós a validar pela sessão principal

Nenhum parâmetro de nó Postgres, IF ou Crypto mudou. Mudou só o `jsCode` do nó Compor de `workflows/sub/entregar-rajada.json`
(nó Code, coberto por `tests/harness_code_node.js` e `tests/test_workflows_agente.py`).
