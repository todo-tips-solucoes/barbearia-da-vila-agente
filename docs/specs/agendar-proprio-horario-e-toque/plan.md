# Plano

- `workflows/shared/graces.js`: `bvgToqueOutro` (ao lado de `bvgProvaToque`, mesmo critério de oferta e tipo) e a recusa na fase 1; no `reval`, o `ja_marcado` reaproveita `bvgNova` com `base: []` (mesmo predicado do toque). Nenhuma chamada nova: a agenda já é lida no estágio.
- Testes: `tests/graces.test.js` (bloco do toque, itens 5 e 6), `tests/test_suite_validacao.py` (R75). Roteiro `tests/roteiros/r75.json`; `docs/roteiros-atendimento.md`; contrato `ferramentas-graces.md`.
- Sem nó, ligação, ciclo, migração ou campo novo. Rollback: republicar `bv-graces`.
