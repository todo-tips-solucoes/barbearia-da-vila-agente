# Plano

- `Registrar irmas`: o corpo da resposta vira o parâmetro `$4::boolean` (`body.sucesso === false`); o SQL registra `não-2xx e não 409` ou `2xx com $4`. Só códigos no registro (`HTTP_200`), sem dado de cliente.
- `Enviar aviso equipe`: `timeout` passa a `{{BV:NUM:chatmaster.timeout_ms}}`.
- Sem nó novo, sem mudança de topologia. Testes em `test_workflows_mensagens.py` e `test_workflows_agente.py`.
