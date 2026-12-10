# Textos decididos em código (M04, 10/12)

Quatro textos que o código decide e que saíam errados nos atendimentos reais de PROD (análise de 02/12, achados 5 e 13).

- **"mto obrigado"** não encerrava calado a fila humana e o vigia retomava. `mto` e `mt` entram como apoio do agradecimento: só fecham junto de uma palavra de agradecimento ("mto cedo" e "mto obrigado, e amanhã?" seguem pedindo resposta).
- **"Oi!" colado** (22 + 18 vezes): a resposta ao lembrete (24 h ou 1 h) ou ao convite de volta abria com "Oi!". Se a barbearia falou primeiro (`bvLojaFalouPrimeiro`), a primeira resposta da sessão não leva "Oi!".
- **Convite depois de "está feito"**: o convite do K5 saía depois de "seu agendamento está feito, R$ 85". `BV_ESTA_FEITO` conta como escrita feita só no K5 (fora de `BV_ESCRITA_FEITA`, que alimenta as barreiras de afirmação).
- **"2ª vez" no lembrete**: `bvMServicos` mostrava o nome cru ("corte adulto 2º vez", apagado pela equipe). O sufixo sai do texto do lembrete (`bvSemSegundaVez`); o padrão vive em `shared/texto.js`, usado por `agente.js` e `mensagens.js`.

Fora de escopo: capitalização do nome do barbeiro no lembrete (M16). Nenhuma regra de escrita, Jayme ou topologia muda.
