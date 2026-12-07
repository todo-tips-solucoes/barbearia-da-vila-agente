# Sinais do turno num lugar só

Fase 0 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, aprovada pelo owner
em 07/12). Trilha completa.

## O quê

Uma função, `bvSinaisTurno` (`workflows/shared/agente.js`), calcula uma vez por turno, no nó `Preparar` do `entregar-rajada`,
os sinais que as próximas correções usam para decidir uma transferência. O resultado vai ao `bv-graces` pelo fluxo, no campo
`sinais` (JSON), como o `toque` já vai. O modelo nunca o preenche.

| Sinal | Significado |
|---|---|
| `corrida` | a mensagem nova chegou antes de a última resposta ser gravada (`bvCorrida`) |
| `toque_com_id` | toque na lista resolvido para um id certo; o toque num título repetido não conta |
| `poupa` | o toque com id poupa a terceira vez do laço (o `escolheu_opcao` de sempre) |
| `oferta_equipe_aceita` | a última mensagem do agente ofereceu a equipe em pergunta (`bvOfereceEquipe`) e a fala, que chegou depois dela, não é vazia e não nega (plano, seção 3, item 2; largo de propósito: só autoriza) |
| `pediu_equipe` | a fala cita equipe, atendente, pessoa, humano, gerente ou recepção (vocabulário do `bvPediuPessoa`, sem exigir a mensagem inteira) |
| `laco_ativo` | a linha do laço (`bvLaco`) sai neste turno |
| `recebida_min` | a chegada da primeira mensagem do turno (ISO) |

Quem recebe: a `Ferramenta transferir_atendimento` (sinais do `Preparar`) e o `Transferir por limite` (ramos `Limite?` e
`Laco?`), que acrescenta `origem: "fluxo"`. No `bv-graces`, `i.sinais` sai do `bvGNormalizar` sempre como objeto (inválido
ou ausente vale `{}`), ainda sem uso.

## Por quê

O `jsCode` do `Preparar` é uma linha só no JSON. As frentes seguintes (transferência, homônimos, laço) mexeriam nele em
paralelo, com conflito certo. Com os sinais num lugar só, elas editam só arquivos `.js`, e cada regra deixa de recalcular os
sinais por conta própria.

## Mudança de comportamento (uma só)

O `poupa` passa a usar `toque_com_id` (causa C3, chamado 175695): dois cadastros com o mesmo nome viravam dois itens iguais
na lista, o toque não tinha id certo, mas desligava o laço; a lista saiu três vezes e o laço transferiu no "Oi". Agora só o
toque com id poupa o laço. Todo o resto do turno sai igual.

## Critérios

- `CMD_LINT` verde; testes com os casos reais (175695 toque ambíguo, 175724 toque com id, oferta da equipe aceita e negada,
  mensagem cruzada, "Poderia me contatar com a equipe?").
- Nenhum nó, ligação ou rodada do modelo a mais; nenhuma chamada a mais à Graces; nenhuma migração.
- Nenhum dado de cliente nos sinais (só booleanos e uma hora).
