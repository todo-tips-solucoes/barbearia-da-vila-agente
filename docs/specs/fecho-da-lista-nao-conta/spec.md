# O fecho fixo da lista não conta como a mesma pergunta

Decisão (a) do owner, 10/12, sobre o item "Latente" da seção 7.6 do plano pós-deploy de 08/12.

## O quê

1. `bvPerguntas` (e por ela `bvVezesDaPergunta`, `bvLaco`, `bvRepetePergunta`) ignora a frase que é um fecho fixo que o código acrescenta à lista em `bvCompor`: "Qual fica melhor pra você?", "Quer que eu já veja um horário pra você?" e "O que você prefere?".
2. Os três textos viram constantes (`BV_FECHO_LISTA`, `BV_FECHO_CONVITE`, `BV_FECHO_DECISAO`) usadas pelo `bvCompor` e pela contagem: uma fonte só, sem string duplicada.
3. A pergunta do modelo repetida continua contando; `bvVezesDaLista` e a terceira vez (`bvTerceiraVez`) não mudam.

## Fora do escopo

Mudar o laço, o prompt ou a lista. Config nova. Nó, ligação ou ciclo novo.
