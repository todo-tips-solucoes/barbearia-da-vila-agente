# Revisão: leitura do pedido (indicado e duas pessoas)

Revisão do próprio diff contra o código real e contra os pilares do plano: deduplicação, segurança, performance e
escalabilidade. Cada conflito do texto novo com uma regra ou ferramenta existente foi conferido lendo o código ou rodando a
função.

| # | Achado | Tratamento |
|---|---|---|
| 1 | No turno do toque que grava direto, o `bvSaidaDoToque` troca a resposta inteira pelo aviso montado quando ela tem pergunta. Se o agente já perguntasse ali pelo dependente, a pergunta sumiria. | A regra manda o agendado do titular sair sem pergunta, e o dependente começa na mensagem seguinte. Rodei a função real: com a pergunta, troca; sem ela, o texto fica. O caso está fixado em teste. |
| 2 | A regra "Serviço que a loja não tem" manda procurar cada serviço antes do horário. A "Cabelo e barba" junta vários serviços em `id_opcoes_servicos`. As duas juntariam o filho no pedido do pai e, com dois `listar_servicos` no turno, repetiriam a lista errada do 175724. | A regra nova diz que essas duas valem para os serviços de uma mesma pessoa, nunca para juntar os dos dois. |
| 3 | Na mensagem seguinte ao agendado do titular, a linha "Ação concluída há pouco" e a regra "Ação já concluída" podem fazer um "ok" virar "já está feito". | A regra diz que um "ok" ali não é repetir o pedido. O R61 usa "Beleza! E o do meu filho?". O "ok" seco fica registrado como risco no `plan.md`. |
| 4 | Na hora do titular, o `horarios_livres` devolve `mesmo_horario` quando nenhum outro barbeiro está livre. A orientação dele manda oferecer a equipe ou outro horário e cita o `substitui_id_opcao_agendamento`. | A regra diz que essa hora é a do titular: nunca trocar nem cancelar o agendamento dele, e oferecer a lista sem oferecer a equipe. A correção em código fica registrada como risco 1 no `plan.md`: não montar o `mesmo_horario` na busca com `qualquer=true`. Fica fora desta frente, porque a tarefa pede só prompt e o `mesmo_horario` vem do caso de 25/11. No TESTE quase não ocorre, porque a escrita vai para o barbeiro de teste. |
| 5 | A regra "Barbeiro" usa `qualquer=true` só quando o cliente diz que tanto faz. | A D2 pede o mesmo horário com outro barbeiro. A regra nova abre a exceção só para o dependente, salvo se o cliente pediu um barbeiro para ele. |
| 6 | Consentimento: o agendamento do dependente pode sair sem o sim? | Não sai. O titular já tem agendamento no dia, então o `bvgNaJanela` tira o toque direto, e o `pedido.direta` impede uma segunda escrita direta no mesmo turno. O do dependente passa sempre pelo resumo e pelo sim do cliente. Conferido no `graces.js`; nenhuma barreira foi tocada. |
| 7 | Cláusula do Jayme. | Não muda: a busca com `qualquer=true` já exclui os barbeiros que só a equipe agenda, e a regra "Barbeiro" segue igual. |
| 8 | A frente F1 edita as linhas seguintes do prompt. | As linhas novas foram inseridas sem editar nenhuma existente. A "Outra pessoa", intacta, separa as duas mudanças: o diff do `agente.js` só tem linhas `+`. |
| 9 | O sinal `pediu_equipe` da fase 0 é largo: "pedi pra alguém marcar pra mim" acende, porque "alguém" está no vocabulário. Com a F1 (a), essa frase autorizaria a transferência pelo `nao_resolvi`. | A frase real ("pedi pra ele marcar") não acende, e o teste fixa isso. A regra do prompt manda não transferir. Fica o aviso para o integrador e a F1: a variante com "alguém" depende só do prompt. |
| 10 | Performance: o prompt cresce cerca de 2,4 mil caracteres em todo turno. | Nenhuma rodada do modelo nem chamada à Graces a mais. O custo de tokens entra na medição da fase 3 (teto de 3 vezes a base). |
| 11 | Os roteiros dizem "amanhã", e não "hoje" como no caso real. | Todos os roteiros com horário da suíte usam "amanhã": com "hoje", o resultado dependeria da hora da rodada. O comportamento medido é o mesmo. A escolha está registrada no `plan.md`. |
| 12 | O `test_ids_unicos_e_em_sequencia` espera R1 a R53 seguidos de R61 e R62. As marcas de agenda, `handoff`, escritas e pendentes estão nas mesmas linhas que as outras frentes editam. | O integrador junta tudo (R1 a R62) ao mesclar as frentes. Roteiros sem agenda: 26, dentro dos 30 contatos simulados; com os das outras frentes, o integrador confere esse teto. |

Segurança: nenhum código executável mudou, nada novo vai a registro, e os roteiros não têm nome real nem telefone (o "Marcos"
é fictício). Escalabilidade: nenhum nó, ligação, estado novo ou migração.
