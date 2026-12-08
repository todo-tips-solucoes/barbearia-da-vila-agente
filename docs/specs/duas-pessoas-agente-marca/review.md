# Revisão: duas pessoas ou mais no cadastro de quem escreve

Revisão do próprio diff contra o código real e os pilares do plano (deduplicação, segurança, performance, escalabilidade).

## Achados e tratamento

| # | Achado | Tratamento |
|---|---|---|
| 1 | A prova antiga era o sinal que dispensava a oferta da equipe; mantê-la transferiria de novo. | `duas_pessoas` só transfere com `comSinal` (`bvSinaisTurno`), como `nao_resolvi`. A prova só liga a barreira da D2. Teste: 23 falas "devem disparar" recebem `marque_por_este_numero`; com `pediu_equipe`, laço, oferta aceita e origem `fluxo`, transfere. |
| 2 | `outra_pessoa` com a prova caía no ramo que pede o número do cadastro (175794). | `mot` vira `duas_pessoas` antes desse ramo; nenhuma marca `pediu_numero` é gravada. `outra_pessoa` sem a prova segue pedindo o número. |
| 3 | A recusa afirmava "cadastro do titular" sem conferir. | Só com `ctx.pedido.idCliente`; com `cliente_sem_cadastro`, "o cadastro é o de quem escreve, feito na hora de marcar"; pedido não identificado não afirma nenhum. O convite "se o motivo é outro" sai do `duas_pessoas` e fica no `nao_resolvi`. |
| 4 | `BVG_OUTRA_PESSOA` também compõe `BVG_NAO_E_OS_DOIS` (cabelo e barba). | Não foi tocada. A camada estendida é à parte. Teste de equivalência com cópia das regexes antigas e 3.000 frases de semente fixa. |
| 5 | Regras do prompt "em duas cópias". | A regra de duas pessoas e a recusa repetem o caminho (sequência, um de cada vez) por serem lidas em momentos diferentes (prompt de todo turno; retorno da ferramenta). Fica uma só fonte da decisão (o código do `transferir_atendimento`), e o teste do prompt fixa cada frase. |
| 6 | `id_opcoes_servicos` com o mesmo serviço duas vezes (dois filhos). | Conferido no plano da busca: aceita `['1','1']`. Teste fixado. |
| 7 | "Para os N" e "N pessoas" podem ser contagem de outra coisa. | Só com "para os"/"pros" seguido de pontuação ou fim, e "N cadeiras"/"N pessoas". Teste "não podem disparar": "os 3 serviços", "pode cancelar os 3", "nos 3 próximos sábados", "pode ser às 3" e outros. |
| 8 | Consentimento. | Nenhuma escrita nova: a gravação continua pelo resumo e pelo sim, ou pelo toque direto já existente. A prova segue derivada da fala, fora de `BVG_CAMPOS` (de fora dá `campo_desconhecido`). Cláusula do Jayme e filtro do barbeiro de teste intactos. O registro grava só códigos. |
| 9 | Performance e escalabilidade. | Nenhuma chamada nova à Graces, ao Chat Master nem ao modelo; regex sobre até 600 caracteres; nenhum nó, ligação, ciclo ou migração; nenhuma chave de config. |

## Verificação adversarial (08/12)

| # | Achado | Tratamento |
|---|---|---|
| A1 (baixo) e A5 | Plural solto ("meus filhos adoraram", "tem corte para crianças?") ligava a prova. | Plural só depois de "pra/para/de" ou com numeral ("meus dois filhos"; "tenho dois filhos" fora); "crianças" saiu do plural. Teste em "nao". Limite: "cancela o dos meus filhos" ainda liga (sem efeito de escrita). |
| A2 (médio) | Cinco listas de parentes sem paridade. | Uma lista (`BVG_PAR_BASE`, `BVG_PAR_PLURAL`) alimenta o par, o plural e o parente estendido; `BVG_TITULAR_EU` separa o "eu e" do "os dois". Teste de paridade com o que `BVG_OUTRA_PESSOA` cita. |
| A3 (baixo) | Prompt e recusa repetem a regra. | A frase de limites é idêntica nos dois, e um teste exige o mesmo texto nos dois arquivos. O resto da repetição segue como o item 5. |
| A4 (baixo) | Falso positivo tira o pedido de uma pessoa do ramo do número. | Mitigado pelos achados A1, A6 e A7; "meu pai e minha mãe" segue ligando (dois adultos: é pedido de duas pessoas, aceito). |
| A6 (médio) | "pras 3" é hora. | A contagem aceita só "pros N" e "para os N". |
| A7 (médio) | Segundo turno de `outra_pessoa` desfazia a transferência prometida. | Com a marca `pediu_numero` de `outra_pessoa` de turno anterior, a prova não converte o motivo. |
| A8 (médio) | "os dois" dos serviços, junto de marido etc., passava. | Essa perna usa só "eu e", "e eu", "mim e". Limite: "corte e barba pro meu filho, os dois" segue como antes (base). |
| A9 (médio) | "esposo", "eu e meu amigo/primo/cunhado/tio", "meus pais/irmãos", "somos 3", "marido e filho". | Cobertos pela lista única, plural após preposição, "somos N" e "para dois". Sem cobertura: "nós dois" e "meu filho e o amigo dele" (dele/dela exclui de propósito). |
| A10 (médio) | Quatro pessoas ou mais esbarram em 3 serviços por sequência e 3 agendamentos por dia. | Prompt e recusa dizem o limite: marcar até ele e a equipe continua o resto. Teste da frase nos dois arquivos. |
| A11 (médio) | Roteiros não conferiam a escrita no estado. | `pendentes: 0` em R61 e R63 a R66. `escritas` não entra: há dois caminhos válidos (`agendar_conjunto` ou dois `agendar`) e a lista é comparada por igualdade. |
| A12 (baixo) | `confira_a_proposta` prometia transferir. | Para `duas_pessoas` o texto manda seguir a orientação (marcar por aqui). |
| A13 (baixo) | A recusa dizia "duas pessoas ou mais" sem a prova. | Sem `cita_duas_pessoas`, o texto fala do dependente e não pergunta "o serviço de cada um". |
| A14 (baixo) | Equivalência do cabelo e barba quase só comparava falso. | Seis frases fixas, verdadeiras e falsas, somadas ao sorteio. |
| A15 (baixo) | Duas cadeiras ao mesmo tempo no mesmo cadastro: a Graces aceita? | Não verificado (sem escrita nesta rodada); fica para a sonda da D18. |

## Varredura das rajadas reais

Script fora do git, sobre 1.850 rajadas de clientes (novembro a 08/12), com a prova do `develop` e a nova: a prova subiu de 2 para 6
acertos. Os 4 novos são pedidos de duas pessoas ou mais (marido e filho, dois filhos, "2 cadeiras", "para os 3"); acerto fora de
pedido de duas pessoas ou mais: 0. A frase "quais os 3 primeiros dígitos" do rascunho antigo não casa. Nenhuma fala fica no repositório.

## Nós a validar pela sessão principal

Nenhum. Não mudou parâmetro de nó Postgres, IF ou Crypto. Em `workflows/sub/entregar-rajada.json` mudou só o texto do parâmetro
`description` do nó `Ferramenta transferir_atendimento` (`toolWorkflow`). Os nós Code usam o código de `workflows/shared/`, coberto
por `tests/graces.test.js`, `tests/agente.test.js` e `tests/test_workflows_*.py`.

## Limites

- Nome próprio sem parentesco ("é pro fulano e pro sicrano") não passa na prova: quem decide é o prompt (R64, 8 de 8).
- No TESTE o único barbeiro recebe todas as escritas, então "barbeiros diferentes, um de cada vez" não é medível lá.
- As provas no TESTE (R61, R63 a R66 e R6, 8 repetições) ficam para a sessão principal.
