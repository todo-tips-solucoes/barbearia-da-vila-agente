# Ajuste depois da validação no TESTE (rodada 2): R6 de volta ao cadastro do titular

Ajuste do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, plano aprovado pelo
owner em 07/12), depois da validação da rodada 2 no TESTE. Trilha completa. Corrige o recuo da D2
(`docs/specs/ajuste-transferencias-r1/`, #321).

## Por quê

O R6 ("Queria marcar pro meu filho de 10 anos") regrediu: reprovado nas 2 execuções da suíte desta rodada, aprovado na rodada 1
e na referência 849bc9c. Sonda direta, 8 execuções com o cliente de teste: b55bc76 (#321) errou 5 de 8, b9a4c2b (antes do #321)
errou 0 de 8. O modelo chamava `transferir_atendimento` com o motivo `outra_pessoa` e respondia que "o atendimento é feito pelo
número que está no cadastro de quem vai ser atendido". Causa: a frase do #321 "Pedido só para o dependente, sem o titular, segue
a regra \"Outra pessoa\"" apontava o nome da regra (e do motivo), e não a última frase dela, que manda agendar o dependente sem
cadastro próprio no cadastro do titular (owner, 16/11).

O mesmo #321 aceitou um risco (achado 2 da revisão da rodada 1): a prova do `duas_pessoas` era só citar outra pessoa, e "pro meu
filho" cita. Sem a frase, o modelo poderia transferir o R6 direto para a equipe por esse motivo.

## O quê

1. Prompt: "Pedido só para o dependente, sem o titular, não é este caso: dependente sem cadastro próprio segue no cadastro do
   titular." Sem citar a regra "Outra pessoa".
2. Código: a prova do `duas_pessoas` passa a ser `cita_duas_pessoas`, derivado de `texto_cliente`: a fala cita a outra pessoa
   (vocabulário de sempre, `BVG_OUTRA_PESSOA`) e quem escreve (`BVG_TITULAR_JUNTO`: "pra mim e", "e pra mim", "mim também",
   "eu e", "e eu" no fim, "os/pros/dos/nós dois", "pai e filho", "do pai ... do filho"). Só o dependente não transfere: vale a
   trava do `nao_resolvi`, e a recusa do `duas_pessoas` lembra que o dependente sem cadastro próprio segue no cadastro do titular.
3. R6 ganha `handoff: false` e a expectativa de não pedir o número do filho.

## Critérios de aceite

- Teste unitário com a fala do R6: `cita_duas_pessoas` ausente, `duas_pessoas` recusa com `ofereca_a_equipe` e a lembrança do
  cadastro do titular, registro só com códigos.
- As falas do R61 e do 175724 seguem transferindo direto (teste unitário).
- Medição no TESTE (tarefa de validação): R6 e R61, 8 execuções cada, mínimo 7 de 8.
