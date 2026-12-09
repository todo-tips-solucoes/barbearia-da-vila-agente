# Spec: toque no retorno passa pelo resumo e retomada ignora a equipe

Origem: leitura pós-deploy de 08/12 (plano P4, frente F8, parte segura). Trilha completa (princípio II-bis).

## Problema

1. No turno de retorno do atendimento humano (o vigia devolve a conversa ao agente), um toque antigo numa lista de horários gravava direto na agenda, sem resumo. Provado em função pura; não visto em chamado real. O toque direto é consentimento dado a uma lista que o cliente viu horas antes, e a agenda pode ter mudado.
2. A retomada de agendamento abandonado (`Reivindicar retomadas`) tratava como "pergunta do agente" a última saída com `?`, inclusive quando quem falou foi a equipe (`equipe-<id>` em `mensagens.mensagem_id_canal`).
3. O vigia devolvia a conversa aos 30 min sem interação; a equipe fala com cadência maior.
4. `docs/infra.md` ainda citava `textos.fila_sem_resposta`, retirada em 25/11.

## Comportamento esperado

- Turno de retorno: `direto` e `toqueCadastro` ficam vazios; o toque cai no resumo com pedido de confirmação (nunca "agendado" sem o sim).
- Fora do retorno, o toque se comporta como hoje (constituição 5.0.0 e 5.1.0).
- Retomada: a última saída não pode ser da equipe.
- `handoff.encerrar_apos_min` = 60 nos dois ambientes (D12, owner, 08/12). A janela de `Montar retorno` (110 min) segue maior que o prazo.

## Fora do escopo

Nenhum nó, ligação, ciclo ou migração novo; nenhuma chamada nova. Sem roteiro novo: a prova é unitária e no TESTE por SQL em transação desfeita e por chamadas diretas ao modelo (plano P4).
