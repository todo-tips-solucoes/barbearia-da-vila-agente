# Revisão (M17)

| # | Achado | Tratamento |
|---|---|---|
| 1 | A chave nova é usada em dois upserts (`Aplicar` e `Persistir`); cancelar por idAgenda apagaria o lembrete das outras ocorrências. | Cancelamento do agente e `Irmas` restritos ao início (`bvgCancMsg`, filtros em `mc`, `me`, `rp`); sem início, por idAgenda. Coberto em Postgres descartável. |
| 2 | Com o índice antigo fora, o código anterior falha em toda chamada. | Ordem e SQL de volta no `plan.md`; aplicar e publicar na mesma sessão (owner). |
| 3 | Resposta da agenda com a mesma ocorrência duas vezes derrubaria o upsert. | Deduplicada em `bvMReconciliar` (teste). |
| 4 | Linha antiga sem `inicio` (legado). | Casa pelo idAgenda e não vira órfã nem reagendada. |
| 5 | Formato da série na `/agenda/completa` não medido; `graces_cliente_id` não preenchido. | Registrado como `shortcut` em `bvMReconciliar` e no `plan.md`. |
| 6 | Contato gêmeo (12 e 13 dígitos): a conciliação prefere o que falou por último; o convite não sai se o gêmeo pediu para parar ou recebeu convite em `dias_min`. | `Ler estado` ordenado; `gemeos` no `Reivindicar convite`; motivo `gemeo`. Fusão de contatos fica fora. |

## Revisão adversarial (10/12)

| # | Achado | Tratamento |
|---|---|---|
| 7 | Importante: remarcar e voltar ao horário original deixava o agendamento sem lembrete (a linha `reagendada` do horário original bloqueava a recriação). | Corrigido: a guarda "não recria" ignora `motivo = 'reagendada'` no `Aplicar`, no `Persistir` e em `bvMReconciliar`; o `Ler estado` passou a devolver `motivo`. Testes: ida e volta no Postgres descartável (`Aplicar` e `Persistir`) e em `mensagens.test.js`. |
| 8 | O ramo de uma ocorrência viva cancelava como `reagendada` sem o limite da janela. | Corrigido: o limite vale para as duas saídas. Série que cai de 2 para 1 ocorrência sai como `reagendada` (a nova linha nasce no mesmo `Aplicar`); o comentário foi corrigido, `orfa` é quando restam 2 ou mais ou a série some. Teste de linha fora da janela. |
| 9 | `recorrente: true` só nasce com duas ocorrências na janela. | Não corrigido: o formato da série na `/agenda/completa` não foi medido (já registrado como `shortcut`); marcar a primeira ocorrência exigiria atualizar a linha pendente. Medir em PROD antes de mexer. |
| 10 | Quem já foi tentado com o telefone cru de 12 dígitos ficou `cancelada/sem_cadastro` e não é reivindicado de novo nesta visita. | Não corrigido em código: reabrir é escrita em PROD (ordem do owner). Alcance pequeno: o gêmeo de 13 dígitos criado pela conciliação recebe o convite; quem não for coberto volta na visita seguinte. |
| 11 | Gêmeo gastava a rodada e 4 leituras da Graces. | Corrigido: `Pedir convite` encerra com `gemeo` antes das 3 leituras (a do cadastro já ocorreu); regra única em `bvMGemeo`, usada também no `Decidir convite`. Teste no nó renderizado. |

Verificação: CMD_LINT verde (381 testes Python) e `node --test` em cada `tests/*.test.js`. Não rodados: suíte, smoke e deploy (do owner).
