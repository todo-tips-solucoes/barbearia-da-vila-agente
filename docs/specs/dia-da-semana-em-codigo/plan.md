# Plano

- `workflows/shared/agente.js`: `bvCorrigirDiaSemana`, `bvDiaDito`, `bvHojeSP` (junto de `bvDiaSemana`, que é o único cálculo do dia); `bvCompor` aplica no fim (`cfg.agora_ms` só para teste).
- `workflows/shared/graces.js`: `bvGNormalizar` deriva `dia_dito`; `horarios_livres` recusa antes de qualquer busca.
- Ano do DD/MM sem ano: o de hoje em SP, ou o seguinte se a data cairia a mais de 180 dias atrás.
