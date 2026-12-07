# Revisão: transferência com sinal

Revisão do próprio diff contra os pilares do plano (deduplicação, segurança, performance, escalabilidade) e contra os casos reais.
O revisor independente da fase 1 e a validação no TESTE (fase 3) vêm depois.

| # | Achado | Tratamento |
|---|---|---|
| 1 | A trava do `nao_resolvi` recusaria orientações de ferramenta que mandavam transferir direto (`agendamento_nao_encontrado`: "se ele confirmar que o horário existe, chame transferir_atendimento com motivo nao_resolvi"), sem sinal na fala. | A orientação passa a mandar perguntar se ele quer a equipe e transferir com o aceite (a oferta em pergunta acende `oferta_equipe_aceita` no turno seguinte). A do `mesmo_horario` já pergunta. |
| 2 | Motivo desconhecido vira `nao_resolvi` no `bvGNormalizar`; um pedido do barbeiro que só a equipe agenda com motivo inventado ficaria preso na trava (cláusula do Jayme). | A recusa orienta chamar de novo com `barbeiro_equipe` quando é esse o caso; o motivo vazio continua `barbeiro_equipe` e transfere sem sinal, e as barreiras em código do Jayme (busca, fase 1, fase 2) não mudaram. |
| 3 | A espera da proposta podia prender o pedido da equipe num laço de ferramentas, se a execução não andar (proposta recusada sem mudar de estado). | Uma vez por turno (`pedido.transferir_depois`): a segunda chamada do turno transfere sempre. |
| 4 | O "sim" à lista "Remarcar / Cancelar mesmo" não cancela na fase 2; a primeira versão mandava executar e a fase 2 recusava, gastando a confirmação. | `confirma` reproduz a regra da fase 2 (sem `sim_basta`, só o cancelamento dito); nesse caso a transferência sai e a proposta fica pendente, como antes. |
| 5 | O sim que cruzou com a resposta não era ao resumo. | A espera não vale com `corrida`. |
| 6 | `texto_cliente` na transferência é campo novo numa ferramenta (19/11: campo novo travou a chamada ao modelo). | Expressão do fluxo, fora do `$fromAI`, como nas outras cinco ferramentas; o teste que confere que o modelo só preenche `motivo` segue verde. O texto é apagado no `bvGNormalizar`; só os booleanos seguem. |
| 7 | `Date.parse(recebida_min) > Date.parse(em)`: `em` vem do relógio do n8n e `recebida_min` do Postgres. | Mesmo servidor (stack `bv`); entre o pedido e a resposta há a resposta gravada e o tempo de leitura do cliente (segundos). Sem `em` ou sem sinais, nada prova a resposta e o número é pedido de novo (lado conservador). |
| 8 | A oferta da equipe em pergunta, com a mesma lista já enviada duas vezes, vira transferência no ramo `Laco?` (decisão de 24/11), inclusive depois da recusa nova. | Mantido: é a regra do owner para a oferta sem resposta. A recusa põe "siga o atendimento" antes da oferta, e a lista de um serviço só (causa C5, frente F4) deixa de repetir a lista no caso 175724. |
| 9 | Pedido de pessoa reconhecido antes do modelo (`bvPediuPessoa`) junto com o sim a um resumo transfere sem executar a proposta. | Limite aceito: o ramo `Limite?` não passa pelo modelo, e mudá-lo pediria topologia nova em torno do `Agente` (armadilha de 21/11). Registrado no plano e em `docs/melhorias-atendimento.md`. |
| 10 | r57 (mensagem cruzada depois do pedido do número). | A suíte manda um turno por vez e espera a resposta; não simula a corrida. Coberto por teste unitário (175681) e o r57 não foi criado, como a tarefa prevê. |

Segurança: nenhum dado de cliente nas marcas (`turno`, `motivo`, `em`, `transferir_depois`) nem em `falhas_agente` (só códigos; o
alerta conta só `agente_falhou`). Nenhuma escrita nova: a espera só manda o modelo usar a confirmação que a fase 2 já aceitaria, e a
fase 2 confere a fala de novo. A cláusula do Jayme e as barreiras de escrita não foram tocadas. Performance: nenhuma chamada a mais
à Graces; a espera custa uma chamada de ferramenta a mais no turno, só no caso raro do sim junto com a transferência.
Escalabilidade: nenhum nó, ligação ou ciclo novo; estado em `conversas.pedido`; nenhuma migração; nenhum parâmetro novo.
