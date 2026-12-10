# Plano

1. Config (integracao.json e producao.json): `textos.encaminhar_equipe` vira só a cabeça; novas `textos.encaminhar_aberta`, `textos.encaminhar_fechada` e `handoff.funcionamento`.
2. `workflows/shared/config.js`: `bvGCfg` leva `handoff.funcionamento` e os três textos.
3. `workflows/shared/mensagens.js`: `bvMLojaAberta(agoraMs, func)`, pura, reusa `bvMLocal` (fuso de SP).
4. `workflows/shared/graces.js`: `bvgTextoEquipe(cfg)` é o único montador; `bvgEncaminhar` o usa (os 12 chamadores não mudam). `cfg.agoraMs` é a costura de teste.
5. `scripts/verificar-repo.py`: `regras_encaminhar` (texto sem apóstrofo, aspas, barra invertida nem quebra de linha).
5b. `bvMLojaAberta(agoraMs, func, fechados)`: `fechados` = `convite.dias_sem_envio` (feriados), via `handoff.fechados` no `bvGCfg`. `bvGPlano` injeta o relógio do turno (`ctx0.agora_ms`) como `cfg.agoraMs`.
5c. `bv-vigia`, `Filas paradas`: `$6` = `handoff.funcionamento`, `$7` = `convite.dias_sem_envio`; só encerra se a loja está aberta agora e estava aberta `encerrar_apos_min` atrás.
6. Nada muda em `rajada.js`, no bv-recepcao nem em outro workflow JSON; sem roteiro de suíte (depende do relógio de parede; a prova é unitária).

Publicação: o bv-recepcao renderiza diferente (a agulha vem da config); publicá-lo antes do bv-graces: o deploy completo publica os sub-workflows primeiro, então rode `scripts/deploy-n8n.sh <ambiente> --so bv-recepcao` e só depois o deploy completo. O `bv-vigia` e o `bv-graces` vão no mesmo deploy.
