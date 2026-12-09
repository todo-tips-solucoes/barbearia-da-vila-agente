# Revisão: remarcação recusada

| # | Achado | Tratamento |
|---|---|---|
| 1 | Testes antigos do reagendar passavam a agenda vazia na releitura; com a conferência da ocorrência passaram a parar sem PUT. | Os testes agora semeiam a ocorrência na agenda lida; os casos "ausente" e "leitura falha" são novos. |
| 2 | O campo do motivo da Graces não foi medido (D18 não autorizada). | Lê `mensagem`, `message`, `erro` ou `error`; sem texto, só os nomes das chaves. Saneado e limitado a 120 caracteres; o primeiro dado real mostra o campo. |
| 3 | A palavra inicial da frase sobrevive ao saneamento (regra do plano: maiúscula só depois da primeira letra da frase). | Aceito: um nome próprio no início seria mantido; o texto só vai a `propostas.resultado.msg`, nunca ao modelo nem ao cliente. |
| 4 | A conferência da ocorrência olha só as 200 primeiras linhas futuras (`pageSize` 200). | Limite já registrado no cancelar; falso "não encontrado" só em agenda muito longa, sem escrita. |
| 5 | A marca `remarcar_dia_visto` pode sobrar se a conversa não escrever. | Zera com o pedido na sessão nova; uma por dia de destino, então a pergunta sai no máximo uma vez por dia. |
| 6 | P2 ainda não está na `develop` (`BVG_PEDIDO_FEITO`). | A marca fica nas duas limpezas locais; o rebase troca por uma entrada na constante. |

## Verificação adversarial (08/12)

| # | Achado | Tratamento |
|---|---|---|
| 7 | Médio: a conferência comparava só `idAgenda` e início; a equipe podia trocar barbeiro ou serviço (ex.: para o Jayme) entre o resumo e o sim. | Corrigido: a proposta guarda `idProfissionalAntigo`; a linha lida com outro barbeiro ou outro serviço vale como `agendamento_nao_encontrado`, sem PUT. Teste com barbeiro trocado, serviço trocado e igual. |
| 8 | Baixo: a marca `remarcar_dia_visto` guardava um dia só (A, B, A repetia a pergunta). | Corrigido: guarda os dias vistos, separados por vírgula; teste A, B, A. |
| 9 | Baixo: a orientação dizia "nada foi remarcado", falso após escrita não registrada. | Corrigido: "esta confirmação não remarcou nada ... confira antes de dizer que algo mudou". |
| 10 | Baixo: `remarcar_dia_visto` em duas limpezas locais. | Mantido: o P2 (`BVG_PEDIDO_FEITO`) não está na `develop`; o rebase troca (item 6). |
| 11 | Baixo: `bvgMotivo` mantém a palavra inicial. | Sem defeito: o texto só vai a `propostas.resultado.msg` (item 3). |
| 12 | Baixo: janela de 200 linhas. | Limite aceito e registrado (item 4); sem escrita. |
| 13 | Baixo: o nó `Registrar irmas` do `bv-confirmacao` não grava 200 com `sucesso:false`. | Adiado: só log, sem escrita; o nó é Postgres e mexê-lo pede validação da sessão principal. |

## Nós a validar pela sessão principal

Nenhum nó Postgres, IF ou Crypto mudou. Só o parâmetro `jsCode` do nó Code `Avaliar` do `bv-confirmacao` (coberto por
`tests/test_workflows_mensagens.py`).

## Pilares

- Deduplicação: um predicado de sucesso; a conferência reusa `bvMOcorrencia`; a marca reusa `bvgMesmaMarca` e `bvgMarcaRec`; a
  oferta da equipe casa com `bvOfereceEquipe` (teste).
- Segurança: a mensagem de terceiro nunca chega ao modelo nem ao cliente; nenhum id diferente do confirmado é escrito; nenhuma
  escrita sem o sim a um resumo visto; cláusula do Jayme e filtro do barbeiro de teste intactos; nenhum dado de cliente em testes.
- Performance: nenhuma chamada nova; um PUT fadado a falhar a menos.
- Escalabilidade: sem nó, ligação, ciclo nem migração; `resultado` cresce no máximo 120 caracteres por falha.

## Ramo "outro id" ligado (08/12)

| # | Achado | Tratamento |
|---|---|---|
| 14 | Em PROD a ocorrência confirmada aparece com `idAgenda` próprio (17/11, 24/11, 01/12, 08/12); o PUT com o id da série voltou 200 com `sucesso: false`. | Sem a linha pelo id, vale a única linha do mesmo início, barbeiro (`idProfissionalAntigo`) e serviço; o PUT sai com o id e o início dela. Duas ou mais, nenhuma, ou outro barbeiro ou serviço: `agendamento_nao_encontrado`, sem PUT. Proposta antiga sem `idProfissionalAntigo`: nenhuma candidata. |
| 15 | A troca de id não pode vir do modelo. | Vem só da agenda relida na fase 2; a proposta da etapa seguinte leva a ocorrência achada (`meta.proposta`), então PUT, verificação e futuros usam o mesmo id. O resultado ao modelo não traz o id. |
| 16 | Medir em PROD. | `falha.motivo = reagendar|ocorrencia_destacada` no sucesso; `falha.ocorrencia = destacada` nas falhas da escrita; sem dado pessoal. |
| 17 | Baixo: a linha antiga da série com o mesmo início pode sobrar em `pedido.futuros` (id diferente). | Aceito: `meus_agendamentos` relê a agenda; sem escrita. |

Testes: série com ocorrência destacada faz o PUT com o id novo; duas candidatas, barbeiro, serviço ou início diferentes e proposta sem barbeiro antigo não fazem PUT; id da proposta achado segue igual. Pilares: sem chamada, nó, ligação ou ciclo novos; Jayme e barbeiro de teste barrados na fase 1, como antes; nenhuma escrita sem o sim.

## Revisão adversarial do ramo "outro id" (09/12)

| # | Achado | Tratamento |
|---|---|---|
| 18 | Alto: depois do PUT pela ocorrência destacada, a recusa de presença não saía do pedido e a ocorrência antiga ficava em `pedido.futuros` (a proposta trocada fazia `bvgFechaRecusa` e `bvgFuturos` usarem o id novo). O item 15 estava errado em dizer que os futuros usam o mesmo id; o item 17 aceitava só a sobra. | Causa corrigida: a proposta não é mais trocada. O id destacado vive só em `meta.destacada` (PUT, verificação e linha nova dos futuros e dos lembretes); a recusa, os futuros e o cancelamento dos lembretes antigos seguem pelo id e início que o cliente confirmou. O item 17 deixa de valer. |
| 19 | Médio: a marca `ocorrencia=destacada` só chegava ao banco no sucesso de primeira. | `termina` leva `ocorrencia: 'destacada'` em `propostas.resultado` nos três fins (recusa, sucesso verificado depois de PUT incerto, sucesso repetido); o item 16 vale por esse campo. |
| 20 | Médio: faltavam testes do ramo destacado (estado depois da escrita, Jayme, barbeiro de teste). | Em `tests/graces.test.js`: recusa fechada e futuros certos, lembrete cancelado pelo id confirmado, marca nos três fins, linha destacada do Jayme e do barbeiro de teste sem PUT, fase 1 do Jayme encaminhando à equipe. |
| 21 | Médio: a regra "id e início, senão o mesmo início" tinha três versões. | Um ajudante, `bvMOcorrenciaOuInicio` (mensagens.js, ao lado de `bvMOcorrencia`): o id, senão a única linha do mesmo início (ids distintos) que passe no filtro. Usado em `bvgRecusado` (filtro: barbeiro), no reagendar (barbeiro e serviço) e em `bvMConfConferir`; teste de paridade em `tests/mensagens.test.js`. Duas linhas no mesmo início passam a ser ambíguas nos três pontos, em vez de valer a primeira. |

Fase 2 do reagendar não tem barreira própria para o barbeiro antigo da proposta (igual ao caminho pelo id); a garantia do Jayme e do barbeiro de teste segue na fase 1, agora com teste. Sem chamada, nó, ligação nem ciclo novos.

## Dois achados baixos do verificador independente (09/12)

| # | Achado | Tratamento |
|---|---|---|
| 22 | Baixo: em `bvMConfConferir`, com o id do lembrete sumido e duas linhas no mesmo início na agenda do cliente (duas pessoas no mesmo cadastro), a confirmação devolvia `desatualizada`. | O ajudante `bvMOcorrenciaOuInicio` recebe o filtro do barbeiro da linha (`row.id_profissional`), como nos outros dois pontos; sem barbeiro na linha, o comportamento é o de antes. Teste em `tests/mensagens.test.js`. |
| 23 | Baixo: em `bvgFuturos` (reagendar com ocorrência destacada), com `pedido.agendamentos` velho (id da série) e `pedido.futuros` já com o id destacado no início antigo, sobrava a linha fantasma (destacado, início antigo). | `bvgFuturos` tira também a marca (`novoId`, `d.horaInicio`). Teste do caso D em `tests/graces.test.js`. |

Os dois testes novos falham sem a correção. Sem chamada, nó, ligação nem ciclo novos.
