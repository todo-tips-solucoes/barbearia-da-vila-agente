# Plano: celular sem o nono dígito

## Como

- `workflows/shared/mensagens.js`: `bvMSemDdi` (só dígitos, sem o `55` de um número de 12 ou 13 dígitos com DDD válido) e `bvMCelular` (o
  anterior, com o 9 depois do DDD no celular antigo). Ficam ao lado do `bvMDig`, que os lembretes usam, e são construídos com
  ele. Os nós do `bv-graces` já incluem `mensagens.js` antes de `graces.js`, e `graces.js` já o carrega nos testes.
- `workflows/shared/graces.js`:
  - `bvgSoDigitos` e `bvgCelular` saem; `bvgReqCelular(telefone, celular)` monta a busca, usada pelo plano do
    `identificar_cliente`, pelo do `meus_agendamentos` e pela segunda busca.
  - Passo do `identificar_cliente`: com 0 cadastros, sem `meta.sem9` e com `bvMSemDdi !== bvMCelular`, devolve a segunda busca
    e marca `meta.sem9` (uma vez só). O `meta.etapa` não é usado, porque já significa "histórico".
  - Passo do `meus_agendamentos` (`etapa: 'ident'`): repassa o `sem9` à identificação interna e, se ela pedir a segunda busca,
    devolve a chamada mantendo a etapa.
  - `cadastrar_cliente`: `celular: bvMCelular(telefone)` no corpo e na comparação de homônimo.

## Pilares

- Deduplicação: uma regra de celular só, em `mensagens.js`; nenhuma regex copiada (o `bvgSoDigitos` duplicado sai).
- Segurança: nenhum dado novo em registro; o fixo não ganha o 9; nenhuma escrita nova.
- Performance: 1 GET a mais só para número que ganhou o 9 e não achou nada; nenhuma rodada do modelo.
- Escalabilidade: nenhum nó nem ligação nova (o laço `Passo` -> `Tem chamada?` já existe e tem teto de 16 estágios); estado só
  em `meta` da chamada; nenhuma migração.

## Testes

- `tests/mensagens.test.js`: casos do `bvMCelular` e do `bvMSemDdi` (12, 13, 11 e 10 dígitos, DDD 55, fixo, simulado,
  estrangeiro, vazio).
- `tests/graces.test.js`: caso 174158 com números fictícios na identificação, no `meus_agendamentos` e no cadastro; segunda
  busca vazia, achando o cadastro antigo e falhando; número já com o 9 e fixo sem segunda busca.
- `tests/test_workflows_agente.py`: o celular buscado é sempre o do WhatsApp (`bvgReqCelular(i.telefone`), 3 usos.
- Sem roteiro: a suíte usa números simulados (DDD `00`), que seguem com o `55` e são buscados como no develop (testado em
  `mensagens.test.js` e `graces.test.js`).
