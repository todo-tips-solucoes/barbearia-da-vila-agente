# Revisão: o fecho fixo da lista não conta

| # | Achado | Tratamento |
|---|---|---|
| 1 | Se o modelo escrever exatamente o fecho ("Qual fica melhor pra você?", o exemplo do prompt), a frase também não conta. | Aceito: é indistinguível do fecho no histórico. O laço de lista repetida (`bvVezesDaLista`, 2 listas) segue valendo e cobre o caso. |
| 2 | `textos.pergunta_lista` e `textos.convite_agendar` da config, se trocados, não entrariam no filtro. | Não existem em `config.js` hoje; `shortcut` comentado no código. Trocar exige passar a config ao `bvPerguntas`. |
| 3 | Duplicação das strings. | Removida: o `bvCompor` e a contagem leem as mesmas constantes. |

Segurança: nenhuma barreira de escrita, Jayme ou barbeiro de teste tocados. Performance: um `includes` em 3 itens por frase.
