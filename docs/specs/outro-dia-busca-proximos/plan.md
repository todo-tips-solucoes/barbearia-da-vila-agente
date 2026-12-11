# Plano

- `config`: `graces.outro_dia_dias` (6) nos dois ambientes, lida em `config.js` e validada em `scripts/verificar-repo.py` (`regras_outro_dia`: 0 a 10 e 2 x valor <= `max_consultas_estagio`).
- `graces.js`: `bvgDiasAdiante` (teto), `bvgProximosDias` (datas, nunca antes de hoje), `bvgQuando` com o fim do período, `i.dias` na chave da busca.
  - Cauda de `horarios_livres`: o item leva `data`, `ag`, `periodo`, `a_partir`; a orientação ensina o `id_opcao`.
  - Plano: `id_opcao` da decisão vira busca de `i.dias` dias (campos do modelo apagados); as barreiras por dia são os predicados `jaTem` e `comHumano`, os mesmos da busca de um dia; saída com 2N consultas (N grades, N ocupações).
  - Passo: `meta.dias` escolhe o primeiro dia com horário e reentra no passo comum com a resposta desse dia; sem achado, reemite a decisão.
- `agente.js`: `bvContextoOferta` e a regra do prompt mandam usar o `id_opcao`.
- Sem campo novo na ferramenta (a ordem dos campos é frágil), sem nó novo e sem mudança no `bv-graces.json`.
- Deploy (owner): `bv-graces` antes do `entregar-rajada`; na ordem inversa nada quebra, só atrasa o efeito. A suíte (R42, R37, R20, R18, 6 a 8 vezes) é do owner.
- Risco: 12 consultas em paralelo por toque (timeout de 15 s cada); desliga com `outro_dia_dias: 0`.
