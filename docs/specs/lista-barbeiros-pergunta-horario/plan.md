# Plano: lista de barbeiros sob pergunta de dia ou horário

- `workflows/shared/agente.js`: `bvAssuntoPergunta(texto)` devolve `barbeiro`, `horario` ou vazio; `bvListaCabe(tipo, texto)` é falso só
  para oferta de barbeiro sob assunto `horario`. O ponto que calcula `ids` em `bvCompor` passa a `[]` quando a lista não cabe
  (vale para bloco do modelo, `ofertaNova` e `repetePergunta`).
- `workflows/sub/entregar-rajada.json`, nó Compor: `corrida` e `vezes` viram constantes; `repete` ganha `!corrida` e `!escolheu_opcao`;
  `pendente` (oferta de barbeiro nunca enviada, pergunta de barbeiro) entra como `ofertaNova` só na chamada de `bvCompor`
  (`bvTerceiraVez` e `bvSemRepetir` seguem com a `ofertaNova` real).
- `scripts/suite-validacao.py`: `CONTATOS_LIVRES` ganha 470 a 479 (R69 passou dos 30 contatos).
- Testes, `tests/roteiros/r69.json` e `docs/roteiros-atendimento.md`.

Pilares: deduplicação (um ponto para as três entradas de lista); segurança (só tira lista da saída, nenhuma escrita, Jayme e barbeiro
de teste intactos); performance (regex sobre a resposta); escalabilidade (tabela de um par só, barbeiro e horário).
Rollback: republicar.
