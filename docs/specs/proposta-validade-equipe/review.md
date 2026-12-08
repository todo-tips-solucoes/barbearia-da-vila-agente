# Revisão: proposta vale 120 minutos e não sobrevive à passagem pela equipe

Revisão do próprio diff contra os pilares. O revisor independente e as provas no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | A rota do "sim" ao lembrete usava `proposta.validade_min` em dois lugares; mudar a validade mudaria a rota. | Chave própria `mensagens.sim_lembrete_janela_min` = 30; teste confere o binding e que `validade_min` saiu do nó. |
| 2 | A guarda duplicada em dois nós poderia divergir. | Mesmo texto literal, com teste que exige uma ocorrência exata em cada nó; no `Contexto` a guarda fica fora do OR da validade, valendo também para a proposta mantida pela retomada. |
| 3 | A ausência automática do aparelho da loja é gravada como `equipe-` e invalida a proposta se sair depois do resumo. | Lado seguro (o cliente recebe o resumo de novo); some com o P9. Registrado. |
| 4 | Conversa na fila humana sem transferência do agente e sem fala da equipe, devolvida pelo vigia, não é coberta. | Resto conhecido, medido por `graces|proposta_expirada` e pela leitura dos chamados. |
| 5 | `proposta_expirada` valia também para a proposta válida chamada por outra ferramenta ("venceu" falso). | Código próprio `proposta_outra_ferramenta`, sem registro de falha; a orientação só manda executar se o cliente confirmou aquele resumo. |
| 6 | O `Ler contexto` passou a mencionar `handoffs` (leitura); o teste que contava uma ocorrência no fluxo do agente. | Contagem passou a 2, com o comentário. |

Segurança: nenhuma escrita nova na agenda; nenhuma proposta atravessa a passagem pela equipe; cláusula do Jayme e barbeiro de teste intactos; nenhum campo novo em `BVG_CAMPOS`; nenhum dado de cliente em registro (só códigos). Performance: dois `NOT EXISTS` por contato em consultas que já rodam; nenhuma chamada nova à Graces, ao Chat Master ou ao modelo. Escalabilidade: sem nó, ligação, ciclo, migração ou estado novo.

## Nós a validar pela sessão principal

- `workflows/sub/bv-graces.json`, nó `Contexto` (Postgres): parâmetro `query` (CTE `v` com alias `p` e a guarda da equipe). `queryReplacement` inalterado.
- `workflows/sub/entregar-rajada.json`, nó `Ler contexto` (Postgres): parâmetro `query` (subconsulta `pendente` com a guarda da equipe).
- `workflows/bv-recepcao.json`, nó `Confirmacao aberta?` (Postgres): parâmetro `options.queryReplacement` (a chave `mensagens.sim_lembrete_janela_min` no lugar de `proposta.validade_min`).
- Nenhum nó IF ou Crypto mudou; o código do `bvgFase2` fica em `workflows/shared/graces.js` (testes em `tests/graces.test.js`).
