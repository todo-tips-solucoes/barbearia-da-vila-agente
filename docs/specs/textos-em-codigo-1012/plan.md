# Plano

- `workflows/shared/texto.js` (novo): `bvNormalizarDescricao`, `bvSegundaVezRe`, `bvSegundaVez`, `bvSemSegundaVez`, só `function` (declaração repetida no mesmo Code node é inofensiva).
- `agente.js` e `mensagens.js` ganham uma linha `... // BV:REQUIRE shared/texto.js`: no Node (testes) faz `require`; no deploy `scripts/deploy-n8n.py` troca a linha pelo arquivo, sem mudar os INCLUDE dos nós.
- `mensagens.js`: `mto`/`mt` em `BVM_GRATO_APOIO`; `bvMServicos` usa `bvSemSegundaVez`.
- `agente.js`: `BV_ESTA_FEITO` no K5 de `bvCompor`; `bvLojaFalouPrimeiro(ctx, convite)`.
- `entregar-rajada.json`, nó `Preparar`: `primeira_da_sessao: hist.length === 0 && !bvLojaFalouPrimeiro(ctx, convite)`.

Deploy: `mensagens.js` entra em 6 workflows e `agente.js` em 2; conferir todos com `get_workflow_details` depois (marca `bvSemSegundaVez`).
