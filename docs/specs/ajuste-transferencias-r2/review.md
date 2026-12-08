# Revisão: rodada 2

Revisão do próprio diff contra os pilares do plano e os casos (R6, R61, 175724, 175681).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Só trocar a frase deixa aberto o achado 2 da rodada 1: "pro meu filho" passa na prova do `duas_pessoas` e transferiria direto. | A prova passa a exigir quem escreve e a outra pessoa (`cita_duas_pessoas`); a decisão sai dos dados da fala, não do modelo. Transferir fica mais restrito, nunca mais solto. |
| 2 | Vocabulário de quem escreve curto demais: "meu filho e eu queremos" fica fora. | Limite aceito: sem a prova, vale a trava do `nao_resolvi` (oferecer a equipe; o sim transfere). Custa uma pergunta, sem escrita. |
| 3 | Falsos positivos de quem escreve: "e eu levo ele", "pra mim um horário pro meu filho", "às duas", "sou a mãe dele". | Fora do vocabulário por construção ("e eu" só no fim da frase ou com "também"; "mim" só com "e" ou "também"; "dois" só no masculino; pai e mãe só com artigo, sem "meu"); cada um tem teste. |
| 4 | O pedido de equipe do cliente não pode ser bloqueado. | `pediu_equipe`, `oferta_equipe_aceita`, laço e `origem: "fluxo"` seguem transferindo qualquer motivo, `duas_pessoas` inclusive (teste existente). |
| 5 | Dado de cliente no registro. | A recusa grava só `transferir_sem_sinal\|duas_pessoas`; a frase nova da orientação é fixa (teste). |
| 6 | O vocabulário da outra pessoa é compartilhado com o cabelo e barba. | `BVG_OUTRA_PESSOA` não muda; a constante nova só entra na prova da transferência. |
| 7 | Jayme e barreiras de escrita. | Não tocados. |

Fora do escopo desta frente: a medição do R6 e do R61 no TESTE (tarefa de validação).
