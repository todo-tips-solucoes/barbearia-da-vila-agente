# O fecho fixo da lista não conta como a mesma pergunta

Decisão (a) do owner, 10/12, sobre o item "Latente" da seção 7.6 do plano pós-deploy de 08/12.

## O quê

1. `bvVezesDaPergunta` (e por ela a linha do `bvLaco`) não conta a última pergunta quando ela termina num fecho fixo que o código acrescenta à lista em `bvCompor` ("Qual fica melhor pra você?", "Quer que eu já veja um horário pra você?", "O que você prefere?"): devolve 1. O fecho fica na sequência de `bvPerguntas`, então ainda quebra o "seguidas" (`[q, lista+fecho, q]` = 1). Casa pelo fim da frase, porque o `bvCompor` cola o fecho sem ponto quando o texto do modelo não fecha frase.
2. Os três textos viram constantes (`BV_FECHO_LISTA`, `BV_FECHO_CONVITE`, `BV_FECHO_DECISAO`) usadas pelo `bvCompor` e pela contagem: uma fonte só, sem string duplicada.
3. `bvPerguntas`, `bvRepetePergunta`, `bvTerceiraVez`, `bvPerguntaAberta`, `bvContextoFeita` e `bvVezesDaLista` não mudam. A pergunta do modelo repetida em blocos consecutivos continua contando.

## Fora do escopo

Mudar o laço, o prompt ou a lista. Config nova. Nó, ligação ou ciclo novo.
