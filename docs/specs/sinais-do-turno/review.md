# Revisão: sinais do turno

Revisão do próprio diff contra os pilares do plano (deduplicação, segurança, performance, escalabilidade) e contra a promessa de
"sem mudança de comportamento, exceto o `poupa`".

| # | Achado | Tratamento |
|---|---|---|
| 1 | Os sinais leem a fala com a `bvFala` (marcas de áudio fora, sem acento), que morava em `graces.js` com a regra do sim, e o `Preparar` não inclui esse arquivo. Copiar violaria a deduplicação. | O sim (`BV_SIM`, `BV_EMOJI_SIM`, `bvFala`) foi movido para `agente.js`, com `bvDisseSim`; `bvgConfirmou` e `bvgCancelarSemSimAntes` usam a regra movida. `graces.js` é sempre incluído depois de `agente.js` (conferido nos 6 nós que o incluem, e as combinações de inclusão compilam sem nome repetido). A bateria do sim em `graces.test.js` segue verde. |
| 2 | A linha do laço foi reescrita (`sinais.corrida ? '' : (sinais.laco_ativo ? bvLaco : bvPerguntaAberta)`). | Equivalente à anterior: com corrida, nada; com `poupa` ou retorno, `bvPerguntaAberta`; senão `bvLaco` ou, vazio, `bvPerguntaAberta`. `bvLaco` é pura e roda duas vezes no turno (custo desprezível). |
| 3 | `falaBarreira` subiu no `Preparar` para os sinais lerem a fala sem o título "Agendar horário" do convite (a palavra "agendar" passa no sim). | Só mudou de lugar; as dependências (`enviado`, `falaSem`, `fala`) já estavam definidas antes. |
| 4 | Campo novo numa ferramenta já travou a chamada ao modelo (19/11). | Aquele era `$fromAI`, visível ao modelo. `sinais` é expressão do fluxo, fora do `$fromAI` (teste confere que o modelo só preenche `motivo` em `transferir_atendimento`). A medição no TESTE fica para a fase de validação do plano. |
| 5 | A expressão do `Transferir por limite` faz `JSON.parse`; um JSON inválido seria erro no nó, que segue com `continueRegularOutput` sem transferir. | O `Preparar` sempre devolve `JSON.stringify` de um objeto, e a expressão tem `|| '{}'`. Teste roda a expressão com e sem sinais. |
| 6 | `pediu_equipe` é largo: "outra pessoa" e "pedi pra alguém marcar" também acendem. | Intencional: o sinal só autoriza (falso positivo = o comportamento de hoje; falso negativo bloquearia um pedido de equipe). Fica o aviso para a F1: não transferir só por ele. |
| 7 | `oferta_equipe_aceita` exige ausência de corrida: o "sim" que chegou antes da oferta respondia a outra coisa (caso da mensagem cruzada, 175681). | Mantido; testado (é o r57). Fala com negação ("não sei, sim pode") não aceita. |
| 8 | `poupa` vai junto no JSON, além dos sinais pedidos. | É o `escolheu_opcao` de sempre; sem dado de cliente. Documentado na spec. |
| 9 | Nota para a F1: o item (d) do plano (proposta pendente com fala confirmando) precisa da fala do cliente na ferramenta de transferência, que hoje não recebe `texto_cliente`. | Fora do escopo desta fase (não muda comportamento). A F1 acrescenta o campo no nó da ferramenta (não é o `Preparar`, então não conflita com as outras frentes). |
| 10 | Revisão da fase 0 (alto): `oferta_equipe_aceita` exigia `bvDisseSim` (o `BV_SIM`, lista do consentimento de escrita), mais estrito que o plano ("ofereceu a equipe e a fala nova não nega") e sem registro de desvio. "passa", "passa pra eles", "pfv", "por gentileza", "chama eles", "eu queria", "valeu" davam falso; com a F1 (a) lendo o sinal, quem aceitou seria bloqueado, contra a regra do item 6. | Corrigido na causa, em `bvSinaisTurno`: `!corrida && oferta na última fala && fala não vazia && !bvNegou`. Fala vazia (turno só de imagem, só marca de áudio) não conta. A função real rodada dá verdadeiro nas 7 respostas acima e falso em "não, obrigado", "deixa, vejo outro dia", "n" e vazio. "obrigado" e "qual o endereço?" passam a autorizar: o sinal só libera, quem decide transferir segue sendo o modelo. `bvDisseSim` e `BV_SIM` seguem em `agente.js` junto com a `bvFala`, usados só pelo `graces.js`. |

Segurança: os sinais são booleanos e uma hora, sem nome, telefone ou texto; nada novo vai a registro. A cláusula do Jayme e as
barreiras de escrita não foram tocadas. Escalabilidade: nenhum nó, ligação ou ciclo novo (o teste de contagem de nós e
ligações do `AgendarNoToque` segue igual); estado nenhum novo; nenhuma migração.
