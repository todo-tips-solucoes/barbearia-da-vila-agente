# Revisão: resposta não entregue

Revisão do próprio diff contra os pilares. A revisão independente e a prova no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Se o Chat Master entregou e só a resposta HTTP se perdeu, o cliente viu um resumo que o histórico não tem. | Lado seguro: o "sim" não executa e o resumo é refeito. Aceito no plano. |
| 2 | `Gravar saida N` usa `ON CONFLICT DO NOTHING`: o apagar não pode atingir saída de outro turno. | O `DELETE` filtra contato e a chave `out-<turno>-<N>`; teste confere. |
| 3 | O encerrar não pode atingir a proposta de turno anterior (o sim ao resumo antigo continua valendo). | Filtro por `turno_id` e `estado = 'pendente'`; teste confere. |
| 4 | A causa gravada não pode levar dado de cliente. | Só `error.code` ou `error.message` do envio, em `[\w.-]` e 60 caracteres; sem corpo, texto ou telefone. |
| 5 | Alerta sem escrita ficaria barulhento em queda curta. | Superado pelo achado V4: D9 manda alertar com 1 `envio_falhou`; com a conexão da loja fora, só o alerta `whatsapp`. |

## Verificação adversarial (08/12) e o que foi feito

| # | Sev. | Achado | Tratamento |
|---|---|---|---|
| V1 | médio | O corte da causa (`replace(/[^\w.-]/g,'').slice(0,60)`) está nas 4 expressões e no `bvGErro` sem teste de paridade. | Corrigido: `test_envio_por_posicao` normaliza o N, exige as 4 expressões iguais e o corte igual ao do `bvGErro`. |
| V2 | baixo | A lista de estados de escrita está também no `Reler opcoes`, sem teste que a ligue à da falha de envio. | Corrigido: assert de que a lista é a mesma nos dois nós. |
| V3 | baixo | `falhas_agente` sem limpeza periódica. | Aceito, fora desta PR: é anterior e a PR não aumenta o volume. Pendência de retenção registrada na spec. |
| V4 | alto | O `DELETE` da saída era incondicional; a 7.1 manda apagar só na falha certa. Sem resposta (status vazio) apagava mensagem entregue (175794) e deixava o eco do agente virar mensagem da equipe no `bv-recepcao`. | Corrigido: `DELETE ... WHERE $5::text <> ''`. O encerramento da proposta segue valendo para toda falha. Teste atualizado. |
| V5 | alto | `Enviar 1` a `4` seguiam com `graces.timeout_ms` (15 s); a chave `chatmaster.timeout_ms` não existia. | Corrigido: `chatmaster.timeout_ms` = 20000 nos dois ambientes (era 30000 na primeira versão), só nos `Enviar N`. Pior caso com 20 s: três `Enviar N` lentos que dão certo (60 s) mais os três `Digitando N` de 15 s (45 s) somam 105 s, e as chamadas ao modelo do turno ocupam o resto de `execucao.turno_timeout_s` (140 s); com 30 s eram 135 s só de envio e o n8n cortava o turno com a proposta pendente. O caso medido levou ~16 s. A primeira falha encerra a entrega. |
| V6 | alto | O alerta só saía com falha com escrita; a D9 manda alertar com a primeira `envio_falhou`. | Corrigido: `bvAlertaDecidir` compara `envios.total` com `envio_limiar`; o texto mantém a contagem com escrita. Testes trocados. |
| V7 | médio | A subconsulta `envios` lia só 10 min, e o mesmo tipo só repete em 60: falha entre 10 e 60 min depois de um alerta, ou durante queda da conexão, nunca era avisada. | Corrigido: a subconsulta usa `$2` (`repetir_min`), como o tipo `lembrete`; o texto diz a janela certa. Teste de linha do tempo (alertas aos 10 e 70 min). |
| V8 | médio | O contrato de saída e o `docs/infra.md` ficaram com o comportamento antigo. | Corrigido: `contracts/saida-chatmaster.md` (item 6), `contracts/config-agente.md` (duas chaves) e `docs/infra.md` (bv-alerta). |
| V9 | médio | Alerta sem folga: a leitura de `envios` e o bloqueio de repetição tinham o mesmo tamanho (`repetir_min`); com o `Decidir` 900 ms atrasado na 1ª rodada, a falha dos 15 min (a dos 2 min já avisada) nunca saía. | Corrigido: `bvAlertaFiltrar` dá 1 min de folga na repetição só ao tipo `envio`; os outros tipos não mudam. Teste de linha do tempo com falhas aos 2 e 15 min e atraso de 900 ms na 1ª rodada (falha sem a folga). |
| V10 | médio | `chatmaster.timeout_ms` = 30000 podia estourar `execucao.turno_timeout_s` com envios lentos e chamadas ao modelo. | Corrigido: 20000 nos dois ambientes; conta refeita em V5; testes e contratos ajustados. |

Pilares: deduplicação (um molde nos quatro nós, cláusula do relógio igual nos dois nós de conclusão, nenhum leitor de `mensagens`
nem de `propostas` mudou); segurança (fecha o furo de consentimento nas quatro posições; Jayme e barbeiro de teste intocados);
performance (nada no caminho feliz); escalabilidade (sem nó, ligação, ciclo, migração nem estado novo).

## Nós a validar pela sessão principal

- `workflows/sub/entregar-rajada.json`, nós Postgres `Falha envio 1`, `Falha envio 2`, `Falha envio 3`, `Falha envio 4`:
  parâmetros `query` (CTE com UPDATE, DELETE condicionado a `$5::text <> ''` e INSERT) e `options.queryReplacement`.
- `workflows/sub/entregar-rajada.json`, nós HTTP `Enviar 1` a `4`: `options.timeout` (`chatmaster.timeout_ms`).
- `workflows/sub/entregar-rajada.json`, nó Postgres `Concluir falhou`: `query` (CTE com UPDATE e INSERT ... ON CONFLICT ... RETURNING 1).
- `workflows/bv-alerta.json`, nó Postgres `Checar banco`: `query` (subconsulta `envios` com `jsonb_build_object` e `count ... FILTER`, janela `$2`).
- `workflows/bv-alerta.json`, nó Code `Decidir`: coberto pelos testes (`tests/alerta.test.js`, `tests/test_workflows_agente.py`).
- Nenhum nó IF nem Crypto mudou.

## Prova no TESTE (sessão principal, sem modelo, transação desfeita)

1. Saída semeada e a consulta de `Falha envio 1`: a linha some, a falha tem `code`, a proposta do turno fica `substituida`.
2. Falha na posição 2 com a 1 entregue, depois entrada "sim": a consulta do `Contexto` não reivindica.
3. Resumo que falhou, lembrete gravado depois, entrada "sim": não reivindica.
4. Escrita feita no turno e falha de envio: a falha sai com `|com_escrita`.
   4b. Falha sem status (`status` vazio, code `ECONNABORTED`): a saída fica em `mensagens`, a proposta vira `substituida`.
5. `Concluir falhou` atualiza o relógio da sessão.
6. Smoke. A consulta do `bv-alerta` roda à mão (o alerta só existe no config de PROD).

O SQL não foi executado neste PR (não há Postgres na worktree): a conferência de sintaxe contra o banco é o passo 1 da prova.
