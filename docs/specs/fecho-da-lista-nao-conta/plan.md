# Plano: o fecho fixo da lista não conta

- `workflows/shared/agente.js`: constantes `BV_FECHO_*` e `BV_FECHOS`; `bvConvite`, `bvPerguntaDecisao` e o fecho do `bvCompor` usam as constantes; `bvPerguntas` filtra as frases iguais a um fecho.
- `tests/agente.test.js`: bloco do laço (fecho não conta, pergunta repetida conta, lista repetida conta); a asserção antiga do fecho em `bvPerguntas` troca por uma pergunta do modelo.
- Sem migração, nó, ligação ou ciclo novo. Rollback: republicar `entregar-rajada` e `bv-graces` anteriores.
