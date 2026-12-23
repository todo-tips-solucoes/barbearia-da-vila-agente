// Escrita na Graces, validacao de 20/12 (PROD 19/12, contatos 1037, 355, 10759, 774, 10900, 11116, 2481). Falas inventadas, sem dado de cliente.
const assert = require('node:assert/strict');
const a = require('../workflows/shared/agente.js');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
const T1 = '11111111-1111-4111-8111-111111111111', T2 = '22222222-2222-4222-8222-222222222222';
const cfg = { ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, testeId: TESTE, cadastroLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }],
  agendamentosMaxDia: 3, confirmaAteDias: 3, lista: { max_itens: 10, max_titulo: 24 }, textos: { encaminhar_equipe: 'TEXTO EQUIPE' }, remarcarNoAgendar: true };
const desl = { ...cfg, remarcarNoAgendar: false };
const base = { contato_id: '7', telefone: '+5500000000001', turno_id: T2, ambiente: 'producao' };
const ent = (o, c = cfg) => { const n = g.bvGNormalizar({ ...base, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const ok = (b) => ({ status: 200, body: b });
const EM = '2026-12-19T15:00:00.000Z', D = '2026-12-22';
const AG = { opcao_id: '1', idAgenda: 'ag1', horaInicio: '2026-12-21T12:00:00', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', profissional: 'Rodrigo', recorrente: false };
const FUT = { idAgenda: 'ag1', idServico: 'sv-adulto', horaInicio: '2026-12-21T12:00:00', servico: 'corte adulto', idProfissional: 'rod' };
const ped = (extra = {}) => ({ idCliente: 'c1', cliente_nome: 'Cliente', agendamentos: [AG], futuros: [FUT], ...extra });
const item = (id, hora, extra = {}) => ({ id, rotulo: hora, valor: { data: D, hora, idProfissional: 'rod', apelido: 'Rodrigo', idServico: 'sv-adulto', servico: 'corte adulto', preco: 90, minutos: 40, ...extra } });
const oferta = (itens) => ({ tipo: 'horario', em: EM, completa: true, itens });
// a lista "Remarcar / Cancelar mesmo" deixa o cancelar aguardando o sim (bvgDecisaoCanc)
const CANC = { acao: 'cancelar', mesmo_turno: false, dados: { idAgenda: 'ag1', horaInicio: '2026-12-21T12:00:00', recorrente: false, servico: 'corte adulto', barbeiro: 'Rodrigo', resumo: 'Cancelar corte adulto de 21/12 12:00 com Rodrigo' } };
const plano = (o, ctx, c = cfg) => g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '7', ...o }, c), { dia: { agendados: 0 }, ...ctx }, c);
const nova = (r) => r.final && r.final.efeitos.proposta_nova;
// o agendar e a troca leem o pacote antes do resumo; aqui a agenda responde "nenhum pacote"
const pac = (p, c = cfg) => (p.reqs && p.reqs.every((q) => q.path === '/agenda/pacotes') ? g.bvGPasso(p.st, p.reqs.map(() => ok([])), c) : p);

// ---- Item 2 (1037, 355): remarcacao que saia como agendamento novo; o antigo ficava e o cliente tinha dois horarios ----
{
  // 2a. cancelar aguardando o sim (escolheu "Remarcar"), a busca foi pelo servico (sem a marca `rec`) e o toque gravaria direto
  const of = oferta([item('7', '15:00')]);
  const r = plano({ toque: `7@${EM}`, texto_cliente: '15:00' }, { opcoes: of, pedido: ped(), pendente: CANC });
  assert.ok(!r.reqs, 'nada lido nem gravado: sai o resumo');
  assert.deepEqual([nova(r).acao, nova(r).dados.idAgenda, nova(r).dados.horaInicio, nova(r).dados.hora], ['reagendar', 'ag1', '2026-12-21T12:00:00', '15:00']);
  assert.equal(r.final.resultado.resumo, 'Remarcar corte adulto de 21/12 12:00 para terça-feira, 22/12 às 15:00 com Rodrigo');
  assert.match(r.final.resultado.orientacao, /^saiu como remarcação do agendamento que o cliente tinha pedido para cancelar \(nada foi cancelado nem marcado ainda; não fale em cancelamento pendente nem descartado\), não como agendamento novo: mande o resumo e peça a confirmação; com o sim, chame reagendar \(ou agendar\) só com o proposta_id\. Se ele quer um agendamento a mais/);
  assert.equal(r.final.resultado.pendente_descartada, undefined); // a mesma ocorrencia: nada de "descartada"
  assert.equal(r.final.efeitos.falha, undefined);
  // sem a correcao (chave desligada): o toque grava um agendamento novo e o antigo fica (o caso de PROD)
  const antes = pac(plano({ toque: `7@${EM}`, texto_cliente: '15:00' }, { opcoes: of, pedido: ped(), pendente: CANC }, desl));
  assert.deepEqual(antes.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios']); // gravacao direta pelo toque
  // 2b. outro servico da mesma faixa: troca (o resumo diz o que sai e o que entra), nunca agendamento a mais
  const maq = oferta([item('7', '15:00', { idServico: 'sv-maq', servico: 'corte com maquina', preco: 60 })]);
  const t = pac(plano({ toque: `7@${EM}` }, { opcoes: maq, pedido: ped(), pendente: CANC }));
  assert.deepEqual([nova(t).acao, nova(t).dados.antigo.idAgenda, nova(t).dados.idServico], ['trocar_servico', 'ag1', 'sv-maq']);
  assert.match(t.final.resultado.orientacao, /^saiu como troca de serviço do agendamento que o cliente tinha pedido para cancelar .*mande o resumo, que diz o que sai e o que entra, e peça a confirmação; com o sim, chame agendar só com o proposta_id/);
  // 2c. na duvida, segue agendamento novo: outra faixa, outra pessoa, gente por marcar, o mesmo inicio, cancelar_conjunto, chave desligada
  const inf = oferta([item('7', '15:00', { idServico: 'sv-inf', servico: 'Corte Infantil ate 11 anos' })]);
  const segue = (o, ctx, c = cfg) => { const x = pac(plano(o, ctx, c), c); assert.ok(!nova(x) || nova(x).acao === 'agendar', JSON.stringify(nova(x))); };
  segue({}, { opcoes: inf, pedido: ped(), pendente: CANC });
  segue({ texto_cliente: 'e pro meu filho às 15:00' }, { opcoes: of, pedido: ped(), pendente: CANC });
  segue({}, { opcoes: of, pedido: ped({ busca: { outra_pessoa: true } }), pendente: CANC });
  segue({}, { opcoes: of, pedido: ped({ pessoas: { pedidas: 2, marcadas: 1 } }), pendente: CANC });
  segue({}, { opcoes: oferta([item('7', '12:00', { data: '2026-12-21' })]), pedido: ped(), pendente: CANC });
  segue({}, { opcoes: of, pedido: ped(), pendente: { ...CANC, acao: 'cancelar_conjunto', dados: { itens: [CANC.dados] } } });
  segue({}, { opcoes: of, pedido: ped(), pendente: CANC }, desl);
  segue({}, { opcoes: of, pedido: ped(), pendente: { ...CANC, dados: { ...CANC.dados, idAgenda: 'outro' } } }); // agendamento que a conversa nao listou
  // 2d. a busca de remarcacao (marca `rec`) sem recusa de presenca em pauta e sem nada pendente: tambem remarca
  const rec = oferta([item('7', '15:00', { rec: { idAgenda: 'ag1', inicio: '2026-12-21T12:00' } })]);
  const b = plano({}, { opcoes: rec, pedido: ped() });
  assert.deepEqual([nova(b).acao, nova(b).dados.idAgenda], ['reagendar', 'ag1']);
  assert.match(b.final.resultado.orientacao, /^saiu como remarcação do agendamento para o qual estes horários foram buscados/);
  assert.equal(nova(pac(plano({}, { opcoes: rec, pedido: ped() }, desl), desl)).acao, 'agendar'); // chave desligada: como era
  // 2e. barreiras seguem: agendamento com o Jayme encaminha (nada remarcado com outro barbeiro)
  const comJay = ped({ agendamentos: [{ ...AG, idProfissional: JAY, profissional: 'Jayme' }], futuros: [{ ...FUT, idProfissional: JAY }] });
  assert.equal(plano({}, { opcoes: of, pedido: comJay, pendente: CANC }).final.resultado.code, 'encaminhar_equipe');
  // 2f. o aviso de pendente descartada nao leva palavra tecnica ao cliente (o modelo a copiava)
  const ag2 = { ...AG, opcao_id: '2', idAgenda: 'ag2', horaInicio: '2026-12-28T12:00:00' };
  const desc = pac(plano({}, { opcoes: of, pedido: ped({ agendamentos: [AG, ag2] }), pendente: { ...CANC, dados: { ...CANC.dados, idAgenda: 'ag2', horaInicio: '2026-12-28T12:00:00' } } }, desl), desl);
  assert.match(desc.final.resultado.pendente_descartada, /com palavras simples \(por exemplo: "corte adulto em segunda-feira, 28\/12 às 12:00 continua marcado"\), sem falar em confirmação, pendência ou descarte/);
  console.log('escrita-val2012 item 2 ok');
}

// ---- Item 3 (10759): trocar o corte por outro da mesma faixa virava remarcacao do corte antigo ----
{
  const maq = oferta([item('1', '15:00', { idServico: 'sv-maq', servico: 'corte com maquina' }), item('2', '15:40', { idServico: 'sv-maq', servico: 'corte com maquina' })]);
  // a lista de horarios e do servico antigo; a fala pede outro servico da mesma faixa: dado novo, busca de novo
  for (const f of ['quero trocar pro corte simples', 'na verdade quero o corte adulto', 'troca pra corte na tesoura', 'pode ser corte e barba no lugar']) {
    assert.match(a.bvTrocaServico(f, maq), /troca o serviço da lista de horários atual, que é de corte com maquina/, f);
  }
  for (const f of ['corte com maquina', 'tem outro horário?', 'pode ser 15:40', 'o corte é com máquina mesmo', 'quanto custa?', 'quanto fica o corte com barba?', 'quero com máquina sim',
    'quero o das 15, sem barba', 'quero às 15, não precisa de barba', 'não quero fazer barba, pode ser 15:40']) assert.equal(a.bvTrocaServico(f, maq), '', f); // M3: o qualificador negado nao pede
  assert.match(a.bvTrocaServico('prefiro com máquina', oferta([item('1', '15:00')])), /que é de corte adulto/); // lista do corte adulto
  // a troca recusada (mesmo_servico) marca o turno; o reagendar do mesmo agendamento no mesmo turno nao sai
  const ofMaq = oferta([item('7', '15:00', { idServico: 'sv-adulto', servico: 'corte adulto' })]);
  const tr = plano({ substitui_id_opcao_agendamento: '1', texto_cliente: 'quero trocar pro corte simples' }, { opcoes: ofMaq, pedido: ped() });
  assert.equal(tr.final.resultado.code, 'mesmo_servico');
  assert.deepEqual(tr.final.efeitos.pedido.troca_recusada, { turno: T2, idAgenda: 'ag1', inicio: '2026-12-21T12:00' });
  assert.match(tr.final.resultado.orientacao, /O cliente pediu outro serviço e a busca foi do serviço errado: .*não remarque este agendamento$/);
  // revisao de 21/12 (I1): "trocar o horário" nao pede outro servico; sem a marca, o texto manda o reagendar e ele passa
  const soHora = plano({ substitui_id_opcao_agendamento: '1', texto_cliente: 'quero trocar o horário do meu corte pras 15h' }, { opcoes: ofMaq, pedido: ped() });
  assert.deepEqual([soHora.final.resultado.code, soHora.final.efeitos.pedido], ['mesmo_servico', undefined]);
  assert.match(soHora.final.resultado.orientacao, /se ele só quer mudar o horário, chame reagendar com id_opcao_agendamento e este id_opcao_horario$/);
  const reag = (marca) => g.bvGPlano(ent({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '7' }), { opcoes: ofMaq, pedido: ped({ troca_recusada: marca }), dia: { agendados: 0 } }, cfg).final;
  const r = reag({ turno: T2, idAgenda: 'ag1', inicio: '2026-12-21T12:00' });
  assert.equal(r.resultado.code, 'troca_nao_e_remarcar');
  assert.match(r.resultado.orientacao, /pergunte numa frase se ele quer o outro serviço ou só mudar o horário e continuar com corte adulto/);
  assert.equal(nova({ final: reag({ turno: T1, idAgenda: 'ag1', inicio: '2026-12-21T12:00' }) }).acao, 'reagendar'); // outro turno: remarca
  assert.equal(nova({ final: reag(undefined) }).acao, 'reagendar');
  console.log('escrita-val2012 item 3 ok');
}

// ---- Item 4 (774): "dois horários" sem pessoa citada; o 2o horario substituia o 1o e nada era marcado ----
{
  // 4a. o sim com "e outro" diante do resumo de turno anterior: a pendente e executada antes; uma vez por turno
  const of = oferta([item('3', '12:40'), item('4', '13:20')]);
  const pend = { acao: 'agendar', mesmo_turno: false, dados: { idCliente: 'c1', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', barbeiro: 'Rodrigo', data: D, hora: '13:20', minutos: 40 } };
  const r = plano({ id_opcao_horario: '3', texto_cliente: 'Isso, e outro às 12:40' }, { opcoes: of, pedido: ped(), pendente: pend });
  assert.equal(r.final.resultado.code, 'confirme_a_pendente');
  assert.deepEqual(r.final.efeitos.pedido, { pendente_antes: T2 });
  const segue = (o, ctx) => nova(pac(plano({ id_opcao_horario: '3', ...o }, { opcoes: of, pedido: ped(), pendente: pend, ...ctx })));
  assert.equal(segue({ texto_cliente: 'Isso, e outro às 12:40' }, { pedido: ped({ pendente_antes: T2 }) }).acao, 'agendar'); // 2a chamada do turno
  assert.equal(segue({ texto_cliente: 'na verdade prefiro às 12:40' }).acao, 'agendar'); // trocou de horario: nao e sim
  assert.equal(segue({ texto_cliente: 'isso, e outro às 12:40' }, { pendente: { ...pend, mesmo_turno: true } }).acao, 'agendar'); // resumo do turno
  // revisao de 21/12 (M2): pergunta nao e o sim ("ok, e outro barbeiro?")
  for (const f of ['Ok, e outro barbeiro?', 'pode ser, e outro dia?']) assert.equal(segue({ texto_cliente: f }).acao, 'agendar', f);
  // 4b. N horarios sem pessoa que prove N pessoas: na primeira escrita (aqui o toque, que grava), a ferramenta manda perguntar uma vez
  // para quem e o outro; no resumo nao (revisao de 21/12, M4: ele ja pergunta se pode confirmar)
  const falas = ['Dois horários com Rodrigo amanhã'];
  const res = (fs, pd = {}, toque = `4@${EM}`) => {
    let p = g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '4', toque, sinais: JSON.stringify({ falas: fs }) }), { opcoes: of, pedido: ped(pd), dia: { agendados: 0 } }, cfg);
    for (let k = 0; p.reqs && k < 5; k++) p = g.bvGPasso(p.st, p.reqs.map((q) => ok(q.path === '/agenda/horarios-livres' ? { minutos: 40, horarios: ['13:20'] } : q.m === 'POST' ? { idAgenda: 'novo' } : q.path === '/agenda/horarios' ? { horarios: [] } : [])), cfg);
    return p.final;
  };
  const q = res(falas);
  assert.equal(q.resultado.agendado, true);
  assert.match(q.resultado.para_quem, /^o cliente pediu 2 horários e ninguém disse para quem: este resultado é de um deles\. Depois do que esta ferramenta devolveu, pergunte uma vez, numa frase, se o outro horário é para ele mesmo ou para outra pessoa \(e quem\)/);
  assert.equal(q.efeitos.pedido.para_quem, T2);
  assert.deepEqual(q.efeitos.falha, { motivo: 'graces|para_quem', operacao: 'agendar', code: '2', status: 0, trace: null });
  assert.equal(res(falas, { para_quem: T1 }).resultado.para_quem, undefined); // uma vez por sessao
  for (const fs of [['um corte com Rodrigo amanhã'], ['me manda dois horários pra eu escolher'], ['dois cortes, eu e meu filho'], ['corte e barba amanhã'], ['dois horários, os dois pra mim'], ['quero 2 horários', 'um amanhã e outro sábado, comigo mesmo'],
    ['me manda 2 horários'], ['dois horários pro meu filho, sábado e domingo']]) assert.equal(res(fs).resultado.para_quem, undefined, fs.join(' / '));
  const noResumo = res(falas, {}, '');
  assert.deepEqual([noResumo.resultado.aguardando_confirmacao, noResumo.resultado.para_quem], [true, undefined]);
  assert.ok(res(['quero 2 horários com o Rodrigo', 'amanhã às 13:20']).resultado.para_quem); // o numero dito numa fala anterior da sessao
  console.log('escrita-val2012 item 4 ok');
}

// ---- Item 6 (11116): "corte masculino adulto" buscava cru e voltava "não encontrei o serviço" ----
{
  const termos = (texto) => g.bvGPlano(ent({ operacao: 'listar_servicos', texto }), null, cfg).reqs.map((q) => q.qs.texto);
  for (const t of ['corte masculino adulto', 'Corte Masculino Adulto.', 'masculino adulto', 'corte adulto masculino', 'um corte social adulto']) assert.deepEqual(termos(t), ['corte adulto'], t);
  for (const t of ['corte infantil masculino', 'corte juvenil masculino', 'adulto']) assert.deepEqual(termos(t), [t.toLowerCase()], t); // idade so com a idade dita
  assert.deepEqual(termos('corte masculino'), ['corte']);
  console.log('escrita-val2012 item 6 ok');
}

// ---- Item 19 (2481, 589): "X ou Y" so com a lista do primeiro dia; "Outro horário no dia" perguntava a hora e o "12" nao era lido ----
{
  const c = { ...cfg, graces: { outro_dia_dias: 6, max_consultas_estagio: 20 } };
  const SV = { idServico: 's1', nome: 'corte adulto', preco: 90, minutos: 40, opcao_id: '1' }, ROD = { idProfissional: 'rod', apelido: 'Rodrigo' };
  const pd = { idCliente: 'c1', servico: SV, barbeiro: ROD, barbeiros: [{ opcao_id: '1', ...ROD }, { opcao_id: '2', idProfissional: 'k1', apelido: 'Kiel' }] };
  const ctx = (o = {}) => ({ opcoes: {}, pedido: pd, agora_ms: Date.parse('2026-12-19T12:00:00Z'), ...o });
  const busca = (o, cx) => g.bvGPlano(ent({ operacao: 'horarios_livres', data: D, ...o }, c), cx, c);
  const resp = (p, hs) => g.bvGPasso(p.st, p.reqs.map((q, k) => (k ? ok({ horarios: [] }) : ok({ minutos: 40, horarios: hs }))), c).final;
  // 19a. de manha nada, a tarde tem: o item "Outro horário no dia" leva a busca, e o id refaz o dia sem o periodo
  const f = resp(busca({ periodo: 'manha' }, ctx()), ['14:00', '14:40']);
  const oh = f.efeitos.opcoes.itens.find((x) => x.rotulo === 'Outro horário no dia');
  assert.deepEqual(oh.valor, { acao: 'outro_horario', data: D, ag: null, qualquer: false });
  assert.match(a.bvContextoOferta(f.efeitos.opcoes), /"Outro horário no dia" = chame horarios_livres com id_opcao 1 e data 2026-12-22 \(com a hora, se ele disse uma\): a ferramenta busca os horários do dia;/);
  const p = busca({ id_opcao: oh.id, periodo: 'manha', a_partir: '09:00' }, ctx({ opcoes: f.efeitos.opcoes }));
  assert.deepEqual(p.reqs.map((q) => [q.path, q.qs.idProfissional, q.qs.data]), [['/agenda/horarios-livres', 'rod', D], ['/agenda/horarios', 'rod', D]]);
  assert.deepEqual(resp(p, ['14:00', '14:40']).resultado.opcoes.map((o) => o.hora), ['14:00', '14:40']); // o dia inteiro, sem o filtro
  // com a hora dita ("12", que agora vira 12:00): a busca perto dela
  const ph = busca({ id_opcao: oh.id, hora: '12' }, ctx({ opcoes: f.efeitos.opcoes }));
  assert.equal(ph.st.in.hora, '12:00');
  // a oferta guardada antes (sem a data no item) segue como era
  assert.match(a.bvContextoOferta({ tipo: 'decisao_sem_horario', itens: [{ id: '1', rotulo: 'Outro horário no dia', valor: { acao: 'outro_horario' } }] }), /"Outro horário no dia" = pergunte qual horário e busque de novo;/);
  // 19b. "segunda ou terça": a segunda busca do turno nao sai, e o texto diz que a terca nao foi olhada
  const f1 = resp(busca({}, ctx()), ['14:00']);
  const p2 = busca({ data: '2026-12-23' }, ctx({ opcoes: f1.efeitos.opcoes, pedido: { ...pd, ...f1.efeitos.pedido } }));
  assert.equal(p2.final.resultado.code, 'lista_ja_definida');
  assert.match(p2.final.resultado.orientacao, /A busca de quarta-feira, 23\/12 não foi feita: diga numa frase que esta lista é de terça-feira, 22\/12 e que, se ele preferir quarta-feira, 23\/12, você vê na próxima mensagem\.$/);
  console.log('escrita-val2012 item 19 ok');
}

// ---- Revisao de 21/12 (sondas do revisor): casos de borda do item 2 e do item 19 ----
{
  const resumo = (p) => (p.reqs ? { reqs: p.reqs.map((q) => `${q.m} ${q.path}`) } : { code: p.final.resultado.code, acao: (nova(p) || {}).acao });
  // M1. chave desligada: a recusa de presenca convertida (27/11) com o toque em outro id agora recusa (antes propunha o id errado)
  {
    const off = { ...desl, recusaJanelaMin: 120 }, AGORA = Date.parse('2026-11-27T14:30:00Z'), marca = { idAgenda: 'serie', inicio: '2026-11-28T11:20' };
    const rec = { idAgenda: 'serie', inicio: '2026-11-28T11:20:00', servico: 'corte adulto', barbeiro: 'Pedro', idProfissional: 'b1', idCliente: 'c1', em: '2026-11-27T14:22:00Z' };
    const pd = { idCliente: 'c1', identificado: true, futuros: [{ idAgenda: 'serie', idServico: 's1', horaInicio: '2026-11-28T11:20:00', servico: 'corte adulto', idProfissional: 'b1', recorrente: true }], confirmacao_recusada: rec };
    const it = (id, h) => ({ id, rotulo: h, valor: { data: '2026-11-30', hora: h, idProfissional: 'b1', apelido: 'Pedro', idServico: 's1', servico: 'corte adulto', minutos: 40, rec: marca } });
    const of = { tipo: 'horario', em: '2026-11-27T14:25:00.000Z', itens: [it('8', '18:00'), it('9', '20:00')] };
    const r = g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '9', toque: `8@${of.em}`, texto_cliente: '18:00' }, off), { opcoes: of, pedido: pd, agora_ms: AGORA, dia: { agendados: 0 } }, off);
    assert.equal(r.final.resultado.code, 'toque_outro_horario');
  }
  // M5. "são 2 cortes" dito neste turno (o pedido ainda sem pessoas): o agendar nao vira remarcacao do cancelar pendente
  {
    const fs = ['cancela o de segunda', 'na verdade são 2 cortes, eu e meu irmão, terça às 15'];
    const p = pac(plano({ texto_cliente: 'terça às 15', sinais: JSON.stringify({ falas: fs }) }, { opcoes: oferta([item('7', '15:00')]), pedido: ped(), pendente: CANC }));
    assert.equal(nova(p).acao, 'agendar');
  }
  // M6. recusa de presenca de outro agendamento, cancelar pendente de X e a busca de remarcacao de X: remarca X
  {
    const R = { opcao_id: '5', idAgenda: 'r1', horaInicio: '2026-12-23T10:00:00', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', profissional: 'Rodrigo' };
    const rec = { idAgenda: 'r1', inicio: '2026-12-23T10:00:00', servico: 'corte adulto', barbeiro: 'Rodrigo', idProfissional: 'rod', idCliente: 'c1', em: '2026-12-20T14:22:00Z' };
    const c = { ...cfg, recusaJanelaMin: 120 }, pd = ped({ agendamentos: [AG, R], futuros: [FUT, R], confirmacao_recusada: rec });
    const of = oferta([item('7', '15:00', { rec: { idAgenda: 'ag1', inicio: '2026-12-21T12:00' } })]);
    const p = g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '7' }), { opcoes: of, pedido: pd, pendente: CANC, agora_ms: Date.parse('2026-12-20T14:30:00Z'), dia: { agendados: 0 } }, c);
    assert.deepEqual([nova(p).acao, nova(p).dados.idAgenda], ['reagendar', 'ag1']);
    const semCanc = pac(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '7' }), { opcoes: of, pedido: pd, agora_ms: Date.parse('2026-12-20T14:30:00Z'), dia: { agendados: 0 } }, c), c);
    assert.notEqual((nova(semCanc) || {}).dados && nova(semCanc).dados.idAgenda, 'ag1'); // sem o cancelar: a regra de 27/11 (nao remarca X pela busca)
  }
  // M7. infantil e juvenil: outra crianca pode ser; a troca convertida e so entre servicos de adulto
  {
    const INF = { ...AG, idServico: 'sv-inf', servico: 'Corte Infantil ate 11 anos' };
    const pd = ped({ agendamentos: [INF], futuros: [{ ...FUT, idServico: 'sv-inf', servico: 'Corte Infantil ate 11 anos' }] });
    const p = pac(plano({ texto_cliente: '15:00' }, { opcoes: oferta([item('7', '15:00', { idServico: 'sv-juv', servico: 'Corte Juvenil 12 a 17' })]), pedido: pd, pendente: { ...CANC, dados: { ...CANC.dados, servico: 'Corte Infantil ate 11 anos' } } }));
    assert.equal(nova(p).acao, 'agendar');
  }
  // M8. "Outro horário no dia" com outra data: a busca comum da data (antes, opcao_desconhecida)
  {
    const of = { tipo: 'decisao_sem_horario', em: EM, itens: [{ id: '1', rotulo: 'Outro horário no dia', valor: { acao: 'outro_horario', data: D, ag: null, qualquer: false } }] };
    const p = g.bvGPlano(ent({ operacao: 'horarios_livres', id_opcao: '1', data: '2026-12-23' }), { opcoes: of, pedido: { idCliente: 'c1', servico: { idServico: 's1', nome: 'corte adulto', opcao_id: '1' }, barbeiro: { idProfissional: 'rod', apelido: 'Rodrigo' } }, agora_ms: Date.parse('2026-12-19T12:00:00Z') }, cfg);
    assert.deepEqual(resumo(p).reqs, ['GET /agenda/horarios-livres', 'GET /agenda/horarios']);
    assert.equal(p.reqs[0].qs.data, '2026-12-23');
  }
  console.log('escrita-val2012 revisao de 21/12 ok');
}

// ---- Rodada 4 (TESTE 21/12, R112): a troca pedida do corte adulto pelo corte com maquina virava um segundo agendamento ----
// A busca do servico novo (depois da lista de servicos) saia como "serviço a mais" e o agendar no horario dela propunha "mais este".
{
  const c = { ...cfg, graces: { outro_dia_dias: 6, max_consultas_estagio: 20 } };
  const MAQ = { idServico: 'sv-maq', nome: 'corte com maquina', preco: 70, minutos: 40, opcao_id: '1' }, ROD = { idProfissional: 'rod', apelido: 'Rodrigo' };
  const AGT = { opcao_id: '1', idAgenda: 'agT', horaInicio: `${D}T15:00:00`, idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', profissional: 'Rodrigo', recorrente: false };
  const FT = { idAgenda: 'agT', idServico: 'sv-adulto', horaInicio: `${D}T15:00:00`, fim: '15:40', servico: 'corte adulto', idProfissional: 'rod' };
  const pd = (x = {}) => ({ idCliente: 'c1', servico: MAQ, barbeiro: ROD, futuros: [FT], ...x });
  const TROCA = 'Oi, no meu horário de amanhã eu queria trocar o corte adulto pelo corte com máquina, pode ser?';
  const busca = (falas, o = {}, x = {}, cc = c) => g.bvGPlano(ent({ operacao: 'horarios_livres', data: D, id_opcao_servico: '1', texto_cliente: falas[falas.length - 1], sinais: { falas }, ...o }, cc),
    { opcoes: {}, pedido: pd(x), agora_ms: Date.parse('2026-12-21T12:00:00Z') }, cc);
  const resp = (p, cc = c) => g.bvGPasso(p.st, p.reqs.map((q, k) => (k ? ok({ horarios: [] }) : ok({ minutos: 40, horarios: ['12:00', '12:40'] }))), cc).final;
  // o `em` da oferta e gravado pelo Persistir (SQL): aqui ele e fixo, para o toque provar de verdade (revisao da rodada 4, M4-2)
  const toque = (f, x = {}, o = {}, cc = c) => pac(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: f.efeitos.opcoes.itens[0].id, toque: `${f.efeitos.opcoes.itens[0].id}@${EM}`, texto_cliente: '12:00 Rodrigo', turno_id: T1, sinais: { falas: [TROCA, 'corte com maquina', '12:00 Rodrigo'] }, ...o }, cc),
    { dia: { agendados: 0 }, opcoes: { ...f.efeitos.opcoes, em: EM }, pedido: { ...pd(x), ...f.efeitos.pedido } }, cc), cc);
  // R112a. a busca do novo, um turno depois do pedido de troca: a oferta leva a marca e o texto diz que e troca, nao servico a mais
  const f = resp(busca([TROCA, 'corte com maquina']));
  assert.deepEqual(f.efeitos.opcoes.itens[0].valor.troca, { idAgenda: 'agT', inicio: `${D}T15:00` });
  assert.match(f.resultado.troca, /^estes horários são de corte com maquina para ficar no lugar do agendamento de terça-feira, 22\/12 às 15:00, como o cliente pediu: escolhido o horário, chame agendar só com id_opcao_horario; sai como troca de serviço/);
  assert.equal(f.resultado.ja_tem_no_dia, undefined, 'não é serviço a mais');
  // R112b. o toque no horario do novo: uma proposta so, a troca (o resumo diz o que sai), nunca gravada direto nem "mais este"
  const t = toque(f);
  assert.deepEqual([nova(t).acao, nova(t).dados.antigo.idAgenda, nova(t).dados.antigo.horaInicio, nova(t).dados.idServico, nova(t).dados.hora], ['trocar_servico', 'agT', `${D}T15:00:00`, 'sv-maq', '12:00']);
  assert.match(t.final.resultado.orientacao, /^saiu como troca de serviço do agendamento cujo serviço o cliente pediu para trocar \(nada muda nele antes do sim; não diga que ele continua marcado\), não como agendamento novo/);
  assert.equal(t.final.resultado.ja_tem, undefined);
  // R112c. o agendamento listado na conversa: a troca usa o id dele; o reagendar no horario marcado tambem sai como troca
  const fl = resp(busca([TROCA, 'corte com maquina'], {}, { agendamentos: [AGT] }));
  assert.equal(nova(toque(fl, { agendamentos: [AGT] })).acao, 'trocar_servico');
  const r = toque(fl, { agendamentos: [AGT] }, { operacao: 'reagendar', id_opcao_agendamento: '1' });
  assert.deepEqual([nova(r).acao, nova(r).dados.antigo.idAgenda], ['trocar_servico', 'agT']);
  assert.match(r.final.resultado.orientacao, /^saiu como troca de serviço do agendamento cujo serviço o cliente pediu para trocar/);
  // R112d. a busca com o id do agendamento e o servico novo em outro dia: a troca pedida busca (antes, servico_diferente)
  const pA = busca([TROCA, 'pode ser na quarta?'], { id_opcao_agendamento: '1', data: '2026-12-23' }, { agendamentos: [AGT] });
  assert.ok(pA.reqs, JSON.stringify(pA.final && pA.final.resultado));
  assert.deepEqual(resp(pA).efeitos.opcoes.itens[0].valor.troca, { idAgenda: 'agT', inicio: `${D}T15:00` });
  assert.equal(busca(['quero um corte com máquina na quarta'], { id_opcao_agendamento: '1', data: '2026-12-23' }, { agendamentos: [AGT] }).final.resultado.code, 'servico_diferente');
  // R112e. sem a troca pedida, nada muda: servico a mais e agendamento novo (chave desligada, outra fala, "trocar o horário", "também")
  const semMarca = (falas, x, cc = c) => { const h = resp(busca(falas, {}, x, cc), cc); assert.equal(h.efeitos.opcoes.itens[0].valor.troca, undefined, falas.join(' | ')); return h; };
  const sm = semMarca(['quero um corte com máquina amanhã também']);
  assert.match(sm.resultado.ja_tem_no_dia, /um serviço a mais/);
  assert.equal(nova(toque(sm)).acao, 'agendar');
  assert.equal(nova(toque(semMarca([TROCA, 'corte com maquina'], {}, { ...c, remarcarNoAgendar: false }), {}, {}, { ...c, remarcarNoAgendar: false })).acao, 'agendar');
  semMarca(['quero trocar o horário de amanhã', 'corte com maquina']);
  semMarca(['queria trocar o horário do meu corte adulto pra 16h e fazer uma máquina', 'corte com maquina']);
  semMarca(['quero trocar o corte adulto pelo com máquina e também a barba', 'corte com maquina']);
  semMarca(['quero trocar o corte do meu filho pelo com máquina', 'corte com maquina']); // outra pessoa
  semMarca([TROCA, 'a', 'b', 'c']); // so as 3 ultimas falas
  semMarca([TROCA, 'pensando bem, não quero mais trocar, marca um com máquina na quarta']); // B5-1: a negacao depois da troca desfaz
  semMarca([TROCA, 'não precisa trocar não']);
  // dois futuros que a troca poderia tirar no dia: na duvida, sem marca
  semMarca([TROCA, 'corte com maquina'], { futuros: [FT, { ...FT, idAgenda: 'agU', horaInicio: `${D}T18:00:00`, fim: '18:40' }] });
  // servico de idade ou do pacote nao troca por aqui
  semMarca([TROCA, 'corte com maquina'], { futuros: [{ ...FT, servico: 'Corte Infantil ate 11 anos' }] });
  semMarca([TROCA, 'corte com maquina'], { futuros: [{ ...FT, pacote: true }] });
  // Rodada 5 (parecer da rodada 4). B4-1: negacao, hipotese, preco e desistencia depois da troca nao marcam (o sim apagaria o que ficou)
  semMarca(['não quero trocar o corte adulto, quero marcar outro com máquina pra quarta', 'corte com maquina']);
  semMarca(['queria trocar o corte adulto pelo com máquina', 'esquece, deixa o adulto e marca um com máquina na quarta', 'corte com maquina']);
  semMarca(['queria trocar o corte adulto pelo com máquina', 'na verdade mantém o adulto e marca também um com máquina']);
  semMarca(['se eu trocar o corte adulto pelo com máquina fica mais barato?']);
  semMarca(['quanto fica pra trocar o corte adulto pelo com máquina?']);
  assert.ok(resp(busca(['quero trocar pra quarta e fazer com máquina', 'corte com maquina'], { data: '2026-12-23' })).efeitos.opcoes.itens[0].valor.troca); // a troca de verdade segue
  // M4-1/M4-2: o agendamento da troca em outro dia, fora da janela da confirmacao; o toque provado no horario marcado nunca grava direto
  const LONGE = { ...FT, horaInicio: '2026-12-30T15:00:00', fim: '15:40' };
  const fz = resp(busca([TROCA, 'corte com maquina'], {}, { futuros: [LONGE] }));
  assert.deepEqual(fz.efeitos.opcoes.itens[0].valor.troca, { idAgenda: 'agT', inicio: '2026-12-30T15:00' });
  assert.equal(nova(toque(fz, { futuros: [LONGE] })).acao, 'trocar_servico');
  const falta = toque(fz, { futuros: [LONGE], pessoas: { pedidas: 2, marcadas: 0 } }); // nao converte (falta gente): agendamento novo, com resumo
  assert.deepEqual([falta.reqs, nova(falta).acao], [undefined, 'agendar']);
  const semTroca = toque(resp(busca(['quero um corte com máquina amanhã'], {}, { futuros: [LONGE] })), { futuros: [LONGE] });
  assert.deepEqual(semTroca.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios']); // sem marca: o toque grava, como antes
  console.log('escrita-val2012 rodada 4 (R112) ok');
}

// ---- Rodada 4 (TESTE 21/12, R113): "dois horários de corte", a lista de "corte adulto + corte adulto" e o toque gravou os dois; o
// outro era do filho de 9 anos (corte infantil). Sem as pessoas provadas, o toque na sequencia repetida vai ao resumo, que pergunta antes.
{
  const sq = (s2 = { idServico: 'sA', servico: 'corte adulto', valor: 90 }) => ({ tipo: 'sequencia', em: EM, completa: true, itens: [{ id: '1', rotulo: '12:00 Kiel', valor: { data: D, itens: [
    { idServico: 'sA', servico: 'corte adulto', idProfissional: 'k', apelido: 'Kiel', hora: '12:00', minutos: 40, valor: 90 }, { idProfissional: 'k', apelido: 'Kiel', hora: '12:40', minutos: 40, ...s2 }] } }] });
  const DOIS = ['Oi! Quero marcar dois horários de corte amanhã à tarde, com qualquer barbeiro', 'corte adulto', '12:00 Kiel'];
  const roda = (falas, of = sq(), pd = {}) => {
    let p = g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1', toque: `1@${EM}`, texto_cliente: falas[falas.length - 1], sinais: { falas } }), { opcoes: of, pedido: { idCliente: 'c1', futuros: [], ...pd }, dia: { agendados: 0 } }, cfg);
    const vistos = [];
    for (let k = 0; p.reqs && k < 6; k++) { vistos.push(...p.reqs.map((q) => q.m)); p = g.bvGPasso(p.st, p.reqs.map((q) => ok(q.path === '/agenda/horarios-livres' ? { minutos: 40, horarios: ['12:00', '12:40'] } : q.m === 'POST' ? { idAgenda: `n${k}` } : q.path === '/agenda/horarios' ? { horarios: [] } : [])), cfg); }
    return { f: p.final, posts: vistos.filter((m) => m === 'POST').length };
  };
  // R113a. o toque nao grava: sai o resumo, e a ferramenta manda perguntar para quem e o outro junto dele, antes do sim (uma vez na sessao)
  const { f, posts } = roda(DOIS);
  assert.equal(posts, 0, 'nada gravado antes do sim');
  assert.deepEqual([f.resultado.aguardando_confirmacao, f.efeitos.proposta_nova.acao], [true, 'agendar_conjunto']);
  assert.match(f.resultado.para_quem, /^o resumo é de 2 horários de corte adulto e ninguém disse para quem são: na mesma mensagem do resumo, numa pergunta só, pergunte para quem é o outro .*criança ou adolescente tem outro serviço/);
  assert.equal(f.efeitos.pedido.para_quem, T2);
  assert.deepEqual(f.efeitos.falha, { motivo: 'graces|para_quem', operacao: 'agendar', code: '2', status: 0, trace: null });
  assert.equal(roda(DOIS, sq(), { para_quem: T1 }).f.resultado.para_quem, undefined); // ja perguntado: o resumo segue sem a linha
  // R113b. com as pessoas provadas (a fala ou o pedido) ou servicos diferentes, o toque grava como antes
  assert.equal(roda(['dois cortes, um pra mim e outro pro meu irmão', '12:00 Kiel']).posts, 2);
  assert.equal(roda(DOIS, sq(), { pessoas: { pedidas: 2, marcadas: 0 } }).posts, 2);
  const inf = roda(DOIS, sq({ idServico: 'sI', servico: 'Corte Infantil ate 11 anos', valor: 70 }));
  assert.equal(inf.posts, 2);
  assert.match(inf.f.resultado.para_quem, /^o cliente pediu 2 horários e ninguém disse para quem: este resultado é de um deles/); // depois da escrita, como no item 4
  // Rodada 5 (I4-1): o sim ao resumo dos dois cortes de adulto que diz que o outro e crianca nao grava (barreira da fase 2)
  const prop = { id: T1, acao: 'agendar_conjunto', dados: f.efeitos.proposta_nova.dados };
  const sim = (fala, falas = [], pr = prop) => g.bvGPlano(ent({ operacao: 'agendar', proposta_id: T1, texto_cliente: fala, sinais: { falas: [...falas, fala] } }), { opcoes: {}, pedido: { idCliente: 'c1', futuros: [] }, proposta: pr, dia: { agendados: 0 } }, cfg);
  const cr = sim('pode confirmar, o outro é do meu filho de 9 anos');
  assert.deepEqual([cr.reqs, cr.final.resultado.code, cr.final.efeitos.proposta_upd.estado, cr.final.efeitos.falha.motivo], [undefined, 'outro_e_crianca', 'falhou', 'graces|outro_e_crianca']);
  assert.ok(sim('pode confirmar, o outro é do meu irmão').reqs, 'adulto: segue para a escrita');
  // R113 (owner, 22/12): a crianca citada diante da sequencia so de adultos com dois cortes e troca de servico; o contexto manda buscar de
  // novo com o servico de cada pessoa, se algum horario e dela (revisao M2). "Adulto" diante de adulto + infantil, o qualificador, o filho
  // de idade adulta e a sequencia de uma pessoa so (cabelo e barba) nao sao
  const mista = sq({ idServico: 'sI', servico: 'Corte Infantil ate 11 anos', valor: 70 }), maq = sq({ idServico: 'sM', servico: 'corte com maquina', valor: 80 }), barba = sq({ idServico: 'sB', servico: 'barba', valor: 50 });
  const LINHA_SEQ = /cita uma criança diante da lista de horários atual, que é só de serviço de adulto \(corte adulto(, corte com maquina)?\) \(dado\): se algum dos horários é dela, essa lista não vale; busque os horários de novo \(horarios_livres\) com o serviço de cada pessoa antes de oferecer horário\. Se ela não vai cortar, siga com essa lista\.$/;
  for (const f of ['Um é pra mim, corte adulto, e o outro é pro meu filho de 9 anos, corte infantil', 'o outro é do meu filho', 'é pro menino, corte juvenil', 'pra minha filha de dez anos', 'eu tenho 35 anos e meu filho 9 anos', 'eu tenho 40 anos e meu filho 8'])
    for (const of of [sq(), maq]) assert.match(a.bvTrocaServico(f, of), LINHA_SEQ, f);
  for (const [f, of] of [['o outro é pro meu filho de 25 anos', sq()], ['meu filho, ele tem 18 anos', sq()], ['o outro é pro meu filho, ele tem 25', sq()], ['meu filho tem vinte e cinco anos', sq()],
    ['meu filho, ele já é adulto', sq()], ['corte adulto', sq()], ['quero com barba', sq()], ['12:00 Kiel', sq()], ['o outro é do meu filho', barba], ['Boa tarde meninos', barba],
    ['na verdade os dois adultos', mista], ['Um é pra mim, corte adulto, e o outro é pro meu filho de 9 anos, corte infantil', mista], ['12:00 Kiel', mista]]) assert.equal(a.bvTrocaServico(f, of), '', f);
  // R113, rodada 2: o modelo ignora a linha e traz outra sequencia so de adultos; o toque com prova nela gravava os dois adultos direto,
  // um deles para o filho de 9 anos. Com a crianca de idade de crianca citada na sessao (crianca_idade), vai ao resumo, que manda perguntar
  // para quem e o outro corte (rodada 3, I2), e o sim nao grava os dois adultos (outro_e_crianca, com a mesma condicao do portao)
  const FILHO = [...DOIS, 'Um é pra mim, corte adulto, e o outro é pro meu filho de 9 anos, corte infantil', '12:00 Kiel'];
  for (const of of [sq(), maq]) {
    const r2 = roda(FILHO, of, { para_quem: T1 });
    assert.equal(r2.posts, 0, 'nada gravado antes do sim');
    assert.deepEqual([r2.f.resultado.aguardando_confirmacao, r2.f.efeitos.proposta_nova.acao], [true, 'agendar_conjunto']);
    assert.match(r2.f.resultado.crianca, /^o cliente citou uma criança nesta conversa e este resumo só tem serviço de adulto: na mesma mensagem do resumo, pergunte para quem é o outro corte: sendo de criança, busque de novo \(horarios_livres\) com o serviço de cada pessoa, o da criança pela idade dela; se ele disser que os dois são adultos, siga com este resumo$/);
    const pr = { id: T1, acao: 'agendar_conjunto', dados: r2.f.efeitos.proposta_nova.dados };
    for (const fala of ['sim', 'pode sim', 'pode confirmar', 'sim, o outro é do meu filho de 9']) {
      const x = sim(fala, FILHO, pr);
      assert.deepEqual([x.reqs, x.final.resultado.code, x.final.efeitos.proposta_upd.estado], [undefined, 'outro_e_crianca', 'falhou'], fala); // nenhum grava os dois adultos
      assert.match(x.final.resultado.orientacao, /^o cliente disse nesta conversa a idade de uma criança ou um serviço de criança, e este resumo só tem serviço de adulto: nada foi marcado e esta confirmação deixou de valer\. Diga isso numa frase e busque de novo \(horarios_livres\) com o serviço de cada pessoa, o da criança pela idade dela$/);
    }
  }
  assert.equal(roda(FILHO, mista, { para_quem: T1 }).posts, 2); // com o servico da crianca na sequencia, o toque grava como antes
  // revisao I1: uma pessoa nao faz dois cortes; "cabelo e barba" com cumprimento no plural ou o filho citado de passagem grava no toque
  for (const f of ['Boa tarde meninos, quero cabelo e barba amanhã à tarde', 'Oi, meu filho me indicou, quero cabelo e barba amanhã à tarde']) {
    const r3 = roda([f, '12:00 Kiel'], barba);
    assert.deepEqual([r3.posts, r3.f.resultado.crianca], [2, undefined], f);
  }
  // revisao M3: o filho de idade adulta, dito ou dito adulto depois, nao e recusado no sim
  const DOISF = ['Oi! Quero marcar dois cortes amanhã à tarde, pra mim e pro meu filho', '12:00 Kiel'];
  for (const fala of ['pode confirmar, o outro é do meu filho de 25 anos', 'pode confirmar, os dois são adultos', 'sim, ele já é adulto']) assert.ok(sim(fala, DOISF).reqs, fala);
  // revisao I3 (rodada 4): so a prova forte recusa o sim, a idade de crianca dita ou "infantil", "juvenil", "kids", "adolescente". A
  // palavra de crianca sem idade (cumprimento, "meu filho me indicou", "vocês atendem criança?", o filho adulto) so leva ao resumo, que
  // pergunta; o sim grava. A hora depois da pessoa ("eu e meu filho, 10:00") e "tem 2 anos que" nao sao idade
  const FRACAS = [['Boa tarde meninos, quero dois cortes amanhã à tarde, pra mim e pro meu irmão', '12:00 Kiel'], ['Bom dia meninas! Dois cortes adulto amanhã, eu e meu pai', '12:00 Kiel'],
    ['Oi, meu filho me indicou. Quero dois cortes amanhã, pra mim e pro meu amigo', '12:00 Kiel'], ['Vocês atendem criança?', 'ah ok. Então dois cortes amanhã pra mim e meu irmão', '12:00 Kiel'],
    DOISF, ['Quero dois cortes amanhã, eu e meu filho, pode ser 10:00?', '12:00 Kiel'], ['Quero dois cortes amanhã pra mim e pro meu filho, tem 2 anos que a gente não corta aqui', '12:00 Kiel']];
  for (const c of FRACAS) {
    const t = roda(c, sq(), { para_quem: T1 });
    assert.deepEqual([t.posts, !!t.f.resultado.crianca], [0, true], c[0]); // a fraca: resumo com a pergunta
    const pr = { id: T1, acao: 'agendar_conjunto', dados: t.f.efeitos.proposta_nova.dados };
    assert.ok(sim('sim', c, pr).reqs, c[0]);
    for (const r of ['é pro meu irmão', 'dois adultos', 'ele tem 25', 'é maior de idade']) assert.ok(sim('pode confirmar', [...c, r], pr).reqs, `${c[0]} / ${r}`);
  }
  // a forte recusa: o R113 (filho de 9, corte infantil) e a idade de crianca dita sem o servico
  for (const c of [FILHO, ['Quero dois cortes amanhã, pra mim e pro meu filho de 9 anos', '12:00 Kiel'], ['Dois cortes amanhã, pra mim e pro Pedro', 'ele tem 9 anos', '12:00 Kiel']]) {
    const t = roda(c, sq(), { para_quem: T1 }), pr = { id: T1, acao: 'agendar_conjunto', dados: t.f.efeitos.proposta_nova.dados };
    assert.deepEqual([t.posts, sim('sim', c, pr).final.resultado.code], [0, 'outro_e_crianca'], c[0]);
  }
  assert.equal(roda([...DOISF.slice(0, 1), 'ele tem 30 anos', '12:00 Kiel']).posts, 2); // e o toque grava direto (sem o resumo extra)
  // a lista de horarios le o mesmo vocabulario e a mesma idade: o filho adulto nao troca, o sobrinho troca, e a idade de quem escreve
  // nao conta (revisao M1)
  for (const f of ['e pro meu filho de 30 anos?', 'meu filho tem 25']) assert.equal(a.bvTrocaServico(f, oferta([item('1', '15:00')])), '', f);
  for (const f of ['e pro meu sobrinho?', 'eu tenho 40 anos e meu filho 8', 'meu filho tem 8 e eu 40 anos', 'eu tenho 35 anos e o outro é do meu filho'])
    assert.match(a.bvTrocaServico(f, oferta([item('1', '15:00')])), /com o serviço que ele pediu antes de oferecer horário\.$/, f);
  console.log('escrita-val2012 rodada 4 (R113) ok');
}
