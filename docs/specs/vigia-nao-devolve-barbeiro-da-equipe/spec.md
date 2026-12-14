# Spec: vigia não devolve ao agente a transferência do barbeiro da equipe (M14)

Decisão do owner (10/12/2026, "sigo as recomendações").

## Problema
O `bv-vigia` devolve ao agente (turno de retorno) o cliente que escreveu por último e ficou 60 min (`handoff.encerrar_apos_min`) na fila humana sem resposta. Para a transferência `barbeiro_humano` (barbeiro que só a equipe agenda) isso devolve a conversa a quem não pode marcar com aquele barbeiro.

## Regra
- Handoff aberto com motivo `barbeiro_humano`, cliente por último, prazo vencido e **sem fala da equipe depois do início do handoff** (fala anterior não conta; promessa ou pergunta pendente não é resposta): a conversa **fica na fila humana**. Não é encerrada nem devolvida.
- A equipe recebe **um segundo aviso**, com o mesmo texto e os mesmos destinos do primeiro (`textos.aviso_equipe`, `handoff.avisar_numeros`). Só uma vez por handoff: o motivo vira `barbeiro_humano_reavisado` antes do envio.
- Equipe que respondeu depois do handoff e os outros motivos seguem como hoje.
- **Estendida em 13/12 (PROD):** com a equipe que respondeu e parou, o cliente que escreveu de novo sem só agradecer ou confirmar (`bvMRetomaFila`) também fica na fila humana, com o segundo aviso uma vez só (`bvMParadoDaEquipe`, nó `Classificar parados`). Só agradecer segue para o encerramento calado.

## Prova do motivo (revisão adversarial)
O motivo `barbeiro_humano` só é gravado em `handoffs` quando o código prova: barreiras de `horarios_livres`/`agendar`, ou `transferir_atendimento` de cliente do barbeiro da equipe (`bvgDaEquipe`) ou com fala que cita o barbeiro (`cita_barbeiro_humano`, derivado de `texto_cliente`). Transferência só pela palavra do modelo (`barbeiro_equipe` sem prova) grava `barbeiro_equipe` e o vigia a trata como os outros motivos.

## Fora do escopo
Sem chave de config nova (o ramo já obedece a `handoff.encerrar_ativo`), sem migração, sem texto novo. Cliente que não escreve mais nada depois da transferência não entra no vigia (a fila do contato só é gravada quando há mensagem). Sem prazo máximo na fila humana.

## Perguntas ao owner (não bloqueiam)
Texto próprio para o segundo aviso; teto de permanência na fila; reaviso fora do horário da loja; reaviso para quem não escreve mais. (A equipe que respondeu e parou foi tratada em 13/12.)
