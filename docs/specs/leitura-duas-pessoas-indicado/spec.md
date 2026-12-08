# Leitura do pedido: indicado e duas pessoas

Frente F6 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, aprovada pelo
owner em 07/12). Causas C8 (decisão D2) e C9. Trilha completa.

> Em 08/12 a parte das duas pessoas (C8, D2) foi trocada pelo recuo aprovado (o R61 mediu 6 de 8 no TESTE): ver
> `docs/specs/ajuste-transferencias-r1/`. A regra do indicado (C9) segue como está.

## O quê

Duas regras novas no prompt do agente (`bvPrompt`, `workflows/shared/agente.js`), logo antes da regra "Outra pessoa", que
segue igual:

1. **Indicado ou marcado por alguém.** Quem diz que foi indicado por alguém, ou que pediu a alguém para marcar para ele, e
   escreve do próprio número é quem vai ser atendido. O agente segue o agendamento normal, com o cadastro dele se faltar, sem
   chamar `transferir_atendimento` e sem pedir o número de outra pessoa. Ter sido indicado não muda a regra "Outra pessoa":
   ela segue valendo se o cadastro deste número for de outra pessoa.
2. **Duas pessoas no mesmo pedido** (titular e dependente sem cadastro próprio, como pai e filho). O agente marca um de cada
   vez, os dois no cadastro do titular:
   - avisa que marca um de cada vez e começa pelo serviço do titular, até o agendamento dele sair;
   - só depois procura o serviço do dependente, sem juntar os dois em `id_opcoes_servicos`;
   - pergunta o horário preferido uma vez, em texto e sem lista de serviço ou de barbeiro junto;
   - na resposta em que o do titular fica agendado, não pergunta nada e diz que agora é a vez do dependente;
   - na mensagem seguinte, busca o do dependente com `horarios_livres` na mesma data, `qualquer=true` e a hora do titular, para
     achar o mesmo horário com outro barbeiro ou o mais próximo; se o cliente disse outro dia, horário ou barbeiro para o
     dependente, vale o que ele disse;
   - nunca troca nem cancela o agendamento do titular, e não oferece a equipe por falta de outro barbeiro no mesmo horário.

## Por quê

- **175681 (C9):** "fui indicado pelo X, pedi pra ele marcar pra mim, tem hoje às 19h?". O modelo leu como agendamento para
  outra pessoa e chamou `outra_pessoa`, que pede o número do cadastro de quem vai ser atendido. Resultado: 4h45 sem atendimento,
  e à tarde já não havia o horário das 19h.
- **175724 (C8, decisão D2):** pai e filho, com cabelo e barba do pai e corte do filho no mesmo dia. As ferramentas não
  agendam duas pessoas de uma vez: `id_opcoes_servicos` encadeia um serviço depois do outro e sai uma lista de horários por
  turno. A pergunta do horário saiu com uma lista de um serviço, e a conversa acabou transferida. O owner decidiu: um de cada
  vez, com as ferramentas atuais. Recuo automático do plano: se o roteiro medir abaixo de 7/8, a regra passa a ser transferir
  com o pedido montado, e a medição é refeita.

## Critérios

- `CMD_LINT` verde.
- Testes de texto do prompt com os dois casos reais, no `tests/agente.test.js`.
- Roteiros novos na suíte, com 8 repetições na fase de validação e mínimo de 7 aprovações:
  - **R61:** pai e filho até os dois agendados (duas escritas, nenhuma proposta pendente, sem transferência), com o do filho
    na hora que o cliente pede para ele (duas horas depois da do pai). O mesmo horário do pai não é medível no TESTE (ver
    `plan.md`, "Limite do TESTE");
  - **R62:** cliente indicado; o agente segue o agendamento sem pedir o número de outra pessoa e sem transferir.
- Nenhum nó, nenhuma rodada do modelo e nenhuma chamada à Graces a mais. Nenhuma migração. Nenhum dado de cliente em registro.
