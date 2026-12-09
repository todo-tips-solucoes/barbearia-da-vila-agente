# Plano: remarcação recusada

| Arquivo | Mudança |
|---|---|
| `workflows/shared/mensagens.js` | `bvMSucesso`; `bvMConfAvaliar(status, tent, confirmado, body)` |
| `workflows/sub/bv-confirmacao.json` | nó `Avaliar` (Code) passa `$input.first().json.body` |
| `workflows/shared/graces.js` | `bvgMotivo`, `bvGErro` (`agenda_recusou`, `msg`), `termina` com `msg`, conferência da ocorrência no `reval`, marca `remarcar_dia_visto` na busca e limpeza nas escritas; `bvMSucesso` no lugar das duas cópias |
| `tests/graces.test.js`, `tests/mensagens.test.js`, `tests/test_workflows_mensagens.py`, `tests/test_suite_validacao.py` (R70 nas marcas) | casos do plano (sem dado de cliente) |
| `tests/roteiros/r70.json`, `docs/roteiros-atendimento.md` | roteiro novo |
| `docs/specs/regras-negocio-agenda/research.md` e `data-model.md`, `graces-api/04-agendamentos.md`, `docs/melhorias-atendimento.md` | contratos |

Rebase sobre o P2: a marca nova entra por duas chaves (`remarcar_dia_visto: null`) nas limpezas de escrita. Quando o P2 criar
`BVG_PEDIDO_FEITO`, basta mover a chave para a constante (e remover as duas linhas locais). Sem nó, ligação, ciclo ou migração novos.
Rollback: republicar.
