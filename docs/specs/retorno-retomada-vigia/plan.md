# Plano

- `workflows/sub/entregar-rajada.json`, nó `Preparar`: `!retorno &&` nas duas condições que calculam `direto` e `toqueCadastro` (a constante `retorno` já existe no nó). Sem prova do toque, a ferramenta devolve o resumo e a barreira de saída exige o sim.
- `workflows/bv-mensagens.json`, nó `Reivindicar retomadas`: a lateral `u` passa a trazer `mensagem_id_canal` e a condição `coalesce(u.mensagem_id_canal, '') NOT LIKE 'equipe-%'` entra junto de `u.direcao = 'saida'`. Mesma convenção do `bv-vigia` (`LIKE 'equipe-%'`).
- `config/ambientes/producao.json` e `integracao.json`: `handoff.encerrar_apos_min` 30 para 60.
- `docs/infra.md`: prazo 60 e a chave `textos.fila_sem_resposta` tirada do texto.
- Testes: `tests/test_workflows_agente.py` (Preparar em retorno, com e sem cadastro, e marca de outro turno), `tests/test_workflows_mensagens.py` (filtro `equipe-%` e prazo 60).

## Pilares

- Deduplicação: sem regra nova; condição em expressão existente e a mesma convenção `equipe-%` do vigia.
- Segurança: o toque antigo deixa de escrever sem resumo; Jayme e barbeiro de teste intocados.
- Performance: nada. Escalabilidade: sem nó, ligação ou migração; a vazão do vigia (1 retorno por rodada) não muda.

## Rollback

Prazo: config e deploy do `bv-vigia`. O restante volta com a árvore.
