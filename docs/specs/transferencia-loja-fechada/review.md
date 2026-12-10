# Revisão

- Dedup: um montador (`bvgTextoEquipe`), um relógio (`bvMLocal`), nenhuma segunda cópia do texto; a agulha do eco é a cabeça comum.
- Segurança: Jayme e barreiras de escrita intocados; sem chamada nova, sem nó novo, sem topologia nova.
- Performance: cálculo local, sem I/O.
- Limites conhecidos: feriado e faixa que cruza a meia-noite; sem margem perto do fechamento (21:55 ainda diz "Já já"); vigia fecha o chamado em 60 min (pergunta 1 do spec).
- Testes: CMD_LINT completo (374 testes Python) e `node --test` em cada tests/*.test.js, verdes. Suíte, smoke e deploy não rodados (proibido nesta frente).
