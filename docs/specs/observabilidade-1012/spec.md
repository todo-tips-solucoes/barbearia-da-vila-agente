# Observabilidade: limpeza de `falhas_agente`, alerta do lembrete de 1 h e vigia fora do n8n

Item 19 do owner (10/12/2026, "sigo as recomendações").

## Por quê

- `falhas_agente` só cresce: nenhum workflow a apaga.
- O `bv-alerta` avisa quando o lembrete de 24 h não sai, mas não o de 1 h.
- Se o n8n inteiro cair, o `bv-alerta` cai junto e ninguém é avisado.

## O que muda

1. `Reter midia` (`bv-vigia`) apaga `falhas_agente` com mais de 90 dias (CTE de escrita na mesma query).
2. `Checar banco` (`bv-alerta`) conta uma vez só (CTE `l`) os lembretes de 24 h e de 1 h que não saíram; `bvAlertaDecidir`
   ganha o tipo `lembrete_hora` (limiar 1, como o de 24 h). No de 1 h, a linha `cancelada/ja_passou` só conta com `tentativas > 0`:
   agendar entre 60 e ~68 min antes do horário gera essa linha por desenho.
3. Vigia no host (`config/vps/barbearia-vigia-n8n.sh` + `.cron`, instalados por `_vps.py instalar-crons`): `/healthz` a cada 2 min,
   aviso pelo mesmo destino do `bv-alerta`, no máximo 1 por hora.

## Fora desta entrega

Registrar a falha do aviso à equipe (exigiria nó novo no `bv-graces`); chave de config para os 90 dias; monitor fora do servidor;
lembrete de 1 h criado no Chat Master e não enviado por ele.

## Para o owner

Antes do deploy, um SELECT de leitura dos últimos 14 dias com a regra nova mede a frequência do alerta de 1 h. Deploy: `bv-vigia`
(TESTE e PROD) e `bv-alerta` (PROD), sem migração; depois o passo a passo do vigia em `docs/infra.md`.
