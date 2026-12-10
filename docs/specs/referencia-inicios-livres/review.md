# Revisao

- Deduplicacao: a regra fica so em `bvgLivre`; Python apenas a invoca.
- Seguranca: so leitura (`GET`); `subprocess` sem shell.
- Escalabilidade/performance: um processo node por (servico, barbeiro) na referencia, uma vez por rodada.
- Limite: exige `node` no PATH onde a suite roda (ja exigido pelo lint do repo).
- Pendente: prova no TESTE pela sessao principal (suite nao rodada aqui).
