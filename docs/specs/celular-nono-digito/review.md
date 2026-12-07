# Revisão: celular sem o nono dígito

Revisão do próprio diff contra os pilares do plano (deduplicação, segurança, performance, escalabilidade) e contra a causa C4.

| # | Achado | Tratamento |
|---|---|---|
| 1 | Acrescentar o 9 a qualquer número de 10 dígitos transformaria um fixo com WhatsApp (2 a 5 depois do DDD) no celular de outra pessoa, que pode ter cadastro: o agente leria os agendamentos dela. | Só o celular antigo (6 a 9 depois do DDD) ganha o 9; números de 8 dígitos com esse início só existiam como celular. Teste com fixo, com e sem DDI. |
| 2 | Celular novo que chegue sem o 9 e comece de 1 a 5 depois do DDD não é corrigido. | Fica como hoje: busca com o número como veio. Escolha conservadora pelo achado 1. |
| 3 | A segunda busca podia virar "sem cadastro" quando a Graces falhasse, e o agente pediria um cadastro duplicado. | A falha da segunda busca devolve a falha, como a da primeira. Testado. |
| 4 | Número já com o 9 passa a ser buscado sem o DDI (11 dígitos em vez de 13). | Medido em 07/12: a Graces acha igual. Não há segunda busca nesse caso (`bvMSemDdi === bvMCelular`). |
| 5 | Contatos simulados da suíte (`+5500000000001`). | DDD `00` não é válido: seguem só em dígitos, sem o DDI, e sem segunda busca. O resultado na Graces é o mesmo de antes. |
| 6 | `bvMSemDdi` só tira o `55` de números de 12 ou 13 dígitos; o `bvgCelular` tirava de qualquer número com mais de 11. | Número de 14 ou 15 dígitos começando com `55` não é brasileiro válido; nos dois casos o cadastro ficaria errado. Sem efeito prático. |
| 7 | O convite de volta (`Pedir cliente` do `bv-mensagens`) busca o cadastro com o número cru, com o mesmo defeito: contato de 12 dígitos fica sem convite (`sem_cadastro`). | Fora do escopo da F3: corrigir aumenta os envios ativos em PROD, o que é decisão do owner. O nó já pode incluir `shared/mensagens.js` e usar `bvMCelular` quando ele decidir. |
| 8 | A conciliação dos lembretes compara o telefone da Graces (`55` + 11) com o do contato (12 dígitos) e cria um contato gêmeo (item 6 das pendências de `docs/melhorias-atendimento.md`). | Fora do escopo: mexe na criação de contatos dos lembretes. `bvMCelular` é a regra que essa unificação pode reaproveitar. |
| 9 | A F2 (homônimos) mexe no mesmo passo do `identificar_cliente`. | Esta frente só toca o ramo de 0 cadastros e a montagem da busca; o ramo de vários fica intacto para a F2. O integrador faz o rebase (ordem F4, F3, F5, F2...). |

Segurança: nenhum dado de cliente vai a registro (as falhas seguem só com código); nenhuma escrita nova na agenda; a cláusula do
Jayme e as barreiras de escrita não foram tocadas. Performance: no máximo 1 GET a mais, só para número que ganhou o 9 e não achou
cadastro; nenhuma rodada do modelo. Escalabilidade: nenhum nó, ligação ou ciclo novo; o estado da segunda busca vive no `meta`
da chamada; nenhuma migração nem chave nova de configuração.
