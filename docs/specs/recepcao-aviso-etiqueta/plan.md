# Plano: aviso de etiqueta autenticado

Uma expressão no nó "Hash do token" de `workflows/bv-recepcao.json`:
`={{ String(($json.body || {}).token_origin || ((($json.body || {}).ticketData || {}).whatsapp || {}).token || '') }}`.

- Deduplicação: a leitura do token fica num ponto só; comparação e segredo são os de antes.
- Segurança: token presente e errado continua 401; nenhum caminho novo sem token; o token nunca vai a registro.
- Performance: cada aviso descartado faz uma ida ao Postgres que não altera nada (40 a 80 por dia); nada novo no caminho feliz.
- Escalabilidade: nenhum nó, ligação ou migração; linear com os lembretes.
- Fixtures 28 a 30 (`tag-sync`, `open`, `start`), montadas à mão com valores fictícios e `TOKEN_ANONIMIZADO`.
- Rollback: republicar o `bv-recepcao` da `main` anterior.
