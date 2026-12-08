# Tarefas: listas de serviço e transferência sem lista

- [x] T1 `listar_servicos`: um resultado não vira oferta; `pedido.servico_consultado`.
- [x] T2 `bvgServicoDe`: nome casa também com os `servicos_vistos`.
- [x] T3 `bvgEncaminhar`: `opcoes: {}`; `bvgSemRetransferir` preserva a oferta.
- [x] T4 `bvContextoPedido`: linha do serviço consultado.
- [x] T5 Testes: `tests/graces.test.js` (175724 e 173886 com o `Persistir` e o `bvCompor` reais; barreira do Jayme; turno de
  retorno; os três testes antigos que esperavam a lista de um item ou a oferta intocada na transferência, ajustados),
  `tests/agente.test.js` (linha do contexto), `tests/test_suite_validacao.py` (marca e R59).
- [x] T6 Roteiro R59, marca `sem_lista_de_um` na suíte, linha em `docs/roteiros-atendimento.md`.
- [x] T7 Contrato `ferramentas-graces.md` (linha do `listar_servicos` e regra 10).
- [x] T8 `CMD_LINT` verde.
