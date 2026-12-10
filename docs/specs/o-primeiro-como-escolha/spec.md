# "O primeiro" vale como escolha do primeiro horário

Decisão (b) do owner, 10/12. O smoke c1/c4 antigo mostrava a lista voltando duas vezes e a transferência na terceira (plano de 08/12, seção 7.6).

## O quê

1. Diante da lista de horários aberta, a fala inteira "o primeiro", "pode ser o primeiro", "a primeira opção", "pode ser o primeiro que você sugerir" (e variações próximas) escolhe o primeiro item da oferta. Resolvido em código (`bvPrimeiroHorario`, ao lado de `bvToques`), entrando pelo mesmo caminho da escolha digitada: linha no contexto, `agendar` com o id, resumo e sim.
2. Não é toque: `bvToqueDireto` e `bvgTocou` não mudam e a gravação direta continua exclusiva do título exato da lista. A fala nunca grava sem o sim.
3. Conta como escolha para o laço (`toque_com_id` do `bvSinaisTurno`): a lista repetida não transfere quem escolheu.
4. Prompt, regra "Sem laço": "tanto faz", "você que sabe" e "qualquer um" seguem sem escolher; "o primeiro" é a exceção dita.

## Fora do escopo

Listas de barbeiro e de serviço. Frase com outro horário, dia ou nome ("o primeiro às 16h"): não casa, o modelo decide.
