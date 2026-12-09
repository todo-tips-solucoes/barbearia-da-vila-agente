# Revisão: o sim a uma proposta vencida renova o resumo

Revisão do próprio diff contra os pilares. Revisor independente e provas no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | A renovação duplicaria as barreiras da escrita. | Extraídas para `bvgBarreirasProposta`, usada pela fase 2 e pela renovação; o texto das recusas não mudou (testes de antes seguem verdes). |
| 2 | Contexto antigo (sem `equipe` na `info`) poderia renovar proposta invalidada pela equipe. | Só renova com `info.equipe === false`; ausente, expira. |
| 3 | Sem relógio (`agora_ms`) ou sem horário na proposta não dá para provar que o horário é futuro. | Não renova (fecha), segue o `proposta_expirada`. |
| 4 | O relógio de São Paulo é UTC-3 fixo. | `shortcut` comentado no código; o Brasil não tem horário de verão desde 2019. |
| 5 | A recusa de uma barreira marca a proposta vencida como `falhou`. | Intencional: ela já não valia, e a recusa encerra o que o cliente tentou confirmar. |
| 6 | A fala é decidida pela ferramenta chamada: `agendar` e `reagendar` já exigem `bvgConfirmou` na entrada e `sim_no_cancelar` tira as ações que não são de cancelar; o cancelar usa `confirma` e `sim_geral`. | Sem regra nova de fala; testes cobrem sim, sim com cancelar depois e cancelar sem sim. |

Segurança: o sim à proposta vencida nunca executa; só cria proposta nova, sem chamada à Graces. Jayme, barbeiro de teste e as barreiras de escrita intactos e reaproveitados. Performance: duas subconsultas `EXISTS` na `info`, só quando a proposta pedida existe. Escalabilidade: sem nó, ligação, ciclo, migração ou estado novo.

## Nós a validar pela sessão principal

- `workflows/sub/bv-graces.json`, nó `Contexto` (Postgres): parâmetro `query` (CTE `i` com `dados` e `equipe`). `queryReplacement` inalterado.
- O código de `bvgFase2` e `bvgRenovar` fica em `workflows/shared/graces.js` (testes em `tests/graces.test.js`).
