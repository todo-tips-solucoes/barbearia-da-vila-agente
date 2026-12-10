# Plano: texto do Jayme sem promessa

- `workflows/shared/agente.js`: uma frase em `bvRegraBarbeiros` (o prompt é montado em runtime; sem cópia em JSON de workflow).
- Testes: `tests/agente.test.js` (asserção do texto, no bloco dos apelidos); expectativa nova no R21 (Jayme sem cadastro, pede o cadastro) e metade negativa no R60.
- Rollback: reverter o commit e republicar o `entregar-rajada`.
