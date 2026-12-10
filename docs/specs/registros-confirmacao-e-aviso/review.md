# Revisão

- Dedup: o predicado do `bvMSucesso` não pode ser incluído numa expressão de nó Postgres; o SQL espelha só o `sucesso === false`, e o 2xx vem do próprio `$2`. Risco de divergência baixo (um teste fixa os dois).
- Segurança: só `HTTP_<status>` e ids no registro.
- Performance: o aviso deixa de segurar a chamada da ferramenta pelo limite da Graces.
- Escalabilidade: neutra.
- Aberto: registrar a falha do aviso (nó novo no `bv-graces`) fica com o owner (M10). Provar no TESTE: confirmação irmã com 200 `sucesso:false` gera `falhas_agente`.
