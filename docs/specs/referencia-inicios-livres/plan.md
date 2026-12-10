# Plano

- `workflows/shared/graces.js`: exporta `bvgLivre` (so o export; regra intacta).
- `scripts/suite-validacao.py`: `inicios_livres(grade, ocup)` chama `bvgLivre` por `node -e` (lista de argumentos, sem shell,
  dados por stdin, timeout 30 s); `referencia_graces` busca tambem `/agenda/horarios` por barbeiro (falha = so a grade).
- Performance: um spawn de node por barbeiro e servico (dezenas, ~40 ms cada), so na montagem da referencia.
- Seguranca: nenhuma escrita; sem shell; entradas via stdin.
