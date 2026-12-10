# Plano

1. Config (integracao.json e producao.json): `textos.encaminhar_equipe` vira só a cabeça; novas `textos.encaminhar_aberta`, `textos.encaminhar_fechada` e `handoff.funcionamento`.
2. `workflows/shared/config.js`: `bvGCfg` leva `handoff.funcionamento` e os três textos.
3. `workflows/shared/mensagens.js`: `bvMLojaAberta(agoraMs, func)`, pura, reusa `bvMLocal` (fuso de SP).
4. `workflows/shared/graces.js`: `bvgTextoEquipe(cfg)` é o único montador; `bvgEncaminhar` o usa (os 12 chamadores não mudam). `cfg.agoraMs` é a costura de teste.
5. `scripts/verificar-repo.py`: `regras_encaminhar`.
6. Nada muda em `rajada.js`, no bv-recepcao nem em outro workflow JSON; sem roteiro de suíte (depende do relógio de parede; a prova é unitária).

Publicação: o bv-recepcao renderiza diferente (a agulha vem da config); publicá-lo junto, de preferência antes do bv-graces.
