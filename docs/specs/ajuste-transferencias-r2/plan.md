# Plano: rodada 2

- `workflows/shared/agente.js`: troca da frase do parágrafo "Duas pessoas no mesmo pedido". Nada mais no prompt.
- `workflows/shared/graces.js`:
  - `BVG_TITULAR_JUNTO` (quem escreve também está no pedido) e `bvgCitaDuasPessoas(t)` = `BVG_OUTRA_PESSOA` e
    `BVG_TITULAR_JUNTO` na fala normalizada (`bvgNomeNorm`, até 600 caracteres). `BVG_OUTRA_PESSOA` e o cabelo e barba não mudam.
  - `bvGNormalizar`: `cita_duas_pessoas` no lugar de `cita_outra_pessoa`, só na transferência; não está em `BVG_CAMPOS`, então
    não entra de fora (`campo_desconhecido`).
  - `transferir_atendimento`: `duas_pessoas` sem `cita_duas_pessoas` e sem sinal recusa como o `nao_resolvi`, com uma frase a
    mais na orientação (dependente sem cadastro próprio segue no cadastro do titular). O registro segue só com códigos.
- Sem nó novo, sem topologia nova em torno do `Agente`, sem rodada extra do modelo, sem chamada à Graces, sem migração.
- Testes: `tests/graces.test.js` (falas positivas e negativas, recusa do R6), `tests/agente.test.js` (frase nova, a antiga fora).
- Docs: contrato `ferramentas-graces.md`, `docs/melhorias-atendimento.md`, `docs/roteiros-atendimento.md`, `tests/roteiros/r06.json`.
