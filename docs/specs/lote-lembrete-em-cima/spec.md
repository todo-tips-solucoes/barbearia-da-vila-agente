# Spec: recusa ao lembrete em cima da hora (lote pós-validação de 20/12, frente B)

Origem: limite deixado pelo item 20 da validação de 20/12 (`docs/specs/val2012-saida-texto/spec.md`, seção "Item 20"). A recusa pelo botão do lembrete de 24 h seguia com a lista "Remarcar / Cancelar mesmo" mesmo faltando menos de 2 h. Decisão do owner (21/12): a recusa de presença dada a um lembrete (o de 24 h ou o de 1 h), pelo botão ou por texto, cancela direto quando o agendamento recusado começa dentro de `graces.cancelar_direto_min` e é o único do cliente nessa janela. O resultado é o mesmo do item 20. Valem as mesmas exclusões. Fora da janela, nada muda.

## Causa
- **Botão.** O toque em "Não vou poder" gera dois eventos: o id (`from_internal`, `bvc:<id>:n`) e o título (`start`). O id vai direto ao `bv-confirmacao`, que registra a recusa na Graces e manda a lista "Remarcar / Cancelar mesmo" sem passar pelo agente. O título é consumido (`bvMTituloRota`). O `bvgEmCima` nunca entrava em jogo.
- **Texto, com a confirmação aberta.** O `Preparar` zerava a desistência enquanto a confirmação de presença estivesse aberta. O modelo chamava `confirmar_presenca`, e a recusa saía com a lista.
- **Recusa curta.** "Não vou poder" (o título do botão), "não vou conseguir" e "não posso" não são desistência para o `bvgDesistiu`: a expressão exige o "ir". Era o que travava também a resposta ao lembrete de 1 h, que não tem botão.

## Decisão
Reaproveitar o turno do agente e o item 20, sem escrita nova na Graces vinda do `bv-confirmacao`.
- No toque em cima da hora, o título vira turno do agente, e o id do mesmo toque não reivindica.
- Com o lembrete em cima da hora, a recusa curta vale como desistência, amarrada à hora do lembrete.
- O resto é o item 20:
  - a linha do contexto `bvContextoEmCima`;
  - `meus_agendamentos` e `cancelar` (fase 1);
  - o `bvgEmCima` e a fase 2 direta, com a agenda relida e o `DELETE` só da ocorrência;
  - o `Persistir`, que encerra o lembrete aberto (`cancelada_agente`) e cancela o de 1 h e o pós pendentes.

## Mudança
- **`shared/mensagens.js`**
  - `bvMEmCima`: a regra de tempo única. O horário começa de 1 min a `min` minutos depois de agora (no último minuto o `Ler contexto` já pode não ver a confirmação como futura; revisão M4); início inválido nunca conta.
  - `bvMLembreteEmCima`: devolve o lembrete a que a recusa responde, desde que esteja em cima da hora. Vale a única confirmação aberta ou, sem nenhuma, o lembrete de 1 h (`lembrete_hora`). Com a de 24 h sem resposta e o de 1 h do mesmo horário já enviado, o de 1 h também conta como o lembrete: o `lembrete_ms` do SQL já é o envio mais recente dos dois (revisão R2-I1). Com duas abertas, ou com a aberta e o lembrete de 1 h de horários diferentes, devolve null, porque não dá para saber de qual ele fala (revisões M8 e R3-M2). A rota, o claim e o `Preparar` chamam esta mesma função com o mesmo `lembrete_hora`.
  - `bvMLembreteUltimo(lembrete, ultimaSaidaMs)`: o lembrete é a última saída da barbearia (revisão I2). A regra é a mesma do `lembrete_ultimo` e do `ultima_lista` da recepção: nada do agente nem da equipe depois do envio, com 60 s de folga. Os dois fatos vêm do mesmo SQL na rota, no claim e no `Ler contexto` (revisão R3-M2):
    - `lembrete_ms`: o envio mais recente dos lembretes daquele horário. Conta o `enviada_em` ou a gravação da saída `agendada-<id>`, o que for mais recente (revisão R3-I1: a sincronização grava a lista da véspera um minuto ou mais depois do `enviada_em`);
    - `ultima_saida_ms`: a última saída gravada, sem filtro de sessão.
  - `bvMNaEquipe`: diz se a conversa está com a equipe, isto é, com transferência aberta (`handoff_aberto`) ou na fila humana (`contatos.fila_id`). O `Upsert contato` deixa o contato na fila humana com o chamado assumido ou com a fala recente da equipe (P9).
  - `bvMRecusaAoAgente`: a regra do toque, só quando o agente vai poder cancelar direto (revisão I1). Exige:
    - a chave ligada e o lembrete em cima da hora;
    - o lembrete desse horário (`bvMLembreteEmCima` com o `lembrete_hora`) como a última saída da barbearia (`bvMLembreteUltimo`), com os mesmos fatos do `Preparar` (revisões R2-I1 e R3-M2). O de 1 h sai pelo Chat Master e não entra em `mensagens`, por isso só o envio dele conta;
    - a conversa fora da equipe (`bvMNaEquipe`).
    
    Fica de fora o barbeiro que só a equipe agenda (`bvMHumano`, que a linha da recusa também usa), que segue com a lista de sempre, sem o modelo. No TESTE, também fica de fora quem não é o barbeiro de teste (`fora_do_teste`). Fora disso, o `bv-confirmacao` responde como sempre: recusa na Graces e lista.
  - `bvMTituloRota`: com `ao_agente`, devolve `agente`. A checagem vem depois do `recentes`: se o id já respondeu, o título é o gêmeo.
  - `bvMConfEscolher`: o toque (`origem=id`) que não confirma e cumpre a regra, com as mesmas colunas, devolve `ao_agente`, sem claim. Também devolve `ao_agente` calado quando o id chega atrasado e o horário já foi cancelado pelo agente, ainda em cima da hora e com a conversa fora da equipe (revisões M2 e R2-M1: com a equipe, sai o "não está mais valendo" de sempre, e nunca há toque sem resposta). O título e o agente seguem como sempre.
- **`shared/config.js`**: `bvMCfgEmCima()`, com a chave, a janela, os barbeiros humanos, o barbeiro de teste só no TESTE e a fila humana. É usado pela rota, pelo claim e pelo `Preparar`.
- **`bv-recepcao`**
  - `Confirmacao aberta?` devolve `lista_abertas` (`inicio`, `id_profissional` e `lembrete_ms` das abertas), `ultima_saida_ms`, `fila_id` e `handoff_aberto`. O `ultima_lista` segue só para o consumo do título.
  - `Rota do titulo` calcula `ao_agente`.
- **`bv-confirmacao`**
  - `Selecionar`: o toque com id traz também as outras abertas, para a contagem, com o tocado primeiro (`LIMIT 5`). Traz também `lembrete_ms`, `ultima_saida_ms`, `fila_id` e `handoff_aberto`, com o mesmo SQL da rota (testado).
  - `Escolher` passa `emCima` e `agoraMs`.
  - `Registrar`: o `tg` não tira da rajada o título de `ao_agente` (`IS DISTINCT FROM`; revisão M7).
  - `Desfecho` não mudou: `ao_agente` não tem texto, recusa, proposta nem lista.
- **`shared/agente.js`**
  - `bvgDesistiu(texto, lembrete)`: com o lembrete, vale também a recusa curta (`BVG_RECUSA_G`, que divide com o `BVG_DESISTE` o mesmo "não vou / não posso", `BVG_NAO_VOU`). A hora do lembrete entra em `horas`, e a resposta leva `lembrete: true`. As demais regras seguem: lista branca, pergunta, negação, outra hora e outra palavra.
  - A recusa curta nunca casa antes de faltar ou desistir, nem com poder ou conseguir no meio. "Não vou poder faltar", "não vou poder desistir" e "não vou desistir" são presença (revisão C1). A falta negada sem o modal ("não vou faltar", "não desisti") é a `BVG_DESISTE_NEGADA` da correção da desistência negada (outra branch), que entra na integração.
  - `bvContextoEmCima`: com `lembrete`, acrescenta que o cancelamento encerra o lembrete e que `confirmar_presenca` não deve ser chamado.
- **`entregar-rajada`**
  - `Preparar`: com a chave ligada e o lembrete como a última saída da barbearia (`bvMLembreteUltimo` com o `ultima_saida_ms`, que não depende da sessão; revisões I2 e R3-M2), o lembrete em cima da hora deixa de segurar a desistência e entra no `bvgDesistiu`. "Não dá" a uma lista de horários sem "?" nunca cancela. Devolve `lembrete_em_cima` só quando a desistência saiu dele.
  - `Ler contexto`: as confirmações levam `lembrete_ms`. O `lembrete_hora` e o `ultima_saida_ms` usam o mesmo texto de SQL da rota e do claim (há teste de texto idêntico).
  - `Ferramenta cancelar`: passa `sinais`, só com `lembrete_em_cima`, para não mudar o resto do cancelar.
- **`shared/graces.js`**: o `bvGNormalizar` re-deriva a desistência com o mesmo lembrete (`v.sinais.lembrete_em_cima`). A proposta direta leva `dados.lembrete`, a marca para medir em PROD.
- **Fora do caminho de produção**
  - `smoke-agente.py` passou a ter o `evento_lista`, que saiu do `smoke-mensagens.py`, agora um alias.
  - Na suíte, o passo `lembrete` ganhou os modos `"lista"` (24 h com a lista) e `"hora"` (1 h), e entrou o passo `tocar_lembrete`, com os dois eventos do toque nessa ordem.
- **Topologia**: nenhum nó novo, ligação nova ou ciclo. Nenhuma chamada a mais ao modelo ou à Graces fora da janela. Dentro dela, o toque custa um turno do agente, o mesmo do item 20, no lugar da lista automática.

## Exclusões (as do item 20)
| Caso | Comportamento |
|---|---|
| Pacote | `bvgEmCima` → lista |
| Barbeiro que só a equipe agenda | Toque: lista automática. Texto: sem linha e sem `bvgEmCima` |
| Turno de retorno | `Preparar` e `bvgEmCima` |
| Turno que já fez escrita direta | `bvgEmCima` |
| TESTE com barbeiro real | Rota (`fora_do_teste`) e `bvgEmCima` |
| Outro agendamento na janela ou no mesmo dia | `bvEmCima`, nos futuros e na agenda relida (`agenda_mudou`) |
| Duas confirmações abertas | O toque segue como antes (o claim pelo id e a lista); o texto segue com `confirmar_presenca` |
| Conversa na equipe (fila humana, P9, transferência aberta) | O toque segue como antes, no `bv-confirmacao` (recusa e lista); o texto fica com a equipe (o agente calado), como no item 20 |
| Outra saída depois do lembrete | O toque segue como antes; a recusa curta por texto não vale |

## Corridas
Os dois eventos do toque chegam quase juntos e em qualquer ordem. A regra é a mesma nos dois lados, com os mesmos dados. Na fronteira da janela, a avaliação pode divergir por segundos, e todo caso cai no comportamento de antes:
- **O id avalia antes, fora da janela.** O id responde com a lista; o título vê `recentes` e é consumido, ou é tirado da rajada pelo `tg`.
- **O título avalia antes, fora da janela.** O título é consumido. O id adia, e o título, depois da espera, reivindica pela origem `titulo` e manda a lista.
- **O id chega muito depois, com o horário já cancelado pelo agente.** O id fica calado (`ao_agente`), sem o "não está mais valendo" (M2).
- **Regra do silêncio (R2-M2, resíduo).** A rota cobre o `bvTransferido` só em parte: falta o contato com `fila_id` nulo, `pedido.handoff` marcado e sem linha em `handoffs`. Nesse caso raro, o título vai ao agente calado.
- **Toque numa lista velha, com outra confirmação aberta em cima da hora (M3, resíduo).** A rota não sabe qual lista foi tocada e manda o título ao agente; o id responde pela linha tocada, e o `tg` tira o título da rajada se chegar antes do turno. É o mesmo padrão que já existia.

## Testes
- `tests/lembrete-em-cima.test.js` cobre a recusa curta com e sem o lembrete, a presença com faltar ou desistir negado (a parte da outra branch só é conferida quando ela está na árvore), `bvMLembreteUltimo`, as colunas da rota e do claim, o id atrasado, `bvMLembreteEmCima`, `bvMRecusaAoAgente`, a rota, o claim, a linha do contexto e a fase 1 direta com o lembrete do fluxo, inclusive em texto JSON. Também cobre o lembrete de outro horário, outro agendamento no dia e a marca `dados.lembrete`. Falhava antes: "Não vou poder" dava `null`.
- `tests/test_lembrete_em_cima.py` roda os nós renderizados (TESTE e PROD) e, com docker, as consultas `Selecionar` e `Confirmacao aberta?` num Postgres descartável.
- Os demais testes foram ajustados: a ordem do `Selecionar` em `test_workflows_mensagens.py`, o mapeamento de `sinais` do `cancelar` em `test_workflows_agente.py`, e o passo `tocar_lembrete` e os conjuntos de R138 a R140 em `test_suite_validacao.py`.
- Roteiros da suíte (não rodados nesta frente):
  - **R138**: toque em "Não vou poder", com o agendamento de 40 a 100 min à frente. A lista de 24 h saiu ontem e foi gravada 3 min depois do envio (revisão R3-I1). Cancela direto, sem lista; uma escrita `cancelar`. Depende do horário da loja, como o R132.
  - **R139**: o mesmo toque, com o agendamento de amanhã às 15:00. A lista de sempre, e depois o "Cancelar mesmo". Não depende da hora.
  - **R140** (contraprova, revisão C1): "Obrigado, não vou faltar" ao lembrete de 1 h, em cima da hora. Nada é cancelado. Depende do horário da loja. Só passa com a correção da desistência negada na árvore.
  - **R144**: "Não vou poder" por texto ao lembrete de 1 h, sem a confirmação de 24 h aberta. Cancela direto. Depende do horário da loja.
  - **R145** (revisões R2-I1 e R3-M1): o lembrete de 24 h de ontem sem resposta, gravado 3 min depois do envio; uma fala do agente depois dele; o de 1 h do mesmo horário agora; e o toque em "Não vou poder" (o título e o id). Cancela direto, com uma escrita. Depende do horário da loja.

## Chave
`graces.cancelar_direto_lembrete`: `true` no TESTE; em PROD, ligada pelo owner em 22/12, depois da medição (R138–R140, R144 e R145, 29 de 30). Desligada, nada muda: o claim, a rota, o `Preparar` e o `cancelar` ficam como antes. A janela é a `graces.cancelar_direto_min` (120); em 0, a regra também desliga.
