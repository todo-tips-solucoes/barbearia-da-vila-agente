# Plano

- `workflows/shared/texto.js` (novo): `bvNormalizarDescricao`, `bvSegundaVezRe`, `bvSegundaVez`, `bvSemSegundaVez`, só `function` (declaração repetida no mesmo Code node é inofensiva).
- `agente.js` e `mensagens.js` ganham uma linha `... // BV:REQUIRE shared/texto.js`: no Node (testes) faz `require`; no deploy `scripts/deploy-n8n.py` troca a linha pelo arquivo, sem mudar os INCLUDE dos nós.
- `mensagens.js`: `mto`/`mt` em `BVM_GRATO_APOIO`; `bvMServicos` usa `bvSemSegundaVez`.
- `agente.js`: `BV_ESTA_FEITO` no K5 de `bvCompor`; `bvLojaFalouPrimeiro(ctx, convite)`.
- `entregar-rajada.json`, nó `Preparar`: `primeira_da_sessao: hist.length === 0 && !bvLojaFalouPrimeiro(ctx, convite)`.

Deploy: `mensagens.js` entra em 6 workflows e `agente.js` em 4 (bv-mensagens, bv-graces, entregar-rajada, interpretar-midia); no total 7 workflows com código novo, todos a conferir com `get_workflow_details` depois (marca `bvSemSegundaVez`), incluindo o interpretar-midia.

Revisão adversarial (10/12): `bvLojaFalouPrimeiro(ctx, convite, recusa)` também conta a recusa válida do lembrete e a retomada mais nova que a última fala do cliente; `BV_ESTA_FEITO` cobre feito/feita (remarcação, reserva, "tá feito", "Feito!"); `bvSemSegundaVez` também no resumo de cancelar e no `atual` do lembrete desatualizado; "mto/muito/mais tarde" não fecha a fila.
