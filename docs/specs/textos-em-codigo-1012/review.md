# Revisão

- Dedup: o padrão do "2ª vez" existe uma vez só (`texto.js`, com `°` incluso); `agente.js`, `graces.js` e `mensagens.js` o usam (a cópia de `graces.js` foi trocada por `bvSemSegundaVez`).
- Segurança: nenhuma barreira de escrita, de Jayme ou do barbeiro de teste tocada. `BV_ESCRITA_FEITA` não mudou (só o K5 olha "está feito").
- Risco do encerramento calado: `mto`/`mt` só apoiam; sem palavra de agradecimento, `?`, dígito ou palavra fora das listas, o vigia retoma como antes.
- Risco do "Oi!": com confirmação aberta ou lembrete recente, quem manda "Oi" depois não ouve "Oi!" do agente; a resposta segue o assunto.
- Performance e escala: neutras (uma regex e um teste de lista por turno).
- Deploy: `texto.js` é expandido dentro de `agente.js` e `mensagens.js`; nos nós que incluem os dois, a declaração `function` repetida é válida.
- Pendências conhecidas: (a) o "Oi!" colado depois de lembrete já respondido ("Confirmar") exigiria um campo novo no `Ler contexto`; fica de fora. Os 18 casos de conversa retomada só são cobertos quando a retomada é mais nova que a última fala do cliente; o restante não foi provado. (b) Com o convite recente (3 dias), `bvSaudar` apaga também o cumprimento do modelo em sessão nova: efeito aceito, igual ao do lembrete.
