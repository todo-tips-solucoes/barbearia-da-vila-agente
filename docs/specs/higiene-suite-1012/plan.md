# Plano

- `tests/test_suite_validacao.py`: `pendencias` com `_medir_toque` e `_medir_busca` simulados; teste de contatos do smoke; R76 nas listas esperadas (ids, agenda, handoff, escritas).
- `scripts/smoke-mensagens.py`: m9 usa o contato 502 (livre entre os cenários; a suíte usa 510 a 519 e o cliente de teste, 520 em diante).
- `tests/graces.test.js`: duas falas na lista `nao` de `cita_duas_pessoas`, com comentário.
- `tests/roteiros/r76.json` e linha na tabela de `docs/roteiros-atendimento.md`.
- Reaproveita `mock` e os helpers já existentes; sem helper novo.
