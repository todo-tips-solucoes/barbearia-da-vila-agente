# Revisão

- Dedup: um só `bvDiaSemana`/`BV_SEMANA`. Segurança: só restringe; `dia_dito` derivado da fala, nunca do modelo. Performance e escala: neutras (regex por mensagem).
- Risco: cliente que diz um dia e depois pede outro sem negação ("terça... e a quinta?" tem dois dias: não barra). Fala com um dia e data de outro dia legítima é rara; a recusa orienta e o modelo repete a busca.
- Provar no TESTE: R1, R53 (próxima terça numa segunda), R18, R26 (sexta-feira (03/12)).

## Revisão adversarial (10/12), correções
- `bvDiaDito` só lê o dia quando inequívoco: fora "dia 15", mês, "semana", "depois de/antes de/até/a partir de", verbos de remarcar/mudar/trocar/cancelar, ordinais ("segunda vez/via/opção/pessoa") e "o de sexta".
- A barreira `dia_nao_bate` não vale com `id_opcao_agendamento` nem recusa em pauta (o dia dito é o de origem); se o dia já foi buscado no turno (`pedido.busca.turno`), a orientação é terminal (nunca manda rebuscar); a recusa agora registra `graces|dia_nao_bate` (sem o texto do cliente).
- Data inválida com "-feira" fica inteira como veio; ano do DD/MM com janela para o futuro (30 dias atrás, 335 à frente); fora intervalo ("segunda a sexta, 14/12"), fração ("sexta 1/2 hora") e "15/12 (segunda opção)".
- Dedup: nomes dos dias vêm de `BV_SEMANA` (`BV_DIA_CURTO`) e o DD/MM de `BV_DDMM.source`.
- Limite conhecido: "próxima terça" numa segunda lida como 15/12 passa (o dia bate); barrá-la depende de decisão do owner. `dia_dito` só existe na rajada da busca; guardá-lo no pedido para turnos seguintes fica para outra entrega. Se R1/R53 reprovarem por 15/12, não é regressão deste PR.
