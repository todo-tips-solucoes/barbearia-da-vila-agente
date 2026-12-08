# Revisão: celular sem o nono dígito

Revisão do próprio diff contra os pilares do plano (deduplicação, segurança, performance, escalabilidade) e contra a causa C4.

| # | Achado | Tratamento |
|---|---|---|
| 1 | Acrescentar o 9 a qualquer número de 10 dígitos transformaria um fixo com WhatsApp (2 a 5 depois do DDD) no celular de outra pessoa, que pode ter cadastro: o agente leria os agendamentos dela. | Só o celular antigo (6 a 9 depois do DDD) ganha o 9; números de 8 dígitos com esse início só existiam como celular. Teste com fixo, com e sem DDI. |
| 2 | Celular novo que chegue sem o 9 e comece de 1 a 5 depois do DDD não é corrigido. | Fica como hoje: busca com o número como veio. Escolha conservadora pelo achado 1. |
| 3 | A segunda busca podia virar "sem cadastro" quando a Graces falhasse, e o agente pediria um cadastro duplicado. | A falha da segunda busca devolve a falha, como a da primeira. Testado. |
| 4 | Número já com o 9 passa a ser buscado sem o DDI (11 dígitos em vez de 13). | Medido em 07/12: a Graces acha igual. Não há segunda busca nesse caso (`bvMSemDdi === bvMCelular`). |
| 5 | Contatos simulados da suíte (`+5500000000001`). | DDD `00` não é válido: seguem só em dígitos, **com** o DDI, como no develop, e sem segunda busca (ver a revisão da frente, abaixo: a primeira versão tirava o `55` e quebrava a busca). |
| 6 | `bvMSemDdi` só tira o `55` de números de 12 ou 13 dígitos com DDD válido (`[1-9]{2}`); o `bvgCelular` tirava de qualquer número com mais de 11. | Número de 14 ou 15 dígitos começando com `55` não é brasileiro válido; nos dois casos o cadastro ficaria errado. Sem efeito prático. |
| 7 | O convite de volta (`Pedir cliente` do `bv-mensagens`) busca o cadastro com o número cru, com o mesmo defeito: contato de 12 dígitos fica sem convite (`sem_cadastro`). | Fora do escopo da F3: corrigir aumenta os envios ativos em PROD, o que é decisão do owner. O nó já pode incluir `shared/mensagens.js` e usar `bvMCelular` quando ele decidir. |
| 8 | A conciliação dos lembretes compara o telefone da Graces (`55` + 11) com o do contato (12 dígitos) e cria um contato gêmeo (item 6 das pendências de `docs/melhorias-atendimento.md`). | Fora do escopo: mexe na criação de contatos dos lembretes. `bvMCelular` é a regra que essa unificação pode reaproveitar. |
| 9 | A F2 (homônimos) mexe no mesmo passo do `identificar_cliente`. | Esta frente só toca o ramo de 0 cadastros e a montagem da busca; o ramo de vários fica intacto para a F2. O integrador faz o rebase (ordem F4, F3, F5, F2...). |

## Revisão da frente (achados altos)

| # | Achado | Tratamento |
|---|---|---|
| R1 | (alto, correção) `bvMSemDdi` tirava o `55` de qualquer número de 12 ou 13 dígitos, inclusive dos contatos simulados da suíte (`+5500000000xxx`). A busca ia com `00000000xxx` e a Graces respondia `400 PARAMETRO_INVALIDO` ("deve ter pelo menos 10 dígitos": ela descarta os zeros à esquerda); no develop ia `5500000000xxx`, que responde `200` com a lista vazia. `identificar_cliente` e `meus_agendamentos` sem cliente na sessão dariam erro da agenda em vez de "sem cadastro" para todo contato simulado (r22, r24, r26, r30, r32, r36, r39, r44, r45). O achado 5 acima, a spec, o plano e a PR diziam o contrário, e o teste de `mensagens.test.js` fixava o valor quebrado. PROD não era afetado (nenhum número real tem DDD `00`). | Concordo; causa corrigida na regra única: o `55` só sai quando o resto é brasileiro válido (`/^55[1-9]{2}\d{8,9}$/`). Simulado volta a `5500000000xxx` (igual ao develop); `+551188887777` continua `1188887777` e `11988887777`. Teste de `mensagens.test.js` corrigido e com o caso do `bvMSemDdi`; `graces.test.js` ganhou o simulado em `identificar_cliente` e `meus_agendamentos`: busca com o DDI, vazia dá "sem cadastro", sem segunda busca. Achado 5, spec e plano corrigidos. Efeito colateral conferido: o `cadastrar_cliente` de um simulado montaria `celular` com 13 dígitos, mas no TESTE o cadastro é redirecionado (nada vai à Graces) e em PROD não há DDD `00`. |

Segurança: nenhum dado de cliente vai a registro (as falhas seguem só com código); nenhuma escrita nova na agenda; a cláusula do
Jayme e as barreiras de escrita não foram tocadas. Performance: no máximo 1 GET a mais, só para número que ganhou o 9 e não achou
cadastro; nenhuma rodada do modelo. Escalabilidade: nenhum nó, ligação ou ciclo novo; o estado da segunda busca vive no `meta`
da chamada; nenhuma migração nem chave nova de configuração.
