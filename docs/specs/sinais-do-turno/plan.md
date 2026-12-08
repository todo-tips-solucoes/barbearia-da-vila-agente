# Plano: sinais do turno

## Como

1. `shared/agente.js`
   - `bvSinaisTurno({ itens, hist, opcoes, fala, retorno })`, reusando `bvCorrida`, `bvToques`, `bvVezesDaLista`,
     `bvOfereceEquipe`, `bvNegou`, `bvLaco` e o vocabulário `BV_PESSOA`.
   - O sim do cliente (`BV_SIM`, `BV_EMOJI_SIM`, `bvFala`) sai de `shared/graces.js` e passa a morar aqui, com `bvDisseSim`
     (sim sem negação). O `Preparar` lê a `bvFala` nos sinais e não inclui `graces.js`; mover a regra inteira evita copiar a
     leitura da fala. O aceite da oferta não usa o `BV_SIM` (achado 10 da revisão). O `bvgConfirmou` e o
     `bvgCancelarSemSimAntes` passam a usar a regra movida, sem mudar o que decidem.
2. `Preparar` (`workflows/sub/entregar-rajada.json`)
   - `const sinais = bvSinaisTurno(...)`, com a fala da barreira (`falaBarreira`, sem o título do convite), que sobe para antes
     do cálculo.
   - `poupa = sinais.poupa`; a linha do laço e a da corrida leem `sinais.laco_ativo` e `sinais.corrida`.
   - A saída ganha `sinais: JSON.stringify(sinais)`.
3. Encanamento, sem nó novo:
   - `Ferramenta transferir_atendimento`: `sinais` = `$('Preparar').first().json.sinais` (fora do `$fromAI`).
   - `Transferir por limite`: `sinais` com `origem: 'fluxo'`.
   - `bv-graces`: `sinais` no `Gatilho` e em `BVG_CAMPOS` (o `Normalizar` recusa campo desconhecido); `bvgSinais` faz o parse
     seguro.
4. Contrato `ferramentas-graces.md`: a entrada fixa nova.

## Deploy

`bv-graces` antes do `entregar-rajada` (a ordem de sempre: o `Normalizar` do `bv-graces` antigo recusaria o campo novo). Para
voltar, a ordem inversa.

## Riscos

- Campo novo na ferramenta: não é `$fromAI`, então o modelo não o vê (o problema de 19/11 foi um campo visível ao modelo).
- O toque ambíguo deixa de poupar o laço: até a frente F2 (homônimos sem lista) entrar, a lista de dois cadastros iguais
  repetida pode transferir pelo laço na terceira vez, em vez de na quarta. É a correção pedida no plano (C3).
