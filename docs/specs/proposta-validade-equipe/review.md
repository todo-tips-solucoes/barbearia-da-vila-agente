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
| 7 | Verificação adversarial (médio, deduplicação): a retomada (`Reivindicar retomadas`, em `bv-mensagens`) lia a proposta pendente sem a guarda; depois de passar pela equipe, perguntava "ainda quer esse horário?" e o "sim" não executava. | Corrigido: a mesma guarda literal entra nas duas leituras da proposta da retomada (gatilho e texto); o teste de paridade passou a exigir 2 ocorrências no nó. |
| 8 | Verificação adversarial (médio, segurança): fala da equipe pelo aparelho com o chamado na fila do agente e sem atendente não vira `equipe-` (`bvEquipe`), e a guarda não a enxerga; a janela em que o "ok" dado à equipe executa a proposta passa de 30 para 120 min. | Discordo de mudar o `bvEquipe`: ele é o desenho do silêncio e do vigia (só conta a fala na fila humana ou com o chamado assumido), e mexer nele muda quem o agente cala. Fica declarado como resto conhecido (junto do 4), medido por `graces|proposta_expirada` e pela leitura dos chamados; o "ok" ainda passa pelas barreiras de hoje (fala que confirma, turno posterior, entrada depois da pergunta, releitura da agenda). A decisão de ampliar o `bvEquipe` é do owner. |
| 9 | Verificação (baixo, segurança): a chamada que perde a corrida pela mesma proposta recebia `proposta_outra_ferramenta`, com texto falso. | Corrigido no `bvgFase2`: proposta válida e da própria ferramenta (`acao` em `i.acoes`) devolve `proposta_nao_pendente`; teste em `tests/graces.test.js`. |
| 10 | Verificação (baixo, testes): `_envelhecer` do runner não recuava `handoffs.iniciado_em`, `mensagens_agendadas.enviada_em` nem `conversas.retomada_em`. | Corrigido: os três entram no SQL comum de `passar_horas` e `passar_minutos`; teste em `tests/test_suite_validacao.py`. |
| 11 | Verificação (baixo, escalabilidade): a guarda varre `handoffs` sem índice utilizável (o único por contato é parcial, `situacao = 'aberto'`); medido 1,4 ms com 20 mil handoffs, só quando há proposta pendente. | Aceito sem código: índice em `handoffs (contato_id, iniciado_em)` exige migração, que a onda 1 proíbe. Fica para a próxima migração. |
| 12 | Verificação (baixo, testes): as duas asserções novas de `bvMTituloRota` repetem as existentes; a diferença de 10 para 45 min está no SQL de `Confirmacao aberta?`, que nenhum teste do repositório executa. | Aceito: a prova é do smoke de mensagens na fila do TESTE (os dois sentidos, como o plano pede); o `smoke-mensagens.py` não ganhou o caso porque esta rodada não roda o TESTE. A sessão principal cobre na fila de provas. |
| 13 | Verificação (baixo, processo): o rollback parcial do plano (validade de volta a 30 só por config) reprova `test_p8b_validade_120_guarda_da_equipe_e_recepcao_a_parte`. | Registrado: o rollback por config precisa alterar também essa asserção (`validade_min >= janela_recencia_min` e o par `(120, 30)`), na mesma PR. |
| 14 | Verificação (médio, processo): o corpo da PR era só "-". | Corrigido: corpo com a trilha, os caminhos tocados, a ordem P3 antes do P8b e o rodapé. |

Segurança: nenhuma escrita nova na agenda; nenhuma proposta atravessa a passagem pela equipe; cláusula do Jayme e barbeiro de teste intactos; nenhum campo novo em `BVG_CAMPOS`; nenhum dado de cliente em registro (só códigos). Performance: dois `NOT EXISTS` por contato em consultas que já rodam; nenhuma chamada nova à Graces, ao Chat Master ou ao modelo. Escalabilidade: sem nó, ligação, ciclo, migração ou estado novo.

## Nós a validar pela sessão principal

- `workflows/sub/bv-graces.json`, nó `Contexto` (Postgres): parâmetro `query` (CTE `v` com alias `p` e a guarda da equipe). `queryReplacement` inalterado.
- `workflows/bv-mensagens.json`, nó `Reivindicar retomadas` (Postgres): parâmetro `query` (a guarda da equipe nas duas leituras da proposta; `queryReplacement` inalterado).
- `workflows/sub/entregar-rajada.json`, nó `Ler contexto` (Postgres): parâmetro `query` (subconsulta `pendente` com a guarda da equipe).
- `workflows/bv-recepcao.json`, nó `Confirmacao aberta?` (Postgres): parâmetro `options.queryReplacement` (a chave `mensagens.sim_lembrete_janela_min` no lugar de `proposta.validade_min`).
- Nenhum nó IF ou Crypto mudou; o código do `bvgFase2` fica em `workflows/shared/graces.js` (testes em `tests/graces.test.js`).
