# Spec: "Outro dia com ele" busca sozinho os próximos dias

Decisão do owner (10/12/2026, "sigo as recomendações"): no toque em "Outro dia com ele" (oferta `decisao_sem_horario`), o agente busca sozinho os próximos dias do mesmo barbeiro e mostra o primeiro dia com horário, em vez de perguntar qual dia.

## Requisitos

- O item "Outro dia com ele" guarda a busca que falhou (data, agendamento, período, "a partir de"). Com `id_opcao` dele, `horarios_livres` refaz a busca para os próximos `graces.outro_dia_dias` dias (6), no mesmo plano e com as mesmas barreiras da busca de um dia.
- Serviço e barbeiro vêm do estado do servidor, nunca do modelo; os campos do modelo são ignorados. Se o cliente disse um dia, vale a busca comum desse dia.
- O primeiro dia com horário dentro do período pedido vira a lista (mesma cauda: oferta, `rec`, colado, busca). Dia fechado (400) é pulado; falha de outro tipo antes do achado fica registrada.
- Nenhum dia com horário: o agente diz até que dia olhou e a decisão volta sem "Outro horário no dia"; o item avança (o próximo toque parte do último dia visto). Nunca afirma "não tem" sem resposta da agenda.
- Cláusula pétrea: nenhum filtro nem barreira é removido ou copiado (Jayme, barbeiro de teste, cliente da equipe, `rec`, pacote, `lista_ja_definida`).
- `graces.outro_dia_dias` = 0 desliga: o item nasce como antes e o agente pergunta o dia.

## Fora de escopo

"Outro dia" genérico (todos os barbeiros consultados) e o da sequência de serviços: seguem perguntando o dia.
