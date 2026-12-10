# Revisão

- Deduplicação: as barreiras por dia reusam os predicados `jaTem` e `comHumano` extraídos da busca de um dia; o fim da frase de período reusa `bvgQuando`; o passo reentra em `bvgPassoUm` em vez de copiar a cauda.
- Segurança: serviço, barbeiro e período saem do item guardado no servidor; Jayme, barbeiro de teste e cliente da equipe seguem pelo mesmo plano (testes na seção 8 de `tests/outro-dia.test.js`).
- Performance: 2 consultas por dia, em paralelo, no teto de `max_consultas_estagio`; sem consulta quando as barreiras tiram todos os dias.
- Limite conhecido: falha parcial (5xx) antes do dia achado pula esse dia e registra a falha; o `agendar` revalida o horário.

## Revisão adversarial (10/12/2026)

| Achado | Gravidade | Resolução |
|---|---|---|
| Escolha da busca de vários dias por `dia_dito` (a mesma data com dia da semana dito caía na busca comum) | importante | Corrigido: a decisão é pela data. Sem data ou com a data do item vale a busca de vários dias; com outra data vale a busca comum. Teste 9b em `tests/outro-dia.test.js`. |
| Mesma raiz, sentido oposto (data nova com `id_opcao` trocada pela do item) | menor | Corrigido pela mesma condição (teste 9b: `tenta dia 20` faz 2 consultas do dia 20). |
| Descrição de `id_opcao` na ferramenta dizia só "modo de encadeamento" | menor | Texto da descrição ajustado em `entregar-rajada.json` (a ordem dos campos não mudou, por causa do R45). Pede medição pelo owner: se o R42 oscilar, é o primeiro lugar a olhar. |
| `outro-dia.test.js` fora do CI | menor | Corrigido: entra na tupla de `test_logica_pura_em_node`. |
| Sem teto por turno na busca de vários dias | menor | Não corrigido: o teto vigente é `agente.iteracoes_max` (8) e a marca por turno em `pedido.busca` mexe na regra de busca repetida (R37), o que pede medição. Fica como risco conhecido. |
| `falha` morta no retorno de "nenhum dia" | menor | Corrigido (removido). |
| Item não guarda `idProfissional`; instrução "chame de novo com id_opcao" escrita em três textos | menor | Não corrigido: o pedido guardado cobre o caso hoje e os três textos têm contextos diferentes (orientação vs. contexto da oferta); unificar pede mudar o contrato do item. |
