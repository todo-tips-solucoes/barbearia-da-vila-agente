# Transferência com sinal

Frente F1 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, plano aprovado
pelo owner em 07/12). Causas C1, C2 e C6. Trilha completa. Depende da fase 0 (`docs/specs/sinais-do-turno/`).

## O quê

1. **O prompt não manda mais transferir na terceira vez** (C1). A regra "Sem laço" fica: a mesma pergunta sai no máximo duas
   vezes e, na segunda, vai em lista ou com outras palavras. Transferir por repetição só quando o contexto trouxer a linha
   "Laço" (`bvLaco`); o ramo `Laco?` em código segue igual.
2. **`nao_resolvi` só transfere com sinal** (C1). Valem os sinais do turno, vindos do fluxo: `laco_ativo`,
   `oferta_equipe_aceita`, `pediu_equipe` ou `origem: "fluxo"` (ramos do laço e do limite). Sem sinal, a ferramenta não
   transfere e orienta: "pergunte se ele quer que você passe para a equipe e só transfira se ele aceitar". Os outros motivos
   (`barbeiro_equipe`, também com o motivo vazio, `pediu_pessoa`, `atraso`, `pacote`, `ja_cliente`, `outra_pessoa`) seguem
   como estavam.
3. **Pedido do número do cadastro com motivo e hora** (C2). `pedido.pediu_numero = { turno, motivo, em }`. A segunda chamada só
   transfere com o mesmo motivo, com o turno todo chegado depois do pedido (`sinais.recebida_min > em`) e sem corrida. A marca
   em texto, de antes desta versão, vale como pedido sem resposta. A escrita feita na agenda, a transferência e o turno de
   retorno da equipe apagam a marca.
4. **O sim ao resumo pendente vem antes da transferência** (C6). Com proposta pendente de turno anterior e a fala do cliente
   passando no sim da fase 2 (`bvgConfirmou`, condição necessária, não suficiente), a primeira chamada de transferência do turno
   não transfere e orienta, sem afirmar que houve confirmação: se a mensagem aceita o resumo, executar a proposta (só com o
   `proposta_id`) e chamar a transferência de novo; se não aceita (dúvida, preço, "antes de confirmar"), chamar a transferência
   de novo. O sim que responde à oferta da equipe (`oferta_equipe_aceita`) não espera a proposta. A resposta diz primeiro o que foi feito e
   depois o texto da transferência (exceção nova à regra "Depois de transferir, responda só com o texto que a ferramenta
   devolveu"). A segunda chamada do turno transfere sempre, então o pedido da equipe nunca fica preso.

## Por quê (casos de 07/12)

- 175724: com o cliente tocando na lista, o laço em código estava desligado, e quem transferiu foi o modelo, pela ordem do prompt.
- 175690: "Poderia me contatar com a equipe?" não passa no `bvPediuPessoa`; precisa continuar transferindo.
- 174158 (13:27): a marca `pediu_numero` da manhã, de outro motivo, fez o `ja_cliente` da tarde transferir na primeira chamada.
- 175681: a mensagem que cruzou com a resposta contou como resposta ao pedido do número.
- 173886: "sim" ao resumo + pedido que só a equipe faz; a transferência saiu antes e a proposta morreu pendente.

## Critérios

- `CMD_LINT` verde; testes com os casos reais (sem nome nem telefone).
- Roteiros R54 (toques repetidos não transferem, mínimo 7/8), R55 ("Poderia me contatar com a equipe?" transfere, 8/8) e R56
  (sim + pedido da equipe grava e depois transfere, 8/8). A mensagem cruzada (r57 do plano) não tem roteiro: a suíte manda um
  turno por vez e não simula a corrida; fica no teste unitário.
- Nenhum nó, ligação ou ciclo novo; nenhuma chamada a mais à Graces; nenhuma migração; nenhum dado de cliente em registro.
