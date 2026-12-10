# Revisão (M17)

| # | Achado | Tratamento |
|---|---|---|
| 1 | A chave nova é usada em dois upserts (`Aplicar` e `Persistir`); cancelar por idAgenda apagaria o lembrete das outras ocorrências. | Cancelamento do agente e `Irmas` restritos ao início (`bvgCancMsg`, filtros em `mc`, `me`, `rp`); sem início, por idAgenda. Coberto em Postgres descartável. |
| 2 | Com o índice antigo fora, o código anterior falha em toda chamada. | Ordem e SQL de volta no `plan.md`; aplicar e publicar na mesma sessão (owner). |
| 3 | Resposta da agenda com a mesma ocorrência duas vezes derrubaria o upsert. | Deduplicada em `bvMReconciliar` (teste). |
| 4 | Linha antiga sem `inicio` (legado). | Casa pelo idAgenda e não vira órfã nem reagendada. |
| 5 | Formato da série na `/agenda/completa` não medido; `graces_cliente_id` não preenchido. | Registrado como `shortcut` em `bvMReconciliar` e no `plan.md`. |
| 6 | Contato gêmeo (12 e 13 dígitos): a conciliação prefere o que falou por último; o convite não sai se o gêmeo pediu para parar ou recebeu convite em `dias_min`. | `Ler estado` ordenado; `gemeos` no `Reivindicar convite`; motivo `gemeo`. Fusão de contatos fica fora. |

Verificação: CMD_LINT verde (381 testes Python) e `node --test` em cada `tests/*.test.js`. Não rodados: suíte, smoke e deploy (do owner).
