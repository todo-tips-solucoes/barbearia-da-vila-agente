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
  pelo resumo, porque o pai já tem agendamento no dia. Daí as falas "Beleza! E o do meu filho? Pode ser duas horas depois do
  meu" e "Pode confirmar". A hora pedida para o filho existe por causa do limite do TESTE (abaixo).
- R62 usa contato simulado sem cadastro (`agenda: false`) e para no pedido de cadastro: não grava nada na Graces.

## Limite do TESTE: o mesmo horário do pai não é medível

No TESTE, toda escrita vai ao barbeiro de teste (`graces.js`, `redir` na fase 2), e a confirmação revalida o horário nesse
barbeiro (`/agenda/horarios-livres` e `/agenda/horarios` com `idProfissional` = barbeiro de teste). O agendamento do pai já
ocupa o barbeiro de teste. Por isso o do filho no mesmo horário sai `horario_indisponivel` (ou `ja_marcado`, M02, se o serviço e o início coincidem) na confirmação, mesmo com o
barbeiro real livre na busca. Conferido com o `bvgLivre` real (corte juvenil, 40 min): pai das 15:00 às 16:20, filho às
15:00 não cabe; às 17:00, cabe.

- O R61 não mede o mesmo horário. O cliente pede o do filho duas horas depois do dele, intervalo maior que os 80 min do
  cabelo e barba, e as duas escritas não se sobrepõem no barbeiro de teste, seja qual for a hora do pai. Fica o risco de a
  loja fechar antes (domingo, até as 16:00, com o pai depois das 13:40), o mesmo dos outros roteiros de "amanhã".
- "Logo depois do meu" foi descartado: o modelo não recebe a hora em que o do pai termina, e uma hora errada dentro do
  intervalo do pai cai no mesmo `horario_indisponivel`.
- A regra ganhou "se o cliente disse outro dia, horário ou barbeiro para o dependente, vale o que ele disse". Ao pé da letra,
  "hora igual à do titular" passava por cima do horário pedido pelo cliente, contra a regra "Quem escolhe é o cliente".
- O mesmo horário com outro barbeiro, o padrão da D2 sem hora pedida, fica para a observação em PROD.
- **O recuo automático da D2 não se decide por reprovação do R61 que venha do `horario_indisponivel` do barbeiro de teste.**
  Essa reprovação é do ambiente. Antes de contar uma reprovação para o recuo, confira na transcrição se a confirmação do
  filho falhou por `horario_indisponivel` num horário que se sobrepõe ao do pai.

## Riscos

1. **`mesmo_horario` contra a regra.** A orientação dessa ferramenta ("siga mesmo_horario antes de qualquer outra coisa",
   oferecer a equipe ou outro horário) contradiz a regra nova quando nenhum outro barbeiro tem a hora do titular. O R61 não
   busca a hora do titular (ver "Limite do TESTE"), então o caso só aparece em PROD, com a loja cheia. Se PROD mostrar o
   desvio, a correção em código é não montar o `mesmo_horario` na busca com `qualquer=true`. Fica fora desta frente: a
   tarefa pede só prompt, e o `mesmo_horario` nasceu do caso de 25/11.
2. **Esquecer o dependente.** Na mensagem seguinte ao agendado do titular, a linha "Ação concluída há pouco" pode levar a um
   "já está feito". A regra diz que um "ok" ali não é repetir o pedido. O R61 manda "E o do meu filho?", que é o que o cliente
   real faria. O caso de um "ok" seco fica para a medição em PROD.
3. **Variação do modelo.** Regra de prompt oscila: a orientação do projeto é medir de 6 a 8 vezes. Abaixo de 7/8 vale o recuo
   automático da D2, sem contar as reprovações do ambiente descritas em "Limite do TESTE".
