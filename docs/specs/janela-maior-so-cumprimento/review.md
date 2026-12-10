# Revisão adversarial: janela-maior-so-cumprimento

Nenhum achado "importante". Cinco "menor".

1. Janela decidida por mensagem, não por rajada (`bv-recepcao.json`, Esperar janela). Não corrigido: ler as pendentes antes do Wait custaria consulta e Code a mais por mensagem, ou repetiria a regex em SQL (fere a deduplicação). Desvio já declarado em `spec.md` (Limites conhecidos); o owner aceitou "sigo as recomendações". Sem perda nem entrega dupla (conferido na revisão).
2. Teste estático fraco. Corrigido: `test_janela_maior_so_no_cumprimento_sozinho` compara o `amount` com a string exata, e ramos invertidos agora reprovam. Não feito: falha determinística na suíte por latência abaixo da janela (a suíte é do owner rodar; o cenário ponta a ponta fica como passo manual em `tasks.md`).
3. Predicado estrito (emoji, letra repetida) não documentado. Corrigido: acrescentado aos Limites conhecidos da `spec.md`. Alargar o predicado muda a regra da pergunta em aberto do agente, fora desta frente.
4. Relatório da suíte sem a folga. Corrigido: o relatório marca "folga de N s descontada no K7" e a mensagem de `InfraTurno` cita o limite real (`SEM_SAIDA_S + folga`).
5. Documentação desatualizada. Corrigido: `workflows/README.md` e `docs/infra.md` citam `buffer.janela_saudacao_s` e o timeout de 335 s. `docs/decisoes-pre-00c.md` é registro histórico de decisão e fica como está.
