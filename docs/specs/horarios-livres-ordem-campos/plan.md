# Plano

- `workflows/sub/entregar-rajada.json`, nó `Ferramenta horarios_livres`: nova ordem `operacao, contato_id, telefone, turno_id, ambiente, id_opcao_servico, id_opcao_barbeiro, qualquer, periodo, hora, id_opcoes_servicos, id_opcao, id_opcao_agendamento, data, texto_cliente`.
- `tests/test_workflows_agente.py`: `test_horarios_livres_termina_em_data`.
- Docs: `docs/infra.md` (turno preso), `CLAUDE.md`, `docs/melhorias-atendimento.md`.
- Sem nó, ligação, ciclo ou migração novos. Rollback: republicar `entregar-rajada` da versão anterior.
