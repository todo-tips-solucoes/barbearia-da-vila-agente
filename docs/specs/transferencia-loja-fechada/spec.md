# Transferência com a loja fechada

Decisão do owner (10/12/2026, "sigo as recomendações"): fora do horário de funcionamento, o texto de transferência troca
"Já já alguém te responde por aqui, tá?" por **"A equipe te responde assim que a loja abrir."** (texto exato aprovado).

## Requisitos
- FR-1: o texto da transferência para a equipe tem uma cabeça comum e uma cauda, escolhida pelo relógio de São Paulo.
- FR-2: o horário vem da config (`handoff.funcionamento`, chave 1 = segunda ... 7 = domingo; dia ausente = fechada); nenhuma chamada nova à Graces.
- FR-3: o eco do agente continua sendo reconhecido (`bvEquipe`): as duas variantes contêm `textos.encaminhar_equipe`, a agulha que o `Normalizar` do bv-recepcao já compara.
- FR-4: config malformada falha no `verificar-repo.py`, não em produção.

## Horário (config, igual nos dois ambientes)
Segunda 12h-22h, terça a sábado 8h-22h, domingo 8h-18h: o que o agente leu da Graces em 07/12 e 10/12. `graces-api/06-dados-da-loja.md` e
`informacaoes_barbearia.txt` (18/10) estão defasados e não foram alterados.

## Fora de escopo (perguntas ao owner)
1. Vigia: em PROD o chamado transferido é fechado 60 min depois (`handoff.encerrar_apos_min`), também à noite; contradiz a promessa. Frente própria, reusando `bvMLojaAberta`.
2. Feriados: seguem com "Já já" (shortcut registrado em `bvMLojaAberta`).
3. `textos.humano` (reserva do `Compor humano`) segue prometendo "em seguida".
