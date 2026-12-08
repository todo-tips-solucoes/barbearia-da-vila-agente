# Revisão: resposta não entregue

Revisão do próprio diff contra os pilares. A revisão independente e a prova no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Se o Chat Master entregou e só a resposta HTTP se perdeu, o cliente viu um resumo que o histórico não tem. | Lado seguro: o "sim" não executa e o resumo é refeito. Aceito no plano. |
| 2 | `Gravar saida N` usa `ON CONFLICT DO NOTHING`: o apagar não pode atingir saída de outro turno. | O `DELETE` filtra contato e a chave `out-<turno>-<N>`; teste confere. |
| 3 | O encerrar não pode atingir a proposta de turno anterior (o sim ao resumo antigo continua valendo). | Filtro por `turno_id` e `estado = 'pendente'`; teste confere. |
| 4 | A causa gravada não pode levar dado de cliente. | Só `error.code` ou `error.message` do envio, em `[\w.-]` e 60 caracteres; sem corpo, texto ou telefone. |
| 5 | Alerta sem escrita ficaria barulhento em queda curta. | D10: só `com_escrita` alerta; com a conexão da loja fora, só o alerta `whatsapp`. |

Pilares: deduplicação (um molde nos quatro nós, cláusula do relógio igual nos dois nós de conclusão, nenhum leitor de `mensagens`
nem de `propostas` mudou); segurança (fecha o furo de consentimento nas quatro posições; Jayme e barbeiro de teste intocados);
performance (nada no caminho feliz); escalabilidade (sem nó, ligação, ciclo, migração nem estado novo).

## Nós a validar pela sessão principal

- `workflows/sub/entregar-rajada.json`, nós Postgres `Falha envio 1`, `Falha envio 2`, `Falha envio 3`, `Falha envio 4`:
  parâmetros `query` (CTE com UPDATE, DELETE e INSERT) e `options.queryReplacement`.
- `workflows/sub/entregar-rajada.json`, nó Postgres `Concluir falhou`: `query` (CTE com UPDATE e INSERT ... ON CONFLICT ... RETURNING 1).
- `workflows/bv-alerta.json`, nó Postgres `Checar banco`: `query` (subconsulta `envios` com `jsonb_build_object` e `count ... FILTER`).
- `workflows/bv-alerta.json`, nó Code `Decidir`: coberto pelos testes (`tests/alerta.test.js`, `tests/test_workflows_agente.py`).
- Nenhum nó IF nem Crypto mudou.

## Prova no TESTE (sessão principal, sem modelo, transação desfeita)

1. Saída semeada e a consulta de `Falha envio 1`: a linha some, a falha tem `code`, a proposta do turno fica `substituida`.
2. Falha na posição 2 com a 1 entregue, depois entrada "sim": a consulta do `Contexto` não reivindica.
3. Resumo que falhou, lembrete gravado depois, entrada "sim": não reivindica.
4. Escrita feita no turno e falha de envio: a falha sai com `|com_escrita`.
5. `Concluir falhou` atualiza o relógio da sessão.
6. Smoke. A consulta do `bv-alerta` roda à mão (o alerta só existe no config de PROD).

O SQL não foi executado neste PR (não há Postgres na worktree): a conferência de sintaxe contra o banco é o passo 1 da prova.
