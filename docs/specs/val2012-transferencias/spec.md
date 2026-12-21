# Spec: transferências, Jayme e vigia (validação de 20/12, frente 3)

Fonte: `relatorios/atendimentos/val-2012-c.md` e o consolidado da validação de 20/12. Decisões do owner de 20/12 ("sigo a sua recomendação"). Cláusula pétrea intacta: o agente nunca mostra nem agenda o Jayme, e na dúvida transfere. O item 14 (cliente do Jayme que aceita outro barbeiro vai para a equipe) não muda.

## Item 8 (C5, contato 1299): cliente do Jayme pelo corte da última visita
- **Problema.** `bvgMarcaEquipe` usava qualquer serviço da última visita. Uma barba feita com o Jayme, na visita em que o corte foi com o Rodrigo, marcou o cliente como do Jayme: 2 transferências e 3 h até a equipe marcar com o Rodrigo.
- **Regra.** Na última visita adulta com barbeiro conhecido:
  - quando há corte com barbeiro conhecido, só o corte decide (`bvEhCorte`, a mesma classificação do barbeiro de costume);
  - sem corte, ou com o corte sem barbeiro conhecido, decide qualquer serviço, como antes (na dúvida, transfere).
- **Serviço infantil ou juvenil.** Continua fora (16/12).

## Item 7 (C4, contato 278): "Ok" ao lembrete do horário com o Jayme não transfere
- **Problema.** O "Ok" ao lembrete virou `transferir_atendimento` com `barbeiro_equipe`. A ferramenta só barrava esse motivo na consulta (`so_consulta`).
- **Regra.** A ferramenta não transfere e devolve `responda_o_agendamento` quando todas as condições abaixo valem:
  - o motivo é `barbeiro_equipe`;
  - o fluxo não deu sinal de transferência;
  - o cliente tem agendamento futuro (com o Jayme quando a fala o cita);
  - a fala só confirma, agradece ou diz que vai (`so_confirma`, de `bvMSoAgradeceu` sobre `texto_cliente`, nunca do modelo);
  - a última fala do agente não era pergunta (`sinais.perguntou`, do fluxo, `bvPerguntou`). Em sessão nova, o `Preparar` olha a conversa anterior (a pergunta que o "sim" solto responde, a retomada, a recusa do lembrete), salvo com a confirmação de presença aberta (revisão B1);
  - todas as falas da sessão (`sinais.falas`) só confirmam ou agradecem: o pedido num turno anterior, ou sem as falas, transfere (revisão B1).
- **Resposta do modelo.** Uma frase curta ("combinado, te esperamos"), sem o nome do Jayme e sem oferecer horário com ele.
- **O que continua transferindo.** Marcar, remarcar, cancelar, mudar o horário, "não vou", pedir a equipe, o atraso e a falta de agendamento futuro.
- **Registro.** `transferir_sem_sinal|barbeiro_equipe`, com o code `responda_o_agendamento`.
- **Vocabulário de `bvMSoAgradeceu`** (também conserta o C3, 11041):
  - novas palavras de confirmação: "vou", "irei", "estarei", "lá", "aí", "pode deixar";
  - "Não, obrigado" vale como agradecimento;
  - os emojis de riso (rindo e chorando de rir) contam como fecho no agradecimento, mas não na presença digitada do lembrete (`bvMSimDigitado`, revisão M5: "Sim" com riso vai ao agente);
  - "não vou", "não vou poder", "vou atrasar", "vou ver e te falo" e "pode deixar marcado pra amanhã" continuam sendo pedido.

## Item 12 (C1, C11, C13): chamado encerrado no painel
- **Problema.** A recepção descartava o aviso `closed`. A transferência ficava aberta no banco, e o vigia reavisava a equipe de chamados que ela já tinha encerrado (6 de 7 avisos).
- **Regra.**
  - **Quando conta.** Só o aviso autenticado (token) do chamado na fila humana, com `sender` e `chamadoId` numérico (inteiro ou texto, como no `bvEquipe`; revisão M7), em `bvPainel` (`shared/rajada.js`):
    - `closed` com o retrato já encerrado (`ticketData.status = 'closed'`): encerrado;
    - `open` com o retrato aberto ou pendente: reaberto (revisão M3).
  - **Na recepção.** O `Registrar equipe` marca o contato daquele telefone e daquele chamado, se ainda estiver na fila humana: `fila_ultima_de = 'painel:<quem falou por último>'` (`cliente`, `equipe`, `fala` ou vazio), uma vez, com o registro `handoff|encerrado_painel`. O reaberto desfaz a marca (volta o valor guardado), com o registro `handoff|reaberto_painel`. `fila_interacao_em` não muda.
  - **No vigia.** O contato marcado entra na rodada seguinte, sem esperar o prazo nem a loja aberta e sem aviso à equipe (nem reaviso, nem 2º aviso, nem o `bvMParadoDaEquipe`). Fluxo:
    - o `Encerrar atendimento` só muda o chamado para a fila do agente, sem `status: 'closed'` (revisão M2: o chamado já encerrado não é encerrado de novo, sem risco de despedida repetida);
    - o `Gravar encerramento` fecha a transferência (`encerrado_por = 'vigia'`; o CHECK da 0019 não aceita outro valor, e o registro diz a origem);
    - com o cliente por último, o agente o retoma pelo turno de retorno (revisão I1: a equipe encerrou sem responder; o `bvMRetomaFila` segue calando o "obrigado"); o P9 (fala da equipe nas últimas 24 h sem transferência aberta) segue encerrando calado;
    - exceção (revisão I2): com motivo `barbeiro_humano*`, fecha calado (`bvMParadoDaEquipe`). No retorno a transferência é barrada e o agente diria "por aqui não consigo marcar"; a próxima mensagem do cliente transfere pela cláusula pétrea.
  - **Se o cliente escrever antes da rodada.** O `Upsert contato` troca a marca e o caminho de antes segue.
  - **Por que o chamado ainda muda de fila.** Sem isso, a próxima mensagem do cliente reabre o chamado na fila humana e o agente cala (S1, 16/12). Na medição, conferir que a chamada sem `status` não reabre o chamado nem manda nada ao cliente. Se mandar, a saída é não chamar o Chat Master para o chamado marcado, com o custo do S1.
- **O que fica de fora.**
  - O `closed` com o chamado pendente (fixture 24, envio agendado que não fechou nada).
  - O `closed` de outra fila (o do próprio vigia, que move o chamado para a fila do agente).
  - O `closed` sem token: continua só descartado.
- **Sem migração, sem nó novo, sem consulta a mais ao Chat Master.** A conferência do chamado na hora de reavisar não é necessária: o aviso já traz o retrato do chamado.
- **Chave.** `handoff.encerrado_painel`: ligada no TESTE e desligada em PROD até a medição (ver abaixo).

## Item 13 (C7, contatos 1299 e 3855): o vigia espera a resposta do cliente
- **Problema.** Com a equipe por último, o vigia encerrava 60 min depois, mesmo com a equipe esperando a resposta do cliente. A resposta caía no agente sem contexto: sessão nova, sem a pergunta da equipe.
- **Regra.**
  - Com transferência aberta, a equipe por último (`fila_ultima_de = 'equipe'`) e a fala dela depois do início da transferência, a conversa fica com a equipe por `handoff.espera_resposta_min` contados dessa fala (0 = desligada).
  - Passada a espera, encerra calado como antes.
  - O cliente que responde nesse tempo volta ao caminho de sempre: se ninguém responder, o retorno, que passa a ver a conversa desde a transferência (o `Montar retorno` recua `sessao_iniciada_em` até o início da transferência que o vigia acabou de encerrar, com teto de 24 h; revisão M1: sem chave, porque só alarga o histórico do retorno, e o teto impede que uma transferência antiga puxe a sessão dias para trás).
  - Durante a espera, o 2º aviso do cliente do Jayme também não sai (revisão M8).
  - `handoff.espera_resposta_min` vai até 1440 (revisão M4): o `Filas paradas` só lê a fala da equipe das últimas 24 h.
- **Chave.** `handoff.espera_resposta_min`: 1440 no TESTE e 0 em PROD até a medição.

## C2 (contato 11041): 2º aviso 24 h depois da última fala da equipe
- **Problema.** A fala da equipe só é lida nas últimas 24 h. Passado esse tempo, a conversa parecia sem resposta e o 2º aviso saía.
- **Regra.** Com a equipe tendo falado depois da transferência, o 2º aviso só sai com a fala dela nas últimas 24 h (pendente) ou com o cliente escrevendo nas últimas 24 h. Com a equipe calada desde a transferência, nada muda.

## Item 16 (F1: 11030, 1958): "outra pessoa" sem frieza
- **Texto.** O pedido do número de outra pessoa adulta deixa de ser uma pergunta seca e já oferece a equipe: "Para marcar para outra pessoa adulta, o melhor é ela mesma chamar a gente pelo número que está no cadastro dela, assim fica tudo certinho no nome dela. Se preferir, é só me falar que eu passo para a equipe, e ela resolve por aqui mesmo."
- **Barreira.** `transferir_atendimento` com `outra_pessoa` quando a fala do turno cita filho, filha ou criança (`crianca_no_turno`, derivado de `texto_cliente`; não a sessão inteira: "agora pro meu pai" depois do filho pede o número do pai) é recusado (`marque_por_este_numero`): o pedido só do filho segue no cadastro do titular (07/12) e duas pessoas são marcadas pelo agente (08/12). Pedido da equipe, a transferência já prometida (o número já foi pedido) e a fala que cita o barbeiro que só a equipe agenda (`cita_barbeiro_humano`) seguem como antes.

## R54 na suíte integrada (21/12): toque velho na opção já escolhida
- **Problema.** Com a busca direta (item 1 da frente 1), cada novo toque em "Qualquer barbeiro" na lista de barbeiros, já respondida, mandava de novo a lista de horários. Na terceira vez o `Compor` contava a mesma lista duas vezes (`bvTerceiraVez`) e o ramo `Laco?` transferia. O toque não poupava porque o título não está na oferta atual (`bvToques`).
- **Regra.** Toque velho (`bvToqueVelho`) é o turno em que todas as mensagens são o mesmo título de uma lista anterior, fora da oferta atual. Vale a lista mais nova que traz esse título, e uma fala do cliente já o escolheu nela. Uma lista mais nova com os mesmos títulos e sem resposta ("Cancelar mesmo" de outro agendamento) não é toque velho. Uma fala posterior que cita outro título da mesma lista ("na verdade pode ser qualquer barbeiro") desfaz a escolha. Ele poupa como o toque, no mesmo `poupa` de `bvSinaisTurno` e dentro do mesmo limite: só com a lista atual enviada uma ou duas vezes. Também não conta como aceite da oferta da equipe. O `Compor` não reenvia a lista atual com a pergunta repetida (`escolheu_opcao`). O `Preparar` diz ao modelo que a escolha é a mesma e que a lista enviada continua valendo; essa linha é do contexto do turno, não do `bvPrompt`. Outro título da lista velha segue como dado novo (`bvDadoNovo`). A lista atual enviada três vezes volta ao laço, e R30 e R38 não mudam.

## Fora do escopo (ver relatório)
C6 (regra do owner), C8 (re-transferência pela regra; o gatilho provável é o encerramento no painel, coberto pelo item 12), C9 (outra frente), C10 (retorno que confere se o horário já passou), C12 (rotina da equipe), C14 (duração do silêncio por fala da equipe, decisão do owner) e a limpeza das transferências antigas que seguem abertas (escrita em PROD).

## Prova
- `tests/graces.test.js` (1299 e 278).
- `tests/mensagens.test.js` (vocabulário).
- `tests/rajada.test.js` (`bvPainel`).
- `tests/test_workflows_agente.py` (o `Preparar` em sessão nova, B1; o toque velho do R54 pelo `Preparar` e pelo `Compor` renderizados, e R30 e R38).
- `tests/agente.test.js` (`bvToqueVelho`).
- `tests/test_transferencias_val2012.py` (Postgres descartável: recepção, vigia, retorno e C2).
- `tests/test_workflows_mensagens.py` (nós renderizados).
- Roteiros R121 e R122, escritos e ainda não rodados. O ramo do vigia não roda no TESTE (`handoff.encerrar_ativo` desligado).

## Medição antes de ligar em PROD
- **`encerrado_painel`.** No TESTE, transferir uma conversa da conexão 160 e encerrar o chamado no painel. Esperado: um `handoff|encerrado_painel` em `falhas_agente` e o contato com `fila_ultima_de` começando por `painel:`. Reabrir no painel: `handoff|reaberto_painel` e a marca desfeita. Se o aviso chegar com `ticketData.status` diferente de `closed`, a chave não faz nada. Condição para ligar a chave em PROD: uma sonda única da chamada exata (`updateAPI` com `ticketId`, `queueId` da fila do agente e `userId: null`, sem `status`) num chamado de teste da conexão 160 encerrado no painel, lendo depois o status, a fila e a conversa: o chamado segue encerrado, muda de fila e nada sai ao cliente. Se reabrir, o plano B é voltar a mandar `status: 'closed'` ou não chamar o Chat Master para o chamado marcado, com o custo do S1.
- **`espera_resposta_min`.** Ler PROD depois de ligar: transferências com a equipe por último que ficaram até 24 h, e as respostas do cliente que chegaram nesse tempo.
