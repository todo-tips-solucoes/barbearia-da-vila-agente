# Revisão

- Regra nova coberta por teste unitário (29 falas positivas, 35 negativas, barreiras, tempo em fala adversa).
- Sem dado de cliente real: números fictícios (`11 90000-0001`).
- Risco aceito: número de terceiro citado numa chamada `ja_cliente` transfere um turno antes; número ditado por extenso segue pedindo o número.
- Pilares: reusa `bvFala`, `bvMCelular`, `bvMCom9`, `bvgEncaminhar`; nenhum texto novo ao cliente; a flag não entra de fora; duas regex limitadas, sem I/O.
- Medição do prompt só na suíte do owner (R80).

## Revisão adversarial (10/12)

- Importante, `BVG_NUM_DECL` apertada: corrigido. Reescrita com a negação e o verbo em qualquer ordem ("estou mais usando", "tô", "acesso ao"), objeto antes do verbo ("esse número eu não uso mais"), "perdi/troquei o meu número", "meu número mudou", "número antigo", "só uso esse número aqui" e o telefone colado ao dois-pontos ("antigo:11 ..."). A exclusão de terceiro passou a olhar o dono do número: "do (meu) cadastro" e "do celular antigo" valem; qualquer outro "de/da/do X" não. Testes: as 14 falas novas da lista positiva.
- Menor, sufixo `|numero_antigo` na segunda chamada: corrigido. `segundaChamada` é calculada uma vez e usada na condição da pergunta e no sufixo; teste da segunda chamada com a prova (`encaminhar_equipe|ja_cliente`).
- Menor, falsos positivos: corrigido para "vcs", "vc", "recepção", "da minha esposa", "fixo", "business", negação ("não/nunca mudei"), "linha de ônibus" (linha saiu do verbo mudei/troquei), "o mesmo número" (veto) e "só tenho esse" sozinho (exige número ou advérbio). Testes: 10 falas novas na lista negativa. Não corrigido, risco aceito: qualquer número de 10 ou 11 dígitos com DDD válido (ex.: "pedido 1234567890") vale como telefone; só age com o motivo `ja_cliente` escolhido pelo modelo.
- Menor, CPF válido no teste: corrigido, trocado por `39053344700` (dígito verificador inválido).
