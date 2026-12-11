// Alerta fora de banda (feature producao, FR-016): Postgres fora ou falhas do agente em serie (proxy de cota/gasto da
// OpenAI, sem chave de admin para ler o custo) e WhatsApp da loja fora do ar. Sem rede: o workflow bv-alerta chama e envia pelo Chat Master.

// Estado da conexao de WhatsApp, da resposta de POST /api/whatsapp-status ({ whatsapps: [{ id, status }] }, conferida em 2026-11-21).
// null = nao deu para saber (consulta falhou ou resposta fora do formato): nao alerta. Conexao que sumiu da lista conta como fora.
function bvAlertaConexao(resp, whatsappId) {
  const l = resp && Array.isArray(resp.whatsapps) ? resp.whatsapps : null;
  if (!l) return null;
  const c = l.find((x) => x && String(x.id) === String(whatsappId));
  return c ? String(c.status || '').replace(/[^A-Za-z_]/g, '').slice(0, 30) || 'SEM_STATUS' : 'AUSENTE';
}

// falhas: contagem da janela (null = consulta ao Postgres falhou); conexao: bvAlertaConexao (ausente/null = nao avaliada).
// envios: { total, escrita } das respostas nao entregues na janela de repetir_min (envio_falhou); alerta ja com cfg.envio_limiar (1)
// delas (owner, 2026-12-08, D9) e o texto diz quantas eram de turno que gravou na agenda (D10). Ausente = nao avaliado.
// lembretes: listas do lembrete de 24 h que nao sairam na janela de repetir_min (contagem do Checar banco; ausente = nao avaliado).
// lembretes1h: o mesmo para o lembrete de 1 h (tipo `lembrete_hora`; o ja_passou so conta com tentativas > 0, pois agendar a menos de ~68 min do horario nasce assim por desenho).
// Com a conexao da loja fora o tipo `lembrete` nao sai: as listas falham por causa dela e o alerta `whatsapp` e um por queda (owner,
// 2026-11-22); sem isso, 12 horas fora davam 12 alertas de lembrete. Quando a conexao volta, as listas perdidas na janela ainda contam.
// reservas: turnos da janela de repetir_min que o modelo de reserva atendeu (agente|modelo_reserva; ausente = nao avaliado); alerta ja com
// cfg.reserva_limiar delas: o principal pode estar fora e ninguem saberia (owner, 2026-12-10).
// vencidos: respostas cujo reenvio conferido (P10) venceu sem entrega na janela de repetir_min (falhas_agente reenvio_vencido; ausente = nao
// avaliado); alerta ja com cfg.reenvio_limiar: a equipe recebeu a nota interna no chamado e o cliente segue sem a resposta.
// -> [{tipo, texto, reserva}]. reserva: a conexao da loja esta fora, entao TODO alerta desta rodada sai pela conexao reserva.
function bvAlertaDecidir(falhas, cfg, conexao, lembretes, envios, reservas, vencidos, lembretes1h) {
  const fora = conexao != null && conexao !== 'CONNECTED';
  const out = [];
  if (fora) out.push({ tipo: 'whatsapp', texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: o WhatsApp da loja está fora do ar no Chat Master (estado: ${conexao}). Os clientes ficam sem resposta até reconectar.` });
  if (falhas === null) out.push({ tipo: 'postgres', texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: o Postgres não respondeu. O atendimento pode estar parado.` });
  else if (Number(falhas) >= cfg.limiar) out.push({ tipo: 'agente', texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: ${falhas} falhas do agente nos últimos ${cfg.janela_min} min. Pode ser cota ou gasto da OpenAI.` });
  for (const [tipo, n, prazo] of [['lembrete', lembretes, '24 h'], ['lembrete_hora', lembretes1h, '1 h']]) {
    if (!fora && Number(n) >= 1) out.push({ tipo, texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: ${Number(n)} lembrete(s) de ${prazo} não saíram nos últimos ${cfg.repetir_min} min. Confira o n8n (bv-mensagens) e o Chat Master.` });
  }
  if (!fora && envios && Number(envios.total) >= cfg.envio_limiar) out.push({ tipo: 'envio', texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: ${Number(envios.total)} resposta(s) do agente não chegaram ao cliente nos últimos ${cfg.repetir_min} min, ${Number(envios.escrita)} em turno com escrita na agenda. Confira o Chat Master e os atendimentos.` });
  if (!fora && vencidos != null && Number(vencidos) >= cfg.reenvio_limiar) out.push({ tipo: 'reenvio', texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: ${Number(vencidos)} resposta(s) do agente não foram entregues nem reenviadas nos últimos ${cfg.repetir_min} min (o reenvio venceu). Confira os atendimentos; a nota interna com o texto vai no chamado quando ele existe.` });
  if (reservas != null && Number(reservas) >= cfg.reserva_limiar) out.push({ tipo: 'modelo_reserva', texto: `[Barbearia da Vila ${cfg.rotulo}] Alerta: ${Number(reservas)} turno(s) do agente rodaram no modelo de reserva nos últimos ${cfg.repetir_min} min. O modelo principal pode estar recusando ou fora do ar na OpenAI.` });
  return out.map((a) => ({ ...a, reserva: fora }));
}

// envio, reenvio e modelo_reserva: 1 min de folga na repeticao, para o atraso de milissegundos de uma rodada nao empurrar a falha para fora da janela de leitura (repetir_min).
// estado: staticData do workflow ({ultimo: {tipo: ms}, whatsappVoltou}). Repete o mesmo tipo so depois de repetir_min.
// WhatsApp fora do ar: um alerta por queda (owner, 2026-11-22: a conexao pode ficar fora por decisao dele); so volta a
// alertar depois de a conexao ser vista no ar de novo (conexao: bvAlertaConexao desta rodada).
function bvAlertaFiltrar(alertas, estado, agoraMs, cfg, conexao) {
  estado.ultimo = estado.ultimo || {};
  if (conexao === 'CONNECTED') estado.whatsappVoltou = true;
  return alertas.filter((a) => {
    const t = estado.ultimo[a.tipo];
    if (t && (agoraMs - t < cfg.repetir_min * 60000 - (a.tipo === 'envio' || a.tipo === 'modelo_reserva' || a.tipo === 'reenvio' ? 60000 : 0) || (a.tipo === 'whatsapp' && !estado.whatsappVoltou))) return false;
    estado.ultimo[a.tipo] = agoraMs;
    if (a.tipo === 'whatsapp') estado.whatsappVoltou = false;
    return true;
  });
}

if (typeof module !== 'undefined') module.exports = { bvAlertaConexao, bvAlertaDecidir, bvAlertaFiltrar };
