# Higiene dos testes (M11, mapa das melhorias de 10/12)

Só testes e documentação. Sem deploy, sem mudança de comportamento do agente.

## O quê

1. `Relatorio.test_sempre_5_pendencias` chamava `sv.pendencias()` com `medir=True`: o CMD_LINT semeava o contato 519 no TESTE, postava no n8n (turno real do modelo) e lia a Graces. Agora as duas medições são simuladas (`mock`), e o ramo `medir=False` é conferido à parte. Nenhum outro teste do `discover` chama rede ou banco (grep de `sa.semear`, `sa.turno`, `graces_get`, `_smoke.sql`, `_vps.psql` e `urlopen` fora de `mock`: nada).
2. Ordem do m9 do `smoke-mensagens.py`: o m7 e o m9 usavam o contato simulado 509. O contato só é apagado no fim, então o m9 do smoke completo herdava linhas e mensagens do m7 e levava ~41 s em vez de ~3 s. O m9 passa a usar o 502. Um teste unitário (`SmokeMensagensContatos`) falha se dois cenários dividirem um contato 50x/51x.
3. Casos unitários de `cita_duas_pessoas` (`tests/graces.test.js`): "meu filho e o amigo dele" e "nós dois" não disparam a prova hoje. Ficam fixados como estão, com o motivo, e devem passar para `devem` se a prova cobrir.
4. Roteiro permanente R76: contraprova do laço em lista (duas respostas sem escolha e, na terceira, a escolha por texto não transfere). R57 e R71 seguem reservados.

## Fora do escopo

Mudar a prova `cita_duas_pessoas`; rodar smoke ou suíte; o toque mais outra mensagem (sem passo na suíte).
