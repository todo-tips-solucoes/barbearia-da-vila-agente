# Revisão: apelidos do barbeiro que só a equipe agenda

Revisão do próprio diff contra os pilares do plano e contra os casos reais. O revisor independente da fase 1 e a validação no
TESTE (fase 3) vêm depois.

| # | Achado | Tratamento |
|---|---|---|
| 1 | O `Compor` passa o texto do agente ao `bvBarbeiroHumano` no turno de retorno. Com os apelidos, o cliente que se chama Jaime e é cumprimentado pelo nome ("Oi, Jaime!") também casa, e a resposta vira o texto fixo `retorno_sem_equipe`. | Aceito e marcado como `shortcut:` no código. O caso é raro: só o turno de retorno, e só com cliente de nome igual a um apelido. O efeito é uma resposta genérica, sem escrita e sem transferência. O mesmo já valia para cliente chamado Jayme. Tirar o nome do cliente do texto exigiria mexer no `jsCode` do `Compor`. Fica para quando aparecer em PROD. |
| 2 | "também chamado" no prompt colidia com a regra do `tambem_chamado` do `listar_barbeiros`, que manda seguir com o id do barbeiro. | O rótulo passou a ser "(apelidos: ...)". |
| 3 | Os apelidos no prompt podem levar o modelo a transferir no chamamento do 175066. | A regra ganhou a frase "O nome dito só para chamar alguém, como no cumprimento de quem confirma presença, não é pedido de horário com ele". O exemplo fica sem nome no código. Nenhum código transfere pela fala: `pediu_equipe` e `bvPediuPessoa` seguem falsos para essa frase, e há teste para isso. |
| 4 | Um barbeiro real de outro nome com apelido "Jaime" na Graces sumiria das listas. | É o efeito pedido, a favor da cláusula. Hoje nenhum barbeiro tem esse nome (`graces-api/06-dados-da-loja.md`). Novo barbeiro com esse nome exige tirar o apelido do config. |
| 5 | O modelo nunca passa nome de barbeiro às ferramentas, só `id_opcao_barbeiro`, e o Jayme nunca está na oferta. | O ganho em código vem dos nomes que a Graces devolve: um outro cadastro, o `profissional` do agendamento e do histórico. Também vem do texto do agente no retorno. No caso 175694, quem resolve é a regra do prompt, e quem mede é o R60. |
| 6 | O "Jaimao" é redundante com o "Jaimão" depois da normalização. | Mantido, como a tarefa pede. No prompt, mostra ao modelo a grafia sem acento. |

Segurança: nenhuma barreira foi removida. O filtro e as barreiras de escrita do Jayme só ficaram mais largas. Nenhum dado de cliente
vai a log nem a `falhas_agente`. Nenhuma decisão passa a depender de campo vindo do modelo nem da fala do cliente. Performance:
nenhuma chamada a mais à Graces nem rodada a mais do modelo. O prompt cresce cerca de 55 palavras. Escalabilidade: nenhum nó,
ligação ou ciclo novo, nenhuma migração. O parâmetro novo mora no config.
