# Plano (M17)

Sem config nova, sem nó novo, sem topologia nova, sem roteiro de suíte.

- `db/migrations/0022_chave_por_ocorrencia.sql`: cria o índice novo (`NULLS NOT DISTINCT`) e derruba o antigo.
- `shared/mensagens.js` `bvMReconciliar`: ocorrências vivas por idAgenda e início (a repetida na resposta entra uma vez); contato por `bvMCelular`; horário trocado = `reagendada`; ocorrência que sumiu = `orfa` (com o limite de sempre).
- `shared/graces.js` `bvgCancMsg`: o cancelamento leva o início da ocorrência.
- `bv-mensagens`: `Ler estado` (pré-filtro pelos 8 últimos dígitos e ordem pelo último que falou), `Reconciliar`, `Aplicar` (alvo novo; sai o registro `recorrente`), `Pedir cliente`, `Reivindicar convite` (`gemeos`), `Decidir convite`.
- `bv-graces` `Persistir` e `bv-confirmacao` `Irmas`: filtros por início.

## Ordem de aplicação (owner)
Fora do horário de atendimento, na mesma sessão: `migrar.py` (0022) e deploy com `bv-graces` primeiro, depois `bv-confirmacao` e `bv-mensagens`. Entre a 0022 e o deploy o código antigo falha em toda chamada (`no unique or exclusion constraint matching the ON CONFLICT`); o deploy só recusa a ordem inversa. Ensaiar no TESTE antes.

## Volta atrás
O código anterior exige o índice antigo, que não se recria com duas pendentes da mesma série e tipo. Antes de republicar a versão anterior:

```sql
UPDATE mensagens_agendadas m SET situacao = 'cancelada', motivo = 'orfa', atualizado_em = now()
 WHERE situacao = 'pendente' AND reservada_em IS NULL AND EXISTS (SELECT 1 FROM mensagens_agendadas o WHERE o.situacao = 'pendente'
   AND o.graces_agendamento_id = m.graces_agendamento_id AND o.tipo = m.tipo AND (o.inicio, o.id) < (m.inicio, m.id));
CREATE UNIQUE INDEX IF NOT EXISTS mensagens_agendadas_pendente_unico_idx ON mensagens_agendadas (graces_agendamento_id, tipo) WHERE situacao = 'pendente';
DROP INDEX IF EXISTS mensagens_agendadas_pendente_ocorrencia_idx;
DELETE FROM schema_migrations WHERE versao = '0022';
```
(Se sobrar pendente reservada duplicada, o `CREATE` falha: esperar a reserva acabar e repetir. Conferir o tipo de `versao` em `schema_migrations` antes do DELETE.)

## Riscos
Formato da série na `/agenda/completa` não medido (a ocorrência pode vir com id próprio no dia: a linha do id antigo é cancelada e a do novo é criada); a primeira conciliação cria de uma vez as linhas das séries da janela (lembrete já vencido não é criado); cancelamento do agente por início: linha com início diferente é cancelada pela conciliação em até 15 min.
