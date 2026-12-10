# Revisão: modelo de reserva nativo no nó Agente

Revisão do próprio diff contra os pilares. Revisor independente e provas no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | `needsFallback` sem a ligação no índice 1, ou dois modelos sem `needsFallback`, derrubam todo turno. | Os dois entram juntos; teste fixa `needsFallback`, índices 0 e 1 e exatamente dois `lmChatOpenAi`. |
| 2 | O `supplyData` da reserva roda em toda iteração: credencial ou parâmetro errado nela derruba todos os turnos. | Cópia do `Modelo` com a mesma credencial por placeholder; teste compara credencial, opções e `responsesApiEnabled`. |
| 3 | Retentativas somadas estourariam o teto do turno. | `maxTries` 2 e `maxRetries` 0; teste de orçamento: 61 s + Graces 15 s + contingência 34 s = 110 s, menor que 140 s. |
| 4 | Degradação silenciosa: o principal morre e tudo roda na reserva sem aviso. | Registro `agente|modelo_reserva` e alerta com 5 ou mais por hora. |
| 5 | O registro não pode contar como falha. | O `bv-alerta` conta só `motivo = 'agente_falhou'`; smokes filtram o motivo novo; sem migração (`motivo` é texto livre). |
| 6 | RISCO NÃO PROVADO: se `$('Modelo reserva').isExecuted` for verdadeiro mesmo sem uso da reserva (o `supplyData` roda em toda iteração), o registro e o alerta disparariam em todo turno. | Prova no TESTE antes do deploy (tarefa aberta). Se falhar, trocar o critério (p.ex. erro do principal na execução) em vez de subir assim. |
| 7 | Cadeia de falha: se o principal e a reserva falham, sobe o erro do principal e o turno cai na contingência; o registro sai com `contingencia`, e o `agente_falhou` segue contado. | Coberto na descrição; C13 continua valendo. |

Segurança: sem campo novo no cliente, sem PII (só motivo e operação fixos); Jayme, barbeiro de teste e as barreiras de escrita intactos. Performance: nenhuma chamada a mais quando o principal responde; pior caso menor que o anterior. Escalabilidade: sem nó `main`, ciclo, migração ou estado novo; uma subconsulta de contagem a cada 10 min no alerta.
