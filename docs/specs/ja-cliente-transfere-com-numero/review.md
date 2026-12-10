# Revisão

- Regra nova coberta por teste unitário (15 falas positivas, 24 negativas, barreiras, tempo em fala adversa).
- Sem dado de cliente real: números fictícios (`11 90000-0001`).
- Risco aceito: número de terceiro citado numa chamada `ja_cliente` transfere um turno antes; número ditado por extenso segue pedindo o número.
- Pilares: reusa `bvFala`, `bvMCelular`, `bvMCom9`, `bvgEncaminhar`; nenhum texto novo ao cliente; a flag não entra de fora; duas regex limitadas, sem I/O.
- Medição do prompt só na suíte do owner (R80).
