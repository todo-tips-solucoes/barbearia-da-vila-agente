# Plano

- `workflows/shared/agente.js`: `BV_PRIMEIRO` e `bvPrimeiroHorario`; ramo novo no início de `bvEscolhaNaLista` (só sem toque e sem a prova do toque; remarcação vai a `reagendar`); `bvSinaisTurno.toque_com_id`; frase da regra "Sem laço"; export.
- Testes: `tests/agente.test.js` (bloco novo), `tests/test_suite_validacao.py` (R73), roteiro `tests/roteiros/r73.json`, `docs/roteiros-atendimento.md`.
- Sem nó, ligação, ciclo, migração ou chave nova. Rollback: republicar `entregar-rajada`.
