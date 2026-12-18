# Contrato: ferramentas do agente (`bv-graces`)

`[PROPOSTA — a validar na implementação]` para a interface das ferramentas (nomes, campos de
entrada e saída). Os endpoints da Graces abaixo são **reais** e citam a fonte em `graces-api/`.

## Chamada

Cada ferramenta é um nó `@n8n/n8n-nodes-langchain.toolWorkflow` 2.2 no `entregar-rajada`, apontando
para `{{BV:workflows_sub.bv_graces}}` com `workflowInputs.mappingMode:"defineBelow"` (padrão GOLD
`sub/entregar-rajada.json:285-305`). Entradas **fixas** (vindas do fluxo, nunca do modelo):
`operacao`, `contato_id`, `telefone`, `turno_id`, `ambiente`. Entradas do modelo via `$fromAI`.
Sinais do turno (plano de 2026-12-07): `sinais` é um JSON calculado uma vez no `Preparar`
(`bvSinaisTurno`, `shared/agente.js`) e levado pelo fluxo à `Ferramenta transferir_atendimento` e ao
`Transferir por limite`, que acrescenta `origem: "fluxo"`. O `bv-graces` o lê em `i.sinais`
(inválido ou ausente vale `{}`); o modelo nunca o preenche.
Uso em `transferir_atendimento` (frente F1, 2026-12-07; a ferramenta também recebe `texto_cliente`, do fluxo):
`nao_resolvi` só transfere com `laco_ativo`, `oferta_equipe_aceita`, `pediu_equipe` ou `origem: "fluxo"` (sem sinal:
`ofereca_a_equipe`); `duas_pessoas` (D1 e D2 do owner, 2026-12-08: o agente marca as duas pessoas ou mais, todas no
cadastro de quem escreve) segue a mesma regra: sem sinal devolve `marque_por_este_numero`, com a orientação de marcar neste número
("do titular" só com cliente identificado; sem cadastro, o de quem escreve, feito na hora de marcar), sem convite a outro motivo;
com sinal, transfere com a frase de abertura fixa e a orientação de resumir o pedido antes do texto. A prova da fala
(`cita_duas_pessoas`, derivado de `texto_cliente` no `bvGNormalizar`, fora de `BVG_CAMPOS`, em duas camadas de parentes: a base de
`BVG_OUTRA_PESSOA` mais quem escreve e a estendida, com marido, esposa, enteado, plurais, "N cadeiras", "N pessoas", "para os N", "nós N" e o par com "o amigo/primo/irmão dele")
não transfere: só liga a barreira em que `outra_pessoa` com a prova vira `duas_pessoas`, sem pedir o número do cadastro; `ja_cliente` com a prova `numero_antigo` (derivada de `texto_cliente` no `bvGNormalizar`, fora de `BVG_CAMPOS`: telefone com DDD diferente do deste WhatsApp, ou "não uso mais o número do cadastro" / "só uso este") transfere já na primeira chamada, com o registro `encaminhar_equipe|ja_cliente|numero_antigo`; sem a prova, `ja_cliente` e `outra_pessoa` gravam `pedido.pediu_numero = { turno, motivo, em }`, e a segunda
chamada só transfere com o mesmo motivo, `recebida_min` depois de `em` e sem `corrida` (a escrita feita, a transferência e o
turno de retorno apagam a marca); com proposta pendente de turno anterior e fala que passa no sim da fase 2 (`bvgConfirmou`,
condição necessária, não suficiente), a primeira chamada do turno devolve `confira_a_proposta` (fora da `origem: "fluxo"`,
da `corrida` e da `oferta_equipe_aceita`): executar a proposta se a mensagem aceita o resumo; se não, chamar de novo, e
a segunda chamada do turno transfere.

**Regra do sim num lugar só (P8a, 2026-12-08).** "Esta fala confirma esta proposta?" é `bvgFalaConfirma(texto, tipo)` em
`shared/graces.js`, com três tipos: `cancelar_dito` (proposta de cancelar da lista "Remarcar / Cancelar mesmo": só o
cancelamento dito), `cancelar` (a da pergunta direta, `sim_basta`: o sim basta) e `outra` (agendar, sequência, troca e remarcar:
o sim sem cancelar antes dele). `bvgChaveConfirma(proposta)` escolhe o tipo da proposta pendente. O `bvGNormalizar` deriva a fala
no campo `confirma` (`{ cancelar_dito, cancelar, outra }`), uma atribuição só, para `transferir_atendimento` e para o `cancelar`
com `proposta_id` (substitui o antigo `so_sim`); nunca vem de fora (`campo_desconhecido`) e a fala é apagada. A trava
`confira_a_proposta` e a fase 2 do cancelar leem as mesmas funções; sem `texto_cliente` (toque direto) não há `confirma` e nada é
barrado. A chave `outra` vale também para a fase 2 de `agendar` e `reagendar`, que a alcançam por `bvgConfirmou` mais
`sim_no_cancelar`. Garantia de teste: a trava segura exatamente quando a fase 2 aceitaria a fala pela ferramenta que ela manda
chamar (`tests/graces.test.js`, "paridade"). O P8c reusa `bvgFalaConfirma` na renovação da proposta vencida.
O gatilho do `bv-graces` é `executeWorkflowTrigger` 1.1 com `inputSource:"workflowInputs"`.

Base `https://{{BV:graces.host}}/public/v1`, header `X-Api-Key` por credencial Header Auth
(G `00-autenticacao-e-erros.md:13`, `:34`). Datas de São Paulo sem offset (G `05`:108).

Saída comum: `{ ok: true, ... }` ou `{ ok: false, code, orientacao }`, onde `orientacao` é uma frase
para o agente (ex.: "dia fechado, sugira outro dia"). Nunca devolve telefone de outro cliente,
`traceId` ou detalhe técnico ao modelo.

## Ferramentas

| Ferramenta | Entrada do modelo | Graces | Saída ao modelo |
|------------|-------------------|--------|-----------------|
| `identificar_cliente` | — (usa `telefone` fixo) | `GET /agenda/clientes?celular=` (G `02`:17-26), celular pelo `bvMCelular` (sem DDI, com o nono dígito só se o 55 saiu: sem 55 fica como veio, uma busca só); vazio com o 9 acrescentado: 1 busca a mais com o número como veio (07/12) | `{clientes:[{id, nome}]}` 0, 1 ou vários (G `05`:36); vários com o mesmo nome (homônimos, 07/12) viram um só, escolhido pelo código: agendamento futuro, senão a visita mais recente, senão o primeiro (até 3 cadastros lidos, `falhas_agente` `cliente\|homonimo`); nomes diferentes seguem em lista, com título numerado quando o corte os iguala. Com um cadastro (ou homônimos), o nome do contato no Chat Master passa a ser o da Graces (`POST /api/contact/update` `{id, name}`, uma vez por sessão; `cadastrar_cliente` também) |
| `cadastrar_cliente` | `nome` | `POST /agenda/clientes` `{nomeCliente, ddiCelular:"55", celular}` (G `02`:54-66, `06`:94), celular com 11 dígitos (`bvMCelular`); telefone sem o 55 não cadastra: `encaminhar_equipe` com motivo `ddi_fora_do_brasil`, depois do ramo `redirecionar` (D11, 08/12) | `{idCliente}` |
| `escolher_cliente` | `id_opcao` | — | grava `pedido.idCliente` a partir de `conversas.opcoes` |
| `listar_servicos` | `texto?` | `GET /agenda/servicos[?texto=]` (G `01`:16-22) | opções: serviço + `valorPadrao` (sem "2º vez", inativos ou sem barbeiro real); a lista só sai com dois ou mais: um serviço só vai ao modelo com o id, sem oferta (o id vale pelo `pedido.servicos_vistos` e vai ao contexto dos turnos seguintes por `pedido.servico_consultado`; 2026-12-07), com a orientação de dizer o nome do serviço no texto, porque não sai lista (2026-12-08) |
| `listar_barbeiros` | `id_opcao_servico` | `GET /servicos/profissionais?idServico=` (G `01`:43-61) | opções: `apelido` com `trim()`, sem o de teste; `tambem_chamado` com o primeiro nome de registro (`nomeCompleto`) quando difere do apelido |
| `horarios_livres` | `id_opcao_servico`, `id_opcao_barbeiro` ou `qualquer`, `data` (AAAA-MM-DD); `id_opcao` do item "Outro dia com ele" da decisão sem horário (10/12: a ferramenta refaz a busca do item nos `graces.outro_dia_dias` dias seguintes, 2 consultas por dia, e devolve o primeiro dia com horário) | `GET /agenda/horarios-livres?idServico=&idProfissional=&data=` (G `03`:21-34), um por barbeiro real se `qualquer` | opções `HH:mm` (+ barbeiro), `minutos`; `[]` = lotado; `mesmo_horario` quando a hora pedida é a de um agendamento de outro serviço que o cliente já tem no dia e ela não está na lista (trocar o serviço mantendo o horário só a equipe faz; nesse caso não vem `ja_tem_no_dia`) Barreira do dia dito (M05, 10/12): se a fala do cliente traz um dia da semana inequívoco (`dia_dito`, derivado por `bvDiaDito`, nunca do modelo) e `data` cai em outro, nada é buscado e volta `dia_nao_bate` com a data certa (registro `graces\|dia_nao_bate`); não vale com `id_opcao_agendamento` nem recusa em pauta, e se o dia já foi buscado no turno a orientação é terminal. |
| `meus_agendamentos` | — | `GET /agenda/agendamentos?idCliente=&proximos=true` (G `04`:33-49); sem cliente na sessão, identifica antes como o `identificar_cliente` (`bvMCelular`, segunda busca sem o 9 e homônimos escolhidos pelo código, 2026-12-07) | opções: `idAgenda`, serviço, barbeiro, início |
| `agendar` | fase 1: `id_opcao_horario`; fase 2: `proposta_id` | fase 2: revalida `horarios-livres`, `POST /agenda` `{idCliente, idServico, idProfissional, data, horaInicio, idIntegracao}` (G `04`:56-81) | fase 1: `{proposta_id, resumo}`, com `ja_tem` quando o cliente já tem qualquer agendamento futuro (o do mesmo dia, o do mesmo serviço ou o mais próximo do dia pedido); fase 2: `{ok, idAgenda}`. Desde 2026-12-04, com o toque no horário comprovado pelo fluxo (campo `toque`, que o modelo não preenche; regra 3), a chamada com `id_opcao_horario` já executa a fase 2 e devolve `{ok, agendado, feito}`, sem `proposta_id` |
| `reagendar` | fase 1: `id_opcao_agendamento`, `id_opcao_horario`; fase 2: `proposta_id` | fase 2: revalida, `PUT /agenda/{idAgenda}` `{horaInicioOriginal, horaInicioNovo, idProfissional}` (`AAAA-MM-DDTHH:mm:ss`, G `04`:86-105) | idem |
| `cancelar` | fase 1: `id_opcao_agendamento`; fase 2: `proposta_id` | fase 2: `DELETE /agenda/{idAgenda}` (sempre com `?data=` do dia da ocorrência, G `04`:110-121) | fase 1 inclui `sugerir_remarcar:true`; com um `agendar` do contato aguardando o sim (na validade), a fase 1 devolve a proposta de remarcar ou de trocar o serviço, sem `sugerir_remarcar` (regra 7) |

`trocar_servico` é `agendar` com `substitui_id_opcao_agendamento`: uma proposta, escrita = `POST`
do novo e depois `DELETE` do antigo (US3-5).

## Regras impostas em código

1. `id_opcao_*` só resolve contra `conversas.opcoes` do contato; id desconhecido → `ok:false`,
   `orientacao:"opção não oferecida, pergunte de novo"` (US2-3).
2. Qualquer `idProfissional` = `{{BV:graces.barbeiro_teste_id}}` vindo do modelo é recusado
   (FR-012). Em TESTE a escrita troca para o barbeiro de teste (research Decision 10).
3. Fase 2 só executa se a proposta está `pendente`, é do mesmo contato, foi criada num turno
   anterior ao corrente, está dentro de `proposta.validade_min` (120 min desde 08/12) e não é anterior a uma transferência (`handoffs.iniciado_em >= criada_em`) nem a uma fala da equipe (saída `equipe-%` posterior) (FR-007; P8b). Exceção única (owner,
   2026-12-04): no `agendar` de um horário ou de uma sequência, com o toque do cliente na lista
   comprovado em código (`toque` igual a `<id_opcao_horario>@<carimbo da oferta>`, vindo do fluxo), sem
   agendamento do cliente no mesmo dia do novo ou nos 3 dias seguintes (`graces.confirma_ate_dias`;
   nos futuros da conversa e na agenda dele relida na hora de gravar; sem essa leitura não grava), com o pacote lido e uma vez por turno, a fase 1 encadeia a
   fase 2 na mesma chamada, com todas as barreiras das duas fases. `reagendar`,
   `cancelar` e a troca de serviço nunca entram nela. Cliente sem cadastro (owner, 2026-12-07): o
   fluxo guarda a prova do toque em `pedido.toque_cadastro` (`Concluir turno` do `entregar-rajada`), e o `agendar`
   depois do cadastro grava direto se a opção e a oferta são as mesmas (o cadastro novo deixa
   `pedido.futuros` vazio; a agenda relida na hora de gravar segue valendo).
3a. (M02, 10/12) Só restringe. Fase 1 do `agendar`: com a prova do toque da oferta atual (`toque` = `id@em`) e `id_opcao_horario` diferente do tocado, a recusa `toque_outro_horario` sai sem resumo, sem proposta e sem escrita, com o id tocado na orientação (também na oferta de sequência; registro `graces|toque_outro_horario`; a prova de `toque_cadastro` fica de fora). Fase 2 do `agendar` fora do toque: horário ocupado por agendamento do próprio cliente (mesmo barbeiro e início, qualquer serviço se o horário está ocupado, na agenda já relida) termina em `ja_marcado`, sem POST e sem reoferta.
3b. (F1, 14/12) Só restringe. Fase 1 do `agendar` de um horário, sem `substitui_id_opcao_agendamento`: se o cliente já tem, nos futuros da conversa, um agendamento no mesmo dia e com o mesmo barbeiro, colado ou sobreposto ao novo, e um serviço contém o outro (o mesmo serviço, ou o combinado e um avulso de adulto), a recusa `servico_incluso` sai antes do resumo e do toque direto, sem proposta e sem escrita, com o caminho da troca (ou do `reagendar`, no mesmo serviço) e a pergunta de para quem é (registro `graces|servico_incluso`; marca `pedido.incluso_avisado` com o turno, apagada pela escrita). Libera: outra pessoa na fala do turno ou da busca (`cita_outra_pessoa`, derivada de `texto_cliente`; o parente adulto só com "pra/do/e" antes), ou, num turno depois da recusa, a fala que não é do titular (sim, troca, "pra mim", sem fala) nem toque na lista (`bvgRespondeuQuem`). `horarios_livres` com o serviço contido no que ele já tem no dia descreve troca em `ja_tem_no_dia`, não serviço a mais.
3c. (D3, 18/12) `horarios_livres` com `id_opcoes_servicos`, duas ou três pessoas e "ao mesmo tempo" nas falas do fluxo (`juntos`, derivado; nunca do modelo) busca o mesmo início com barbeiros diferentes (`modo_encadeamento` `simultaneo`), atrás de `graces.simultaneo`. Só restringe: o `agendar` dessa oferta sai sempre pelo resumo e o sim, também com o toque.
4. `agendar`/`reagendar` fase 2: se o horário não está mais em `horarios-livres`, a proposta vira
   `falhou` e a saída traz novas opções do mesmo dia (US1-4).
5. `idCliente` usado é sempre `conversas.pedido.idCliente` ou o encontrado pelo `telefone` fixo, nunca
   um id do modelo (FR-020). `GET /agenda/completa` não é usado (G `04`:186-203, `05`:106).
6. Erros: decisão por `code` (G `00`:57-61, `05`:89-97); timeout/5xx na escrita → `incerta` e
   verificação por `meus_agendamentos` antes de qualquer nova tentativa (research Decision 9).
7. `cancelar` (fase 1) de um agendamento, com uma proposta `agendar` pendente do contato para outro
   horário (de turno anterior ou do próprio turno), não propõe o cancelamento: devolve a proposta
   `reagendar` (mesmo serviço) ou `trocar_servico` (outro serviço) com o horário da proposta
   pendente, lido do estado. Uma segunda chamada no mesmo turno, para o mesmo agendamento, devolve o
   mesmo resumo, sem proposta nova.
8. Na fase 2 a ferramenta que traz o `proposta_id` não decide a escrita: decide a ação da proposta.
   O mapa fica em `BVG_ACOES` (`shared/graces.js`): o `bvGNormalizar` devolve `acoes` e o nó
   `Contexto` reivindica por `$json.in.acoes`. `agendar` reivindica `agendar`, `trocar_servico`,
   `agendar_conjunto` e `reagendar`; `reagendar`, `reagendar` e `trocar_servico`; `cancelar`,
   `cancelar`, `cancelar_conjunto`, `reagendar` e `trocar_servico`. Proposta de cancelar da lista só
   executa com o cancelamento dito.
9. Fala que cita cancelar sem um sim antes ("pode cancelar", "ok, cancela esse", "só cancela por
   favor") só reivindica proposta de cancelar. A proposta de agendar, de sequência, de remarcar ou
   de trocar segue pendente e a ferramenta devolve `cliente_nao_confirmou` com uma pergunta fechada
   (confirmar o resumo, ou cancelar); vencida **por tempo**, com uma fala que a executaria (a mesma que a fase 2 aceitaria: a entrada do `bvGNormalizar`, `i.acoes` e, no cancelar com proposta de remarcar ou trocar, `sim_geral`; o `cancelar_dito` é a barreira), data e hora ainda futuras e as barreiras da escrita livres (equipe, Jayme, segunda vez, barbeiro de teste, `cancelar_dito`), é **renovada** (P8c): proposta nova (`proposta_nova`) e o mesmo resumo para confirmar de novo, sem escrita, com a falha `graces|proposta_renovada` (código `proposta_renovada`); se uma barreira recusar, sai a recusa dela no lugar do resumo. Vencida que não renova (fala que não executa, data passada, ou anterior à passagem pela equipe: `info.sem_equipe`), `proposta_expirada`, com o texto de refazer a fase 1 sem `proposta_id` e a falha registrada como `graces|proposta_expirada`; proposta ainda válida chamada por outra ferramenta, `proposta_outra_ferramenta`. A `info` da proposta, na consulta
   do `Contexto`, traz a ação, os dados, se ela ainda vale e se a equipe não passou depois dela (`sem_equipe`); a validade (`proposta.validade_min`, ou a retomada)
   está escrita uma vez e vale para a reivindicação, para a `info` e para a `pendente` da regra 7. A guarda da equipe é o mesmo trecho de SQL no `Contexto` (CTE `v`) e no `Ler contexto` (`pendente`), com teste de paridade.
10. Toda transferência para a equipe (`bvgEncaminhar`) zera a oferta (`conversas.opcoes = {}`): o texto de encaminhamento sai
    sem lista (2026-12-07). No turno de retorno do atendimento humano a transferência é recusada (`bvgSemRetransferir`) e a
    oferta em pauta fica.
