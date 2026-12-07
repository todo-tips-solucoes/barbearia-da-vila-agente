# Plano: leitura do pedido (indicado e duas pessoas)

## Como

1. `workflows/shared/agente.js`, `bvPrompt`: duas linhas novas, inseridas entre "Cabelo e barba juntos" e "Outra pessoa",
   sem editar linha existente. A frente F1 mexe nas linhas seguintes ("Agendamento que já existe", "Sem laço" e a da
   transferência). Com a "Outra pessoa" intacta entre as duas mudanças, o merge não conflita.
2. Só o prompt, como pede a tarefa. As barreiras de código continuam valendo do mesmo jeito:
   - toque que grava direto;
   - sim antes da escrita;
   - cláusula do Jayme;
   - `pediu_numero`, que a F1 corrige.
3. A regra das duas pessoas se ajusta ao código existente, lido e testado com as funções reais:
   - **Agendado do titular sem pergunta.** No turno do toque que grava direto, o `bvSaidaDoToque` troca a resposta inteira pelo
     aviso montado dos dados quando ela tem pergunta. Se o agente já perguntasse ali pelo dependente, a pergunta sumiria. Por
     isso o dependente começa na mensagem seguinte do cliente. O comportamento está fixado num teste.
   - **Busca do dependente com `qualquer=true` e a hora do titular.** Com outro barbeiro livre nessa hora, o
     `horarios_livres` devolve `horario_pedido_livre`, e o `agendar` sai com o resumo. O aviso `ja_tem` é o do titular, e o
     prompt manda dizer que esse agendamento é do dependente. O resumo e o sim continuam obrigatórios: a janela de 3 dias tira o
     toque direto, porque o titular já tem agendamento no dia.
   - **Hora do titular sem outro barbeiro.** O `horarios_livres` devolve `mesmo_horario`, que orienta a oferecer a equipe ou
     outro horário. O prompt diz que, nesse caso, isso é o horário do titular e manda oferecer a lista. Ver o risco 1.
4. Roteiros `tests/roteiros/r61.json` e `r62.json`, as marcas deles em `tests/test_suite_validacao.py` e as linhas na tabela
   de `docs/roteiros-atendimento.md`. A contagem da linha "Só vale a rodada completa" fica para o integrador, que junta
   R54 a R60 das outras frentes.

## Escolhas nos roteiros

- O pedido real dizia "hoje". Nos roteiros vai "amanhã", como em todos os roteiros com horário da suíte: com "hoje", o
  resultado dependeria da hora em que a rodada roda, porque à noite não há horário. O comportamento medido é o mesmo.
- R61 usa o cliente de teste sem agendamentos (`cliente_limpo`). O toque no horário do pai grava direto, e o do filho passa
  pelo resumo, porque o pai já tem agendamento no dia. Daí as falas "Beleza! E o do meu filho?" e "Pode confirmar".
- R62 usa contato simulado sem cadastro (`agenda: false`) e para no pedido de cadastro: não grava nada na Graces.

## Riscos

1. **`mesmo_horario` contra a regra.** A orientação dessa ferramenta ("siga mesmo_horario antes de qualquer outra coisa",
   oferecer a equipe ou outro horário) contradiz a regra nova quando nenhum outro barbeiro tem a hora do titular. No TESTE,
   a escrita vai para o barbeiro de teste, e o barbeiro real continua livre, então o R61 quase sempre cai no
   `horario_pedido_livre`. O caso só aparece em PROD, com a loja cheia. Se a validação ou PROD mostrarem o desvio, a correção
   em código é não montar o `mesmo_horario` na busca com `qualquer=true`. Fica fora desta frente: a tarefa pede só prompt, e
   o `mesmo_horario` nasceu do caso de 25/11.
2. **Esquecer o dependente.** Na mensagem seguinte ao agendado do titular, a linha "Ação concluída há pouco" pode levar a um
   "já está feito". A regra diz que um "ok" ali não é repetir o pedido. O R61 manda "E o do meu filho?", que é o que o cliente
   real faria. O caso de um "ok" seco fica para a medição em PROD.
3. **Variação do modelo.** Regra de prompt oscila: a orientação do projeto é medir de 6 a 8 vezes. Abaixo de 7/8 vale o recuo
   automático da D2.
