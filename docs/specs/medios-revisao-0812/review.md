# Revisão

| # | Achado | Tratamento |
|---|---|---|
| 1 | O predicado do plano (`bvMSemDdi(t) === bvMDig(t)`) é verdadeiro também para o simulado da suíte (`55` + DDD `00`, que fica com o 55). | A barreira usa `!/^55/` sobre os dígitos: o simulado cadastra como hoje. No TESTE ela nem roda (`redirecionar` retorna antes). |
| 2 | O `telefone` chega só em dígitos (validação `^\+?\d{10,15}$`); o `<id>@lid` sem número real não se distingue aqui e cai na barreira. | Teste explícito com id de 15 dígitos. A D11 deixou o `@lid` para depois da contagem: se o balde passar de 2 por semana, é preciso pedir o celular, em outra frente. |
| 3 | Brasileiro que chegasse com 10 ou 11 dígitos e sem 55 deixa de ganhar o 9 e não cadastra. | 0 de 64 na amostra. Vai para a equipe, que cadastra. |
| 4 | As listas de limpeza diferem (`faltantes` só no conjunto). | Fica local, com asserção nos dois sentidos. |

Pilares: sem chamada nova; sem escrita na agenda; Jayme e barbeiro de teste intactos; `servico_consultado` não está em `BVG_CAMPOS`; testes só com números fictícios.

## Nós a validar pela sessão principal

Nenhum: não mudou parâmetro de nó Postgres, IF ou Crypto. Só código de `shared/` (nós Code, cobertos por `tests/harness_code_node.js` e `tests/test_workflows_*.py`).
