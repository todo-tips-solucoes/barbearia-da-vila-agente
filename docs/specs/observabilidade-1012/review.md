# Revisão adversarial: observabilidade-1012

| # | Severidade | Achado | Decisão |
|---|---|---|---|
| 1 | importante | Cabeçalho do commit com 102 caracteres (limite 100); `commitlint` do PR #367 reprovado | Corrigido: commit refeito com cabeçalho de 87 caracteres, em branch nova (`feat/observabilidade-1012-b`) e PR novo, sem force push. O PR #367 fica para fechar |
| 2 | menor | Frase do teste de 21/10 foi parar no item da retenção em `docs/infra.md` | Corrigido: devolvida ao fim do item do alerta |
| 3 | menor | `bvMSucesso` (`"sucesso":false`) não é critério do Chat Master | Corrigido: o vigia só olha HTTP 2xx; o teste de `sucesso:false` virou "as duas recusam com erro HTTP". O limite (reserva só com erro HTTP) está na spec e em `docs/infra.md` |
| 4 | menor | Terceira cópia do envio ao owner | Não unificado: o script do host não lê a árvore do repositório nem o `.env.smoke`. Justificativa na spec; reinstalar o cron ao mudar os literais, em `docs/infra.md`; os testes seguem conferindo contra `producao.json` |
| 5 | menor | Estado não numérico derruba o script; comentário de 85 s | Corrigido: estado inválido vale 0 (teste novo) e o cron diz ~94 s. Não limpei o estado na volta do n8n: manter 1 aviso por hora evita rajada em queda intermitente; o owner decide se quer 1 por queda |
| 6 | menor | Marcas `sem_contato:`/`recorrente:` do `bv-mensagens` somem na limpeza | Documentado na spec e em `docs/infra.md` (1 linha nova por série a cada 90 dias) |
| 7 | menor | SELECT de medição do alerta de 1 h não escrito | Corrigido: colado na spec |
| 8 | menor | Faltava caso de 24 h que não conta | Corrigido: `test_lembrete_de_24h_que_nao_conta`. Os literais `159 107`/`145 0` do teste continuam literais; a leitura do `producao.json` é coberta pelo teste de execução |
