# Revisão: o fecho fixo da lista não conta

| # | Achado | Tratamento |
|---|---|---|
| 1 | Se o modelo escrever exatamente o fecho ("Qual fica melhor pra você?", o exemplo do prompt), a frase também não conta. | Aceito só na contagem de `bvVezesDaPergunta`; `bvTerceiraVez` e `bvRepetePergunta` não mudam, então a terceira vez em texto ainda transfere e a segunda reanexa a lista. `bvVezesDaLista` segue valendo. |
| 2 | `textos.pergunta_lista` e `textos.convite_agendar` da config, se trocados, não entrariam no filtro. | Não existem em `config.js` hoje; `shortcut` comentado no código. Trocar exige passar a config ao `bvPerguntas`. |
| 3 | Duplicação das strings. | Removida: o `bvCompor` e a contagem leem as mesmas constantes. |

Segurança: nenhuma barreira de escrita, Jayme ou barbeiro de teste tocados. Performance: um `includes` em 3 itens por frase.

## Revisão adversarial (10/12)

O filtro em `bvPerguntas` foi movido para `bvVezesDaPergunta` (afrouxava `bvTerceiraVez`, citava pergunta antiga em `bvPerguntaAberta`/`bvContextoFeita` e juntava perguntas não seguidas). O fecho colado sem ponto passa a casar pelo fim da frase. A seção 7.6 do plano pós-deploy fica fora do git (`relatorios/`).
