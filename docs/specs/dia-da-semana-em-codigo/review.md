# Revisão

- Dedup: um só `bvDiaSemana`/`BV_SEMANA`. Segurança: só restringe; `dia_dito` derivado da fala, nunca do modelo. Performance e escala: neutras (regex por mensagem).
- Risco: cliente que diz um dia e depois pede outro sem negação ("terça... e a quinta?" tem dois dias: não barra). Fala com um dia e data de outro dia legítima é rara; a recusa orienta e o modelo repete a busca.
- Provar no TESTE: R1, R53 (próxima terça numa segunda), R18, R26 (sexta-feira (03/12)).
