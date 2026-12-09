# Plano: o sim a uma proposta vencida renova o resumo

- `workflows/shared/graces.js`: `bvgBarreirasProposta` (as barreiras da fase 2 extraídas, sem mudar o texto), `bvgRenovar` e a chamada no ramo `proposta_expirada` do `bvgFase2`.
- `workflows/sub/bv-graces.json` (Contexto): a CTE `i` ganha `dados` e `sem_equipe` (a guarda da equipe do P8b, o mesmo trecho). Mesma consulta, sem nó novo.
- Testes: `tests/graces.test.js` (bloco do cancelar, junto das asserções do `proposta_expirada`), `tests/test_workflows_agente.py` (consulta, contagem de `handoffs`), `tests/test_suite_validacao.py`. Roteiro R72.
- Contratos: `ferramentas-graces.md`. Sem migração, sem nó, ligação ou ciclo novo, sem campo novo em `BVG_CAMPOS`.
- Rollback: republicar `bv-graces`.
