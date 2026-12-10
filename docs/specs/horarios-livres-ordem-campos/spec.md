# `horarios_livres` termina em `data`

Correção da recusa intermitente da OpenAI no sub-nó `Modelo` do `Agente` (PROD 08-09/12, cliente 3862).

## Problema e causa

O modelo recusava ("Request blocked.", "Invalid prompt ... flagged") ou prendia a chamada até o timeout. Causa medida no TESTE em 10/12: ao escrever os argumentos de `horarios_livres` (9 campos `$fromAI`, todos obrigatórios) com manhã sem hora (`periodo="manha"`, `hora=""`, os dois últimos campos), o modelo degenera: acrescenta uma chave inventada com raciocínio vazado e spam, que vira recusa, chamada presa ou lixo calado.

## Medição (roteiro do cliente 3862)

- Ordem antiga: 24 anomalias em 97 chamadas; 2 de 2 rodadas caíram na contingência.
- "À tarde sem hora": limpo (não é o campo vazio no fim).
- Descrição pedindo "manhã" com til: 33 em 92 (não resolve).
- Objeto terminando em `data`, com `periodo` e `hora` logo depois de `qualquer`: 0 anomalias em 72 chamadas, as 12 de manhã limpas.

## O quê

Só reordenar as chaves de `workflowInputs.value` da `Ferramenta horarios_livres` (a ordem é a ordem em que o modelo escreve). Nenhum valor, descrição ou schema muda.

## Fora do escopo

Outras ferramentas, modo estrito, modelo de reserva (#345).
