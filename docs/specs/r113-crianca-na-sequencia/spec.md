# Spec: criança citada diante da sequência só de adultos (R113)

Decisão do owner (22/12/2026, pela recomendação do diagnóstico `relatorios/lote-2112/diag-r113.md`, fora do git).

## Problema
No R113 o cliente pede "dois horários de corte amanhã à tarde", escolhe "corte adulto" e toca no 1º item da sequência "corte adulto + corte adulto". O resumo pergunta "O outro corte é para quem?". Ele responde: "Um é pra mim, corte adulto, e o outro é pro meu filho de 9 anos, corte infantil".

Nada no contexto do turno dizia ao modelo que a sequência só de adultos ficou velha:
- `bvTrocaServico` só olhava a oferta `horario`;
- a orientação "criança tem outro serviço, busque de novo" só vinha no resultado do `agendar` do turno anterior.

O modelo oscilava. Na agenda de 10 horários, só 3 de 9 tentativas deram certo:
- (a) não buscava de novo e pedia "escolha novamente" sem lista;
- (b) buscava a sequência errada, e no turno seguinte o `ja_tocou` (`sinais.escolha_seq`) segurava a busca certa.

## Regra
- A oferta atual é uma **sequência só de adultos com dois cortes ou mais** (`bvSeqDeAdultos`: nenhum serviço de faixa de idade e dois `bvEhCorte`; uma pessoa não faz dois cortes, e "cabelo e barba" é de uma pessoa só), e a fala do turno cita uma criança. Isso é troca de serviço. A fala cita uma criança (`bvCriancaDeIdade`) quando:
  - diz um serviço de idade ("infantil", "juvenil", "criança", "kids", "adolescente": `bvServicoDeIdade`) ou cita filho, filha, neto, sobrinho, criança, menino ou enteado (`bvgCitaCrianca`);
  - e nem todas as idades ditas de outra pessoa são de adulto (`bvIdadeAdulta`; o owner pediu a criança "com idade de criança"). Contam "N anos" sem "eu" ou "tenho" antes, o número logo depois da pessoa ("meu filho 8", "filho, ele tem 25"), a dezena por extenso ("vinte e cinco anos") e "ele é adulto" ou "são adultos". A idade de quem escreve ("eu tenho 40 anos") não conta.
- Efeitos, todos pelo `bvTrocaServico` que já existia:
  - **Preparar:** a linha "A mensagem nova cita uma criança diante da lista de horários atual, que é só de serviço de adulto ... se algum dos horários é dela, essa lista não vale; busque os horários de novo (horarios_livres) com o serviço de cada pessoa ... Se ela não vai cortar, siga com essa lista" vai ao contexto do turno, nunca ao `bvPrompt`. Ela é condicional porque a criança pode só acompanhar (revisão M2).
  - **Compor:** sem busca nova no turno, a lista velha não volta e não arma o laço (`troca`).
  - **Sinais:** é dado novo (`bvDadoNovo`), então `laco_ativo` fica falso, e o toque na lista velha junto dessa fala não gera `escolha_seq`. Com isso o `ja_tocou` não segura a busca nova.
- O toque na lista **nova** (adulto + infantil) vale como sempre (`escolha_seq`, `ja_tocou`). O resumo e o "sim" seguem iguais.
- "Adulto" diante de adulto + infantil, os qualificadores (máquina, barba...) e o filho com idade de adulto **não** são troca na sequência.
- A lista de horários (R18) passa a ler o mesmo vocabulário de criança e a mesma idade, com o texto de antes. "Pro meu sobrinho" diante da lista de adulto agora é troca. "Pro meu filho de 30 anos" deixa de ser. "Eu tenho 40 anos e meu filho 8" segue sendo.

## Um lugar só
- `BVG_GENTE`, `BVG_CRIANCA` e `bvgCitaCrianca` saíram de `graces.js` para `agente.js` sem mudar o comportamento. `graces.js` é incluído depois de `agente.js` e continua a lê-los na barreira do Jayme (`cita_crianca`, conservadora, sem a idade).
- A criança "com idade de criança" é uma regra só, `bvCriancaDeIdade` em `agente.js`. Ela vale para a linha (fala do turno) e para o portão, o resumo e o "sim" (falas da sessão, `i.crianca_idade`). A idade reaproveita `BV_NUM_IDADE`, `BV_DURACAO` e `BVG_GENTE`.

## Pilares
- **Desempenho:** sem chamada a mais ao modelo. O texto vai na mensagem do turno ("Contexto do sistema"); o `bvPrompt` não muda.
- **Escalabilidade:** sem nó, conexão ou ciclo novo.
- **Segurança:** as barreiras do Jayme e do barbeiro de teste estão intactas, e nenhum registro novo foi criado.
- **Dedup:** o regex `filh[oa]s?` do `bvTrocaServico` deu lugar ao `bvgCitaCrianca`.

## Sem chave
A mudança só acrescenta uma linha de orientação e cala a lista velha num caso estreito. O pior caso é o modelo ignorar a linha, e aí o comportamento é o de antes. A escrita segue com as mesmas barreiras (`para_quem`, `outro_e_crianca`). Para voltar atrás, basta reverter o commit.

## Rodadas 2 e 3: a escrita (owner e revisão, 22/12)
- **Risco:** o modelo pode ignorar a linha e trazer outra sequência só de adultos. O toque com prova nela gravava os dois adultos direto, um deles para a criança. Esse caminho já existia antes da rodada 1.
- **Condição, um predicado só (`bvgCriancaNaSeq`):** a criança com idade de criança na sessão (`i.crianca_idade`, derivado na normalização) e a sequência só de adultos com dois cortes ou mais (`bvSeqDeAdultos`).
- **Portão** (`bvgSeqSemQuem`, que é o portão do `bvgTocou`): com a condição, o toque não grava direto e vai ao resumo. "Cabelo e barba" com "Boa tarde meninos" ou "meu filho me indicou" na sessão grava no toque, como na develop (revisão I1).
- **Resumo** (`bvgCriancaNoResumo`, na saída única do passo): o resultado leva `crianca`, que manda perguntar para quem é o outro corte. Sendo de criança, o modelo busca de novo com o serviço de cada pessoa; ele só segue com o resumo se o cliente disser que os dois são adultos. Vale mesmo com o `para_quem` já perguntado (revisão I2).
- **"Sim"** (`outro_e_crianca`): a mesma condição, mas só com a **prova forte** (`bvCriancaProvada`, `i.crianca_forte`; rodada 4, revisão I3). Prova forte é a idade de criança dita de outra pessoa, ou "infantil", "juvenil", "kids" ou "adolescente" ditos na sessão.
  - Com ela, o "sim" sozinho e o "sim, o outro é do meu filho de 9" não gravam, e a confirmação deixa de valer. Antes, a barreira só pegava a criança dita no próprio turno do "sim" e só na sequência com o serviço repetido.
  - **Só a prova fraca:** a palavra de criança sem idade ("Boa tarde meninos", "meu filho me indicou", "vocês atendem criança?", o filho adulto) leva ao resumo, que pergunta, e o "sim" grava. Recusar ali travava dois adultos de verdade ("é pro meu irmão", "dois adultos", "ele tem 25", "maior de idade") até o laço e a equipe.
  - **Saídas da prova fraca:** "o outro é do meu filho de 25 anos", "os dois são adultos" ou "ele já é adulto" desligam também o portão e a pergunta (revisão M3).
  - **Não são idade:** a hora depois da pessoa ("eu e meu filho, 10:00") e o tempo ("tem 2 anos que").
- **Removido:** `crianca_turno` (a fala do turno), que só a barreira antiga lia.

## Fora do escopo
- A lista de horários (um serviço só): o toque com prova num corte de adulto, com a criança citada, ainda grava direto.
- O número sem "anos" longe da pessoa não conta como idade: "meu filho tem 30" conta; "meu filho, que já trabalha, tem 30" e "tem 30, o meu filho" não.
- **Contradição:** a prova forte dita e, depois, "os dois são adultos" seguem recusando o "sim" da sequência de adultos. O modelo busca de novo; sem saída, vai ao laço e à equipe.
- O "Boa tarde meninos" com dois adultos ainda passa pelo resumo, com um turno a mais; só não trava mais (revisão I3, opcional não feito).
- Vocabulário que não conta como criança (revisão M4): "garoto", "moleque", "caçula", "pequeno", "criançada".
- Vocativo ("ah meu filho, tanto faz") e negação ("não é meu filho, é meu irmão") ainda contam como criança. A linha condicional e a pergunta do resumo reduzem o efeito.

## Medição no TESTE
R113 de 6 a 8 vezes, contando à parte as falhas de lógica (K4) e as de K7. R18, R94 e R95, de 6 a 8 vezes cada. R63 a R66, R88 e R93 a R98, uma rodada.
