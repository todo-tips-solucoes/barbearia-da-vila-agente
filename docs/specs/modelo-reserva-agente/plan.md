# Plano: modelo de reserva nativo no nó Agente

- `workflows/sub/entregar-rajada.json`: nó `Modelo reserva`, ligação índice 1, `needsFallback`, `maxTries` 2, CTE `r` no `Concluir turno` (`$6`, por `isExecuted` do sub-nó e do `Contingencia`). 82 para 83 nós, 103 para 104 ligações; nenhuma `main` nova.
- `config/ambientes/*.json`: `agente.modelo_reserva`, `agente.modelo_retentativas` 0, `alerta.modelo_reserva_limiar` 5 (mesma forma nos dois). O prefixo `alerta.reserva` já é a conexão de reserva do WhatsApp.
- `workflows/bv-alerta.json` e `workflows/shared/alerta.js`: subconsulta `reservas` no `Checar banco`, tipo de alerta `modelo_reserva` (folga de 1 min na repetição, como o `envio`).
- Smokes: `falhas()` e a contagem do smoke-mensagens não contam `agente|modelo_reserva`; C13 (as duas credenciais trocadas) segue na contingência; C13b troca só a do `Modelo` e espera resposta real e o registro `respondeu`.
- Testes: forma do fluxo, config, CTE, orçamento de tempo (`test_orcamento_de_tempo_do_agente_com_reserva`), alerta (js e `Decidir` renderizado).
- Rollback: republicar o `entregar-rajada` e o `bv-alerta` anteriores (a config volta junto).
