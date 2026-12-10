# Plano

- `workflows/bv-vigia.json`, nó `Reter midia`: prefixo `WITH fa AS (DELETE ... RETURNING 1)`.
- `workflows/bv-alerta.json`, `Checar banco`: CTE `l` com a regra única; colunas `lembretes` e `lembretes_hora`. Nó `Decidir`: 8º argumento.
- `workflows/shared/alerta.js`: laço sobre `[['lembrete', ..., '24 h'], ['lembrete_hora', ..., '1 h']]` (um texto só).
- `config/vps/`: script POSIX (só `curl`, token pelo stdin), cron de 2 min; `scripts/_vps.py` `CRONS` com os dois arquivos.
- Testes: `alerta.test.js`; `test_producao.py` (`Alerta`, `VigiaN8n` com curl falso); `test_vps.py`; `test_workflows_midia.py`;
  `test_observabilidade.py` (Postgres descartável, base extraída para `_pg_descartavel.py`, sem segunda cópia do preparo do container).
- Sem migração, sem chave de config, sem nó novo, sem roteiro novo.
