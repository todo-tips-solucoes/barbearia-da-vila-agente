# Revisão: "o primeiro" como escolha

| # | Achado | Tratamento |
|---|---|---|
| 1 | A fala poderia acionar a gravação direta. | A prova é só de `bvToqueDireto` (título exato); `bvEscolhaNaLista` com `direto` não usa o ramo novo; teste cobre. |
| 2 | Falso positivo em frase com outro dado ("o primeiro às 16h"). | Só casa a fala inteira, com até 64 caracteres; sobra qualquer palavra e o modelo decide. |
| 3 | "tanto faz", "qualquer um" passariam a escolher. | Não casam; testes cobrem. |
| 4 | Lista de remarcação pediria `agendar` e criaria agendamento a mais. | Item com `rec` manda `reagendar`. |
| 5 | Laço transferia quem escolheu "o primeiro". | `toque_com_id` inclui a fala; só poupa a terceira vez, como o toque. |

Segurança: nenhuma barreira de escrita, Jayme ou barbeiro de teste tocados. Performance: uma regex sobre a última mensagem, por turno. Escalabilidade: sem estado, nó ou ciclo novo. Duplicação: reaproveita `bvNomeBarb`, `bvNeutralizar` e a linha do toque.

## A provar pela sessão principal

O modelo seguir a linha (resumo, sem gravar) em 6 a 8 rodadas do R73; shortcut: só a fala inteira casa, variações longas ("pode ser aquele primeiro da lista mesmo, obrigado") ficam com o modelo.
