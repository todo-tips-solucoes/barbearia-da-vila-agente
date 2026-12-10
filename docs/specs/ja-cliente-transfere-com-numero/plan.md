# Plano

- `workflows/shared/graces.js`: `bvgNumeroAntigo(texto, telefone)` (reusa `bvFala`, `bvMDig`, `bvMCom9`, `bvMCelular`); flag no bloco de `bvGNormalizar` ao lado de `cita_duas_pessoas`; `bvgPlanoUm` não pede o número com a prova e cai em `bvgEncaminhar` (texto existente); sufixo no motivo registrado.
- `workflows/shared/agente.js`: uma frase no `bvContextoCliente`.
- Sem config, SQL, nó novo nem mudança de topologia. Deploy: `bv-graces` e `entregar-rajada`, sem ordem.
- Testes: `tests/graces.test.js` (positivas, negativas, barreiras, tempo), `tests/agente.test.js`, roteiro R80.
