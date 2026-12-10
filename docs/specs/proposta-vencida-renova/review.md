# Revisão: o sim a uma proposta vencida renova o resumo

Revisão do próprio diff contra os pilares. Revisor independente e provas no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | A renovação duplicaria as barreiras da escrita. | Extraídas para `bvgBarreirasProposta`, usada pela fase 2 e pela renovação; o texto das recusas não mudou (testes de antes seguem verdes). |
| 2 | Contexto antigo (sem `sem_equipe` na `info`) poderia renovar proposta invalidada pela equipe. | Só renova com `info.sem_equipe === true`; ausente, expira. |
| 3 | Sem relógio (`agora_ms`) ou sem horário na proposta não dá para provar que o horário é futuro. | Não renova (fecha), segue o `proposta_expirada`. |
| 4 | O relógio de São Paulo é UTC-3 fixo. | `shortcut` comentado no código; o Brasil não tem horário de verão desde 2019. |
| 5 | A recusa de uma barreira marca a proposta vencida como `falhou`. | Intencional: ela já não valia, e a recusa encerra o que o cliente tentou confirmar. |
| 6 | A fala é decidida pela ferramenta chamada: `agendar` e `reagendar` já exigem `bvgConfirmou` na entrada e `sim_no_cancelar` tira as ações que não são de cancelar; o cancelar usa `confirma` e `sim_geral`. | Sem regra nova de fala; testes cobrem sim, sim com cancelar depois e cancelar sem sim. |
| 7 | Revisão adversarial (baixo, resto conhecido, sem correção): um segundo "sim" enviado entre `Gravar saida` e `Enviar` (até ~4 s por mensagem) reivindica a proposta renovada antes de o resumo chegar ao aparelho. | Mesma janela da fase 1; registrado. |
| 8 | Revisão adversarial: relógio nulo, `0` ou vazio, hora `9:00` e conjunto vazio passavam a guarda de data; sequência com item "2ª vez" renovava; `cancelar_conjunto` perdia a orientação de pacote; terceira cópia da guarda da equipe. | Guarda de data pelo relógio de `mensagens.js` (fecha com `NaN`, `agora_ms` não positivo ou lista vazia); barreira do conjunto dentro de `bvgBarreirasProposta`; `d.pacote` ou algum item de pacote; a `info` usa `sem_equipe` com o mesmo trecho literal da guarda (paridade: 2 no `Contexto`, 1 no `Ler contexto`). |
| 9 | Revisão adversarial (médio): o R72 com uma fala só aos 130 min abria sessão nova (`conversa.janela_recencia_min` 120) e o modelo não tinha o `proposta_id`. | R72 com uma pergunta neutra no meio (70 + 60 min): proposta com 130 min e sessão com 60. |

Segurança: o sim à proposta vencida nunca executa; só cria proposta nova, sem chamada à Graces. Jayme, barbeiro de teste e as barreiras de escrita intactos e reaproveitados. Performance: duas subconsultas `EXISTS` na `info`, só quando a proposta pedida existe. Escalabilidade: sem nó, ligação, ciclo, migração ou estado novo.

## Nós a validar pela sessão principal

- `workflows/sub/bv-graces.json`, nó `Contexto` (Postgres): parâmetro `query` (CTE `i` com `dados` e `sem_equipe`). `queryReplacement` inalterado.
- O código de `bvgFase2` e `bvgRenovar` fica em `workflows/shared/graces.js` (testes em `tests/graces.test.js`).
