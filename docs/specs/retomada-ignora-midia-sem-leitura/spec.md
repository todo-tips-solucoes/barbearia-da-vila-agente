# Retomada do vigia ignora mídia sem leitura

Correção pequena achada num atendimento de PROD em 09/12.

## Problema

Depois que a equipe fechou o atendimento, o cliente mandou mídias que o agente não lê (tipo `outro`: figurinha, vídeo, documento). Uma hora depois o vigia encerrou a fila humana e retomou, porque o SQL do `Filas paradas` trocava a mídia por `'?'`, que o `bvMRetomaFila` trata como pergunta. O cliente recebeu "Não consegui entender o que você mandou" sobre uma figurinha antiga.

## Regra

1. O SQL do `Filas paradas` entrega `tipo = 'outro'` como `[sem_leitura]`; áudio e imagem continuam `'?'`.
2. `bvMRetomaFila` ignora `[sem_leitura]` (constante `BVM_SEM_LEITURA`):
   - equipe respondeu e só vieram mídias sem leitura: não retoma;
   - mídias sem leitura e texto: decide só pelo texto;
   - equipe nunca respondeu: retoma, como antes.
3. `bvMSoAgradeceu` não muda. Nenhuma consulta, nó ou ligação novos.

## Critérios de aceite

- Só mídia sem leitura depois da equipe: `false`. Mídia sem leitura e "Obrigado": `false`. Mídia sem leitura e pergunta: `true`. Equipe sem resposta e só mídia sem leitura: `true`. `'?'` sozinho: `true`.
- O teste do vigia confere o `WHEN m.tipo = 'outro' THEN '[sem_leitura]'` no SQL.
