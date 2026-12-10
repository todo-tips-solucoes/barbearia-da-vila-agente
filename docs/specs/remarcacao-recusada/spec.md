# Remarcação recusada pela agenda

P6 do plano de correções da leitura pós-deploy de 08/12 (frente F4). Trilha completa.

## Problema

Em PROD (08/12, caso 172425), o `PUT /agenda/{idAgenda}` voltou 200 com `sucesso: false` e sem `code`. O agente não soube a causa e
disse ao cliente que o horário "não estava disponível", sendo o horário do próprio cliente (outra ocorrência da mesma série).

- `bvGErro` descartava o motivo da Graces (24/11 e 08/12 sem explicação; as execuções não são salvas).
- O predicado "2xx e sem `sucesso: false`" existia em duas cópias no `graces.js` e faltava no `bvMConfAvaliar` do `bv-confirmacao`.
- A etapa `reval` do reagendar relia a agenda e não conferia a ocorrência: a série repete o `idAgenda`, e o PUT acha a ocorrência
  pelo `horaInicioOriginal` (fato lido na Graces de PROD em 08/12, só GET).
- A busca de remarcação para um dia em que o cliente já tem o mesmo serviço não avisava.

## O que muda

1. **Um predicado de sucesso** (`bvMSucesso`, em `mensagens.js`) usado nos três pontos. `bvMConfAvaliar` recebe o corpo: 200 com
   `sucesso: false` vira `falhou`, nunca confirma nem recusa a presença.
2. **Motivo da recusa (D6).** `bvGErro` lê, só com 2xx e `sucesso: false`, o primeiro texto entre `mensagem`, `message`, `erro` e
   `error` (o campo não foi medido: a sonda D18 não foi autorizada); sem texto, só os nomes das chaves do corpo. Saneado: sem
   e-mail nem GUID, sem palavra com maiúscula depois da primeira letra da frase, dígitos viram `#`, 120 caracteres. Vai só para
   `propostas.resultado.msg`, por fora do que o modelo recebe. `detail` nunca é lido.
3. **Recusa sem code.** Código `agenda_recusou`, não incerto, com a orientação: uma frase com o fato ("o horário que ele já tinha
   continua marcado") e a oferta da equipe em pergunta curta e separada (casa com `bvOfereceEquipe`).
4. **Ocorrência conferida (b1, parte segura).** Com `meta.idCliente` e a agenda relida, ocorrência ausente (`bvMOcorrencia`) termina
   sem PUT, com `agendamento_nao_encontrado`. Leitura que falhou segue como antes. Ramo "outro id" (b1 completo, ligado em
   08/12 com os dados de PROD: a confirmação ou recusa de presença destaca a ocorrência da série com `idAgenda` próprio): sem a linha
   pelo id, vale a ÚNICA linha da agenda relida com o mesmo início, o mesmo barbeiro (`idProfissionalAntigo`) e o mesmo serviço; o PUT
   sai com o id e o início dela. Zero, duas ou mais candidatas, ou outro barbeiro ou serviço: `agendamento_nao_encontrado`, sem PUT.
   O id novo vem só da agenda relida, nunca do modelo. O código `reagendar|ocorrencia_destacada` vai na `falha` do turno (sem dado
   pessoal) para medir em PROD. A sonda D18 confirma depois e não bloqueia.
5. **Mesmo serviço no dia de destino (b2, D7).** A busca de remarcação com o cliente já tendo o mesmo serviço no dia (outra
   ocorrência, achada pelo início com `bvgMesmaMarca`) volta uma vez sem buscar, com orientação para perguntar, sem barbeiro. A marca
   `pedido.remarcar_dia_visto` guarda o dia e some em qualquer escrita (`limpaCom` e o fim do conjunto).

## Fora

Sonda de escrita na Graces (D18), id novo da ocorrência depois da recusa, série semanal de teste (I3), reenvio (P10).
