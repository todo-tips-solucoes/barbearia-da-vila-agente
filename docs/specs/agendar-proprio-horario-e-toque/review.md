# Revisão

| # | Achado | Tratamento |
|---|---|---|
| 1 | Segundo predicado de "agendamento do cliente no horário". | Reusa `bvgNova` (base vazia), o mesmo do toque idempotente. |
| 2 | Pode liberar escrita? | Não: `ja_marcado` termina sem POST; a recusa do toque termina antes do resumo. Regra do sim e prova do toque intactas. |
| 3 | `ja_marcado` só vale em `agendar` sem `meta.direta` e com `idCliente` (a agenda é `resps[1]`); sem agenda lida, segue `horario_indisponivel` como antes. | Mantém o comportamento anterior. |
| 4 | O cliente toca em A e depois digita B no mesmo turno (a linha do toque só sai com o último toque): o modelo manda B, a recusa devolve o id tocado. | Intencional: nunca resumir outro horário; o modelo chama de novo com o id tocado. |
| 5 | Troca de serviço (`antigo`) e proposta pendente (`hp`) não passam pela recusa. | Fora do escopo; o toque direto já exclui a troca. |

Performance: nenhuma chamada nova. Escalabilidade: sem estado. Jayme e barbeiro de teste intactos.
