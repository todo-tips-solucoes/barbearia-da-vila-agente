# Agendar: horário do próprio cliente e id diferente do tocado

Item M02 do mapa das melhorias de 10/12 (achados 1 e 2 da análise de 02/12; chamados 174999, 174868 e 173953).

## O quê

1. Fase 2 do `agendar` fora do toque (resumo + sim): se o horário está ocupado por agendamento do próprio cliente (mesmo barbeiro, serviço e início, na agenda relida no estágio `reval`), termina em `ja_marcado`, sem POST e sem reoferta. Antes respondia `horario_indisponivel` ("não está livre").
2. Fase 1 do `agendar`: com a prova do toque da oferta atual (`bvgToqueOutro`) e `id_opcao_horario` diferente do tocado, recusa `toque_outro_horario`, sem resumo, sem proposta e sem escrita. Antes seguia pelo resumo com o id do modelo.

## Fora do escopo

Liberar escrita (as duas mudanças só restringem). Regra do sim, prova do toque, Jayme, topologia, `reagendar` e `trocar_servico`.
