# Dia da semana em código (M05)

Item M05 do mapa das melhorias de 10/12.

## O quê

1. Saída: o dia da semana escrito ao lado de um DD/MM ("sexta-feira (03/12)", "sábado, 12/12", "20/12 (segunda)") é reescrito pelo
   código (`bvCorrigirDiaSemana`, aplicada em `bvCompor` a cada mensagem); o dia nunca sai da conta do modelo. Data inválida fica como veio.
2. Entrada: `horarios_livres` com `data` cujo dia da semana contradiz o dia dito pelo cliente na mesma rajada não busca nada e devolve
   `dia_nao_bate` com a data certa (o próximo dia com esse nome, hoje incluído, como na linha de datas). O dia dito é derivado de
   `texto_cliente` por `bvDiaDito` (um só dia, sem data, sem "não/outro/hoje/amanhã", "segunda opção" não conta) e vai ao plano como
   `dia_dito`, fora de `BVG_CAMPOS`: o modelo não o informa.

## Fora do escopo

Prompt, nó, ciclo, consentimento, Jayme. Só restringe: nunca afrouxa barreira de escrita. "Próxima terça" que cai na semana seguinte,
com o dia batendo, não é tocada.
