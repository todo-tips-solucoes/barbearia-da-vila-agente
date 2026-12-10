# Revisão

| # | Achado | Tratamento |
|---|---|---|
| 1 | Segundo predicado de "agendamento do cliente no horário". | Reusa `bvgNova`, o mesmo do toque idempotente, numa chamada só. |
| 2 | Pode liberar escrita? | Não: `ja_marcado` termina sem POST; a recusa do toque termina antes do resumo. Regra do sim e prova do toque intactas. |
| 3 | `ja_marcado` só vale em `agendar` sem `meta.direta` e com `idCliente` (a agenda é `resps[1]`); sem agenda lida, segue `horario_indisponivel` como antes. | Mantém o comportamento anterior. |
| 4 | A prova do toque só existe em turno feito só de toques numa mesma opção (`bvToqueDireto`); a recusa só dispara quando o id do modelo difere dessa opção única. | A nova chamada com o id tocado grava direto pela regra de 04/12; toque em A e B digitado no mesmo turno não gera prova e não recusa. |
| 5 | Troca de serviço (`antigo`) e proposta pendente (`hp`) não passam pela recusa. | Fora do escopo; o toque direto já exclui a troca. |

Performance: nenhuma chamada nova. Escalabilidade: sem estado. Jayme e barbeiro de teste intactos.

## Revisão adversarial (10/12)

- `ja_marcado` agora vale para qualquer serviço no mesmo barbeiro e início quando o horário está ocupado (174868).
- Orientação abre a saída para pedido de outra pessoa (D1/D2): no TESTE a segunda pessoa com o mesmo serviço e início cai em `ja_marcado` em vez de `horario_indisponivel`; os planos `leitura-duas-pessoas-indicado` e `duas-pessoas-agente-marca` citam os dois códigos no limite do TESTE.
- Recusa do toque também na sequência, com registro `graces|toque_outro_horario`. `toque_cadastro` fora do escopo.
- R75 ganhou o sim ao segundo resumo.
