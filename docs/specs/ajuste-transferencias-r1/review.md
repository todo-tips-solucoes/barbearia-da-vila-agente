# Revisão: recuo da D2

Revisão do próprio diff contra os pilares do plano e contra os casos reais (175724, R61, 175681).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Um motivo que transfere direto seria uma porta para o modelo transferir sozinho de novo (C1), contra o pilar "nenhum campo do modelo decide a transferência". | A transferência só sai com prova do fluxo: a fala do turno cita outra pessoa (`cita_outra_pessoa`, derivado de `texto_cliente`, que vem do `Preparar`). Sem ela, vale a trava do `nao_resolvi`. Testado com o toque do 175724. |
| 2 | A prova é condição necessária, não suficiente: "quero marcar pro meu filho" (R6, só o dependente) também cita outra pessoa. | Aceito: o prompt diz que o pedido só do dependente segue a regra "Outra pessoa", e o pior caso é uma transferência a mais, sem escrita. |
| 3 | Vocabulário novo seria regra copiada. | Reusa o trecho que já tirava o serviço de outra pessoa do cabelo e barba, extraído para uma constante; a regex do cabelo e barba foi comparada com a antiga em 200 mil frases aleatórias, sem diferença. |
| 4 | "eu e meu pai" (sem "pro", "do") fica fora do vocabulário. | Limite aceito e registrado: a ferramenta manda oferecer a equipe numa pergunta e o sim transfere (`oferta_equipe_aceita`); custa uma pergunta. Ampliar o vocabulário mudaria também o cabelo e barba. |
| 5 | O resumo poderia levar dado pessoal ao registro. | O resumo vai só na resposta ao cliente (a equipe lê a conversa); a frase de abertura é fixa e `falhas_agente` recebe só `encaminhar_equipe\|duas_pessoas` ou `transferir_sem_sinal\|duas_pessoas`. |
| 6 | O resumo poderia citar o barbeiro pedido, inclusive o Jayme. | A orientação da ferramenta pede o resumo sem nome de barbeiro; o pedido do barbeiro que só a equipe agenda segue com `barbeiro_equipe` e as barreiras de código não mudaram. |
| 7 | Cliente sem cadastro: `barbeiro_equipe` pede o cadastro antes; `duas_pessoas` não. | Mantido de propósito: a equipe marca os dois e faz o cadastro junto; não segura a transferência. |
| 8 | Proposta pendente de turno anterior com a fala confirmando. | A espera do C6 (`confira_a_proposta`) vem antes e vale também para `duas_pessoas`, como para os outros motivos. |
| 9 | Turno de retorno da equipe. | `bvgSemRetransferir` tira a transferência, como para os outros motivos. |
| 10 | A regra antiga (um de cada vez) tinha um teste da barreira de saída do toque escrito para ela. | Removido junto com a regra: a barreira segue coberta pelos testes do toque que agenda. |

Fora do escopo desta frente: a medição do R61 no TESTE (tarefa de validação).
