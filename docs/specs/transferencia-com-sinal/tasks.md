# Tarefas: transferência com sinal

- [x] T1 `nao_resolvi` só com sinal (`laco_ativo`, `oferta_equipe_aceita`, `pediu_equipe`, `origem: "fluxo"`), com registro só de código.
- [x] T2 `pediu_numero = { turno, motivo, em }`; segunda chamada com o mesmo motivo, `recebida_min > em` e sem corrida; marca em texto
  vale como pedido sem resposta.
- [x] T3 Marca apagada na escrita feita (`limpaCom`, conjunto) e no turno de retorno (`bv-vigia`, `Montar retorno`).
- [x] T4 Sim ao resumo pendente antes da transferência (`confirma` derivado no `bvGNormalizar`; `confira_a_proposta` uma vez por turno, orientação condicional e
  sem espera com `oferta_equipe_aceita`).
- [x] T5 `texto_cliente` na `Ferramenta transferir_atendimento` (fluxo, fora do `$fromAI`).
- [x] T6 Prompt: sai a ordem da terceira vez; exceção da resposta depois de transferir.
- [x] T7 Orientação de `agendamento_nao_encontrado` alinhada à trava.
- [x] T8 Testes: `tests/graces.test.js` (175724, 175690, R30, 174158, 175681, 173886, R56, marca antiga, campo derivado),
  `tests/agente.test.js` (prompt), `tests/test_workflows_agente.py` (`texto_cliente` na transferência),
  `tests/test_workflows_mensagens.py` (retorno apaga a marca), `tests/test_suite_validacao.py` (R54 a R56).
- [x] T9 Roteiros R54, R55 e R56 e `docs/roteiros-atendimento.md`; contrato `ferramentas-graces.md`.
- [x] T10 `CMD_LINT` verde.
