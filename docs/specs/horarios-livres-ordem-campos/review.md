# Revisão: `horarios_livres` termina em `data`

| # | Achado | Tratamento |
|---|---|---|
| 1 | A ordem das chaves do objeto poderia ser perdida na serialização do n8n. | Medido no TESTE em 10/12 com a mesma ordem: 0 anomalias em 72 chamadas. Teste estrutural trava a ordem no repositório. |
| 2 | Mudança altera só a ordem; o schema do resourceMapper e os valores ficam iguais. | `git diff` de 3 linhas trocadas. |

Segurança: nenhuma barreira, filtro (Jayme, barbeiro de teste) ou permissão muda. Escalabilidade: sem nó ou ligação novos. Performance: sem custo; menos retentativas e contingências. Deduplicação: sem código novo além de um teste.

## A validar pela sessão principal

Nó `Ferramenta horarios_livres` publicado com a nova ordem (`get_workflow_details`) e roteiro de manhã sem hora sem anomalias.
