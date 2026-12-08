# Revisão: homônimos e nome do contato

Revisão do próprio diff contra os pilares do plano (deduplicação, segurança, performance, escalabilidade).

| # | Achado | Tratamento |
|---|---|---|
| 1 | A constante da trava do TESTE nasceu como `BV_NOME_TESTE`, nome que `agente.js` já usa (regex do barbeiro de teste). Os nós que incluem os dois arquivos não compilavam. | Renomeada para `BV_CONTATO_NOME_TESTE`. Achado pelos testes que rodam os nós com todas as inclusões (`test_node_syntax_dos_code_nodes`). |
| 2 | Cadastros sem nome (vazio ou só espaço) passavam em `bvgHomonimos` (todos `''`) e seriam fundidos. | Exige nome não vazio; sem nome segue a lista. Teste com dois cadastros sem nome. |
| 3 | Os eventos simulados da suíte apontam para um contato real da conta de teste; sem trava, toda rodada trocaria o nome dele. | `teste.contato_nome_ids` (só o simulado do R58) no TESTE; `null` em PROD. Testes da função e do nó `Efeitos` rodado nos dois ambientes. O update leva só `{id, name}`: medido, não mexe no número nem em outro campo. |
| 4 | O nome completo da Graces passa a morar em `conversas.pedido.contato_nome` (e no `pedido_anterior` da sessão seguinte). | É estado, como o `cliente_nome` que já estava lá. Não vai ao modelo (o `pedido_anterior` do `Preparar` só alimenta o nó `Sessao`) nem a registro: `falhas_agente` recebe só códigos (`cliente\|homonimo`, `chatmaster\|contato_nome_falhou`). |
| 5 | No primeiro dia, nenhum contato tem nome gravado da sessão anterior: cada cliente identificado recebe um update na próxima sessão, inclusive quem a equipe renomeou à mão. | É o pedido do owner (D5). Depois disso, só quando o nome da Graces muda. Uma chamada ao Chat Master por sessão, no máximo. |
| 6 | Homônimos leem mais da Graces. | Só eles: 2 GETs por cadastro, até 3, no mesmo estágio em que o cadastro único lê os seus 2 (6 de 20 em `graces.max_consultas_estagio`). Nenhum estágio a mais. |
| 7 | A escolha entre homônimos pelo agendamento futuro poderia considerar o barbeiro de teste em PROD. | Usa `bvgAgsVisiveis`, a mesma regra dos futuros: em PROD o agendamento do barbeiro de teste não conta. Teste compara PROD e TESTE. A cláusula do Jayme segue no `bvgPassoUltimo`, sem mudança (teste com o último atendimento dele). |
| 8 | Falha do Chat Master no meio do turno. | HTTP com `neverError` e `continueRegularOutput`, sem retry; `Registrar nome` (`alwaysOutputData`) grava o código e zera a chave (`''`), o que permite tentar de novo na sessão seguinte; o turno segue para o `Handoff?`. |
| 9 | Ramo novo no `bv-graces`. | Linear, entre o `Persistir` e o `Handoff?`, longe do nó `Agente` (que mora no `entregar-rajada`). Teste confere a ausência de ciclo e as ligações (25 nós, 30 ligações). |

Deduplicação: as leituras do cadastro (`bvgReqsCliente`) e o pedido do cliente (`bvgPedCliente`) servem ao caminho único e aos
homônimos; a escolha reaproveita `bvgAgsVisiveis` e a continuação é o `bvgPassoUltimo` de sempre; o nome usa `bvMNomeProprio`.
Segurança: o nome só vem da Graces; o `escolher_cliente` nunca troca o nome; nenhuma escrita na agenda; transferência e barreiras
intactas. Escalabilidade: estado só em `conversas.pedido`, parâmetro em `config/ambientes/*.json`, nenhuma migração.
