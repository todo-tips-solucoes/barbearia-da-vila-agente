# Plano: transferência com sinal

## Como

1. `shared/graces.js`, `case 'transferir_atendimento'`, nesta ordem:
   - (C6) proposta pendente (`ctx.pendente`, de turno anterior), fala que passa no sim da fase 2, fora da `origem: "fluxo"`,
     sem corrida, sem `oferta_equipe_aceita` (o sim responde à oferta da equipe) e ainda sem recusa neste turno
     (`pedido.transferir_depois`): recusa `confira_a_proposta` e marca o turno. A orientação é condicional, porque o sim da
     fase 2 é condição necessária, não suficiente: se a mensagem aceita o resumo, chamar a ferramenta da ação (`agendar`,
     `reagendar` ou `cancelar`) só com o `proposta_id` e depois a transferência; se não aceita, chamar a transferência de novo,
     que sai;
   - cadastro antes do barbeiro da equipe: como estava;
   - (C2) `ja_cliente`/`outra_pessoa`: transfere só com marca de objeto, mesmo motivo, turno seguinte,
     `Date.parse(sinais.recebida_min) > Date.parse(marca.em)` e `!sinais.corrida`; senão pede o número e grava
     `{ turno, motivo, em }` (`em` do relógio do `Planejar`, `agora_ms`);
   - (C1) `nao_resolvi` sem sinal: recusa `ofereca_a_equipe`.
   - As duas recusas novas registram em `falhas_agente` só códigos (`transferir_sem_sinal|nao_resolvi`,
     `transferir_depois_da_proposta|<motivo>`), para medir em PROD. O alerta conta só `agente_falhou`.
2. `bvGNormalizar`: para `transferir_atendimento`, `confirma = { cancelar_dito, cancelar, outra }` derivado de `texto_cliente`
   com `bvgConfirmou` e `bvgCancelarSemSimAntes` (a mesma regra da fase 2, sem cópia: a proposta de cancelar sem `sim_basta`
   só aceita o cancelamento dito); o texto é apagado como nas outras ferramentas, e `confirma` não entra de fora
   (`campo_desconhecido`).
3. A escrita feita apaga a marca: `pediu_numero: null` no `limpaCom` (escrita simples) e no conjunto executado. A transferência
   também (`bvgEncaminhar`), o que cobre toda volta da equipe, não só o turno de retorno do vigia.
4. `bv-vigia`, `Montar retorno`: `(coalesce(pedido, '{}') - 'pediu_numero') || {retorno}`.
5. `entregar-rajada`, `Ferramenta transferir_atendimento`: `texto_cliente` do `Preparar` (expressão do fluxo, fora do `$fromAI`).
6. `shared/agente.js`, prompt: sai a ordem da terceira vez; entram "Transferir por repetição só quando o contexto trouxer a linha
   Laço" e a exceção da resposta depois de transferir.
7. Orientação de `agendamento_nao_encontrado`: "pergunte se ele quer que você passe para a equipe e, se ele aceitar, chame
   transferir_atendimento com motivo nao_resolvi" (antes mandava transferir direto, o que a trava nova recusaria).

## Deploy

`bv-graces` antes do `entregar-rajada` (a ordem de sempre). O `bv-vigia` vai junto. Entre os dois, o `entregar-rajada` antigo não
manda `texto_cliente` à transferência: o efeito é só não esperar a proposta (comportamento de hoje).

## Riscos

- Pedido da equipe com palavras fora do vocabulário (`BV_PESSOA`: "dono", "me liga") e motivo `nao_resolvi`: a primeira chamada é
  recusada e o modelo oferece a equipe numa pergunta; com o sim, transfere. Uma volta a mais, nunca bloqueio. `pediu_pessoa` não
  tem trava.
- Pedido de pessoa reconhecido pelo código antes do modelo (`bvPediuPessoa`, ramo `Limite?`) junto com o sim a um resumo: o ramo não
  passa pelo modelo e transfere sem executar a proposta, como hoje. Mudar isso pediria topologia nova em torno do `Agente`.
- A segunda chamada do pedido do número exige que todo o turno tenha chegado depois do pedido: uma mensagem que cruzou e outra
  depois dela no mesmo turno fazem o agente pedir o número de novo (uma volta a mais, no lado conservador).
