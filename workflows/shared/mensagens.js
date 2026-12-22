// Logica pura das mensagens agendadas (sem rede). Incluida nos Code nodes via {{BV:INCLUDE:shared/mensagens.js}}.
// Contrato: docs/specs/mensagens-agendadas/{research.md D3/D5/D6/D9, data-model.md, contracts/}.
// Datas da Graces: horario local de Sao Paulo, sem offset ("AAAA-MM-DDTHH:mm:ss"). Saida em ISO UTC.
if (typeof module !== 'undefined' && typeof bvSegundaVez === 'undefined') Object.assign(globalThis, require('./texto.js')); // BV:REQUIRE shared/texto.js
const BV_M_TZ = 'America/Sao_Paulo';

function bvMParseLocal(s) { // "AAAA-MM-DDTHH:mm[:ss]" -> ms "ingenuos" (relogio de parede em UTC)
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s || ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) : NaN;
}

function bvMOffsetMs(instante) { // (relogio de parede em SP) - (UTC), em ms, para um instante
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: BV_M_TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(instante)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(instante / 1000) * 1000;
}

function bvMLocalParaInstante(naive) { // relogio de parede em SP -> instante real (duas passadas cobrem a troca de offset)
  const a = naive - bvMOffsetMs(naive);
  return naive - bvMOffsetMs(a);
}

// Confirmacao: confirmacao_hora ("HH:mm") do dia anterior; lembrete: inicio - lembrete_antes_min; pos: fim + pos_depois_min.
// Devolve { programar: [{tipo, previsto_para}], ignorar: [{tipo, motivo: 'ja_passou'}] }; agora = Date|ms|ISO.
function bvMProgramar(ag, agora, cfg) {
  const ini = bvMParseLocal(ag && ag.inicio);
  let fim = bvMParseLocal(ag && ag.fim);
  if (!Number.isFinite(ini)) throw new Error('inicio invalido');
  if (!Number.isFinite(fim) || fim < ini) fim = ini;
  const hm = /^(\d{1,2}):(\d{2})$/.exec(cfg.confirmacao_hora || '18:00');
  const dia = ini - (ini % 86400000); // meia-noite (parede) do dia do inicio
  // Lembretes no Chat Master (owner, 2026-11-15): mensagens.lembretes = [{tipo, antes_min}] substitui confirmacao/lembrete/pos
  const alvos = Array.isArray(cfg.lembretes) ? cfg.lembretes.map((l) => [l.tipo, ini - Number(l.antes_min) * 60000]) : [
    ['confirmacao', dia - 86400000 + (+hm[1] * 60 + +hm[2]) * 60000],
    ['lembrete', ini - cfg.lembrete_antes_min * 60000],
    ['pos_atendimento', fim + cfg.pos_depois_min * 60000],
  ];
  const t0 = new Date(agora).getTime();
  const out = { programar: [], ignorar: [] };
  for (const [tipo, naive] of alvos) {
    const inst = bvMLocalParaInstante(naive);
    if (inst <= t0) out.ignorar.push({ tipo, motivo: 'ja_passou', previsto_para: new Date(inst).toISOString() });
    else out.programar.push({ tipo, previsto_para: new Date(inst).toISOString() });
  }
  return out;
}

const bvMDig = (s) => String(s || '').replace(/\D/g, '');
// Celular brasileiro como a Graces guarda (busca, cadastro e comparacao): so digitos, sem o DDI 55 e com o nono digito (bvMCelular: so se o 55 saiu). O canal entrega
// ~10% dos numeros no formato antigo (55 + DDD + 8) e GET /agenda/clientes?celular= so acha o cadastro com o 9 (medido em 07/12: 11 e
// 13 digitos acham; 10 e 12 nao). So o celular antigo (6 a 9 depois do DDD) ganha o 9: o fixo (2 a 5) viraria o numero de outra pessoa.
// O 55 so sai se o DDD e valido: o simulado da suite (+55 00...) sem o DDI fica com zeros a esquerda e a Graces responde 400.
const bvMSemDdi = (t) => { const d = bvMDig(t); return /^55[1-9]{2}\d{8,9}$/.test(d) ? d.slice(2) : d; };
const bvMCom9 = (d) => (/^[1-9]{2}[6-9]\d{7}$/.test(d) ? `${d.slice(0, 2)}9${d.slice(2)}` : d);
// O 9 so entra quando o 55 saiu: numero que nunca teve 55 (ex.: estrangeiro de 10 digitos) fica como veio.
const bvMCelular = (t) => { const d = bvMDig(t), s = bvMSemDdi(t); return s !== d ? bvMCom9(s) : d; };

// Lista da conexao Pro, montada num lugar so (agente, confirmacao de presenca e decisao). contato: telefone (digitos ou "<id>@lid");
// itens: [{ id, rotulo }]; cfg: { wid, fila, botao, topo }. openTicket '0', como o texto: com '1' e o setor do agente, a lista tirava
// do setor humano um chamado em atendimento e o punha em "Aguardando" no setor do agente (medido no TESTE em 23/11); com '0' o
// chamado fica como esta e a mensagem e entregue e registrada do mesmo jeito.
function bvMListaDe(texto, itens, contato, cfg) {
  const number = /@lid$/.test(String(contato)) ? String(contato) : bvMDig(contato);
  return { path: '/api/messages/whatsmeow/sendListPRO', body: { number, openTicket: '0', queueId: cfg.fila || '0', whatsappId: cfg.wid,
    body: { Desc: texto, ButtonText: cfg.botao, TopText: cfg.topo, List: (itens || []).map((o) => ({ RowId: o.id, title: o.rotulo, desc: '' })) } } };
}

// Confirmacao de presenca: cfg tambem traz { titulo_sim, titulo_nao }; id = mensagens_agendadas.id
function bvMLista(m, id, contato, cfg) {
  return bvMListaDe(m.texto, [{ id: `bvc:${id}:s`, rotulo: cfg.titulo_sim }, { id: `bvc:${id}:n`, rotulo: cfg.titulo_nao }], contato, cfg);
}

// Recusa de presenca (owner, 18/11): "remarcar ou cancelar?" vai em lista, com uma confirmacao de cancelamento pendente por tras.
// O toque volta ao agente como texto ("Remarcar" / "Cancelar mesmo") e os ids sao os da oferta gravada na conversa.
const BVM_DECISAO = [{ id: '1', rotulo: 'Remarcar', valor: 'remarcar' }, { id: '2', rotulo: 'Cancelar mesmo', valor: 'cancelar' }];
function bvMListaDecisao(m, contato, cfg) {
  return bvMListaDe(m.texto, BVM_DECISAO, contato, cfg);
}
// Estado que a recusa deixa na conversa: a oferta (decisao) e a proposta de cancelar, no mesmo formato da fase 1 de `cancelar`.
function bvMDecisaoCancelar(row, idAgenda) {
  const r = row || {}, d = r.dados || {};
  if (!idAgenda || !r.inicio) return null;
  const servico = String(d.servico || 'horário');
  const resumo = `Cancelar ${bvSemSegundaVez(servico)} em ${bvMDia(r.inicio)} às ${String(r.inicio).slice(11, 16)}`;
  // idCliente: a fase 2 do cancelar le a agenda do cliente antes de apagar (agendamento de pacote vai para a equipe)
  return { dados: { idAgenda, horaInicio: String(r.inicio), recorrente: !!d.recorrente, servico, resumo, ...(r.graces_cliente_id ? { idCliente: String(r.graces_cliente_id) } : {}) }, opcoes: { tipo: 'decisao_cancelamento', itens: BVM_DECISAO } };
}
// Convite de volta (owner, 2026-11-27): a quem esta ha quase um mes sem cortar. Sem barbeiro (clausula petrea: o convite nao cita
// ninguem) e sem "?" (saida com pergunta dispara a retomada e conta no laco). Com pacote, o total de sessoes disponiveis entra no
// lugar de {pacote}; nenhum texto da Graces vai ao cliente. l: { nome, telefone }; cfg: { wid, fila, botao, topo, titulo_agendar,
// titulo_parar, textos }. Desde 30/11 (owner) sai em LISTA, pelo mesmo montador de todas as listas (bvMListaDe), com duas opcoes. O
// toque volta ao agente como texto igual ao titulo, como na lista "Remarcar / Cancelar mesmo" (bvMListaDecisao): os ids nao sao
// lidos na volta e nao tem o formato bvc:<id>:s|n da confirmacao de presenca, entao o toque nunca chega ao bv-confirmacao.
function bvMConvite(l, sessoes, cfg) {
  const t = cfg.textos, n = Number(sessoes) || 0;
  const nome = bvMNomeProprio(String((l && l.nome) || '').trim().split(/\s+/)[0]);
  const pacote = n === 1 ? t.convite_pacote_uma : n > 1 ? bvMTemplate(t.convite_pacote, { sessoes: n }) : '';
  const texto = bvMTemplate(t.convite, { nome, pacote: pacote ? ` ${pacote}` : '' }).replace(/,\s*!/g, '!').replace(/\s{2,}/g, ' ').trim();
  const itens = [{ id: 'agendar', rotulo: cfg.titulo_agendar }, { id: 'parar', rotulo: cfg.titulo_parar }]; // o Gravar retomada grava os mesmos itens
  return { texto, itens, req: bvMListaDe(texto, itens, l.telefone, cfg) };
}
// Pedido para nao receber mais o convite (opt-out), por palavras: so vale com convite enviado ha pouco (quem decide e o Preparar).
// "nao precisa" so vale com "mais" ou com o objeto (lembrete, mensagem, aviso): "nao precisa mandar a localizacao" e "nao precisa
// avisar o barbeiro" nao sao pedido de parar, e a marca e permanente (revisao de 27/11).
const BVM_NAO = '(?:nao|n|nn|naum)';
const BVM_ARTIGO = '(?:ess[ea]s? |est[ea]s? |os |as |o |a )?';
const BVM_ISTO = `${BVM_ARTIGO}(?:lembretes?|mensage(?:m|ns)|msgs?|avisos?)`;
// O que vem depois de "mandar mais" / "para de mandar" e mostra que a fala e sobre a conversa, nao sobre o lembrete ("não precisa
// mandar mais horários", "para de mandar a mesma lista", "prefiro que não mande áudio"); e o numero que e assunto de cadastro
const BVM_OUTRO = `(?! ${BVM_ARTIGO}(?:mesm[oa]s? )?(?:horario|lista|opc|audio|endereco|localizacao))`;
const BVM_CADASTRO = '(?! (?:antigo|duplicado|d[oa] cadastro|da lista de espera))';
// Revisao de 30/11: de 54 pedidos naturais so 26 eram reconhecidos, e faltava justamente o eco do texto do convite ("prefiro não
// receber"). Entraram: "prefiro não receber", "prefiro que não mande", "não tenho interesse em receber", o "não" abreviado ("n quero
// receber"), "não me perturbe", "para de encher", "tira meu número", "não precisa me lembrar" (so no fim da fala ou com cortesia:
// "não precisa me lembrar do horário" e "não precisa lembrar o barbeiro" falam de outra coisa), "dispenso o lembrete", "desativar
// lembrete". "cancela"/"desativa" so vale com lembrete, aviso ou "mensagens" no plural: "cancela a mensagem que mandei" e a do cliente.
// Ficam de fora, por ambiguos (a marca e permanente): "não precisa avisar", "bloquear" e "para" sozinho.
// Segunda passada (30/11): o pedido so e reconhecido no primeiro turno da sessao, que e a resposta ao convite (quem decide e o
// Preparar: sem conversa em andamento); no meio do agendamento "não precisa mandar mais horários" e "para de mandar a mesma lista"
// marcavam a parada. Aqui ficam so as recusas pelo que vem depois (BVM_OUTRO, BVM_CADASTRO, "hoje"/"amanhã") e mais cinco pedidos:
// "chega de mensagem", "não me chame mais", "não quero ser lembrado", "não autorizo" e "sem mensagens" (fala inteira).
// Terceira passada (30/11, convite em lista): quem nao consegue tocar na opcao digita uma variacao do titulo ("não receber mais
// lembretes", "não receber") ou manda audio. "nao receber" vale com ou sem "prefiro" e com ou sem o objeto ("se não receber eu aviso" e condicao, nao pedido).
const BVM_PARAR = new RegExp('(?:^| )(?:' + [
  `${BVM_NAO} quero (?:mais )?(?:receber|${BVM_ISTO})`,
  `(?<!se )${BVM_NAO} (?:mais )?receber(?! liga| chamad)`, `prefiro que ${BVM_NAO} (?:me )?(?:mande|mandem|envie|enviem)${BVM_OUTRO}`,
  `${BVM_NAO} tenho interesse em receber`, `(?:${BVM_NAO} quero|prefiro ${BVM_NAO}) ser (?:lembrad|avisad)[oa]`, `${BVM_NAO} autorizo`,
  `${BVM_NAO} (?:me )?(?:mande|mandem|manda|envie|enviem|envia) (?:mais${BVM_OUTRO}|nada|${BVM_ISTO})`,
  `${BVM_NAO} me (?:perturbe|incomode)m?`, `${BVM_NAO} me (?:chame|procure)m? mais`, `chega de ${BVM_ISTO}`,
  `par(?:a|e|ar|em|am) de (?:me )?(?:mandar|enviar|lembrar|encher|perturbar|incomodar)${BVM_OUTRO}`,
  `par(?:a|e|ar|em|am) com ${BVM_ISTO}`,
  '(?:me )?tir[ae]m? d?(?:a|essa|esta) lista', 'sair d?(?:a|essa|esta) lista',
  `(?:tir|retir|remov|exclu|apag)[aei]m? (?:o )?meu (?:numero|contato|telefone)${BVM_CADASTRO}`,
  `${BVM_NAO} precisam? (?:me )?(?:mais (?:mandar|enviar|lembrar|avisar)${BVM_OUTRO}|(?:mandar|enviar|lembrar|avisar) mais${BVM_OUTRO}|(?:mandar|enviar) (?:mais )?${BVM_ISTO}|lembrar(?= (?:nao|mais|obrigad[oa]|por favor|ta|ok)(?: |$)|$))`,
  `(?:cancel|desativ)[ae]r? ${BVM_ARTIGO}(?:lembretes?|mensagens|msgs|avisos?)`, `dispenso ${BVM_ISTO}`, 'parar de receber', 'me descadastr[ae]m?', 'descadastrar',
].join('|') + ')(?! (?:mais )?(?:de |so |por )?(?:hoje|amanha|enquanto)(?: |$))(?: |$)'); // pedido que vale so para hoje, amanha ou "por enquanto" nao e para sempre
// A fala INTEIRA (com cortesia): "parar", "pare", "pode parar", "sair", "stop", "sem lembrete". No meio de uma frase sao outra coisa
// ("pode parar de procurar, achei um horário", "pare na frente", "vou sair do trabalho às 18h").
const BVM_PARAR_SO = /^(?:audio transcrito )?(?:(?:oi+|ola|opa|bom dia|boa tarde|boa noite) )?(?:por favor |pode |podem |quero |queria )*(?:parar|pare|parem|stop|sair|sem (?:mais )?(?:lembretes?|mensagens|msgs))(?: por favor| obrigad[oa]| ok| ta)*$/;
const bvMPediuParar = (t) => { const f = String(t == null ? '' : t).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return BVM_PARAR.test(f) || BVM_PARAR_SO.test(f); };
// Linha de contexto do convite (dado): cv = ultimo convite enviado ha poucos dias ({ sessoes }); semConversa: so quando nao ha
// conversa em andamento (como o lembrete de 1 hora); parou: o cliente pediu para nao receber mais (o no Sessao marca a linha do convite).
function bvMContextoConvite(cv, semConversa, parou, tituloAgendar) {
  if (!cv) return '';
  if (parou) return '\nO cliente pediu para não receber mais o lembrete de retorno da barbearia (dado): o pedido já foi registrado. Confirme em uma frase curta que ele não vai mais receber, sem insistir.';
  if (!semConversa) return '';
  const n = Number(cv.sessoes) || 0;
  return '\nConvite enviado pela barbearia há poucos dias (dado): lembrou o cliente de que faz um mês do último corte e convidou a marcar'
    + (n ? `; ele tem ${n} ${n === 1 ? 'sessão de pacote disponível' : 'sessões de pacote disponíveis'} para agendar` : '')
    + '. Se a mensagem nova aceita o convite (' + (tituloAgendar ? `"${tituloAgendar}", que é o toque na opção da lista, ` : '') + '"quero", "sim", "pode ver"), isso é um pedido de agendamento: trate como o de qualquer cliente que pede um horário, pelas regras do contexto para este cliente (se elas mandam transferir, transfira sem perguntar antes); se ele não quer agora, agradeça em uma frase. Não prometa parar de mandar este lembrete: isso só vale quando o contexto disser que o pedido já foi registrado.';
}
function bvMTexto(m, contato, cfg) {
  const lid = /@lid$/.test(String(contato));
  return { path: lid ? '/api/messages/whatsmeow/sendTextPROLid' : '/api/messages/send',
    body: { number: lid ? String(contato) : bvMDig(contato), openTicket: '0', queueId: cfg.fila || '0', whatsappId: cfg.wid, body: m.texto } };
}

// Aviso a equipe na transferencia (owner, 2026-11-24): mover o ticket de setor pela API nao avisa ninguem no painel, e a conversa
// ficava esperando ate alguem olhar a fila. Um texto por numero da equipe (handoff.avisar_numeros), pela conexao da loja, com o
// nome e o telefone do cliente. Nome e telefone vem do estado da conversa, nunca do modelo; numero invalido ou repetido e o
// proprio cliente ficam de fora. Reusa bvMTexto (openTicket '0': nao abre atendimento para o numero da equipe).
function bvMAvisoEquipe(d, numeros, texto, cfg) {
  const tel = bvMDig(d && d.telefone);
  const nome = bvMNomeProprio(String((d && d.nome) || '').replace(/[\u0000-\u001f*_~`]/g, ' ').trim().slice(0, 60)) || 'sem nome no cadastro';
  if (tel.length < 10 || !texto) return [];
  const destinos = [...new Set((Array.isArray(numeros) ? numeros : []).map(bvMDig))].filter((n) => /^\d{12,13}$/.test(n) && n !== tel);
  return destinos.map((destino) => ({ destino, req: bvMTexto({ texto: bvMTemplate(texto, { nome, telefone: `+${tel}` }) }, destino, cfg) }));
}

// Nome do contato no Chat Master (owner, 07/12, D5): POST /api/contact/update so com { id, name }. Medido no TESTE em 07/12
// (docs/specs/cadastro-homonimo-e-nome/spec.md): o update parcial nao apaga os outros campos e, sem `number`, mantem o numero; assim um id
// de contato trocado (no TESTE todo contato simulado aponta para o mesmo contato real) nunca sobrescreve o telefone de ninguem.
// canalId: contatos.chatmaster_contato_id (bigint chega como texto). permitidos: a trava do TESTE (BV_CONTATO_NOME_TESTE; null = sem trava).
// Sem id valido, fora da trava ou sem nome, nada a enviar.
function bvMContatoNome(nome, canalId, permitidos) {
  const id = String(canalId == null ? '' : canalId), name = String(nome == null ? '' : nome).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80);
  const travado = Array.isArray(permitidos) && !permitidos.map(String).includes(id);
  return name && /^[1-9]\d{0,18}$/.test(id) && !travado ? { path: '/api/contact/update', body: { id, name } } : null;
}

// status HTTP do envio; tentativas = recusas ANTERIORES. 2xx enviada; 0/ausente = incerto (nunca reenvia, SC-007);
// recusa: retentativas_min ([1,5,15]) e depois falhou.
function bvMResultadoEnvio(status, tentativas, cfg, agora) {
  const s = Number(status);
  if (s >= 200 && s < 300) return { situacao: 'enviada' };
  if (!Number.isFinite(s) || s < 100) return { situacao: 'falhou', motivo: 'incerto' };
  const n = (tentativas || 0) + 1, esp = cfg.retentativas_min || [1, 5, 15];
  if (n > esp.length) return { situacao: 'falhou', motivo: 'recusada_canal', tentativas: n };
  return { situacao: 'pendente', tentativas: n, proxima_tentativa_em: new Date(new Date(agora).getTime() + esp[n - 1] * 60000).toISOString() };
}

// "Sim" digitado em resposta ao lembrete de 24 h, que e texto e pede "SIM para confirmar" (PROD 23/11: o "Sim" ia ao agente e, em
// telefone com dois cadastros, virava "qual deles e voce?"). So a mensagem inteira, por palavras; qualquer coisa a mais ("sim, mas vou
// atrasar") segue para o agente. O "nao" fica com o agente de proposito (revisao de 24/11): recusa por engano muda o status na
// Graces e abre cancelamento, e o codigo nao ve a mensagem que a equipe manda pelo aparelho. Quem decide se o sim responde ao
// lembrete e a rota (bvMTituloRota).
const BVM_SIM_DIGITADO = ['sim', 'confirmo', 'confirmado', 'confirmada', 'sim confirmo', 'sim confirmado', 'confirmo sim', 'confirmado sim', 'pode confirmar', 'ta confirmado', 'esta confirmado'];
function bvMSimDigitado(t) {
  const cru = String(t == null ? '' : t);
  if (cru.length > 40 || cru.includes('?') || /\d/.test(cru)) return false;
  if (/[^\P{L}a-z]/u.test(cru.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase())) return false; // outro alfabeto: nao da para saber o que diz
  if ([...cru].some((ch) => /\p{Extended_Pictographic}/u.test(ch) && !BVM_EMOJI_FECHO.has(ch))) return false; // "Sim 👍" vale; "Sim 😡" vai ao agente
  const frase = bvMPalavras(cru).join(' ');
  return BVM_SIM_DIGITADO.some((x) => bvMPalavras(x).join(' ') === frase);
}
// Evento do webhook (body). Caminho id (from_internal com selectedRowID, medido na sonda da lista): {origem:'id', mensagem_id,
// confirmado, stanza}; caminho titulo (start, texto exato; fallback): {origem:'titulo', confirmado}; resposta digitada ao lembrete:
// {origem:'titulo', confirmado:true, digitado:true} (so o sim). Qualquer outra coisa: null.
// O id so vem da estrutura da lista, nunca do texto do cliente. Idempotencia fica no claim do bv-confirmacao.
function bvMReconhecer(ev, cfg) {
  if (!ev || ev.fromMe === true) return null;
  const msg = ev.mensagem;
  if (ev.acao === 'from_internal' && msg && typeof msg === 'object' && !Array.isArray(msg)) {
    let r;
    // dataJson chega codificado DUAS vezes (texto JSON dentro de texto JSON, medido no E2E): decodifica ate virar objeto
    try { let d = msg.dataJson; for (let k = 0; k < 3 && typeof d === 'string'; k++) d = JSON.parse(d); r = d.rawData.event.Message.listResponseMessage; } catch (e) { return null; }
    const id = r && r.singleSelectReply && r.singleSelectReply.selectedRowID;
    const m = typeof id === 'string' && /^bvc:(\d{1,15}):(s|n)$/.exec(id);
    if (!m) return null;
    const stanza = r.contextInfo && r.contextInfo.stanzaID;
    return { origem: 'id', mensagem_id: +m[1], confirmado: m[2] === 's', stanza: typeof stanza === 'string' ? stanza : null };
  }
  if (ev.acao === 'start' && Array.isArray(msg) && msg.length === 1 && msg[0] && msg[0].type === 'text' && typeof msg[0].text === 'string') {
    const t = msg[0].text.trim();
    if (t === cfg.titulo_sim) return { origem: 'titulo', confirmado: true };
    if (t === cfg.titulo_nao) return { origem: 'titulo', confirmado: false };
    if (bvMSimDigitado(t)) return { origem: 'titulo', confirmado: true, digitado: true };
  }
  return null;
}

// Toque numa lista mandada pelo sistema (decisao do lembrete, convite de volta; owner, 2026-12-10): o toque volta como texto igual ao
// titulo. Devolve o titulo ou null; a recepcao so o usa junto da lista que o contato recebeu (Upsert contato) para soltar a marca da fala
// da equipe. shortcut: o titulo digitado a mao, igual e sozinho, vale como o toque (o canal entrega os dois iguais).
function bvMToqueSistema(msg, cfg) {
  if (!msg || msg.tipo !== 'texto') return null;
  const t = String(msg.conteudo || '').trim();
  return t && [...BVM_DECISAO.map((o) => o.rotulo), cfg.titulo_agendar, cfg.titulo_parar].includes(t) ? t : null;
}
// agenda: itens de /agenda/completa achatados [{idAgenda,idProfissional,horaInicio,horaFim,idStatusAgenda,ddiCelular,celularCliente,nomeServico,profissional}];
// linhas: mensagens_agendadas [{id,graces_agendamento_id,tipo,situacao,previsto_para,inicio}]; contatos: [{id,telefone}].
// Nao recria o que ja tem linha (enviada/falhou/cancelada) do mesmo idAgenda, tipo e previsto_para.
// Devolve { cancelar:[{id,motivo}], criar:[{...item, contato_id, tipo, previsto_para, recorrente?}], sem_contato:[idAgenda], novos_contatos:[telefone] }.
// Sem contato (PROD, 27/11: em 7 dias, 70% das falhas sem_contato eram bloqueio de agenda ou agendamento sem nada a programar, e o
// resto virava contato na mesma rodada): so conta a entrada que tem cliente e tem lembrete a criar. Com cfg.criar_contatos (PROD;
// owner, 2026-11-15, opcao A: cliente do balcao que nunca falou no WhatsApp) o celular valido vai para novos_contatos (so digitos,
// como o webhook manda) e o lembrete nasce na rodada seguinte; sem_contato fica para quem nao pode virar contato.
// Chave por ocorrencia (migracao 0022): a serie recorrente tem varias ocorrencias com o mesmo idAgenda e cada uma ganha a sua linha
// (idAgenda, tipo, inicio); a mesma ocorrencia repetida na resposta entra uma vez so (o upsert recusa duas linhas da mesma chave).
// Contato por bvMCelular: o cadastro com 13 digitos casa com o contato de 12 (sem o nono digito); com dois contatos do mesmo celular
// vale o primeiro da lista (o Ler estado ordena pelo que falou por ultimo). Linha cujo agendamento mudou de horario (uma ocorrencia
// viva so, inclusive serie que caiu de 2 para 1) sai como `reagendada`; serie que perdeu uma ocorrencia (restam 2 ou mais) ou sumiu da janela
// sai como `orfa`. As duas so valem dentro do limite da janela; a linha `reagendada` nao impede recriar o horario (ida e volta).
// shortcut: o formato da serie na /agenda/completa nao foi medido (a ocorrencia pode vir com id proprio no dia); upgrade: medir em PROD.
function bvMReconciliar(agenda, linhas, contatos, agora, cfg) {
  const t0 = new Date(agora).getTime();
  const limite = t0 + (cfg.reconciliacao_dias || 7) * 86400000;
  const out = { cancelar: [], criar: [], sem_contato: [], novos_contatos: [] };
  const iso = (v) => new Date(v).toISOString();
  const minuto = (v) => String(v).slice(0, 16);
  const porTel = new Map();
  for (const x of contatos) if (!porTel.has(bvMCelular(x.telefone))) porTel.set(bvMCelular(x.telefone), x);
  const ocs = new Map(); // idAgenda -> ocorrencias vivas, por inicio ate o minuto
  for (const it of agenda) {
    if (it.idStatusAgenda === 9) continue; // nao compareceu: nada a programar
    if (!ocs.has(it.idAgenda)) ocs.set(it.idAgenda, new Map());
    const o = ocs.get(it.idAgenda);
    if (!o.has(minuto(it.horaInicio))) o.set(minuto(it.horaInicio), it);
  }
  for (const [idAgenda, o] of ocs) {
    for (const it of o.values()) {
      const tel = bvMDig(it.ddiCelular) + bvMDig(it.celularCliente);
      const c = tel.length > bvMDig(it.ddiCelular).length ? porTel.get(bvMCelular(tel)) : null;
      if (!c && !it.idCliente && !it.nomeCliente && !bvMDig(it.celularCliente)) continue; // bloqueio de agenda ("Prof. Ausente"): sem cliente
      const { programar } = bvMProgramar({ inicio: it.horaInicio, fim: it.horaFim }, agora, cfg);
      let falta = false;
      for (const p of programar) {
        const meus = linhas.filter((l) => l.graces_agendamento_id === idAgenda && l.tipo === p.tipo && (!l.inicio || minuto(l.inicio) === minuto(it.horaInicio))); // sem inicio: linha antiga, vale pelo idAgenda
        if (meus.some((l) => l.situacao !== 'pendente' && l.motivo !== 'reagendada' && iso(l.previsto_para) === p.previsto_para)) continue;
        const pend = meus.find((l) => l.situacao === 'pendente');
        if (pend && iso(pend.previsto_para) === p.previsto_para) continue;
        if (!c) { falta = true; continue; }
        // outro previsto_para na mesma ocorrencia: o upsert do Aplicar substitui a linha (mesma chave), sem cancelar
        out.criar.push({ ...it, contato_id: c.id, tipo: p.tipo, previsto_para: p.previsto_para, ...(o.size > 1 ? { recorrente: true } : {}) });
      }
      if (falta && cfg.criar_contatos && /^\d{12,13}$/.test(tel)) { if (!out.novos_contatos.includes(tel)) out.novos_contatos.push(tel); }
      else if (falta) out.sem_contato.push(idAgenda);
    }
  }
  for (const l of linhas) { // pendente cuja ocorrencia nao esta mais viva
    if (l.situacao !== 'pendente') continue;
    const o = ocs.get(l.graces_agendamento_id);
    if (o && (!l.inicio || o.has(minuto(l.inicio)))) continue;
    if (bvMLocalParaInstante(bvMParseLocal(l.inicio)) > limite) continue; // fora da janela: nao e desta rodada
    out.cancelar.push({ id: l.id, motivo: o && o.size === 1 ? 'reagendada' : 'orfa' }); // reagendada: a nova linha nasce no mesmo Aplicar; a guarda de recriar ignora esse motivo (volta ao horario)
  }
  return out;
}

// gemeo: outro contato do mesmo celular (com o 9 e sem) pediu para parar ou ja recebeu o convite: um convite so por pessoa
const bvMGemeo = (l) => (l.gemeos || []).some((t) => bvMCelular(t) === bvMCelular(l.telefone));

const BV_M_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
function bvMDia(inicio) { // "2026-10-22T14:00:00" -> "quinta-feira (22/10)"
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(inicio || ''));
  return m ? `${BV_M_SEMANA[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()]} (${m[3]}/${m[2]})` : '';
}

// Preenche {chave} com os valores; chave desconhecida some (nunca vaza o marcador para o cliente).
const bvMTemplate = (t, v) => String(t || '').replace(/\{(\w+)\}/g, (_, k) => (v[k] === undefined || v[k] === null ? '' : String(v[k])));

// Nome como se escreve (owner, 2026-11-15): "GABRIEL" ou "gabriel" vira "Gabriel"; grafia mista ("McDonald") fica como veio.
function bvMNomeProprio(t) {
  return String(t == null ? '' : t).trim().split(/\s+/).filter(Boolean).map((w) => {
    const lw = w.toLocaleLowerCase('pt-BR');
    return w === lw || w === w.toLocaleUpperCase('pt-BR') ? lw.charAt(0).toLocaleUpperCase('pt-BR') + lw.slice(1) : w;
  }).join(' ');
}

// Um lembrete so para quem tem mais de um servico no mesmo dia (owner, 2026-11-16). linha.grupo = [{id, servico, barbeiro}] na ordem do
// horario, vindo da consulta: a primeira e a lider (manda o lembrete, citando todos) e as outras sao seguidoras (nao mandam).
const bvMGrupo = (l) => (Array.isArray(l.grupo) && l.grupo.length > 1 && l.grupo.some((x) => String(x.id) === String(l.id)) ? l.grupo : null);
const bvMSeguidora = (l) => { const g = bvMGrupo(l); return !!g && String(g[0].id) !== String(l.id); };
// "corte adulto e barba design" com o mesmo barbeiro; barbeiros diferentes: "corte adulto com Kiel e barba design" + barbeiro do ultimo
function bvMServicos(linha) {
  const d = linha.dados || {}, g = bvMGrupo(linha);
  // FR-005: a equipe apaga o "2a vez" no nome do servico na agenda; o lembrete nunca o repete (PROD 02/12)
  if (!g || bvMSeguidora(linha)) return { servico: bvSemSegundaVez(d.servico), barbeiro: d.barbeiro };
  const e = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1] : xs[0]);
  const bs = g.map((x) => String(x.barbeiro || '').trim());
  if (bs.every((b) => b === bs[0])) return { servico: e(g.map((x) => bvSemSegundaVez(x.servico))), barbeiro: bs[0] };
  return { servico: e(g.map((x, k) => (k < g.length - 1 && bs[k] ? `${bvSemSegundaVez(x.servico)} com ${bs[k]}` : bvSemSegundaVez(x.servico)))), barbeiro: bs[bs.length - 1] };
}

function bvMTextoDe(linha, textos) {
  const d = linha.dados || {};
  const nome = bvMNomeProprio(String(d.nome || '').trim().split(/\s+/)[0]);
  return bvMTemplate(textos[linha.tipo === 'pos_atendimento' ? 'pos' : linha.tipo], { nome, ...bvMServicos(linha), dia: bvMDia(linha.inicio), hora: String(linha.inicio || '').slice(11, 16) })
    .replace(/,\s*!/g, '!'); // sem nome: "Oi, !" vira "Oi!"
}

// Retomada de agendamento abandonado (owner, 2026-11-16; roadmap feature 9). linha: { contato_id, telefone, nome, servico, remarcar,
// proposta: { acao, dados } | null }; cfg: { wid, fila, textos: { retomada_confirmar, retomada_continuar, retomada_remarcar } }. Com
// proposta pendente lembra o resumo; sem ela, convida a continuar. remarcar: o servico veio de um agendamento que ja existe (a busca
// era de remarcacao; PROD 14/12 o texto dizia "terminou de marcar"). Devolve { texto, req } (req no formato do envio de texto do Chat Master).
function bvMRetomada(linha, cfg) {
  const dia = (d) => (/^\d{4}-\d{2}-\d{2}/.test(String(d)) ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}` : '');
  const um = (x) => `${x.servico || 'seu horário'}${x.barbeiro ? ` com ${x.barbeiro}` : ''}${x.data ? ` em ${dia(x.data)}` : ''}${x.hora ? ` às ${x.hora}` : ''}`;
  const p = linha.proposta, d = (p && p.dados) || {};
  let resumo = '';
  if (p && Array.isArray(d.itens) && d.itens.length) resumo = d.itens.map(um).join(' + ');
  else if (p && p.acao === 'reagendar') resumo = `a remarcação do seu ${um(d)}`;
  else if (p && d.servico) resumo = `o seu ${um(d)}`;
  const nome = bvMNomeProprio(String(linha.nome || '').trim().split(/\s+/)[0]);
  const texto = bvMTemplate(resumo ? cfg.textos.retomada_confirmar : (linha.remarcar && cfg.textos.retomada_remarcar) || cfg.textos.retomada_continuar, { nome, resumo, servico: linha.servico ? `o seu ${linha.servico}` : 'o seu horário' })
    .replace(/,\s*!/g, '!');
  return { texto, req: bvMTexto({ texto }, linha.telefone, cfg) };
}

// Instante ISO -> relogio de parede de Sao Paulo "AAAA-MM-DD<sep>HH:mm" (o Chat Master le sendAt no fuso da empresa; medido 2026-11-15)
function bvMLocal(iso, sep) {
  const t = new Date(iso).getTime();
  return new Date(t + bvMOffsetMs(t)).toISOString().slice(0, 16).replace('T', sep);
}

// Loja aberta agora? func = { '1'..'7' (segunda..domingo): [abre, fecha] 'HH:mm' }; dia ausente = fechada; sem func = aberta (texto de sempre)
// fechados: datas 'AAAA-MM-DD' sem expediente (convite.dias_sem_envio, feriados). shortcut: faixa que cruza a meia-noite nao entra
function bvMLojaAberta(agoraMs, func, fechados) {
  if (!func || !Number.isFinite(new Date(agoraMs).getTime())) return true;
  const l = bvMLocal(agoraMs, 'T'), f = func[new Date(`${l}:00Z`).getUTCDay() || 7], h = l.slice(11);
  return Array.isArray(f) && h >= f[0] && h < f[1] && !(fechados || []).includes(l.slice(0, 10));
}

// Sincronizacao com o modulo de Agendamentos do Chat Master (owner, 2026-11-15). A tabela mensagens_agendadas segue a fonte unica;
// o Chat Master e espelho visual e quem envia. So ha chamada quando algo difere (cria, atualiza horario/texto, apaga).
// linhas: [{id, tipo, situacao, previsto_para (ISO), inicio, dados, canal_id, canal_previsto_para, canal_texto, contato_id, telefone,
// contato_canal_id (null = nao buscado, 0 = nao existe no Chat Master)}]. Devolve uma acao por linha; contato e buscado/criado uma vez por rodada.
function bvMSincPlano(linhas, agora, cfg) {
  const t0 = new Date(agora).getTime(), folga = (cfg.antecedencia_min_s || 120) * 1000;
  const contatoFeito = new Set();
  return (Array.isArray(linhas) ? linhas : []).map((l) => {
    const base = { id: l.id, contato_id: l.contato_id };
    const futuro = new Date(l.previsto_para).getTime() > t0 + folga;
    // Etiqueta da confirmacao (owner, 2026-11-15): resposta ao lembrete de 24 h -> Confirmado/Cancelado no ticket; tira no horario marcado
    const etq = l.etiqueta_id === null || l.etiqueta_id === undefined || l.etiqueta_id === '' ? null : Number(l.etiqueta_id);
    const horario = bvMLocalParaInstante(bvMParseLocal(l.inicio));
    if (etq > 0 && !l.etiqueta_removida_em && horario <= t0) {
      return { ...base, acao: 'desetiquetar', req: { m: 'DELETE', path: `/api/tickets/${encodeURIComponent(String(l.etiqueta_ticket_id))}/tags`, body: { tags: [etq] } } };
    }
    if (l.tipo === 'lembrete_dia' && l.resposta && etq === null) {
      const tag = Number(((cfg.etiquetas || {})[l.resposta === 'confirmada' ? 'confirmado' : 'cancelado']) || 0);
      const tick = Number(l.ticket_id || 0);
      if (!tag || !tick || horario <= t0) return { ...base, acao: 'sem_etiqueta' };
      return { ...base, acao: 'etiquetar', etiqueta_id: tag, etiqueta_ticket_id: tick, req: { m: 'POST', path: `/api/tickets/${tick}/tags`, body: { tags: [tag] } } };
    }
    if (l.situacao !== 'pendente') { // cancelada/falhou com agendamento no Chat Master
      if (!l.canal_id) return { ...base, acao: 'nada' };
      return futuro ? { ...base, acao: 'apagar', req: { m: 'POST', path: '/api/schedules/delete', body: { scheduleId: String(l.canal_id) } } } : { ...base, acao: 'liberar' };
    }
    // Seguidora de um grupo (bvMGrupo): a lider manda um lembrete so. Se ja tinha agendamento no Chat Master, apaga; depois fica
    // parada e e reavaliada (a lider pode ser cancelada e ela virar lider); no horario dela, encerra como `junto`.
    if (bvMSeguidora(l) && futuro && l.canal_id) return { ...base, acao: 'apagar', req: { m: 'POST', path: '/api/schedules/delete', body: { scheduleId: String(l.canal_id) } } };
    if (bvMSeguidora(l) && !l.canal_id) return { ...base, acao: 'junto', fim: !futuro, previsto_para: l.previsto_para };
    // Transicao para a lista (27/11): lembrete de 24 h que ja tinha agendamento de texto e foi relido antes da hora (remarcacao, segundo
    // servico no dia) nao e atualizado, porque o texto novo fala em "Ver opcoes" e o agendador nao leva a lista: apaga o agendamento
    // e a rodada seguinte cai no caminho da lista. Quem nao e relido sai como texto, com a redacao antiga, e o "sim" digitado vale.
    if (l.tipo === 'lembrete_dia' && l.canal_id && futuro) return { ...base, acao: 'apagar', req: { m: 'POST', path: '/api/schedules/delete', body: { scheduleId: String(l.canal_id) } } };
    const texto = bvMTextoDe(l, cfg.textos);
    if (l.canal_id) {
      if (new Date(l.previsto_para).getTime() <= t0) return { ...base, acao: 'enviada' };
      const mesmo = l.canal_previsto_para && new Date(l.canal_previsto_para).getTime() === new Date(l.previsto_para).getTime() && l.canal_texto === texto;
      if (mesmo) return { ...base, acao: 'nada' };
      return { ...base, acao: 'atualizar', texto, previsto_para: l.previsto_para, req: { m: 'PUT', path: `/api/schedules/${encodeURIComponent(String(l.canal_id))}`, body: { body: texto, sendAt: bvMLocal(l.previsto_para, ' ') } } };
    }
    // Lembrete de 24 h com lista (owner, 2026-11-27): o agendador do Chat Master nao leva lista, entao este lembrete nao e agendado
    // la. O contato e o ticket sao preparados antes, como sempre; na hora dele a lista sai daqui (bvMLista: titulo_sim / titulo_nao,
    // ids bvc:<id>:s|n, a recepcao do toque ja existia). Linha que ja tinha agendamento de texto (canal_id) segue como estava.
    const lista = l.tipo === 'lembrete_dia';
    const esperar = { ...base, acao: 'aguardar', previsto_para: l.previsto_para };
    const previsto = new Date(l.previsto_para).getTime();
    if (lista && previsto <= t0) {
      if (t0 - previsto > (cfg.atraso_max_min || 30) * 60000) return { ...base, acao: 'ja_passou' };
      return { ...base, acao: 'enviar_lista', texto, req: { m: 'POST', ...bvMLista({ texto }, l.id, l.telefone, cfg) } };
    }
    if (!futuro) return lista ? esperar : { ...base, acao: 'ja_passou' };
    // a lista sai pelo numero e nao depende do contato nem do ticket no Chat Master: preparo que falhou duas vezes para de ser tentado
    // e a linha dorme ate a hora (quatro falhas dias antes deixavam a linha `falhou` e o lembrete nunca saia)
    if (lista && Number(l.tentativas || 0) >= 2) return esperar;
    // bigint do Postgres chega ao Code node como TEXTO ('0', '138449'): sem converter, '0' === 0 falhava e o contato inexistente
    // voltava a ser buscado a cada rodada, sem falha registrada, travando a fila em PROD (2026-11-15)
    const num0 = (x) => (x === null || x === undefined || x === '' ? null : Number(x));
    const cid = num0(l.contato_canal_id), tk = num0(l.ticket_id), encerrar = l.ticket_encerrar === true || l.ticket_encerrar === 'true';
    const num = /@lid$/.test(String(l.telefone)) ? '' : bvMDig(l.telefone);
    // Contato sem ticket na conexao (cliente do balcao): o owner pediu um ticket atrelado antes do lembrete e que se verifique antes
    // se ja existe ticket nesta conexao (2026-11-15). ticket_id null = nao verificado; 0 = verificado e sem ticket -> cria.
    // Ticket que o proprio sincronizador criou: encerra antes do lembrete (owner, 2026-11-15); ticket que ja existia nao e tocado
    if (cid > 0 && tk > 0 && encerrar) {
      if (contatoFeito.has(l.contato_id)) return { ...base, acao: 'aguardar_contato' };
      contatoFeito.add(l.contato_id);
      return { ...base, acao: 'encerrar_ticket', req: { m: 'POST', path: '/api/tickets/updateAPI', body: { ticketId: String(tk), status: 'closed' } } };
    }
    if (cid > 0 && !(tk > 0)) {
      if (contatoFeito.has(l.contato_id)) return { ...base, acao: 'aguardar_contato' };
      contatoFeito.add(l.contato_id);
      if (tk === 0 || !num) return { ...base, acao: 'criar_ticket', req: { m: 'POST', path: '/api/tickets/createTicketAPI', body: { contactId: Number(cid) } } };
      return { ...base, acao: 'buscar_ticket', conexao: String(cfg.wid), req: { m: 'GET', path: '/api/contacts/alltickets', body: { number: num } } };
    }
    if (cid > 0) {
      if (lista) return esperar; // contato e ticket prontos: a linha dorme ate a hora do envio
      return { ...base, acao: 'criar', texto, previsto_para: l.previsto_para, req: { m: 'POST', path: '/api/schedules', body: { body: texto, sendAt: bvMLocal(l.previsto_para, 'T'), contactId: String(cid),
        userId: String(cfg.user_id), openTicket: '0', queueId: String(cfg.fila || '0'), whatsappId: String(cfg.wid), repetir: '0', repetirTodo: '0', quantasVezes: '0' } } };
    }
    if (!num) return lista ? esperar : { ...base, acao: 'sem_contato' }; // @lid: o agendador nao alcanca, a lista sim
    if (contatoFeito.has(l.contato_id)) return { ...base, acao: 'aguardar_contato' };
    contatoFeito.add(l.contato_id);
    if (cid === 0) return { ...base, acao: 'criar_contato', req: { m: 'POST', path: '/api/contacts', body: { name: String((l.dados || {}).nome || num).slice(0, 80), number: num } } };
    return { ...base, acao: 'buscar_contato', req: { m: 'GET', path: '/api/contacts/single', body: { number: num } } };
  });
}

// Resultado de uma acao planejada (status/body da chamada, ou sem chamada) -> o que gravar. Falha: retentativa com retentativas_min
// e, esgotadas, situacao falhou; sem resposta na criacao = incerto (nunca recria: SC-007).
function bvMSincResultado(p, status, body, tentativas, cfg, agora) {
  const ok = status >= 200 && status < 300, id = p.id;
  const contatoDe = (b) => { // GET /contacts/single devolve { "<id>": {id,...} }; vazio = nao existe
    if (!b || typeof b !== 'object') return null;
    if (Number.isInteger(b.id)) return b.id;
    const v = Object.values(b).find((x) => x && Number.isInteger(x.id)); // { "<id>": {...} }, { existingContact: {...} }, { contact: {...} }
    return v ? v.id : (Object.keys(b).length ? null : 0);
  };
  const falha = (code) => {
    const r = bvMResultadoEnvio(status, tentativas, cfg, agora);
    const pendente = !['apagar', 'liberar', 'etiquetar', 'desetiquetar'].includes(p.acao); // apagar/etiquetar que falha nao mexe na situacao
    return { id, falhou: true, situacao: pendente ? (r.situacao === 'enviada' ? 'pendente' : r.situacao) : null, motivo: pendente ? (r.motivo || null) : null, tentativas: r.tentativas ?? (tentativas || 0) + 1, proxima: r.proxima_tentativa_em || null, code: code || (status ? `HTTP_${status}` : 'SEM_RESPOSTA'), status: status || 0, operacao: p.acao };
  };
  switch (p.acao) {
    case 'criar': if (ok && body && body.id) return { id, canal_id: String(body.id), canal_previsto_para: p.previsto_para, canal_texto: p.texto }; return falha();
    case 'atualizar':
      if (ok) return { id, canal_id_igual: true, canal_previsto_para: p.previsto_para, canal_texto: p.texto };
      if (status === 404) return { id, limpar_canal: true }; // sumiu do Chat Master (apagado na tela): a proxima rodada recria
      return falha();
    case 'apagar': if (ok || status === 404) return { id, limpar_canal: true }; return falha();
    case 'liberar': return { id, limpar_canal: true };
    case 'etiquetar': return ok ? { id, etiqueta_id: p.etiqueta_id, etiqueta_ticket_id: p.etiqueta_ticket_id } : falha();
    case 'desetiquetar': return ok || status === 404 ? { id, etiqueta_removida: true } : falha();
    case 'sem_etiqueta': return { id, etiqueta_id: 0 };
    case 'enviada': return { id, situacao: 'enviada' };
    // lista do lembrete de 24 h: enviada aqui; lista_texto vai para `mensagens` (o modelo ve o lembrete e a recepcao sabe que a
    // ultima saida foi a lista). Falha segue a politica de envio (repete por retentativas_min; sem resposta nunca reenvia).
    case 'enviar_lista': return ok ? { id, situacao: 'enviada', lista_texto: p.texto } : falha();
    case 'aguardar': return { id, proxima: p.previsto_para }; // a reconciliacao zera a proxima tentativa se o horario mudar
    case 'ja_passou': return { id, situacao: 'cancelada', motivo: 'ja_passou' };
    case 'sem_contato': return { id, situacao: 'cancelada', motivo: 'sem_contato_canal' };
    case 'junto': // seguidora: sem chamada; reavalia em ate 30 min (sem ocupar a varredura) e encerra no horario dela
      return p.fim ? { id, situacao: 'cancelada', motivo: 'junto' } : { id, proxima: new Date(Math.min(new Date(p.previsto_para).getTime(), new Date(agora).getTime() + 30 * 60000)).toISOString() };
    case 'buscar_contato': { const c = ok ? contatoDe(body) : null; return c === null ? falha() : { id, contato_id: p.contato_id, contato_canal_id: c }; }
    case 'criar_contato': { const c = ok ? contatoDe(body) : null; return c > 0 ? { id, contato_id: p.contato_id, contato_canal_id: c } : falha(ok ? 'SEM_ID' : undefined); } // sem id: falha visivel, nunca repete em silencio
    case 'buscar_ticket': { // lista de tickets do contato em todas as conexoes: so vale um desta conexao
      if (!ok || !Array.isArray(body)) return falha();
      const t = body.find((x) => x && Number.isInteger(x.id) && String(x.whatsappId) === String(p.conexao));
      return { id, contato_id: p.contato_id, ticket_id: t ? t.id : 0 };
    }
    case 'criar_ticket': return ok && body && Number.isInteger(body.id) ? { id, contato_id: p.contato_id, ticket_id: body.id, ticket_encerrar: true } : falha(ok ? 'SEM_ID' : undefined);
    case 'encerrar_ticket': return ok ? { id, contato_id: p.contato_id, ticket_encerrar: false } : falha();
    default: return { id };
  }
}

// Agendamento feito por pacote: em /agenda/agendamentos a Graces devolve o servico dentro de servicoPacote ({ idServico,
// descricaoServico }), sem os campos de cima (medido em 23/11 com clientes de PROD: o agente listava o agendamento sem o nome do
// servico, dizia "Cancelar undefined" e nao conseguia remarcar). Sobe os dois campos para o formato do agendamento avulso e marca
// `pacote` (a marca vale sempre que servicoPacote traz o servico, mesmo que idServico tambem venha em cima). Um lugar so, usado pelo agente (bvgResp) e pelos lembretes (bvMAgendaDe).
const bvMComServico = (a) => (a && typeof a === 'object' && a.servicoPacote && typeof a.servicoPacote === 'object' && a.servicoPacote.idServico
  ? { ...a, idServico: a.idServico || a.servicoPacote.idServico, descricaoServico: a.descricaoServico || a.servicoPacote.descricaoServico, pacote: true } : a);

// /agenda/completa ([{idProfissional, apelido, agendamentos:[...]}]) -> lista plana; /agenda/agendamentos (ja plana) passa igual.
function bvMAgendaDe(body) {
  if (!Array.isArray(body)) return null;
  const out = [];
  for (const x of body) {
    if (x && Array.isArray(x.agendamentos)) for (const a of x.agendamentos) out.push(bvMComServico({ ...a, idProfissional: x.idProfissional, profissional: String(x.apelido || '').trim() }));
    else if (x) out.push(bvMComServico(x));
  }
  return out;
}

// Ocorrencia de (idAgenda, inicio) na resposta (recorrente: mesmo idAgenda em varias ocorrencias, so a do inicio vale).
// Sucesso de uma chamada a Graces ({ status, body }): 2xx e sem `sucesso: false` (PROD, 08/12: o PUT recusou com 200 e sem code). Um predicado so.
const bvMSucesso = (r) => !!r && r.status >= 200 && r.status < 300 && !(r.body && r.body.sucesso === false);
// Sem a linha pelo id (a ocorrencia destacada da serie aparece com id proprio, PROD 17/11 a 08/12): a UNICA do mesmo inicio (ids
// distintos contam uma vez: a conversa le a mesma linha em duas listas) que passe em `ok`; zero ou mais de uma: undefined.
const bvMOcorrenciaOuInicio = (lista, idAgenda, inicio, ok = () => true) => {
  const porId = bvMOcorrencia(lista, idAgenda, inicio);
  if (porId) return porId;
  const m = lista.filter((a) => a && a.horaInicio && String(a.horaInicio).slice(0, 16) === String(inicio).slice(0, 16) && ok(a));
  return new Set(m.map((a) => String(a.idAgenda))).size === 1 ? m[0] : undefined;
};
const bvMOcorrencia = (lista, idAgenda, inicio) => lista.find((a) => a && String(a.idAgenda) === String(idAgenda) && String(a.horaInicio).slice(0, 16) === String(inicio).slice(0, 16));

// Decide o destino de uma linha reservada: enviar | cancelar(motivo) | adiar (libera a reserva, tenta na proxima varredura).
// resp: { status, body } do GET /agenda/agendamentos do cliente ou da /agenda/completa do dia (linha sem graces_cliente_id); null = nao revalida.
// cfg: { wid, botao, topo, titulo_sim, titulo_nao, textos, teste?: { testeId, escrita: [digitos] } } (teste so no ambiente integracao)
function bvMDecidir(linha, resp, cfg) {
  const tel = String(linha.telefone || '');
  if (cfg.teste) { // trava de TESTE: so o barbeiro de teste e contatos da lista de escrita (FR-012, XIII)
    if (linha.id_profissional !== cfg.teste.testeId) return { acao: 'cancelar', motivo: 'fora_do_teste' };
    if (!cfg.teste.escrita.map(bvMDig).includes(bvMDig(tel))) return { acao: 'cancelar', motivo: 'fora_da_lista' };
  }
  if (linha.handoff_aberto) return { acao: 'adiar' }; // equipe conversando: nao interromper (plan; P2 a medir no smoke)
  if (resp) {
    const lista = resp.status >= 200 && resp.status < 300 ? bvMAgendaDe(resp.body) : null;
    if (!lista) return { acao: 'adiar' };
    const ag = bvMOcorrencia(lista, linha.graces_agendamento_id, linha.inicio);
    if (!ag) return { acao: 'cancelar', motivo: 'orfa' };
    if (linha.tipo === 'confirmacao' && ag.idStatusAgenda !== 2) return { acao: 'cancelar', motivo: `status_${ag.idStatusAgenda}` };
    if (ag.idStatusAgenda === 10) return { acao: 'cancelar', motivo: 'recusada' }; // "Nao vou poder": owner decidiu cancelar lembrete e pos
    if (linha.tipo === 'pos_atendimento' && ag.idStatusAgenda === 9) return { acao: 'cancelar', motivo: 'status_9' };
  }
  const texto = bvMTextoDe(linha, cfg.textos);
  const env = linha.tipo === 'confirmacao' ? bvMLista({ texto }, linha.id, tel, cfg) : bvMTexto({ texto }, tel, cfg);
  return { acao: 'enviar', texto, tipo_msg: linha.tipo === 'confirmacao' ? 'lista' : 'texto', req: env };
}

// ---- bv-confirmacao (contracts/bv-confirmacao.md) ----
// Entrada do sub-workflow: valida o formato (fronteira de confianca; contato_id da ferramenta do agente e injetado pelo workflow).
function bvMConfNormalizar(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const bad = (campo) => ({ ok: false, code: 'entrada_invalida', campo });
  if (!/^\d{1,18}$/.test(String(r.contato_id))) return bad('contato_id');
  if (!['titulo', 'id', 'agente'].includes(r.origem)) return bad('origem');
  if (!(r.confirmado === true || r.confirmado === false || r.confirmado === 'true' || r.confirmado === 'false')) return bad('confirmado');
  const temId = r.mensagem_id !== undefined && r.mensagem_id !== null && r.mensagem_id !== '';
  if (temId && !/^\d{1,15}$/.test(String(r.mensagem_id))) return bad('mensagem_id');
  if (r.origem !== 'titulo' && !temId) return bad('mensagem_id');
  return { ok: true, contato_id: String(r.contato_id), origem: r.origem, confirmado: r.confirmado === true || r.confirmado === 'true', mensagem_id: temId ? String(r.mensagem_id) : null };
}

// rows: confirmacoes do contato [{id, situacao, resposta, motivo, recente, id_profissional, futuro, repetidas, ...}] (so as do proprio contato).
// motivo preenchido numa `enviada` = encerrada (agendamento cancelado/remarcado depois do envio): lista antiga, desatualizada.
// recente = respondida ha pouco (o from_internal do MESMO toque ja chegou): o titulo nunca escolhe outra linha.
// Devolve { acao: 'claim', row } ou { acao: 'fim', code, row? } (code: desatualizada|ambigua|fora_do_teste|repetida).
// 2+ abertas sem id: a confirmacao vale para a mais recente, a primeira de rows (o Selecionar ordena pelo envio). PROD, 27/11: o
// cliente digitou a confirmacao ao lembrete em texto que acabara de chegar e ouviu "toca no botao" (o texto nao tem botao); a presenca
// ficou sem registro. A recusa segue pedindo para escolher: recusar o horario errado abre cancelamento.
function bvMConfEscolher(rows, ent, cfg) {
  const ativas = (rows || []).filter((r) => r && r.situacao === 'enviada' && !r.resposta && !r.motivo && r.futuro);
  let row;
  if (ent.mensagem_id) {
    row = (rows || []).find((r) => String(r.id) === String(ent.mensagem_id));
    if (!row) return { acao: 'fim', code: 'desatualizada' };
  } else {
    const gemea = (rows || []).find((r) => r && r.resposta && r.recente);
    if (gemea) return { acao: 'fim', code: 'repetida', row: gemea };
    if (ativas.length > 1 && !ent.confirmado) return { acao: 'fim', code: 'ambigua', row: ativas[0] }; // row so da o telefone
    if (!ativas.length) return { acao: 'fim', code: 'desatualizada' };
    row = ativas[0];
  }
  if (cfg.testeId && row.id_profissional !== cfg.testeId) return { acao: 'fim', code: 'fora_do_teste', row };
  // Toque em "Nao vou poder" em cima da hora (owner, 21/12): o titulo do mesmo toque vai ao agente (bvMTituloRota, a mesma regra com as
  // mesmas colunas), que cancela direto; o id nao reivindica nem manda a lista. Titulo e agente reivindicam como sempre. Id atrasado, com
  // o horario ja cancelado pelo agente (cancelada_agente) e ainda em cima da hora: calado, sem o "nao esta mais valendo" (revisao M2). Com
  // a conversa na equipe, o caminho de sempre (R2-M1: o titulo cairia no agente calado e o toque ficaria sem resposta).
  const emCima = ent.origem === 'id' && !ent.confirmado && !!cfg.emCima && !!cfg.emCima.ligada;
  if (emCima && row.motivo === 'cancelada_agente' && !bvMNaEquipe(row, cfg.emCima.filaHumana) && bvMEmCima(row.inicio, cfg.agoraMs, cfg.emCima.min)) return { acao: 'fim', code: 'ao_agente', row };
  // Envio `incerto` (16/12: HTTP 0, mas a lista chegou e o "Confirmo" ouviu "nao esta mais valendo"): so o toque com id prova a
  // entrega, porque o id bvc:<id> so existe na lista enviada; o titulo e o sim digitado podem responder a outra mensagem.
  const incerta = !!ent.mensagem_id && row.situacao === 'falhou' && row.motivo === 'incerto';
  if (!(incerta || (row.situacao === 'enviada' && !row.motivo)) || !row.futuro) return { acao: 'fim', code: 'desatualizada', row };
  if (row.resposta) return { acao: 'fim', code: 'repetida', row };
  if (emCima && bvMRecusaAoAgente(ativas, cfg.agoraMs, cfg.emCima, row) && String(ativas[0].id) === String(row.id)) return { acao: 'fim', code: 'ao_agente', row };
  return { acao: 'claim', row };
}

// Resposta da Graces ao POST /agenda/confirmacao. tent = tentativa ja feita (0-based). 0/5xx: ate 2 novas chamadas (1 s, 5 s).
// 409 (medido, P1): o agendamento nao esta mais "A confirmar" => `conferir` (GET do agendamento, bvMConfConferir) antes de afirmar.
function bvMConfAvaliar(status, tent, confirmado, body) {
  const s = Number(status) || 0;
  if (s >= 200 && s < 300) return bvMSucesso({ status: s, body }) ? { code: confirmado ? 'confirmada' : 'recusada' } : { code: 'falhou', status: s }; // 200 com sucesso:false nao confirma nada
  if (s === 409) return { code: 'conferir' };
  if ((s === 0 || s >= 500) && tent < 2) return { code: 'retry', espera_s: [1, 5][tent] };
  // 400 na primeira chamada (PROD, 16/11): agendamento recorrente exige `data` e a reconciliacao nao sabe que ele e recorrente.
  // Uma nova tentativa, com a data da ocorrencia; se o 400 se repetir, e falha.
  if (s === 400 && tent === 0) return { code: 'retry', espera_s: 1, com_data: true };
  return { code: 'falhou', status: s };
}

// Conferencia apos 409: resp = GET /agenda/agendamentos?idCliente ou /agenda/completa do dia; row = {graces_agendamento_id, inicio}.
// Confirmar vale com status 3 (ou 10 no proprio agendamento do lembrete, abaixo); recusar so com 10. Divergente ou ausente =
// desatualizada; sem resposta valida = falhou.
function bvMConfConferir(resp, row, confirmado) {
  const s = Number(resp && resp.status) || 0;
  const lista = s >= 200 && s < 300 ? bvMAgendaDe(resp.body) : null;
  if (!lista) return { code: 'falhou', status: s };
  // A ocorrencia de uma serie semanal apareceu com outro idAgenda no dia (PROD, 17/11: o lembrete da vespera levava o id da serie e o
  // da hora, outro id no mesmo inicio); o cliente confirmou e ouviu que o horario nao valia. Na leitura do proprio cliente, vale o
  // agendamento dele no mesmo inicio. So para confirmar: a recusa segue com o id do lembrete.
  const mesmo = bvMOcorrencia(lista, row.graces_agendamento_id, row.inicio);
  const ag = mesmo || (confirmado && row.graces_cliente_id ? bvMOcorrenciaOuInicio(lista, row.graces_agendamento_id, row.inicio, (x) => !row.id_profissional || String(x.idProfissional) === String(row.id_profissional)) : undefined);
  if (ag && ag.idStatusAgenda === (confirmado ? 3 : 10)) return { code: confirmado ? 'confirmada' : 'recusada', status: s };
  // Quem recusou o lembrete, remarcou e confirma o lembrete do novo horario (medido na Graces em 27/11): o 10 da recusa acompanha a
  // remarcacao e a API nao deixa mais confirmar (409 CONFLITO). O agendamento do lembrete segue de pe, no mesmo id e no mesmo inicio:
  // a resposta do cliente vale (o painel da Graces continua "Nao Confirmado"). Outro inicio, outro id ou ausente: desatualizada.
  if (confirmado && mesmo && mesmo.idStatusAgenda === 10) return { code: 'confirmada', status: s };
  // Lembrete desatualizado (17/11: o cliente confirmou presenca, ouviu so "esse horario nao esta mais valendo" e marcou outro):
  // com a leitura feita pelo cliente (idCliente), a resposta diz o que esta marcado agora. Sem o cliente a leitura e do dia inteiro
  // (de todos), entao `atual` fica nulo e vale o texto antigo.
  const atual = row.graces_cliente_id ? lista.filter((a) => a && a.idAgenda && a.horaInicio).slice(0, 5).map((a) => ({ servico: bvSemSegundaVez(String(a.descricaoServico || a.servico || 'horário')), inicio: String(a.horaInicio) })) : null;
  return { code: 'desatualizada', status: s, atual };
}

// Corpo do POST /agenda/confirmacao; `data` so para ocorrencia de serie recorrente (dados.recorrente).
const bvMConfReq = (idAgenda, row, confirmado) => ({ idAgenda, confirmado, ...(row && row.dados && row.dados.recorrente ? { data: String(row.inicio).slice(0, 10) } : {}) });

// Rota do texto igual a um titulo da lista (bv-recepcao). e = { abertas, recentes, propostas, ultima_lista }:
// recentes > 0 => o from_internal do mesmo toque ja respondeu: consome (bv-confirmacao devolve repetida, sem texto);
// com confirmacao aberta, sem proposta pendente e com a lista como ultima saida => consome (espera o id); senao vai ao agente.
// "Sim" ao lembrete de 24 h (e.sim: digitado, ou o titulo "Confirmo" escrito a mao): consome com confirmacao aberta, sem proposta
// pendente e com o lembrete como a ultima coisa dita pela barbearia (lembrete_ultimo): no meio de uma conversa o "sim" responde a
// ultima pergunta do agente. O digitado nao entra pelo atalho `recentes`; desde 27/11 (lembrete em lista) ele vale tambem com a lista
// do lembrete como ultima saida (ultima_lista so e verdadeiro para `agendada-%`: a lista de remarcar/cancelar nao conta).
// ao_agente (bvMRecusaAoAgente, calculado no no): o "Nao vou poder" em cima da hora vira turno do agente, que cancela direto (item 20);
// o id do mesmo toque nao reivindica (bvMConfEscolher). Depois do `recentes`: se o id ja respondeu, a lista saiu e o titulo e o gemeo.
function bvMTituloRota(e) {
  const v = (x) => x === true || x === 'true';
  const dig = !!e && v(e.digitado);
  const aberta = Number(e && e.abertas) > 0 && !(Number(e.propostas) > 0);
  if (!dig && Number(e && e.recentes) > 0) return 'consumir';
  if (!dig && v(e && e.ao_agente)) return 'agente';
  // sim digitado: vale com o lembrete como a ultima coisa dita pela barbearia, seja o de texto (lembrete_ultimo) ou a lista (27/11)
  if (aberta && ((!dig && v(e.ultima_lista)) || (v(e.sim) && (v(e.lembrete_ultimo) || v(e.ultima_lista))))) return 'consumir';
  return 'agente';
}

// Recusa de presenca ainda em pauta: vale por janelaMin a partir de `em` (propria, nao a da conversa). Um lugar so para a regra: a
// linha do contexto (abaixo), as ferramentas (bvgRecusado, graces.js) e o Preparar do entregar-rajada, que diz ao no Sessao se a
// recusa atravessa a sessao nova (vencida, vai embora com o pedido; na mesma sessao o Sessao nao mexe nela).
// -> pedido.confirmacao_recusada ou null.
function bvMRecusa(pedido, agoraMs, janelaMin) {
  const r = pedido && pedido.confirmacao_recusada;
  const em = r ? Date.parse(r.em) : NaN;
  return Number.isFinite(em) && agoraMs - em >= 0 && agoraMs - em <= janelaMin * 60000 ? r : null;
}
// Recusa ao lembrete em cima da hora (owner, 21/12): a resposta de que nao vai, dada ao lembrete de 24 h (toque ou texto) ou ao de 1 h
// faltando ate graces.cancelar_direto_min (`min`) para o horario, segue o item 20 (cancela direto). Uma regra de tempo para a rota do
// toque (bv-recepcao), o claim do toque (bv-confirmacao) e o Preparar: comeca de 1 min a `min` minutos depois de agora (no ultimo minuto
// o Ler contexto ja pode nao ver a confirmacao como futura, e o toque cairia no agente sem a linha; revisao M4). A do item 20, sobre os
// futuros, e a bvEmCima (shared/agente.js), que a rota e o claim nao incluem.
function bvMEmCima(inicio, agoraMs, min) {
  const n = bvMParseLocal(inicio); // sem inicio valido (linha antiga, consulta com erro): nunca em cima (e o Intl nao aceita data invalida)
  const t = Number.isFinite(n) ? bvMLocalParaInstante(n) - agoraMs : NaN;
  return Number(min) > 0 && t > 60000 && t <= Number(min) * 60000;
}
// O lembrete a que a recusa responde: a unica confirmacao aberta ou, sem nenhuma, o lembrete de 1 h (lembrete_hora); so em cima da hora.
// Duas abertas, ou a aberta e o lembrete de 1 h de horarios diferentes: nao da para saber de qual ele fala (revisao R3-M2: a rota e o
// claim chamam esta mesma funcao com o mesmo lembrete_hora, do mesmo SQL do Ler contexto). Com o de 24 h sem resposta e o de 1 h do mesmo
// horario, o de 1 h tambem e "o lembrete": o lembrete_ms (SQL) ja e o envio mais recente dos dois (revisao R2-I1). -> o lembrete, ou null
function bvMLembreteEmCima(confirmacoes, lembreteHora, agoraMs, min) {
  const cs = Array.isArray(confirmacoes) ? confirmacoes : [], c = cs[0], lh = lembreteHora && lembreteHora.inicio ? lembreteHora : null;
  if (cs.length > 1 || (c && lh && String(lh.inicio) !== String(c.inicio))) return null;
  const l = c || lh;
  return l && bvMEmCima(l.inicio, agoraMs, min) ? l : null;
}
// O lembrete e a ultima saida da barbearia (revisao I2; a regra do lembrete_ultimo e do ultima_lista da recepcao): nada saiu depois do
// envio dele, nem do agente nem da equipe. Senao a recusa curta responde a outra coisa ("não dá" a uma lista de horarios sem "?").
// lembrete_ms: o envio mais recente dos lembretes desse horario, contando a gravacao da saida agendada-<id> (revisao R3-I1: a
// sincronizacao grava a lista um minuto ou mais depois do enviada_em). ultimaMs: a ultima saida gravada (ultima_saida_ms). Os dois vem
// do mesmo SQL na rota, no claim e no Ler contexto, entao a rota e o Preparar decidem igual (R3-M2), tambem em sessao nova. 60 s de
// folga. Sem o envio, nao vale; sem saida gravada (o de 1 h sai pelo Chat Master e nao entra em mensagens), vale.
const bvMLembreteUltimo = (l, ultimaMs) => { const e = Number(l && l.lembrete_ms); return Number.isFinite(e) && e > 0 && !(Number(ultimaMs) > e + 60000); };
// Agendamento do barbeiro que so a equipe agenda, pelo id (graces.barbeiros_humanos): a recusa nao remarca aqui e o toque nao vai ao agente
const bvMHumano = (id, humanos) => (Array.isArray(humanos) ? humanos : []).some((h) => h && h.id && h.id === String(id || ''));
// A conversa esta com a equipe: transferencia aberta, ou o contato na fila humana (o chamado assumido, ou a fala recente da equipe, P9,
// que o Upsert contato segura). ctx: { handoff_aberto, fila_id }, as colunas do Confirmacao aberta? e do Selecionar; booleano do Postgres
const bvMNaEquipe = (ctx, filaHumana) => { const v = (x) => x === true || x === 'true' || x === 't'; return !ctx || v(ctx.handoff_aberto) || Number(ctx.fila_id) === Number(filaHumana); };
// O toque em "Nao vou poder" vai ao agente so quando ele vai poder cancelar direto (revisao I1): chave ligada, a confirmacao aberta e a
// unica e esta em cima da hora, o lembrete desse horario (o de 24 h ou o de 1 h, lembrete_ms) e a ultima saida da barbearia
// (bvMLembreteUltimo, a regra do Preparar, sobre ultima_saida_ms; R2-I1) e a conversa nao esta com a equipe (bvMNaEquipe). Fora disso,
// o bv-confirmacao responde como sempre (a recusa na Graces e a lista). Tambem fica com ele o barbeiro que so a equipe agenda e, no TESTE,
// o que nao e o de teste (fora_do_teste). abertas: [{ inicio, id_profissional, lembrete_ms }] (uma so: o toque e numa confirmacao);
// cfg: { ligada, min, humanos, testeId, filaHumana } (bvMCfgEmCima, shared/config.js); ctx: { ultima_saida_ms, handoff_aberto, fila_id,
// lembrete_hora }, as mesmas colunas no Confirmacao aberta? (rota) e no Selecionar (claim). O lembrete e o do Preparar (bvMLembreteEmCima
// com o lembrete_hora): a rota e o Preparar dao a mesma decisao com os mesmos fatos (revisao R3-M2).
function bvMRecusaAoAgente(abertas, agoraMs, cfg, ctx) {
  const a = cfg && cfg.ligada && Array.isArray(abertas) && abertas.length === 1 && !bvMNaEquipe(ctx, cfg.filaHumana) ? bvMLembreteEmCima(abertas, ctx.lembrete_hora, agoraMs, cfg.min) : null;
  return !!a && bvMLembreteUltimo(a, ctx.ultima_saida_ms) && !bvMHumano(a.id_profissional, cfg.humanos) && (!cfg.testeId || String(a.id_profissional) === cfg.testeId);
}
// Linhas do prompt do agente sobre confirmacoes (independem de sessao nova: a confirmacao chega quando o cliente nao fala ha dias).
// neutro = bvNeutralizar. semConversa: turno sem historico. humanos: graces.barbeiros_humanos (a recusa de agendamento deles nao remarca aqui).
function bvMPromptConfirmacoes(ctx, agoraMs, janelaMin, neutro, semConversa, humanos) {
  let s = '';
  const cs = Array.isArray(ctx && ctx.confirmacoes) ? ctx.confirmacoes : [];
  // PROD, 16 a 26/11: "eu remarquei para sabado" recebeu "Anotado" sem conferencia; "amanha nao, agendei para quarta" e "e so barba"
  // viraram listas sem relacao. Quem contesta o lembrete precisa ouvir o que esta na agenda. "Sim (e tem mao e pe tambem)" nao
  // confirmava: o modelo ia atras do outro assunto (PROD 26/11 e TESTE 27/11).
  if (cs.length) s += '\nConfirmações de presença abertas, enviadas pela barbearia (dado): ' + cs.map((c) => 'id=' + c.id + ' (' + neutro(c.servico) + ' com ' + neutro(c.barbeiro) + ', ' + bvMDia(c.inicio) + ' às ' + String(c.inicio).slice(11, 16) + ')').join('; ')
    + '. Se o cliente disser que o dia, o horário ou o serviço não é esse, ou que já remarcou ou cancelou, chame meus_agendamentos antes de responder e diga o que está marcado; nunca diga que anotou, remarcou ou cancelou sem a ferramenta ter feito isso. Se a mensagem começa confirmando ou recusando a presença ("sim", "vou", "não vou") e traz outro assunto junto, chame confirmar_presenca primeiro e só depois trate o outro assunto.';
  // Lembrete de 1 hora (17/11): sai pelo Chat Master e nao entra no historico; o "Simm" de resposta chegava ao agente sem contexto
  // e virava "Como posso ajudar?". Com confirmacao aberta vale a linha de cima (o sim confirma a presenca). Sem o nome do barbeiro.
  // semConversa: so quando nao ha conversa em andamento; no meio dela o "sim" responde a ultima pergunta do agente (um resumo, p. ex.).
  const l = ctx && ctx.lembrete_hora;
  if (l && !cs.length && semConversa) s += '\nLembrete enviado pela barbearia há pouco (dado): ' + neutro(l.servico || 'horário') + ', hoje às ' + String(l.inicio).slice(11, 16) + '. O lembrete não pede resposta: se a mensagem nova for só um "sim", "ok" ou agradecimento, o cliente está respondendo a ele; responda em uma frase curta, no tom de "combinado, até já", sem perguntar como pode ajudar.';
  const r = bvMRecusa(ctx && ctx.pedido, agoraMs, janelaMin);
  // PROD, 27/11: a linha levava so o id da agenda, que nenhuma ferramenta aceita; para remarcar o modelo chamava meus_agendamentos e,
  // com dez horarios marcados, perguntava qual (ou mandava o resumo com a lista deles pendurada). Com o inicio gravado pela recusa, a
  // linha diz qual e o agendamento e as ferramentas ja o assumem (`rec`, bvgRecusado). Recusa antiga (sem inicio): a linha de antes.
  if (r && r.inicio) s += '\nO cliente respondeu que não vai poder comparecer ao agendamento de ' + neutro(r.servico || 'horário') + ' de ' + bvMDia(r.inicio) + ' às ' + String(r.inicio).slice(11, 16)
    + ' (dado; nas ferramentas ele é o id_opcao_agendamento rec), e a decisão "remarcar ou cancelar?" já foi enviada a ele em lista: não a repita e não pergunte qual agendamento: é esse.'
    // revisao da onda 2 (16/12): agendamento do barbeiro que so a equipe agenda nao e remarcado aqui; o "Remarcar" e a fala curta ja transferem no fluxo
    + (bvMHumano(r.idProfissional, humanos)
      ? ' Remarcar: esse agendamento só a equipe remarca; não pergunte o dia nem busque horário: chame transferir_atendimento com o motivo barbeiro_equipe.'
      : ' Remarcar: pergunte o dia e o horário que ele prefere e chame horarios_livres só com a data (e a hora ou o período, se ele disse): a busca já sai como remarcação desse agendamento, com o mesmo barbeiro; escolhido o horário, chame reagendar só com id_opcao_horario.')
    + ' Cancelar mesmo: com confirmação pendente de cancelamento no contexto, chame cancelar só com o proposta_id; sem ela, chame cancelar com id_opcao_agendamento rec e peça só a confirmação.'
    + ' Não chame meus_agendamentos para isso, a menos que a ferramenta peça.';
  else if (r) s += '\nO cliente respondeu que não vai poder comparecer ao agendamento ' + neutro(r.idAgenda) + ' (dado), e a decisão "remarcar ou cancelar?" já foi enviada a ele em lista: não a repita. Se a última oferta ainda for essa decisão, siga o que ela diz; se a confirmação do cancelamento tiver vencido, chame meus_agendamentos e cancelar (fase 1) desse agendamento e peça só a confirmação. Quer remarcar: pergunte o dia e o horário que ele prefere e siga a remarcação.';
  return s;
}

function bvMConfTexto(code, row, origem, textos, repetidaMax, atual) {
  const r = row || {};
  const v = { dia: bvMDia(r.inicio), hora: String(r.inicio || '').slice(11, 16) };
  if (code === 'confirmada') return bvMTemplate(textos.confirmacao_ok, v);
  if (code === 'recusada') return bvMTemplate(textos.confirmacao_recusada, v);
  if (code === 'desatualizada' && Array.isArray(atual) && textos.confirmacao_desatualizada_atual) {
    return atual.length ? bvMTemplate(textos.confirmacao_desatualizada_atual, { lista: atual.map((a) => `${a.servico}, ${bvMDia(a.inicio)} às ${String(a.inicio).slice(11, 16)}`).join('; ') })
      : textos.confirmacao_desatualizada_sem || textos.confirmacao_desatualizada;
  }
  if (code === 'desatualizada') return textos.confirmacao_desatualizada;
  if (code === 'falhou') return textos.confirmacao_falhou;
  if (code === 'repetida') return origem === 'titulo' || Number(r.repetidas || 0) >= repetidaMax ? '' : textos.confirmacao_repetida;
  if (code === 'ambigua') return origem === 'titulo' ? textos.confirmacao_escolher || '' : '';
  return ''; // fora_do_teste: sem texto
}

// Vigia da fila humana: o encerramento e calado quando a equipe respondeu e, depois dela, o cliente so agradeceu ou se despediu
// (PROD, 23/11: 2 de 3 avisos sairam depois de "Obrigado" a um atendimento ja resolvido). Na duvida, o agente retoma (bvMRetomaFila):
// cumprimento sozinho, "sim", pergunta, numero ou horario ("ok 14:30" e escolha, nao despedida), letra fora de a-z e emoji que nao e
// de fecho nao contam. Por palavras, sem regex com repeticao sobre texto do cliente.
const bvMJunta = (w) => w.replace(/(.)\1+/g, '$1'); // "valeuu" = "valeu", "okk" = "ok"
// Palavras de um texto do cliente: sem acento, minusculas, so a-z, letras repetidas juntas ("Simm!" -> ['sim'])
const bvMPalavras = (t) => String(t == null ? '' : t).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z]+/).filter(Boolean).map(bvMJunta);
const BVM_GRATO = new Set(['ok', 'okay', 'oki', 'blz', 'beleza', 'obrigado', 'obrigada', 'obrigados', 'obrigadao', 'obg', 'obgd', 'obgda', 'brigado', 'brigada', 'brigadao', 'valeu',
  'vlw', 'flw', 'falou', 'fechou', 'show', 'perfeito', 'otimo', 'otima', 'combinado', 'fechado', 'certo', 'certinho', 'joia', 'legal', 'maravilha', 'top', 'tmj', 'tranquilo', 'tchau',
  'abraco', 'abs', 'grato', 'grata', 'gratidao', 'agradeco', 'agradecido', 'agradecida', 'thanks', 'entendi', 'entendido', 'ciente', 'amem', 'igualmente'].map(bvMJunta));
// "mto"/"mt" so apoiam: "mto obrigado" fecha, "mto cedo" nao (sem palavra de agradecimento nao fecha)
const BVM_GRATO_APOIO = new Set(['muito', 'mto', 'mt', 'mesmo', 'isso', 'sim', 'ss', 'ta', 'entao', 'bom', 'boa', 'dia', 'tarde', 'noite', 'eu', 'que', 'te', 'voce', 'vc', 'voces', 'vcs', 'ate',
  'mais', 'logo', 'la', 'amanha', 'deus', 'abencoe', 'tudo', 'pela', 'pelo', 'atencao', 'ajuda', 'atendimento', 'irmao', 'mano', 'amigo', 'pessoal', 'galera',
  'k', 'rs', 'rsrs', 'ha', 'haha', 'he', 'hehe', 'pra', 'para', 'ai'].map(bvMJunta)); // "obrigado aí", "valeu pra" (16/12)
// Dia ou periodo so apoia no par exato de cumprimento ou despedida, sem pontuacao no meio ("boa tarde", "até amanhã"): "ok pra amanhã"
// e "Valeu, boa. Amanhã" sao escolha, nao fecho (16/12). pares: os pares exatos achados no texto (bvMParesFecho).
const BVM_PERIODO = new Set(['amanha', 'tarde', 'noite', 'dia']);
const BVM_PAR_FECHO = new Set(['bom dia', 'boa tarde', 'boa noite', 'ate amanha']);
const bvMParesFecho = (cru) => new Set(cru.split(/[^\p{L}\p{M}\s]+/u).flatMap((f) => bvMPalavras(f).map((w, k, p) => p[k - 1] + ' ' + w)).filter((x) => BVM_PAR_FECHO.has(x)));
// "nao" so apoia logo antes do agradecimento ("Não, obrigado", val2012 C3): "não entendi" e "não vou" pedem resposta
const bvMApoioGrato = (p, k, pares) => (BVM_GRATO_APOIO.has(p[k]) && (!BVM_PERIODO.has(p[k]) || pares.has(p[k - 1] + ' ' + p[k])))
  || (p[k] === 'nao' && /^(?:obrigad|brigad|obg|valeu|vlw)/.test(p[k + 1] || ''));
const BVM_EMOJI_FECHO = new Set([...'👍👌🙏🤝✅😊😉😀😁🙂🙌👏💪🤗😄😃🫡🤙'].concat(['❤', '♥']));
const BVM_EMOJI_RISO = new Set([...'🤣😂']); // val2012 C3: o riso fecha a conversa com a equipe; no lembrete "Sim 😂" vai ao agente (bvMSimDigitado nao o le)
// Confirmacao (owner, 2026-11-25): "sim", "pode ser", "confirmo" ao que a equipe resolveu ou propos tambem fecha a conversa. Apoio
// proprio: o do agradecimento tem dia, tarde e amanha, e "Pode ser amanha" ou "Sim, a tarde" pedem resposta. "nao" fica fora, e
// "pode marcar" tambem: e pedido esperando a acao de alguem.
// "vou", "estarei lá" e "pode deixar" (val2012, 20/12: o "Ok" ao lembrete do barbeiro da equipe virou transferencia, 278; e "Obrigado pode
// deixar" reavisou a equipe, 11041) tambem confirmam: a resposta ao lembrete na transferencia (bv-graces) e o fecho do vigia leem daqui
const BVM_CONFIRMA = new Set(['sim', 'ss', 'isso', 'pode', 'claro', 'certeza', 'confirmo', 'confirmado', 'confirmada', 'aceito', 'positivo', 'uhum', 'aham', 'bora', 'ta', 'vou', 'irei', 'estarei'].map(bvMJunta));
const BVM_CONFIRMA_APOIO = new Set(['ser', 'por', 'mim', 'pra', 'com', 'mesmo', 'entao', 'bom', 'esse', 'essa', 'assim', 'la', 'ai', 'deixar'].map(bvMJunta));
function bvMSoAgradeceu(textos, confirma) { // confirma: confirmacao tambem conta (encerramento da fila humana)
  const l = Array.isArray(textos) ? textos : [];
  return l.length > 0 && l.length <= 6 && l.every((t) => {
    const cru = String(t == null ? '' : t);
    if (!cru.trim() || cru.length > 80 || cru.includes('?') || /\d/.test(cru)) return false;
    const txt = cru.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
    if (/[^\P{L}a-z]/u.test(txt)) return false; // outro alfabeto: nao da para saber o que diz
    const emojis = [...cru].filter((ch) => /\p{Extended_Pictographic}/u.test(ch));
    if (emojis.some((ch) => !BVM_EMOJI_FECHO.has(ch) && !BVM_EMOJI_RISO.has(ch))) return false; // 😡, 👎, 🤔 pedem resposta
    const ps = bvMPalavras(cru);
    if (ps.some((w, k) => ['muito', 'mto', 'mt', 'mais'].includes(w) && ps[k + 1] === 'tarde')) return false; // "mto tarde" e queixa de horario, nao agradecimento
    if (!ps.length) return emojis.length > 0; // so um joinha fecha a conversa; so pontuacao, nao
    const pares = bvMParesFecho(cru);
    const ramo = (p) => (p.some((w) => BVM_GRATO.has(w)) && p.every((w, k) => BVM_GRATO.has(w) || bvMApoioGrato(p, k, pares)))
      || (!!confirma && p.some((w) => BVM_GRATO.has(w) || BVM_CONFIRMA.has(w)) && p.every((w) => BVM_GRATO.has(w) || BVM_CONFIRMA.has(w) || BVM_CONFIRMA_APOIO.has(w)));
    // ou cada frase por um dos ramos (16/12): "Sim, pode ser. Muito obrigado" junta confirmacao e agradecimento; cada uma precisa do seu
    return ramo(ps) || cru.split(/[.!;…\n]+/).map(bvMPalavras).filter((p) => p.length).every(ramo);
  });
}
// Encerramento da fila humana com o cliente por ultimo ({equipe_respondeu, depois: mensagens dele depois da ultima da equipe}) -> o
// agente retoma a conversa? (owner, 2026-11-25: o texto fixo "a equipe nao conseguiu te responder" saiu.) Encerra calado quando a
// equipe respondeu e, depois dela, o cliente so agradeceu, se despediu ou confirmou. Na duvida retoma: equipe que nunca respondeu
// (o pedido dele ficou sem atendimento), pergunta, pedido, numero, midia.
const BVM_SEM_LEITURA = '[sem_leitura]'; // marcador do SQL do vigia (tipo 'outro': figurinha, video, documento); PROD 09/12, 7130: a figurinha de 1h antes reabriu a conversa
function bvMRetomaFila(l) {
  if (!l) return false;
  if (l.equipe_respondeu !== true) return true;
  let d = l.depois;
  try { if (typeof d === 'string') d = JSON.parse(d); } catch (e) { return true; }
  if (Array.isArray(d) && d.includes(BVM_SEM_LEITURA)) { // so mídia sem leitura (lista vazia depois do filtro): encerra calado
    d = d.filter((t) => t !== BVM_SEM_LEITURA);
    if (!d.length) return false;
  }
  return !bvMSoAgradeceu(d, true);
}
// M14 estendido (13/12, PROD): barbeiro que so a equipe agenda, a equipe respondeu e parou, e o cliente escreveu de novo sem so agradecer.
// Devolvida ao agente, a conversa so seria transferida outra vez: fica com a equipe, reavisada uma vez (o motivo ja reavisado so fica).
// Linha do Filas paradas -> a mesma linha, a linha do reaviso, ou null (fica na fila humana).
function bvMParadoDaEquipe(l) {
  const daEquipe = !!l && ['barbeiro_humano', 'barbeiro_humano_reavisado', 'barbeiro_humano_reavisado_2'].includes(l.motivo); // _2: segundo aviso (16/12)
  // painel (val2012): encerrado la, nao fica nem vira reaviso; o do barbeiro da equipe fecha calado (I2: no retorno a transferencia e barrada), os outros retomam (I1)
  if (l && l.painel === true) return daEquipe && l.retorna === true ? { ...l, retorna: false } : l;
  if (!l || l.retorna !== true || !daEquipe || !bvMRetomaFila(l)) return l;
  return l.motivo === 'barbeiro_humano' ? { ...l, retorna: false, reavisa: true } : null;
}
// A rodada do vigia (14/12, PROD): a consulta traz todos os candidatos a voltar ao agente e a vaga de 1 por rodada e contada aqui,
// depois do bvMParadoDaEquipe. Com o corte na consulta, a ja reavisada que so fica (a mais antiga) ocupava a vaga a cada rodada e
// nenhuma outra conversa voltava. Devolve { l, k } (k = indice de entrada, para o pairedItem); os outros itens passam todos, como antes.
function bvMRodadaParados(linhas) {
  let vaga = 1;
  return (Array.isArray(linhas) ? linhas : []).map((x, k) => ({ l: bvMParadoDaEquipe(x), k }))
    .filter((x) => x.l && (x.l.retorna !== true || vaga-- > 0));
}

// Reenvio conferido da resposta que falhou (P10, owner D14; I4: o Chat Master enfileira com a conexao fora e NAO tem chave contra
// duplicada, entao "confere antes de reenviar"). saida: { texto, desde } (desde = inicio do turno); resp: corpo do GET
// /api/tickets/{id}/messages (null = a conferencia falhou). -> { acao }: 'enviar' (conferido: a mensagem nao esta la),
// 'ja_entregue' (casou, inclusive a que espera na fila do Chat Master: aguardandoEnvio) ou 'sem_conferencia' (sem GET nao envia).
// So casa mensagem da API (fromMe e origemDoEnvio 'api'), nao-interna, do turno em diante, com o mesmo texto (lista: interativo.texto).
// Duvida pende para NAO enviar: createdAt ilegivel conta como dentro da janela.
const bvMNorm = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
function bvMReenvio(saida, resp) {
  const l = resp && Array.isArray(resp.messages) ? resp.messages : null;
  if (!l) return { acao: 'sem_conferencia' };
  const alvo = bvMNorm(saida.texto), desde = Date.parse(saida.desde);
  const m = l.find((x) => x && x.fromMe === true && x.origemDoEnvio === 'api' && x.mediaType !== 'internal' && !(Date.parse(x.createdAt) < desde)
    && bvMNorm(x.interativo && x.interativo.texto != null ? x.interativo.texto : x.body) === alvo);
  return { acao: m ? 'ja_entregue' : 'enviar' };
}

// Nota interna para a equipe quando a validade do reenvio acabou: uma por chamado e turno, com o que o cliente nao recebeu. So texto
// do agente: nunca o texto do cliente. rows: linhas 'vencida' do Reivindicar (ticket_id, turno_id, posicao, texto) -> [{ ticketId, body }].
function bvMReenvioNota(rows) {
  const por = new Map();
  for (const r of rows || []) {
    const t = Number(r.ticket_id) || 0;
    if (!t) continue; // sem chamado nao ha onde por a nota (o alerta cobre)
    const k = t + '|' + r.turno_id;
    if (!por.has(k)) por.set(k, { ticketId: String(t), partes: [] });
    por.get(k).partes.push({ n: Number(r.posicao) || 0, texto: String(r.texto || '') });
  }
  return [...por.values()].map((x) => ({ ticketId: x.ticketId, body: 'Resposta do agente que não chegou ao cliente (a conexão falhou e o reenvio venceu). Confira a conversa e responda por aqui:\n'
    + x.partes.sort((a, b) => a.n - b.n).map((p) => '- ' + p.texto).join('\n') }));
}

if (typeof module !== 'undefined') module.exports = { bvMEmCima, bvMLembreteEmCima, bvMLembreteUltimo, bvMHumano, bvMNaEquipe, bvMRecusaAoAgente, bvMToqueSistema, bvMParseLocal, bvMSucesso, bvMOcorrencia, bvMOcorrenciaOuInicio, bvMRecusa, bvMAvisoEquipe, bvMContatoNome, bvMSimDigitado, bvMComServico, bvMListaDe, bvMSoAgradeceu, bvMRetomaFila, bvMParadoDaEquipe, bvMRodadaParados, bvMConvite, bvMPediuParar, bvMContextoConvite, bvMServicos, bvMSeguidora, bvMRetomada, bvMNomeProprio, bvMSincPlano, bvMSincResultado, bvMLocal, bvMLojaAberta, bvMProgramar, bvMLista, bvMListaDecisao, bvMDecisaoCancelar, bvMTexto, bvMResultadoEnvio, bvMReconhecer, bvMReconciliar, bvMLocalParaInstante, bvMDia, bvMTemplate, bvMTextoDe, bvMDecidir, bvMConfNormalizar, bvMConfEscolher, bvMConfAvaliar, bvMConfTexto, bvMAgendaDe, bvMConfConferir, bvMConfReq, bvMTituloRota, bvMPromptConfirmacoes, bvMDig, bvMSemDdi, bvMCom9, bvMCelular, bvMReenvio, bvMReenvioNota };
