# Ajuste depois da validação no TESTE (rodada 1): recuo da D2

Ajuste do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, plano aprovado pelo
owner em 07/12), depois da validação da rodada 1 no TESTE. Trilha completa. Substitui a parte "duas pessoas" da frente F6
(`docs/specs/leitura-duas-pessoas-indicado/`); a regra do indicado (C9) fica como está.

## Por quê

A decisão D2 do owner era marcar pai e filho um de cada vez, com recuo automático para "transferir com o pedido montado" se o
roteiro medisse abaixo de 7 de 8. O R61 mediu 6 de 8 (6 de 16 tentativas reprovadas, todas pelo mesmo padrão): o cliente toca
no serviço e o agente pergunta o horário em texto, sem `horarios_livres` e sem lista, embora o cliente já tivesse dito "amanhã à
tarde, com qualquer barbeiro". O roteiro repete a pergunta, nada é gravado e, em 4 das 6, o "Pode confirmar" acaba transferindo
pelo laço. Causa, na regra da F6 (#320): "a pergunta do horário preferido vale para os dois e sai uma vez, em texto e sem lista:
no turno em que pergunta o horário, não chame listar_servicos nem listar_barbeiros". A regra mandava perguntar o horário mesmo
quando ele já tinha sido dito. Nenhuma regressão na suíte.

## O quê (o recuo aprovado)

1. Pai e filho no mesmo pedido: o agente não busca nem pergunta. No mesmo turno, chama `transferir_atendimento` com o motivo
   novo `duas_pessoas` e responde com uma frase que resume o pedido (serviço de cada um, dia e horário que o cliente disse),
   seguida do texto de encaminhamento.
2. `duas_pessoas` transfere direto, sem passar pela trava do `nao_resolvi`, mas só com prova do fluxo: a fala do turno cita outra
   pessoa (`cita_outra_pessoa`, derivado de `texto_cliente`). Sem ela, vale a regra do `nao_resolvi` (oferecer a equipe numa
   pergunta; o sim transfere).
3. Frase de abertura fixa, sem dado do cliente; o registro guarda só códigos. O resumo vai só na resposta ao cliente.
4. Pedido só para o dependente segue a regra "Outra pessoa" (agenda no cadastro do titular, R6).

## Critérios de aceite

- R61 (uma fala: pai e filho, amanhã à tarde, qualquer barbeiro) transfere no turno, com o resumo antes do texto, sem lista e sem
  escrita; mínimo de 7 aprovações em 8.
- Sem a outra pessoa na fala do turno, `duas_pessoas` não transfere sozinho (teste unitário com o toque do 175724).
- `bvgCabeloEBarba` não muda (o vocabulário passa a ser compartilhado).
