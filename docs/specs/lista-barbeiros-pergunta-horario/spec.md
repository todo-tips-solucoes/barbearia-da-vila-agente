# Lista de barbeiros não acompanha pergunta de dia ou horário

P5 do plano de correções pós-deploy de 08/12 (causas C1 e C2). Trilha completa.

## O quê

1. A lista de barbeiros não sai sob pergunta de dia ou horário (`bvListaCabe`, ponto único dos ids da lista em `bvCompor`).
   Olha todas as perguntas do texto: fica se alguma fala de barbeiro, profissional, "quem", "com qual" ou "qual deles"; cai só
   se alguma liga qual, quais ou que a dia, horário, hora ou data (ou diz "quando"). Outros tipos de oferta e texto sem pergunta
   ficam como hoje.
2. A lista retirada não se perde: oferta de barbeiro nunca enviada com pergunta de barbeiro conta como nova no Compor.
3. `repete` do Compor ganha `!corrida && !Preparar.escolheu_opcao`; `bvCorrida` vira uma constante, usada também no laço.

## Fora

Nenhum nó, ligação ou ciclo novo; nenhuma migração; nenhuma chave nova; nenhuma chamada nova à Graces, ao Chat Master ou ao modelo.

## Critérios

- Casos sintéticos no padrão dos 14 textos observados (sem dado de cliente) em `tests/agente.test.js`.
- Dois turnos, toque e corrida no Compor em `tests/test_workflows_agente.py`.
- R69 no TESTE: no mínimo 7 de 8; R38 e R30 em 6 repetições cada, com a transferência na terceira vez igual.
