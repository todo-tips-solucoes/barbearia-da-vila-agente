# Revisão: "o primeiro" como escolha

| # | Achado | Tratamento |
|---|---|---|
| 1 | A fala poderia acionar a gravação direta. | A prova é só de `bvToqueDireto` (título exato); `bvEscolhaNaLista` com `direto` não usa o ramo novo; teste cobre. |
| 2 | Falso positivo em frase com outro dado ("o primeiro às 16h"). | Só casa a fala inteira, com até 64 caracteres; sobra qualquer palavra e o modelo decide. |
| 3 | "tanto faz", "qualquer um" passariam a escolher. | Não casam; testes cobrem. |
| 4 | Lista de remarcação pediria `agendar` e criaria agendamento a mais. | Item com `rec` manda `reagendar`. |
| 5 | Laço transferia quem escolheu "o primeiro". | `toque_com_id` inclui a fala; só poupa a terceira vez, como o toque. |

Segurança: nenhuma barreira de escrita, Jayme ou barbeiro de teste tocados. Performance: uma regex sobre a última mensagem, por turno. Escalabilidade: sem estado, nó ou ciclo novo. Duplicação: reaproveita `bvNomeBarb`, `bvNeutralizar`, `bvVezesDaLista`, `bvCorrida` e o helper `bvFerrEscolha` (ferramenta agendar ou reagendar), que o ramo do toque de remarcação também usa.

## Revisão adversarial (10/12)

| Achado | Tratamento |
|---|---|
| Lista `sequencia` (cabelo e barba, duas pessoas) não casava. | Vale `horario` e `sequencia`, como `bvToqueDireto`. |
| "Aberta" era só o estado guardado: corrida, resumo pendente, oferta nunca mostrada. | Exige corrida falsa e `bvVezesDaLista >= 1` (a lista desta oferta saiu). Sem "sim/ok/isso" na frente: "sim, o primeiro" depois de um resumo é a confirmação. |
| "o primeiro?" virava escolha; faltavam "marca/agenda o primeiro", "no primeiro". | Fala terminada em "?" não casa; verbos e "no/na" acrescentados. Rajada: só vale com uma mensagem no turno. |
| A linha não trazia a saída "siga o que ela devolver" nem o aviso de não chamar agendar na remarcação. | Acrescentados. |
| "qualquer um" entrou no prompt. | Retirado; o parêntese original voltou, com assert. |
| Decisão rec duplicada. | Helper `bvFerrEscolha`. |

shortcut: áudio transcrito (só `tipo` texto) e variação longa ficam com o modelo. Fora do diff e anterior: "pode ser o primeiro" passa em `bvgFalaConfirma`; com proposta pendente de outro horário não há barreira em código (item próprio, fora do escopo, não tocar a regra do sim).

## A provar pela sessão principal

O modelo seguir a linha (resumo, sem gravar) em 6 a 8 rodadas do R73; shortcut: só a fala inteira casa, variações longas ("pode ser aquele primeiro da lista mesmo, obrigado") ficam com o modelo.
