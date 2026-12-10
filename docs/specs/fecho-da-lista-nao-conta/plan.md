# Plano: o fecho fixo da lista não conta

- `workflows/shared/agente.js`: constantes `BV_FECHO_*` e `BV_FECHOS`; `bvConvite`, `bvPerguntaDecisao` e o fecho do `bvCompor` usam as constantes; `bvVezesDaPergunta` devolve 1 quando a última pergunta termina num fecho (a filtragem em `bvPerguntas` foi descartada na revisão: mudava `bvTerceiraVez`, `bvPerguntaAberta` e `bvContextoFeita`).
- `tests/agente.test.js`: bloco do laço (fecho não conta, pergunta repetida conta, lista repetida conta); cobre também `bvTerceiraVez`, `bvRepetePergunta`, `bvPerguntaAberta` e o fecho montado pelo `bvCompor`.
- Sem migração, nó, ligação ou ciclo novo. Rollback: republicar `entregar-rajada` e `bv-graces` anteriores.
