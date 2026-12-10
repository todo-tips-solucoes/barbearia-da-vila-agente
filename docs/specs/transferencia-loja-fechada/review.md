# Revisão

Primeira passada
- Dedup: um montador (`bvgTextoEquipe`), um relógio (`bvMLocal`), nenhuma segunda cópia do texto; a agulha do eco é a cabeça comum.
- Segurança: Jayme e barreiras de escrita intocados; sem nó novo, sem topologia nova.
- Performance: cálculo local, sem I/O.

Revisão adversarial (10/12), achado a achado
1. **Importante, vigia encerra o chamado em 60 min, também à noite: corrigido.** `Filas paradas` ganhou `$6` (`handoff.funcionamento`) e `$7` (`convite.dias_sem_envio`) e só devolve o chamado se a loja está aberta agora e estava aberta `encerrar_apos_min` atrás (a equipe tem o prazo inteiro depois de abrir). Sem nó novo, sem mudar a topologia. Teste contra Postgres descartável em `tests/test_silencio_por_mensagem.py`. Efeito a conhecer: chamado parado de madrugada só é encerrado cerca de 60 min depois da abertura. Os testes antigos do vigia passam a usar a faixa "aberta o dia todo".
2. **Menor, feriado: corrigido.** `bvMLojaAberta(agoraMs, func, fechados)` reusa `convite.dias_sem_envio` (`handoff.fechados` no `bvGCfg`), no texto e no vigia. Teste em `mensagens.test.js` e `graces.test.js`.
3. **Menor, ordem do deploy: corrigido** no `plan.md` (`--so bv-recepcao` antes do deploy completo).
4. **Menor, segundo relógio: corrigido.** `bvGPlano` injeta `ctx0.agora_ms` como `cfg.agoraMs`; `Date.now()` só é o reserva. Teste com `agora_ms` do contexto.
5. **Menor, duas fontes do horário: aceito em parte.** A Graces só se lê em runtime por ferramenta e a decisão do owner foi a config (sem chamada nova); a divergência não é detectável por código sem chamar a Graces. Documentado em `docs/infra.md` (quem muda um muda o outro). `graces-api/06` e `informacaoes_barbearia.txt` seguem defasados, de propósito (dados de snapshot de 18/10).
6. **Menor, validação dos textos: corrigido.** `regras_encaminhar` barra apóstrofo, aspas duplas, barra invertida e quebra de linha; teste em `test_verificacoes_repo.py`.

Limites conhecidos: faixa que cruza a meia-noite não entra; sem margem perto do fechamento (21:55 ainda diz "Já já"); `textos.humano` segue prometendo "em seguida".
Testes: ver o resultado na entrega (CMD_LINT e `node --test` em cada `tests/*.test.js`). Suíte, smoke e deploy não rodados (proibido nesta frente).
