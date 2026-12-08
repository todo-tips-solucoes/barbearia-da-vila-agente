# Plano: regra do sim num lugar só

## Dois commits

1. **Teste de paridade no código atual** (`tests/graces.test.js`, bloco "Transferência com sinal"). Para cada tipo de proposta
   (agendar, sequência, troca, remarcar, cancelar com e sem `sim_basta`, cancelar em conjunto) e cada fala de um conjunto de cerca
   de 3 mil (30 núcleos e seus pares ligados por quatro conectores): a trava devolve `confira_a_proposta` se e somente se a fase 2
   aceita. A fase 2 é a real: `bvGNormalizar` da ferramenta que a trava manda chamar, reivindicação pelas ações (como o nó
   `Contexto`) e `bvGPlano` com a proposta; aceitou = pediu a agenda. Fala vazia fica de fora (chamada direta, sem barreira de fala).
2. **Extração** em `workflows/shared/graces.js`:
   - `BVG_TIPOS_SIM`, `bvgFalaConfirma`, `bvgChaveConfirma` (exportadas; `bvgCancelarSemSimAntes` também, para o diferencial);
   - `v.confirma` atribuído num ponto só (`transferir_atendimento`, ou `cancelar` com `proposta_id`, sempre com `texto_cliente`);
   - trava: `(i.confirma || {})[bvgChaveConfirma(pend)]`;
   - fase 2 do cancelar: `i.confirma && !i.confirma[bvgChaveConfirma(p)]` no lugar de `!d.sim_basta && i.so_sim`. Com `sim_basta`,
     a chave é `cancelar` e a barreira da linha do `bvConfirmou` já recusou antes; sem `i.confirma` (toque direto) nada é barrado.
   - O diferencial compara as expressões de antes, copiadas no teste, com a regra única.

## Pilares

- Deduplicação: a regra num lugar; teste de paridade e diferencial.
- Segurança: nenhuma escrita nova nem mais frouxa; cláusula do Jayme, filtro do barbeiro de teste e `BVG_CAMPOS` intactos (`confirma` continua derivado).
- Performance: nenhuma chamada a mais.
- Escalabilidade: nenhum nó, ligação, ciclo, migração ou chave de config.

## Rollback

Republicar `bv-graces` e `bv-mensagens` da árvore anterior.
