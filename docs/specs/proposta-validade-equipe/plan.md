# Plano: proposta vale 120 minutos e não sobrevive à passagem pela equipe

- `config/ambientes/{producao,integracao}.json`: `proposta.validade_min` 120; `mensagens.sim_lembrete_janela_min` 30.
- `workflows/sub/bv-graces.json` (Contexto): `v` ganha o alias `p` e a guarda, fora do OR da validade (vale também para a proposta que a retomada manteve).
- `workflows/sub/entregar-rajada.json` (Ler contexto): a mesma guarda no `pendente`.
- `workflows/bv-recepcao.json` (Confirmacao aberta?): a chave nova no lugar da validade.
- `workflows/bv-mensagens.json` (Reivindicar retomadas): a mesma guarda nas duas leituras da proposta da retomada (verificação adversarial).
- `workflows/shared/graces.js` (`bvgFase2`): dois códigos novos, falha registrada.
- `scripts/suite-validacao.py`: `_envelhecer` compartilhado e `passar_minutos`.
- Testes: `tests/graces.test.js`, `tests/mensagens.test.js`, `tests/test_workflows_agente.py`, `tests/test_workflows_mensagens.py`, `tests/test_suite_validacao.py`. Roteiros R67 e R68.
- Contratos: `config-agente.md` e `ferramentas-graces.md`. Sem migração, sem nó, ligação ou ciclo novo.
- Rollback parcial: validade 30 por config e deploy; total: republicar `bv-graces`, `entregar-rajada` e `bv-recepcao`.
