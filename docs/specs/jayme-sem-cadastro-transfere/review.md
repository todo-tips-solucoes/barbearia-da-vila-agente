# Revisão

- Reuso total: nenhuma função nova; só deleção e dois trechos de prompt.
- Risco: a barreira era o único freio de um `barbeiro_equipe` errado do modelo para cliente sem cadastro (valia só no primeiro turno); mais transferências possíveis, mensuráveis por `encaminhar_equipe|barbeiro_humano`.
- Cláusula pétrea do Jayme intacta (filtro, `bvgTocaHumano`, `bvgDaEquipe`, barreiras de escrita).
- Perguntas ao owner: `ja_cliente` sem cadastro também na hora? Frase de abertura avisando que a equipe pede os dados?

## Revisão adversarial (10/12)

1. **Importante, `agente.js:603`, escopo "sem cadastro" do `ja_cliente`.** Corrigido: a frase voltou a começar por "Sem cadastro, quem diz que já é cliente (...)". Teste em `tests/agente.test.js` confere a frase na regra dos barbeiros.
2. **Menor, `graces.js:895`, `barbeiro_equipe` sem prova em código.** Não corrigido: a condição (nome ou apelido do Jayme na fala) é desenho novo e, sem medição, arriscaria bloquear pedidos legítimos. Já era assim para o cadastrado; fica a medição por `encaminhar_equipe|barbeiro_humano` e a decisão do owner.
3. **Menor, `suite-validacao.py:946`, referência do juiz sem a exceção do R39.** Corrigido: a frase ganhou a exceção de quem diz que já é cliente.
4. **Menor, restos da regra antiga.** Corrigidos o comentário do teste e o literal quebrado em `graces.js`. `docs/melhorias-atendimento.md` (ponto 17, linhas 168, 170 e 549) segue para a sessão principal: a edição é proibida nesta frente.
