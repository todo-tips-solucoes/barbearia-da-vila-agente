const assert = require('assert');
const { bvMProgramar, bvMLista, bvMTexto, bvMResultadoEnvio, bvMReconhecer, bvMReconciliar, bvMToqueSistema, bvMReenvio, bvMReenvioNota } = require('../workflows/shared/mensagens.js');

const cfg = { confirmacao_hora: '18:00', lembrete_antes_min: 120, pos_depois_min: 60, retentativas_min: [1, 5, 15], titulo_sim: 'Confirmo', titulo_nao: 'Não vou poder',
  wid: '145', botao: 'Responder', topo: 'Confirmação', reconciliacao_dias: 7 };
const prog = (ini, fim, agora) => bvMProgramar({ inicio: ini, fim }, agora, cfg);
const por = (r) => Object.fromEntries(r.programar.map((x) => [x.tipo, x.previsto_para]));

// SP = UTC-3 (sem horario de verao): 18:00 SP = 21:00Z
let r = prog('2026-10-22T14:00:00', '2026-10-22T14:45:00', '2026-10-20T12:00:00Z');
assert.deepEqual(por(r), { confirmacao: '2026-10-21T21:00:00.000Z', lembrete: '2026-10-22T15:00:00.000Z', pos_atendimento: '2026-10-22T18:45:00.000Z' });
assert.deepEqual(r.ignorar, []);
// virada de mes e de ano: confirmacao 31/12 18:00 para 01/01 de manha
r = prog('2027-01-01T09:00:00', '2027-01-01T09:30:00', '2026-12-20T00:00:00Z');
assert.equal(por(r).confirmacao, '2026-12-31T21:00:00.000Z');
assert.equal(por(r).lembrete, '2027-01-01T10:00:00.000Z');
// termino apos meia-noite local
assert.equal(por(prog('2026-10-22T23:30:00', '2026-10-23T00:15:00', '2026-10-20T00:00:00Z')).pos_atendimento, '2026-10-23T04:15:00.000Z');
// amanha antes das 18h: confirmacao hoje 18:00; amanha depois das 18h: ja passou
assert.equal(por(prog('2026-10-21T10:00:00', '2026-10-21T10:30:00', '2026-10-20T14:00:00Z')).confirmacao, '2026-10-20T21:00:00.000Z');
r = prog('2026-10-21T10:00:00', '2026-10-21T10:30:00', '2026-10-20T22:00:00Z');
assert.deepEqual(r.ignorar, [{ tipo: 'confirmacao', motivo: 'ja_passou', previsto_para: '2026-10-20T21:00:00.000Z' }]);
// mesmo dia, lembrete passou, so o pos
r = prog('2026-10-20T10:00:00', '2026-10-20T10:30:00', '2026-10-20T14:00:00Z'); // 11:00 SP
assert.deepEqual(r.programar.map((x) => x.tipo), ['pos_atendimento']);
assert.deepEqual(r.ignorar.map((x) => x.tipo), ['confirmacao', 'lembrete']);
// fora do horario / sem fim: pos usa o inicio; fim invalido nao quebra
assert.equal(por(prog('2026-10-22T08:00:00', undefined, '2026-10-20T00:00:00Z')).pos_atendimento, '2026-10-22T12:00:00.000Z');
assert.throws(() => prog('lixo', null, new Date()));

// envio
const l = bvMLista({ texto: 'Oi' }, 42, '5511999998888', cfg);
assert.equal(l.body.openTicket, '0'); // como o texto: com '1' a lista tirava do setor humano um chamado em atendimento (medido no TESTE, 23/11)
assert.deepEqual(l.body.body.List.map((x) => x.RowId), ['bvc:42:s', 'bvc:42:n']);
{ // montador unico de lista (23/11): agente, confirmacao e decisao saem daqui, sempre sem mexer no chamado (openTicket '0', como o texto)
  const { bvMListaDe, bvMListaDecisao } = require('../workflows/shared/mensagens.js');
  const cl = { wid: '159', fila: '107', botao: 'Ver opções', topo: 'Opções' };
  assert.deepEqual(bvMListaDe('Qual horário?', [{ id: 's3', rotulo: '14:00 Kiel', valor: { x: 1 } }, { id: '2', rotulo: '15:00' }], '+55 (11) 99999-8888', cl),
    { path: '/api/messages/whatsmeow/sendListPRO', body: { number: '5511999998888', openTicket: '0', queueId: '107', whatsappId: '159',
      body: { Desc: 'Qual horário?', ButtonText: 'Ver opções', TopText: 'Opções', List: [{ RowId: 's3', title: '14:00 Kiel', desc: '' }, { RowId: '2', title: '15:00', desc: '' }] } } });
  assert.equal(bvMListaDe('x', undefined, '123@lid', cl).body.number, '123@lid'); // LID intacto; sem itens nao quebra
  assert.deepEqual(bvMListaDe('x', undefined, '55', cl).body.body.List, []);
  const dec = bvMListaDecisao({ texto: 'Remarcar ou cancelar?' }, '5511999998888', cl);
  assert.deepEqual([dec.body.openTicket, dec.body.queueId, dec.body.body.List.map((x) => x.title)], ['0', '107', ['Remarcar', 'Cancelar mesmo']]);
  assert.equal(bvMListaDe('x', [], '55', { wid: '145' }).body.queueId, '0'); // sem setor configurado (TESTE)
}
assert.equal(bvMTexto({ texto: 'x' }, '123@lid', cfg).path, '/api/messages/whatsmeow/sendTextPROLid');
assert.equal(bvMTexto({ texto: 'x' }, '+55 (11) 9', cfg).body.number, '55119');
assert.equal(bvMTexto({ texto: 'x' }, '55', cfg).body.openTicket, '0');

// resultado do envio
const ag = '2026-10-20T12:00:00Z';
assert.deepEqual(bvMResultadoEnvio(200, 0, cfg, ag), { situacao: 'enviada' });
assert.equal(bvMResultadoEnvio(0, 0, cfg, ag).motivo, 'incerto');
assert.equal(bvMResultadoEnvio(undefined, 2, cfg, ag).motivo, 'incerto');
assert.equal(bvMResultadoEnvio(500, 0, cfg, ag).proxima_tentativa_em, '2026-10-20T12:01:00.000Z');
assert.equal(bvMResultadoEnvio(400, 1, cfg, ag).proxima_tentativa_em, '2026-10-20T12:05:00.000Z');
assert.equal(bvMResultadoEnvio(400, 2, cfg, ag).proxima_tentativa_em, '2026-10-20T12:15:00.000Z');
assert.deepEqual(bvMResultadoEnvio(400, 3, cfg, ag), { situacao: 'falhou', motivo: 'recusada_canal', tentativas: 4 });

// reconhecimento
const dj = (id, extra) => JSON.stringify({ rawData: { event: { Message: { listResponseMessage: { title: 'Confirmo', listType: 1,
  singleSelectReply: { selectedRowID: id }, contextInfo: { stanzaID: 'WID1' }, ...extra } } } } });
const fi = (id) => ({ acao: 'from_internal', fromMe: false, mensagem: { body: 'Confirmo', dataJson: dj(id) } });
assert.deepEqual(bvMReconhecer(fi('bvc:7:s'), cfg), { origem: 'id', mensagem_id: 7, confirmado: true, stanza: 'WID1' });
assert.equal(bvMReconhecer(fi('bvc:7:n'), cfg).confirmado, false);
for (const x of ['bvc:7:x', 'bvc:a:s', 'bv_conf_teste_sim', 'bvc:7:s;DROP', '', null]) assert.equal(bvMReconhecer(fi(x), cfg), null, String(x));
assert.equal(bvMReconhecer({ ...fi('bvc:7:s'), fromMe: true }, cfg), null);
assert.equal(bvMReconhecer({ acao: 'from_internal', mensagem: { dataJson: 'nao json' } }, cfg), null);
// formato real (E2E 2026-10-20): dataJson e um texto JSON que contem outro texto JSON
assert.equal(bvMReconhecer({ acao: 'from_internal', fromMe: false, mensagem: { body: 'Confirmo', dataJson: JSON.stringify(dj('bvc:7:s')) } }, cfg).mensagem_id, 7);
const st = (t) => ({ acao: 'start', fromMe: false, mensagem: [{ type: 'text', text: t }] });
assert.deepEqual(bvMReconhecer(st(' Confirmo '), cfg), { origem: 'titulo', confirmado: true });
assert.equal(bvMReconhecer(st('Não vou poder'), cfg).confirmado, false);
assert.equal(bvMReconhecer(st('Confirmo sim obrigado'), cfg), null);
assert.equal(bvMReconhecer({ ...st('Confirmo'), mensagem: [{ type: 'text', text: 'Confirmo' }, { type: 'text', text: 'x' }] }, cfg), null);
// texto do cliente com cara de id nao vira id
assert.equal(bvMReconhecer(st('bvc:7:s'), cfg), null);
// "sim" digitado ao lembrete de 24 h (23/11): so a mensagem inteira; o resto segue para o agente
for (const t of ['Sim', 'sim', 'SIM!', 'Simm', ' sim. ', 'Sim 👍', 'Confirmado', 'Confirmado!', 'confirmo', 'confirmo sim', 'Pode confirmar', 'Tá confirmado']) assert.deepEqual(bvMReconhecer(st(t), cfg), { origem: 'titulo', confirmado: true, digitado: true }, t);
assert.deepEqual(bvMReconhecer(st('Confirmo'), cfg), { origem: 'titulo', confirmado: true }); // o titulo exato continua sendo titulo (a rota trata os dois)
// o "nao" fica com o agente (revisao de 24/11: recusa por engano muda a agenda); so o titulo exato da lista recusa em codigo
for (const t of ['Não', 'nao', 'NÃO.', 'Não posso', 'não vou conseguir ir', 'Nao vou poder ir', 'Não, vou', 'Sum', 'Sim, mas vou atrasar', 'sim?', 'Sim às 15h', 'Sim 😡', 'sim да', 'Amanhã não. Eu agendei para quarta feira 25/11', 'ok',
  'Confirmo sim obrigado', 'não quero remarcar, quero cancelar mesmo', 'si', 'да', '', 'sim '.repeat(12)]) assert.equal(bvMReconhecer(st(t), cfg), null, t);

// reconciliacao
const now = '2026-10-20T12:00:00Z';
const it = (id, ini, tel = '988887777') => ({ idAgenda: id, horaInicio: ini, horaFim: ini.replace(/T(\d\d)/, (_, h) => 'T' + String(+h + 1).padStart(2, '0')),
  idStatusAgenda: 2, ddiCelular: '55', celularCliente: `(11) ${tel.slice(0, 5)}-${tel.slice(5)}` });
const cts = [{ id: 1, telefone: '5511988887777' }];
// faltantes: agendamento sem linhas
let rc = bvMReconciliar([it('A', '2026-10-22T14:00:00')], [], cts, now, cfg);
assert.deepEqual(rc.criar.map((x) => x.tipo).sort(), ['confirmacao', 'lembrete', 'pos_atendimento']);
assert.equal(rc.criar[0].contato_id, 1);
// orfa: pendente cujo idAgenda nao existe mais
rc = bvMReconciliar([], [{ id: 9, graces_agendamento_id: 'Z', tipo: 'lembrete', situacao: 'pendente', previsto_para: '2026-10-22T15:00:00Z', inicio: '2026-10-22T14:00:00' }], cts, now, cfg);
assert.deepEqual(rc.cancelar, [{ id: 9, motivo: 'orfa' }]);
// pendente alem da janela de 7 dias nao e orfa (nao veio na consulta)
rc = bvMReconciliar([], [{ id: 9, graces_agendamento_id: 'Z', tipo: 'lembrete', situacao: 'pendente', previsto_para: '2026-11-22T15:00:00Z', inicio: '2026-11-22T14:00:00' }], cts, now, cfg);
assert.deepEqual(rc.cancelar, []);
// ja enviada do mesmo horario nao recria; as demais faltam
const prev = bvMProgramar({ inicio: '2026-10-22T14:00:00', fim: '2026-10-22T15:00:00' }, now, cfg);
const lemb = prev.programar.find((x) => x.tipo === 'lembrete').previsto_para;
rc = bvMReconciliar([it('A', '2026-10-22T14:00:00')], [{ id: 5, graces_agendamento_id: 'A', tipo: 'lembrete', situacao: 'enviada', previsto_para: lemb }], cts, now, cfg);
assert.deepEqual(rc.criar.map((x) => x.tipo).sort(), ['confirmacao', 'pos_atendimento']);
// horario mudou: pendente antiga cancelada e nova criada
rc = bvMReconciliar([it('A', '2026-10-22T16:00:00')], [{ id: 6, graces_agendamento_id: 'A', tipo: 'lembrete', situacao: 'pendente', previsto_para: lemb, inicio: '2026-10-22T14:00:00' }], cts, now, cfg);
assert.deepEqual(rc.cancelar, [{ id: 6, motivo: 'reagendada' }]);
assert.ok(rc.criar.some((x) => x.tipo === 'lembrete'));
// pendente no horario certo: idempotente
rc = bvMReconciliar([it('A', '2026-10-22T14:00:00')], prev.programar.map((p, i) => ({ id: 20 + i, graces_agendamento_id: 'A', tipo: p.tipo, situacao: 'pendente', previsto_para: p.previsto_para, inicio: '2026-10-22T14:00:00' })), cts, now, cfg);
assert.deepEqual([rc.criar, rc.cancelar], [[], []]);
// sem contato / telefone de outro
rc = bvMReconciliar([it('B', '2026-10-22T14:00:00', '977776666')], [], cts, now, cfg);
assert.deepEqual([rc.sem_contato, rc.criar, rc.novos_contatos], [['B'], [], []]);
// 27/11 (PROD: 132 de 189 sem_contato em 7 dias nunca tiveram lembrete a criar): a falha so vale para a entrada com cliente, com
// lembrete a criar e que nao pode virar contato; com criar_contatos (PROD) o celular valido vira contato e nao e falha
{
  const ag = (id, ini, o) => ({ ...it(id, ini, '977776666'), ...o });
  const semCliente = { ddiCelular: undefined, celularCliente: undefined };
  const agenda = [ag('B1', '2026-10-22T14:00:00'), ag('B2', '2026-10-23T09:00:00'), // mesmo telefone: um contato so
    ag('FIXO', '2026-10-22T15:00:00', { celularCliente: '(11) 3333-4444' }), // 12 digitos: vira contato
    ag('SEMDDI', '2026-10-22T14:00:00', { ddiCelular: '' }), ag('SEMCEL', '2026-10-22T14:00:00', { celularCliente: '', nomeCliente: 'Rui' }),
    ag('DDI2X', '2026-10-22T14:00:00', { celularCliente: '5511977776666' }), // 55 repetido: 15 digitos
    ag('AUSENTE', '2026-10-22T14:00:00', { ...semCliente, idStatusAgenda: 7 }), // bloqueio "Prof. Ausente": sem cliente
    ag('SOID', '2026-10-22T14:00:00', { ...semCliente, idCliente: 'c7' }), // cliente so pelo id (sem nome e sem celular): nao e bloqueio
    ag('PASSOU', '2026-10-18T08:00:00', { idStatusAgenda: 6 }), ag('PASSOUSEMCEL', '2026-10-18T08:00:00', { celularCliente: '', nomeCliente: 'Rui' })]; // nada a programar
  const prod = bvMReconciliar(agenda, [], cts, now, { ...cfg, criar_contatos: true });
  assert.deepEqual([prod.novos_contatos, prod.sem_contato, prod.criar], [['5511977776666', '551133334444'], ['SEMDDI', 'SEMCEL', 'DDI2X', 'SOID'], []]);
  const teste = bvMReconciliar(agenda, [], cts, now, cfg); // TESTE: nunca cria contato; registra quem tem cliente e lembrete a criar
  assert.deepEqual([teste.novos_contatos, teste.sem_contato], [[], ['B1', 'B2', 'FIXO', 'SEMDDI', 'SEMCEL', 'DDI2X', 'SOID']]);
  // lembretes que ja existem (agendado pelo agente com outro numero): nada a criar, nem contato nem falha
  const feitas = bvMProgramar({ inicio: '2026-10-22T14:00:00', fim: '2026-10-22T15:00:00' }, now, cfg).programar.map((p, i) => ({ id: 40 + i, graces_agendamento_id: 'B1', tipo: p.tipo, situacao: 'pendente', previsto_para: p.previsto_para, inicio: '2026-10-22T14:00:00' }));
  const ja = bvMReconciliar([agenda[0]], feitas, cts, now, { ...cfg, criar_contatos: true });
  assert.deepEqual([ja.novos_contatos, ja.sem_contato, ja.criar, ja.cancelar], [[], [], [], []]);
  // com o contato criado, a rodada seguinte cria os lembretes
  assert.equal(bvMReconciliar([agenda[0]], [], [...cts, { id: 2, telefone: '5511977776666' }], now, { ...cfg, criar_contatos: true }).criar.length, 3);
}
// serie (M17, migracao 0022): cada ocorrencia da serie ganha as suas linhas, marcadas `recorrente`; sem `cancelar`
const serie = [it('R', '2026-10-21T14:00:00'), it('R', '2026-10-24T14:00:00')];
const progR = (ini) => bvMProgramar({ inicio: ini, fim: ini.replace('14:00', '15:00') }, now, cfg).programar;
rc = bvMReconciliar(serie, [], cts, now, cfg);
assert.deepEqual([rc.criar.length, rc.cancelar, rc.criar.every((x) => x.recorrente === true)], [6, [], true]); // 3 tipos por ocorrencia
assert.deepEqual([...new Set(rc.criar.map((x) => x.horaInicio))].sort(), ['2026-10-21T14:00:00', '2026-10-24T14:00:00']);
assert.equal(bvMReconciliar([it('R', '2026-10-21T14:00:00')], [], cts, now, cfg).criar.some((x) => x.recorrente), false); // uma so na janela: sem marca
// de novo, com as linhas ja pendentes: nada a criar nem cancelar
const linhasR = serie.flatMap((x, k) => progR(x.horaInicio).map((p, i) => ({ id: 100 + k * 10 + i, graces_agendamento_id: 'R', tipo: p.tipo, situacao: 'pendente', previsto_para: p.previsto_para, inicio: x.horaInicio })));
rc = bvMReconciliar(serie, linhasR, cts, now, cfg);
assert.deepEqual([rc.criar, rc.cancelar], [[], []]);
// uma ocorrencia some: so as linhas dela saem (orfa); a outra fica
rc = bvMReconciliar(serie, linhasR.concat([{ id: 900, graces_agendamento_id: 'R', tipo: 'lembrete', situacao: 'pendente', previsto_para: '2026-10-26T15:00:00Z', inicio: '2026-10-26T14:00:00' }]), cts, now, cfg);
assert.deepEqual(rc.cancelar, [{ id: 900, motivo: 'orfa' }]);
// ida e volta (achado 1): a linha `reagendada` do horario original nao impede recriar o lembrete quando o horario volta
{
  const prog = progR('2026-10-22T14:00:00');
  const velhas = prog.map((p, i) => ({ id: 300 + i, graces_agendamento_id: 'V', tipo: p.tipo, situacao: 'cancelada', motivo: 'reagendada', previsto_para: p.previsto_para, inicio: '2026-10-22T14:00:00' }));
  assert.equal(bvMReconciliar([it('V', '2026-10-22T14:00:00')], velhas, cts, now, cfg).criar.length, 3);
  assert.equal(bvMReconciliar([it('V', '2026-10-22T14:00:00')], velhas.map((l) => ({ ...l, motivo: 'orfa' })), cts, now, cfg).criar.length, 0); // outro motivo continua bloqueando
  // uma ocorrencia viva e a linha de outra fora da janela: nao cancela (nao e desta rodada)
  assert.deepEqual(bvMReconciliar([it('V', '2026-10-22T14:00:00')], [{ id: 1, graces_agendamento_id: 'V', tipo: 'lembrete_dia', situacao: 'pendente', previsto_para: '2026-12-01T12:00:00Z', inicio: '2026-12-01T14:00:00' }], cts, now, cfg).cancelar, []);
}
// a mesma ocorrencia repetida na resposta entra uma vez so (o upsert recusa duas linhas da mesma chave)
rc = bvMReconciliar([it('A', '2026-10-22T14:00:00'), it('A', '2026-10-22T14:00:00')], [], cts, now, cfg);
assert.deepEqual(rc.criar.map((x) => x.tipo).sort(), ['confirmacao', 'lembrete', 'pos_atendimento']);
// mesmo inicio com outro previsto_para: so criar (o upsert substitui a linha da mesma chave), sem cancelar
rc = bvMReconciliar([it('A', '2026-10-22T14:00:00')], [{ id: 7, graces_agendamento_id: 'A', tipo: 'lembrete', situacao: 'pendente', previsto_para: '2026-10-22T14:30:00Z', inicio: '2026-10-22T14:00:00' }], cts, now, cfg);
assert.deepEqual([rc.cancelar, rc.criar.some((x) => x.tipo === 'lembrete')], [[], true]);
// nono digito: contato de 12 digitos casa com a agenda de 13 e o inverso; fixo nao ganha o 9; com dois contatos vale o primeiro da lista
rc = bvMReconciliar([it('A', '2026-10-22T14:00:00')], [], [{ id: 3, telefone: '551188887777' }], now, cfg);
assert.deepEqual(rc.criar.map((x) => x.contato_id), [3, 3, 3]);
rc = bvMReconciliar([{ ...it('A', '2026-10-22T14:00:00'), ddiCelular: '55', celularCliente: '(11) 8888-7777' }], [], [{ id: 4, telefone: '5511988887777' }], now, cfg);
assert.equal(rc.criar.length, 3); // agenda sem o 9, contato com 13
rc = bvMReconciliar([it('A', '2026-10-22T14:00:00')], [], [{ id: 3, telefone: '551188887777' }, { id: 4, telefone: '5511988887777' }], now, cfg);
assert.deepEqual([...new Set(rc.criar.map((x) => x.contato_id))], [3]);
rc = bvMReconciliar([{ ...it('F', '2026-10-22T14:00:00'), celularCliente: '(11) 3333-4444' }], [], [{ id: 5, telefone: '5511933334444' }], now, cfg);
assert.deepEqual([rc.criar, rc.sem_contato], [[], ['F']]); // fixo de 10 digitos nao vira celular
console.log('mensagens.test.js ok');

// decisao do envio
{
  const { bvMDecidir, bvMDia, bvMTemplate } = require('../workflows/shared/mensagens.js');
  assert.equal(bvMDia('2026-10-22T14:00:00'), 'quinta-feira (22/10)');
  assert.equal(bvMTemplate('Oi {x} {y}!', { x: 'a' }), 'Oi a !');
  const T = '1cee';
  const c2 = { ...cfg, textos: { confirmacao: 'Confirma {servico} com {barbeiro}, {dia} às {hora}?', lembrete: 'L {hora}', pos: 'P {servico}' },
    teste: { testeId: T, escrita: ['+55 11 99999-8888'] } };
  const lin = { id: 7, tipo: 'confirmacao', graces_agendamento_id: 'A', id_profissional: T, inicio: '2026-10-22T14:00:00', telefone: '5511999998888',
    dados: { servico: 'Corte', barbeiro: 'Zé' }, handoff_aberto: false };
  const ag = (o) => ({ status: 200, body: [{ idAgenda: 'A', horaInicio: '2026-10-22T14:00:00', idStatusAgenda: 2, ...o }] });
  let d = bvMDecidir(lin, ag(), c2);
  assert.equal(d.acao, 'enviar');
  assert.equal(d.tipo_msg, 'lista');
  assert.equal(d.texto, 'Confirma Corte com Zé, quinta-feira (22/10) às 14:00?');
  assert.deepEqual(d.req.body.body.List.map((x) => x.RowId), ['bvc:7:s', 'bvc:7:n']);
  assert.equal(bvMDecidir({ ...lin, tipo: 'lembrete' }, ag({ idStatusAgenda: 3 }), c2).req.path, '/api/messages/send');
  assert.equal(bvMDecidir(lin, null, c2).acao, 'enviar'); // sem cliente: nao revalida
  // revalidacao
  assert.deepEqual(bvMDecidir(lin, { status: 200, body: [] }, c2), { acao: 'cancelar', motivo: 'orfa' });
  assert.equal(bvMDecidir(lin, ag({ horaInicio: '2026-10-22T15:00:00' }), c2).motivo, 'orfa');
  assert.equal(bvMDecidir(lin, ag({ idStatusAgenda: 3 }), c2).motivo, 'status_3');
  assert.equal(bvMDecidir({ ...lin, tipo: 'lembrete' }, ag({ idStatusAgenda: 3 }), c2).acao, 'enviar'); // lembrete nao exige status 2
  // item 11 (owner, 2026-10-20: "Cancelar os dois"): apos "Nao vou poder" (status 10) lembrete e pos nao saem
  assert.deepEqual(bvMDecidir({ ...lin, tipo: 'lembrete' }, ag({ idStatusAgenda: 10 }), c2), { acao: 'cancelar', motivo: 'recusada' });
  assert.deepEqual(bvMDecidir({ ...lin, tipo: 'pos_atendimento' }, ag({ idStatusAgenda: 10 }), c2), { acao: 'cancelar', motivo: 'recusada' });
  // item 7: recorrente (mesmo idAgenda em varias ocorrencias): vale a ocorrencia do inicio, nao a primeira
  const rec = { status: 200, body: [{ idAgenda: 'A', horaInicio: '2026-10-15T14:00:00', idStatusAgenda: 3 }, { idAgenda: 'A', horaInicio: '2026-10-22T14:00:00', idStatusAgenda: 2 }] };
  assert.equal(bvMDecidir(lin, rec, c2).acao, 'enviar');
  // item 6: linha sem graces_cliente_id revalidada pela /agenda/completa do dia (por profissional)
  const comp = (o) => ({ status: 200, body: [{ idProfissional: T, apelido: 'Zé ', agendamentos: [{ idAgenda: 'A', horaInicio: '2026-10-22T14:00:00', idStatusAgenda: 2, ...o }] }] });
  assert.equal(bvMDecidir(lin, comp(), c2).acao, 'enviar');
  assert.equal(bvMDecidir(lin, comp({ idAgenda: 'B' }), c2).motivo, 'orfa');
  assert.equal(bvMDecidir(lin, comp({ idStatusAgenda: 3 }), c2).motivo, 'status_3');
  assert.equal(bvMDecidir({ ...lin, tipo: 'pos_atendimento' }, ag({ idStatusAgenda: 9 }), c2).motivo, 'status_9');
  for (const r of [{ status: 0 }, { status: 500, body: {} }, { status: 200, body: {} }]) assert.equal(bvMDecidir(lin, r, c2).acao, 'adiar');
  // trava de TESTE e handoff
  assert.equal(bvMDecidir({ ...lin, id_profissional: 'real' }, ag(), c2).motivo, 'fora_do_teste');
  assert.equal(bvMDecidir({ ...lin, telefone: '5511000000000' }, ag(), c2).motivo, 'fora_da_lista');
  assert.equal(bvMDecidir({ ...lin, handoff_aberto: true }, ag(), c2).acao, 'adiar');
}
console.log('mensagens.test.js (decisao) ok');

// bv-confirmacao
{
  const { bvMConfNormalizar: N, bvMConfEscolher: E, bvMConfAvaliar: A, bvMConfTexto: X } = require('../workflows/shared/mensagens.js');
  assert.deepEqual(N({ contato_id: 5, origem: 'id', confirmado: 'true', mensagem_id: '9' }), { ok: true, contato_id: '5', origem: 'id', confirmado: true, mensagem_id: '9' });
  assert.equal(N({ contato_id: 5, origem: 'titulo', confirmado: false }).mensagem_id, null);
  for (const r of [{}, { contato_id: 'x', origem: 'id', confirmado: true, mensagem_id: 1 }, { contato_id: 1, origem: 'x', confirmado: true },
    { contato_id: 1, origem: 'id', confirmado: true }, { contato_id: 1, origem: 'agente', confirmado: 'sim', mensagem_id: 1 },
    { contato_id: 1, origem: 'id', confirmado: true, mensagem_id: '1; DROP' }]) assert.equal(N(r).ok, false, JSON.stringify(r));
  const T = '1cee', cfg2 = { testeId: T };
  const row = (o) => ({ id: 3, situacao: 'enviada', resposta: null, id_profissional: T, futuro: true, repetidas: 0, inicio: '2026-10-22T14:00:00', ...o });
  assert.equal(E([row()], { mensagem_id: null }, cfg2).acao, 'claim');
  assert.equal(E([row(), row({ id: 4 })], { mensagem_id: null }, cfg2).code, 'ambigua'); // 2 abertas sem id: pede para escolher
  // PROD, 27/11: confirmacao digitada com 2 abertas vale para a mais recente (a primeira de rows); nada muda na recusa sem id, na
  // trava de teste e no gemeo do toque ja respondido
  const sim = { origem: 'titulo', confirmado: true, mensagem_id: null };
  const s2 = E([row({ id: 4 }), row()], sim, cfg2);
  assert.deepEqual([s2.acao, s2.row.id], ['claim', 4]);
  assert.equal(E([row({ id: 4 }), row()], { ...sim, confirmado: false }, cfg2).code, 'ambigua');
  assert.equal(E([row({ id: 4, id_profissional: 'real' }), row()], sim, cfg2).code, 'fora_do_teste');
  assert.equal(E([row({ id: 4 }), row(), row({ id: 5, resposta: 'confirmada', recente: true })], sim, cfg2).code, 'repetida');
  // item 1: o from_internal (id) do mesmo toque ja respondeu B; o titulo nao pode confirmar A (a unica aberta que sobrou)
  assert.deepEqual(E([row(), row({ id: 4, resposta: 'confirmada', recente: true })], { mensagem_id: null }, cfg2).code, 'repetida');
  assert.equal(E([row(), row({ id: 4, resposta: 'confirmada', recente: false })], { mensagem_id: null }, cfg2).row.id, 3);
  // item 3: enviada encerrada por cancelar/remarcar (motivo preenchido): lista antiga = desatualizada, sem claim
  assert.equal(E([row({ motivo: 'cancelada_agente' })], { mensagem_id: '3' }, cfg2).code, 'desatualizada');
  assert.equal(E([row({ motivo: 'reagendada' })], { mensagem_id: null }, cfg2).code, 'desatualizada');
  assert.equal(E([row(), row({ id: 4 })], { mensagem_id: '4' }, cfg2).row.id, 4);
  assert.equal(E([], { mensagem_id: null }, cfg2).code, 'desatualizada');
  assert.equal(E([row()], { mensagem_id: '99' }, cfg2).code, 'desatualizada'); // id de outro contato nao esta em rows
  assert.equal(E([row({ situacao: 'cancelada' })], { mensagem_id: '3' }, cfg2).code, 'desatualizada');
  assert.equal(E([row({ futuro: false })], { mensagem_id: '3' }, cfg2).code, 'desatualizada');
  assert.equal(E([row({ resposta: 'confirmada' })], { mensagem_id: '3' }, cfg2).code, 'repetida');
  assert.equal(E([row({ id_profissional: 'real' })], { mensagem_id: '3' }, cfg2).code, 'fora_do_teste');
  // 16/12: envio incerto (HTTP 0) cuja lista chegou. O toque com id prova a entrega e vale (confirmar ou recusar); titulo e sim digitado
  // nao provam e seguem desatualizada. Incerta encerrada pela remarcacao (motivo trocado), passada ou outra falha de envio: desatualizada.
  const incerta = row({ situacao: 'falhou', motivo: 'incerto' });
  assert.deepEqual([E([incerta], { mensagem_id: '3', confirmado: true }, cfg2).acao, E([incerta], { mensagem_id: '3', confirmado: false }, cfg2).acao], ['claim', 'claim']);
  assert.equal(E([incerta], sim, cfg2).code, 'desatualizada');
  assert.equal(E([incerta], { ...sim, digitado: true }, cfg2).code, 'desatualizada');
  for (const o of [{ motivo: 'reagendada' }, { motivo: 'recusada_canal' }, { futuro: false }, { id_profissional: 'real' }]) {
    assert.notEqual(E([{ ...incerta, ...o }], { mensagem_id: '3', confirmado: true }, cfg2).acao, 'claim', JSON.stringify(o));
  }
  // Graces
  // 200 com sucesso:false (08/12) nao confirma nem recusa nada; sem corpo ou com sucesso:true segue como antes
  assert.deepEqual(A(200, 0, true, { sucesso: false }), { code: 'falhou', status: 200 });
  assert.deepEqual(A(200, 0, false, { sucesso: false }), { code: 'falhou', status: 200 });
  assert.deepEqual(A(200, 0, true, { sucesso: true }), { code: 'confirmada' });
  assert.deepEqual([require('../workflows/shared/mensagens.js').bvMSucesso({ status: 200, body: { sucesso: false } }), require('../workflows/shared/mensagens.js').bvMSucesso({ status: 200, body: [] }), require('../workflows/shared/mensagens.js').bvMSucesso({ status: 409 })], [false, true, false]);
  assert.deepEqual(A(200, 0, true), { code: 'confirmada' });
  // item 4: 409 nao e sucesso as cegas: conferir o status por GET
  assert.deepEqual(A(409, 0, true), { code: 'conferir' });
  assert.deepEqual(A(409, 0, false), { code: 'conferir' });
  const { bvMConfConferir: C, bvMConfReq: Q, bvMTituloRota: R } = require('../workflows/shared/mensagens.js');
  // rota do "sim" ao lembrete de 24 h: confirmacao aberta, sem proposta pendente e o lembrete como a ultima coisa dita pela barbearia
  const dg = { digitado: true, sim: true };
  assert.equal(R({ ...dg, abertas: '1', propostas: '0', lembrete_ultimo: true, recentes: '0' }), 'consumir');
  assert.equal(R({ ...dg, abertas: 2, propostas: 0, lembrete_ultimo: 'true' }), 'consumir'); // 2 abertas: o bv-confirmacao confirma a mais recente
  for (const e of [{ abertas: 1, propostas: 0, lembrete_ultimo: false }, { abertas: 1, propostas: 1, lembrete_ultimo: true }, { abertas: 0, propostas: 0, lembrete_ultimo: true },
    { abertas: 0, propostas: 0, recentes: 3 }, {}]) assert.equal(R({ ...e, ...dg }), 'agente', JSON.stringify(e));
  // 27/11: o lembrete de 24 h voltou a sair em lista; o "sim" digitado logo depois dela tambem confirma (a lista e a ultima saida)
  assert.equal(R({ ...dg, abertas: 1, propostas: 0, lembrete_ultimo: false, ultima_lista: true }), 'consumir');
  assert.equal(R({ ...dg, abertas: 1, propostas: 1, lembrete_ultimo: false, ultima_lista: true }), 'agente'); // proposta pendente: o sim e do agente
  // o titulo exato: recentes, ou aberta + lista como ultima saida, como antes; "Confirmo" escrito a mao depois do lembrete de 24 h tambem confirma
  assert.equal(R({ sim: true, abertas: 1, propostas: 0, ultima_lista: true, lembrete_ultimo: false }), 'consumir');
  assert.equal(R({ sim: true, abertas: 1, propostas: 0, ultima_lista: false, lembrete_ultimo: true }), 'consumir');
  assert.equal(R({ sim: false, abertas: 1, propostas: 0, ultima_lista: false, lembrete_ultimo: true }), 'agente'); // "Nao vou poder" sem a lista: agente
  assert.equal(R({ sim: false, abertas: 1, propostas: 0, ultima_lista: true }), 'consumir');
  assert.equal(R({ recentes: 1 }), 'consumir');
  // P8b: a contagem de propostas da recepcao segue a janela propria de 30 min (sim_lembrete_janela_min), nao a validade de 120: proposta de
  // 10 min + lembrete depois + "sim" vai ao agente (propostas = 1); proposta de 45 min fora da janela (propostas = 0) + lembrete como a ultima coisa dita + "sim" e presenca
  assert.equal(R({ ...dg, abertas: 1, propostas: 1, lembrete_ultimo: true }), 'agente');
  assert.equal(R({ ...dg, abertas: 1, propostas: 0, lembrete_ultimo: true }), 'consumir');
  assert.equal(R({}), 'agente'); // consulta com erro (linha vazia)
  const lr = { graces_agendamento_id: 'A', inicio: '2026-10-22T14:00:00' };
  const g = (st, o) => ({ status: 200, body: [{ idAgenda: 'A', horaInicio: '2026-10-22T14:00:00', idStatusAgenda: st, ...o }] });
  assert.equal(C(g(3), lr, true).code, 'confirmada');
  assert.equal(C(g(10), lr, false).code, 'recusada');
  // 27/11 (medido na Graces): quem recusou e remarcou segue com status 10 e a API responde 409 ao confirmar; com o agendamento do
  // lembrete de pe (mesmo id e mesmo inicio) a confirmacao vale. Outro horario, outro id, ausente ou outro status: desatualizada
  assert.equal(C(g(10), lr, true).code, 'confirmada');
  assert.equal(C(g(10, { horaInicio: '2026-10-22T15:00:00' }), lr, true).code, 'desatualizada');
  assert.equal(C(g(10, { idAgenda: 'B' }), { ...lr, graces_cliente_id: 'c1' }, true).code, 'desatualizada');
  assert.equal(C({ status: 200, body: [] }, { ...lr, graces_cliente_id: 'c1' }, true).code, 'desatualizada');
  for (const st of [2, 9]) assert.equal(C(g(st), lr, true).code, 'desatualizada', String(st));
  assert.equal(C(g(3), lr, false).code, 'desatualizada'); // divergente
  assert.equal(C(g(3, { horaInicio: '2026-10-22T15:00:00' }), lr, true).code, 'desatualizada');
  assert.equal(C({ status: 200, body: [{ idProfissional: 'p', agendamentos: [{ idAgenda: 'A', horaInicio: '2026-10-22T14:00:00', idStatusAgenda: 3 }] }] }, lr, true).code, 'confirmada'); // /completa
  assert.equal(C({ status: 0 }, lr, true).code, 'falhou');
  assert.equal(C({ status: 500, body: {} }, lr, true).code, 'falhou');
  // item 7: `data` so em recorrente
  assert.deepEqual(Q('A', { inicio: '2026-10-22T14:00:00', dados: {} }, true), { idAgenda: 'A', confirmado: true });
  assert.deepEqual(Q('A', { inicio: '2026-10-22T14:00:00', dados: { recorrente: true } }, false), { idAgenda: 'A', confirmado: false, data: '2026-10-22' });
  // itens 1 e 5: rota do titulo na recepcao
  assert.equal(R({ abertas: 0, recentes: 1, propostas: 1, ultima_lista: false }), 'consumir'); // gemeo do toque ja respondido: nunca vai ao agente
  assert.equal(R({ abertas: 2, recentes: 0, propostas: 0, ultima_lista: true }), 'consumir'); // 2 abertas: espera o id
  assert.equal(R({ abertas: 1, recentes: 0, propostas: 1, ultima_lista: true }), 'agente'); // proposta pendente: "Confirmo" e do agente
  assert.equal(R({ abertas: 1, recentes: 0, propostas: 0, ultima_lista: false }), 'agente'); // ultima saida nao foi a lista
  assert.equal(R({ abertas: '0', recentes: '0', propostas: '0', ultima_lista: 'true' }), 'agente');
  assert.deepEqual(A(0, 0, true), { code: 'retry', espera_s: 1 });
  assert.deepEqual(A(503, 1, true), { code: 'retry', espera_s: 5 });
  assert.equal(A(503, 2, true).code, 'falhou');
  assert.deepEqual(A(400, 0, true), { code: 'retry', espera_s: 1, com_data: true }); // recorrente sem `data` (PROD, 16/11): tenta de novo com a data
  assert.equal(A(400, 1, true).code, 'falhou');
  // textos
  const tx = { confirmacao_ok: 'ok {dia} {hora}', confirmacao_recusada: 'r', confirmacao_repetida: 'rep', confirmacao_desatualizada: 'd', confirmacao_falhou: 'f' };
  assert.equal(X('confirmada', row(), 'id', tx, 2), 'ok quinta-feira (22/10) 14:00');
  assert.equal(X('repetida', row({ repetidas: 1 }), 'id', tx, 2), 'rep');
  assert.equal(X('repetida', row({ repetidas: 2 }), 'id', tx, 2), ''); // teto
  assert.equal(X('repetida', row(), 'titulo', tx, 2), ''); // dedupe do mesmo toque
  assert.equal(X('ambigua', row(), 'id', tx, 2), '');
  assert.equal(X('ambigua', row(), 'titulo', { ...tx, confirmacao_escolher: 'esc' }, 2), 'esc'); // titulo com 2+ abertas e sem id
  // item 2: prompt das confirmacoes independe de sessao nova; recusa vale pela recencia do proprio `em`
  const { bvMPromptConfirmacoes: P } = require('../workflows/shared/mensagens.js');
  const agora = Date.parse('2026-10-21T21:30:00Z'), id = (x) => x;
  const ctx = { confirmacoes: [{ id: 9, servico: 'Corte', barbeiro: 'Zé', inicio: '2026-10-22T14:00:00' }], pedido: { confirmacao_recusada: { idAgenda: 'A', em: '2026-10-21T21:00:00Z' } } };
  assert.match(P(ctx, agora, 120, id), /id=9 \(Corte com Zé, quinta-feira \(22\/10\) às 14:00\)/);
  assert.match(P(ctx, agora, 120, id), /não vai poder comparecer ao agendamento A/);
  assert.doesNotMatch(P(ctx, agora + 3 * 3600000, 120, id), /não vai poder/); // recusa antiga some
  assert.equal(P({}, agora, 120, id), '');
  // lembrete de 1 hora que acabou de sair: o "sim" solto responde a ele; com confirmacao aberta vale a confirmacao
  const lh = { servico: 'Corte', inicio: '2026-10-21T19:30:00' };
  assert.match(P({ lembrete_hora: lh }, agora, 120, id, true), /Lembrete enviado pela barbearia há pouco \(dado\): Corte, hoje às 19:30\. O lembrete não pede resposta/);
  assert.match(P({ lembrete_hora: { inicio: lh.inicio } }, agora, 120, id, true), /\(dado\): horário, hoje às 19:30/);
  assert.doesNotMatch(P({ ...ctx, lembrete_hora: lh }, agora, 120, id, true), /Lembrete enviado/);
  assert.equal(P({ lembrete_hora: lh }, agora, 120, id), ''); // conversa em andamento: o "sim" e da ultima pergunta do agente
}
console.log('mensagens.test.js (confirmacao) ok');

// Lembretes no Chat Master (owner, 2026-11-15): 24 h e 1 h antes, espelhados no modulo de Agendamentos com o minimo de chamadas
{
  const m = require('../workflows/shared/mensagens.js');
  const LEM = [{ tipo: 'lembrete_dia', antes_min: 1440 }, { tipo: 'lembrete_hora', antes_min: 60 }];
  const agora = '2026-11-20T12:00:00Z'; // 09:00 em SP
  let p = m.bvMProgramar({ inicio: '2026-11-22T14:00:00', fim: '2026-11-22T14:40:00' }, agora, { lembretes: LEM });
  assert.deepEqual(p.programar, [{ tipo: 'lembrete_dia', previsto_para: '2026-11-21T17:00:00.000Z' }, { tipo: 'lembrete_hora', previsto_para: '2026-11-22T16:00:00.000Z' }]);
  p = m.bvMProgramar({ inicio: '2026-11-20T15:00:00' }, agora, { lembretes: LEM }); // corte daqui a 6 h: so o de 1 h antes
  assert.deepEqual([p.programar.map((x) => x.tipo), p.ignorar.map((x) => x.tipo)], [['lembrete_hora'], ['lembrete_dia']]);
  const textos = { lembrete_dia: 'Oi, {nome}! Amanhã às {hora}, {servico} com {barbeiro}.', lembrete_hora: 'Oi, {nome}! Às {hora}.' };
  assert.equal(m.bvMTextoDe({ tipo: 'lembrete_dia', inicio: '2026-11-22T14:00:00', dados: { nome: 'Paulo Sudre', servico: 'corte adulto', barbeiro: 'Pedro' } }, textos), 'Oi, Paulo! Amanhã às 14:00, corte adulto com Pedro.');
  assert.equal(m.bvMTextoDe({ tipo: 'lembrete_hora', inicio: '2026-11-22T14:00:00', dados: {} }, textos), 'Oi! Às 14:00.');
  const cfg = { textos, user_id: '234', wid: '159', retentativas_min: [1, 5, 15] };
  const linha = (o) => ({ id: 1, tipo: 'lembrete_hora', situacao: 'pendente', previsto_para: '2026-11-22T16:00:00.000Z', inicio: '2026-11-22T14:00:00', dados: { nome: 'Paulo', servico: 'corte', barbeiro: 'Pedro' }, canal_id: null, contato_id: 7, telefone: '+5511967296849', contato_canal_id: 236429, ticket_id: 172345, ...o });
  { // Lembrete de 24 h com lista (owner, 2026-11-27): nao e agendado no Chat Master; na hora dele a lista sai daqui
    const cl = { ...cfg, fila: '107', botao: 'Ver opções', topo: 'Escolha uma das opções', titulo_sim: 'Confirmo', titulo_nao: 'Não vou poder', atraso_max_min: 30, antecedencia_min_s: 120 };
    const dia = (o) => linha({ id: 5, tipo: 'lembrete_dia', previsto_para: '2026-11-21T17:00:00.000Z', inicio: '2026-11-22T14:00:00', ...o });
    const plano = (o, quando) => m.bvMSincPlano([dia(o)], new Date(quando), cl)[0];
    // antes da hora: contato e ticket prontos -> dorme ate a hora; nada e criado no agendador
    let pl = plano({}, '2026-11-21T10:00:00Z');
    assert.deepEqual([pl.acao, pl.req, pl.previsto_para], ['aguardar', undefined, '2026-11-21T17:00:00.000Z']);
    assert.deepEqual(m.bvMSincResultado(pl, 200, null, 0, cl, agora), { id: 5, proxima: '2026-11-21T17:00:00.000Z' });
    assert.equal(plano({}, '2026-11-21T16:59:00Z').acao, 'aguardar'); // dentro da folga do agendador: espera, nao cancela
    // sem contato ou sem ticket no Chat Master: a preparacao e a mesma de antes
    assert.equal(plano({ contato_canal_id: null }, '2026-11-21T10:00:00Z').acao, 'buscar_contato');
    assert.equal(plano({ ticket_id: null }, '2026-11-21T10:00:00Z').acao, 'buscar_ticket');
    // na hora: a lista, com os ids que a recepcao ja reconhece
    pl = plano({}, '2026-11-21T17:00:30Z');
    assert.equal(pl.acao, 'enviar_lista');
    assert.deepEqual(pl.req, { m: 'POST', path: '/api/messages/whatsmeow/sendListPRO', body: { number: '5511967296849', openTicket: '0', queueId: '107', whatsappId: '159',
      body: { Desc: 'Oi, Paulo! Amanhã às 14:00, corte com Pedro.', ButtonText: 'Ver opções', TopText: 'Escolha uma das opções', List: [{ RowId: 'bvc:5:s', title: 'Confirmo', desc: '' }, { RowId: 'bvc:5:n', title: 'Não vou poder', desc: '' }] } } });
    assert.deepEqual(m.bvMReconhecer({ acao: 'from_internal', mensagem: { dataJson: JSON.stringify({ rawData: { event: { Message: { listResponseMessage: { singleSelectReply: { selectedRowID: pl.req.body.body.List[0].RowId } } } } } }) } }, cl),
      { origem: 'id', mensagem_id: 5, confirmado: true, stanza: null });
    assert.deepEqual(m.bvMSincResultado(pl, 200, {}, 0, cl, agora), { id: 5, situacao: 'enviada', lista_texto: 'Oi, Paulo! Amanhã às 14:00, corte com Pedro.' });
    // falha de envio repete pela politica de sempre; sem resposta nunca reenvia
    let rf = m.bvMSincResultado(pl, 500, {}, 0, cl, agora);
    assert.deepEqual([rf.falhou, rf.situacao, rf.tentativas, rf.code, rf.operacao, !!rf.proxima, rf.lista_texto], [true, 'pendente', 1, 'HTTP_500', 'enviar_lista', true, undefined]);
    rf = m.bvMSincResultado(pl, 0, null, 0, cl, agora);
    assert.deepEqual([rf.situacao, rf.motivo, rf.proxima], ['falhou', 'incerto', null]);
    // sem contato no Chat Master na hora: a lista sai pelo numero assim mesmo; atraso alem do limite nao envia
    assert.equal(plano({ contato_canal_id: null, ticket_id: null }, '2026-11-21T17:10:00Z').acao, 'enviar_lista');
    assert.equal(plano({}, '2026-11-21T17:31:00Z').acao, 'ja_passou');
    // linha que ja tinha o agendamento de texto no Chat Master segue como estava (transicao sem migracao)
    assert.equal(plano({ canal_id: '99' }, '2026-11-21T17:00:30Z').acao, 'enviada');
    // revisao de 27/11 -- transicao: ja agendado como texto e relido antes da hora (remarcacao, segundo servico): apaga, nao atualiza
    pl = plano({ canal_id: '99', canal_previsto_para: '2026-11-21T17:00:00.000Z', canal_texto: 'Oi, Paulo! ... É só responder SIM para confirmar ou NÃO se não puder vir.' }, '2026-11-21T10:00:00Z');
    assert.deepEqual([pl.acao, pl.req], ['apagar', { m: 'POST', path: '/api/schedules/delete', body: { scheduleId: '99' } }]);
    assert.deepEqual(m.bvMSincResultado(pl, 200, {}, 0, cl, agora), { id: 5, limpar_canal: true }); // sem canal: a rodada seguinte cai na lista
    // preparo do contato que ja falhou duas vezes nao e mais tentado: a lista sai pelo numero na hora
    assert.equal(plano({ contato_canal_id: null, tentativas: 2 }, '2026-11-21T10:00:00Z').acao, 'aguardar');
    assert.equal(plano({ contato_canal_id: null, tentativas: 1 }, '2026-11-21T10:00:00Z').acao, 'buscar_contato');
    // contato @lid sem cadastro no Chat Master: espera e envia pelo @lid (antes era cancelado como sem_contato)
    assert.equal(plano({ telefone: '123@lid', contato_canal_id: null, ticket_id: null }, '2026-11-21T10:00:00Z').acao, 'aguardar');
    pl = plano({ telefone: '123@lid', contato_canal_id: null, ticket_id: null }, '2026-11-21T17:00:30Z');
    assert.deepEqual([pl.acao, pl.req.body.number], ['enviar_lista', '123@lid']);
    assert.equal(m.bvMSincPlano([linha({ telefone: '123@lid', contato_canal_id: null })], agora, cl)[0].acao, 'sem_contato'); // o de 1 hora segue como era
    // o lembrete de 1 hora continua no agendador
    assert.equal(m.bvMSincPlano([linha()], agora, cl)[0].acao, 'criar');
    console.log('mensagens.test.js lembrete de 24 h com lista ok');
  }
  // criar: payload medido na API (fuso de SP, userId do agente, sem abrir ticket)
  let [a] = m.bvMSincPlano([linha()], agora, cfg);
  assert.equal(a.acao, 'criar');
  assert.deepEqual(a.req, { m: 'POST', path: '/api/schedules', body: { body: 'Oi, Paulo! Às 14:00.', sendAt: '2026-11-22T13:00', contactId: '236429', userId: '234', openTicket: '0', queueId: '0', whatsappId: '159', repetir: '0', repetirTodo: '0', quantasVezes: '0' } });
  assert.deepEqual(m.bvMSincResultado(a, 200, { id: 2423 }, 0, cfg, agora), { id: 1, canal_id: '2423', canal_previsto_para: '2026-11-22T16:00:00.000Z', canal_texto: 'Oi, Paulo! Às 14:00.' });
  // ja sincronizado e igual: nenhuma chamada; mudou o horario (remarcou): PUT, nunca apagar e criar
  const sinc = { canal_id: '2423', canal_previsto_para: '2026-11-22T16:00:00.000Z', canal_texto: 'Oi, Paulo! Às 14:00.' };
  assert.equal(m.bvMSincPlano([linha(sinc)], agora, cfg)[0].acao, 'nada');
  [a] = m.bvMSincPlano([linha({ ...sinc, previsto_para: '2026-11-22T17:00:00.000Z', inicio: '2026-11-22T15:00:00' })], agora, cfg);
  assert.deepEqual([a.acao, a.req.m, a.req.path, a.req.body], ['atualizar', 'PUT', '/api/schedules/2423', { body: 'Oi, Paulo! Às 15:00.', sendAt: '2026-11-22 14:00' }]);
  assert.equal(m.bvMSincResultado(a, 404, {}, 0, cfg, agora).limpar_canal, true); // apagado na tela: recria na proxima
  // cancelado: apaga no Chat Master; ja passou: so solta o id; horario chegou: marca enviada sem chamada
  [a] = m.bvMSincPlano([linha({ ...sinc, situacao: 'cancelada' })], agora, cfg);
  assert.deepEqual(a.req, { m: 'POST', path: '/api/schedules/delete', body: { scheduleId: '2423' } });
  assert.equal(m.bvMSincResultado(a, 200, { message: 'Schedule deleted' }, 0, cfg, agora).limpar_canal, true);
  assert.equal(m.bvMSincPlano([linha({ ...sinc, situacao: 'cancelada', previsto_para: '2026-11-20T11:00:00Z' })], agora, cfg)[0].acao, 'liberar');
  assert.equal(m.bvMSincPlano([linha({ ...sinc, previsto_para: '2026-11-20T11:59:00Z' })], agora, cfg)[0].acao, 'enviada');
  assert.equal(m.bvMSincPlano([linha({ previsto_para: '2026-11-20T12:01:00Z' })], agora, cfg)[0].acao, 'ja_passou'); // em cima da hora: nao cria
  // contato: busca pelo numero uma vez por contato na rodada; vazio = nao existe -> cria na proxima
  const semId = [linha({ contato_canal_id: null }), linha({ id: 2, tipo: 'lembrete_dia', previsto_para: '2026-11-21T17:00:00.000Z', contato_canal_id: null })];
  const pl = m.bvMSincPlano(semId, agora, cfg);
  assert.deepEqual(pl.map((x) => x.acao), ['buscar_contato', 'aguardar_contato']);
  assert.deepEqual(pl[0].req, { m: 'GET', path: '/api/contacts/single', body: { number: '5511967296849' } });
  assert.deepEqual(m.bvMSincResultado(pl[0], 200, { 236429: { id: 236429, name: 'P' } }, 0, cfg, agora), { id: 1, contato_id: 7, contato_canal_id: 236429 });
  assert.equal(m.bvMSincResultado(pl[0], 200, {}, 0, cfg, agora).contato_canal_id, 0);
  [a] = m.bvMSincPlano([linha({ contato_canal_id: 0 })], agora, cfg);
  assert.deepEqual(a.req, { m: 'POST', path: '/api/contacts', body: { name: 'Paulo', number: '5511967296849' } });
  assert.equal(m.bvMSincPlano([linha({ contato_canal_id: null, telefone: '123@lid' })], agora, cfg)[0].acao, 'sem_contato');
  // criar contato: id vem em existingContact (ja existia) ou direto; 2xx sem id = falha visivel (nunca repete em silencio)
  assert.equal(m.bvMSincResultado(a, 200, { alreadyExists: true, existingContact: { id: 236429 } }, 0, cfg, agora).contato_canal_id, 236429);
  assert.equal(m.bvMSincResultado(a, 200, { id: 9001 }, 0, cfg, agora).contato_canal_id, 9001);
  const sid = m.bvMSincResultado(a, 200, { message: 'ok' }, 0, cfg, agora);
  assert.deepEqual([sid.falhou, sid.code], [true, 'SEM_ID']);
  // contato sem ticket (cliente do balcao): ticket atrelado antes do lembrete, uma vez por contato
  // ticket: antes de criar, verifica se ja existe um nesta conexao (owner, 2026-11-15)
  const tk = m.bvMSincPlano([linha({ ticket_id: null }), linha({ id: 2, tipo: 'lembrete_dia', previsto_para: '2026-11-21T17:00:00.000Z', ticket_id: null })], agora, cfg);
  assert.deepEqual(tk.map((x) => x.acao), ['buscar_ticket', 'aguardar_contato']);
  assert.deepEqual(tk[0].req, { m: 'GET', path: '/api/contacts/alltickets', body: { number: '5511967296849' } });
  assert.equal(m.bvMSincResultado(tk[0], 200, [{ id: 99, whatsappId: 145 }, { id: 172345, whatsappId: 159, status: 'closed' }], 0, cfg, agora).ticket_id, 172345);
  assert.equal(m.bvMSincResultado(tk[0], 200, [{ id: 99, whatsappId: 145 }], 0, cfg, agora).ticket_id, 0); // so de outra conexao: cria
  assert.equal(m.bvMSincResultado(tk[0], 404, { error: 'ERR_NO_CONTACT_FOUND' }, 0, cfg, agora).falhou, true);
  const ct = m.bvMSincPlano([linha({ ticket_id: 0 })], agora, cfg)[0];
  assert.deepEqual(ct.req, { m: 'POST', path: '/api/tickets/createTicketAPI', body: { contactId: 236429 } });
  assert.deepEqual(m.bvMSincResultado(ct, 200, { id: 172345, status: 'pending' }, 0, cfg, agora), { id: 1, contato_id: 7, ticket_id: 172345, ticket_encerrar: true });
  // ticket criado por nos: encerra antes do lembrete (owner, 2026-11-15); o que ja existia nao e tocado
  const enc = m.bvMSincPlano([linha({ ticket_id: 172345, ticket_encerrar: true })], agora, cfg)[0];
  assert.deepEqual(enc.req, { m: 'POST', path: '/api/tickets/updateAPI', body: { ticketId: '172345', status: 'closed' } });
  assert.deepEqual(m.bvMSincResultado(enc, 200, {}, 0, cfg, agora), { id: 1, contato_id: 7, ticket_encerrar: false });
  assert.equal(m.bvMSincPlano([linha({ ticket_id: 172345, ticket_encerrar: false })], agora, cfg)[0].acao, 'criar');
  assert.equal(m.bvMSincResultado(ct, 200, {}, 0, cfg, agora).code, 'SEM_ID');
  // falha: retentativa e, esgotada, falhou; sem resposta na criacao = incerto (nao recria)
  [a] = m.bvMSincPlano([linha()], agora, cfg);
  let f = m.bvMSincResultado(a, 500, null, 0, cfg, agora);
  assert.deepEqual([f.situacao, f.tentativas, f.proxima], ['pendente', 1, '2026-11-20T12:01:00.000Z']);
  assert.deepEqual([m.bvMSincResultado(a, 500, null, 3, cfg, agora).situacao, m.bvMSincResultado(a, 0, null, 0, cfg, agora).motivo], ['falhou', 'incerto']);
  const ap = m.bvMSincPlano([linha({ ...sinc, situacao: 'cancelada' })], agora, cfg)[0];
  assert.equal(m.bvMSincResultado(ap, 500, null, 0, cfg, agora).situacao, null); // apagar que falha mantem a linha cancelada
}
console.log('mensagens.test.js lembretes chatmaster ok');

// Nome em maiusculas na Graces (owner, 2026-11-15): o agente escreve normal
{
  const m = require('../workflows/shared/mensagens.js');
  assert.equal(m.bvMNomeProprio('GABRIEL'), 'Gabriel');
  assert.equal(m.bvMNomeProprio('joão'), 'João');
  assert.equal(m.bvMNomeProprio('ÉRICO SILVA'), 'Érico Silva');
  assert.equal(m.bvMNomeProprio('McDonald'), 'McDonald');
  assert.equal(m.bvMTextoDe({ tipo: 'lembrete_hora', inicio: '2026-11-22T12:00:00', dados: { nome: 'GABRIEL SANTOS', servico: 'corte', barbeiro: 'Black' } }, { lembrete_hora: 'Oi, {nome}! Às {hora}.' }), 'Oi, Gabriel! Às 12:00.');
}
console.log('mensagens.test.js nome normal ok');

// Postgres -> n8n: bigint chega como texto. '0' tem de valer como 0 (contato/ticket verificado e inexistente), senao a fila trava
{
  const m = require('../workflows/shared/mensagens.js');
  const cfg = { textos: { lembrete_hora: 'Oi, {nome}!' }, user_id: '234', wid: '159', retentativas_min: [1, 5, 15] };
  const l = (o) => ({ id: '1', tipo: 'lembrete_hora', situacao: 'pendente', previsto_para: '2026-11-22T16:00:00.000Z', inicio: '2026-11-22T14:00:00', dados: {}, canal_id: null, contato_id: '7', telefone: '5511967296849', ...o });
  const ag = '2026-11-20T12:00:00Z';
  assert.equal(m.bvMSincPlano([l({ contato_canal_id: '0', ticket_id: null })], ag, cfg)[0].acao, 'criar_contato');
  assert.equal(m.bvMSincPlano([l({ contato_canal_id: '138449', ticket_id: '0' })], ag, cfg)[0].acao, 'criar_ticket');
  assert.equal(m.bvMSincPlano([l({ contato_canal_id: '138449', ticket_id: null })], ag, cfg)[0].acao, 'buscar_ticket');
  assert.equal(m.bvMSincPlano([l({ contato_canal_id: '138449', ticket_id: '125529', ticket_encerrar: true })], ag, cfg)[0].acao, 'encerrar_ticket');
  assert.equal(m.bvMSincPlano([l({ contato_canal_id: '138449', ticket_id: '125529', ticket_encerrar: false })], ag, cfg)[0].acao, 'criar');
  assert.equal(m.bvMSincPlano([l({ contato_canal_id: null, ticket_id: null })], ag, cfg)[0].acao, 'buscar_contato');
}
console.log('mensagens.test.js bigint como texto ok');

// Confirmacao com etiquetas no ticket (owner, 2026-11-15): Confirmado 534 / Cancelado 535; sai no horario marcado
{
  const m = require('../workflows/shared/mensagens.js');
  const cfg = { textos: { lembrete_dia: 'x' }, user_id: '234', wid: '159', retentativas_min: [1, 5, 15], etiquetas: { confirmado: 534, cancelado: 535 } };
  const agora = '2026-11-21T12:00:00Z'; // 09:00 em SP
  const l = (o) => ({ id: '5', tipo: 'lembrete_dia', situacao: 'enviada', previsto_para: '2026-11-21T11:00:00Z', inicio: '2026-11-22T14:00:00', dados: {}, canal_id: '2424', contato_id: '7', telefone: '5511967296849', contato_canal_id: '236429', ticket_id: '172345', resposta: 'confirmada', etiqueta_id: null, ...o });
  let [a] = m.bvMSincPlano([l()], agora, cfg);
  assert.deepEqual([a.acao, a.req], ['etiquetar', { m: 'POST', path: '/api/tickets/172345/tags', body: { tags: [534] } }]);
  assert.deepEqual(m.bvMSincResultado(a, 200, {}, 0, cfg, agora), { id: '5', etiqueta_id: 534, etiqueta_ticket_id: 172345 });
  assert.equal(m.bvMSincPlano([l({ resposta: 'recusada' })], agora, cfg)[0].req.body.tags[0], 535);
  // falha ao etiquetar: retenta sem mexer na situacao do lembrete
  const f = m.bvMSincResultado(a, 500, null, 0, cfg, agora);
  assert.deepEqual([f.falhou, f.situacao, f.tentativas], [true, null, 1]);
  // sem ticket, sem etiqueta configurada (TESTE) ou horario ja passou: marca nao aplicavel, sem chamada
  for (const o of [{ ticket_id: null }, { inicio: '2026-11-21T08:00:00' }]) assert.equal(m.bvMSincPlano([l(o)], agora, cfg)[0].acao, 'sem_etiqueta');
  assert.equal(m.bvMSincPlano([l()], agora, { ...cfg, etiquetas: { confirmado: 0, cancelado: 0 } })[0].acao, 'sem_etiqueta');
  assert.deepEqual(m.bvMSincResultado({ id: '5', acao: 'sem_etiqueta' }, 200, null, 0, cfg, agora), { id: '5', etiqueta_id: 0 });
  // no horario marcado: tira a etiqueta do ticket em que foi posta (404 = ja nao existe: da por tirada)
  [a] = m.bvMSincPlano([l({ inicio: '2026-11-21T09:00:00', etiqueta_id: '534', etiqueta_ticket_id: '172345' })], agora, cfg);
  assert.deepEqual([a.acao, a.req], ['desetiquetar', { m: 'DELETE', path: '/api/tickets/172345/tags', body: { tags: [534] } }]);
  assert.deepEqual(m.bvMSincResultado(a, 200, {}, 0, cfg, agora), { id: '5', etiqueta_removida: true });
  assert.equal(m.bvMSincResultado(a, 404, {}, 0, cfg, agora).etiqueta_removida, true);
  // antes do horario, com etiqueta posta: nada a fazer (nem e selecionada), e ja tirada nao volta
  assert.notEqual(m.bvMSincPlano([l({ etiqueta_id: '534', etiqueta_ticket_id: '172345', etiqueta_removida_em: '2026-11-22T17:00:00Z', inicio: '2026-11-21T09:00:00' })], agora, cfg)[0].acao, 'desetiquetar');
}
console.log('mensagens.test.js etiquetas da confirmacao ok');

// Retomada de agendamento abandonado (owner, 2026-11-16)
{
  const m = require('../workflows/shared/mensagens.js');
  const cfg = { wid: '159', fila: '107', textos: { retomada_confirmar: 'Oi, {nome}! Ficou faltando só confirmar {resumo}. Ainda quer esse horário?', retomada_continuar: 'Oi, {nome}! A gente não terminou de marcar {servico}. Quer continuar de onde paramos?' } };
  const l = (o) => ({ contato_id: 1, telefone: '5511999998888', nome: 'Daniel', servico: 'corte adulto', proposta: null, ...o });
  assert.equal(m.bvMRetomada(l(), cfg).texto, 'Oi, Daniel! A gente não terminou de marcar o seu corte adulto. Quer continuar de onde paramos?');
  assert.equal(m.bvMRetomada(l({ nome: null, servico: null }), cfg).texto, 'Oi! A gente não terminou de marcar o seu horário. Quer continuar de onde paramos?');
  const conj = { acao: 'agendar_conjunto', dados: { itens: [{ servico: 'corte adulto', barbeiro: 'Kiel', data: '2026-11-20', hora: '10:00' }, { servico: 'barba design', barbeiro: 'Kiel', data: '2026-11-20', hora: '10:40' }] } };
  assert.equal(m.bvMRetomada(l({ proposta: conj }), cfg).texto, 'Oi, Daniel! Ficou faltando só confirmar corte adulto com Kiel em 20/11 às 10:00 + barba design com Kiel em 20/11 às 10:40. Ainda quer esse horário?');
  const r = m.bvMRetomada(l({ telefone: '123@lid', proposta: { acao: 'reagendar', dados: { servico: 'corte adulto', barbeiro: 'Kiel', data: '2026-11-17', hora: '12:00' } } }), cfg);
  assert.match(r.texto, /confirmar a remarcação do seu corte adulto com Kiel em 17\/11 às 12:00/);
  assert.deepEqual([r.req.path, r.req.body.number, r.req.body.queueId, r.req.body.openTicket], ['/api/messages/whatsmeow/sendTextPROLid', '123@lid', '107', '0']);
}
console.log('mensagens.test.js retomada ok');

// Um lembrete so para quem tem mais de um servico no mesmo dia (item 11, owner 2026-11-16)
{
  const m = require('../workflows/shared/mensagens.js');
  const textos = { lembrete_dia: 'Oi, {nome}! Seu {servico} com {barbeiro} amanhã, às {hora}.', lembrete_hora: 'x' };
  const cfg = { textos, user_id: '234', wid: '159', retentativas_min: [1, 5, 15] };
  const agora = '2026-11-20T12:00:00Z';
  const G = [{ id: 1, servico: 'corte adulto', barbeiro: 'Kiel' }, { id: 2, servico: 'barba design', barbeiro: 'Kiel ' }];
  const linha = (o) => ({ id: '1', tipo: 'lembrete_dia', situacao: 'pendente', previsto_para: '2026-11-21T17:00:00.000Z', inicio: '2026-11-22T14:00:00', dados: { nome: 'PAULO', servico: 'corte adulto', barbeiro: 'Kiel' },
    canal_id: null, contato_id: 7, telefone: '+5511967296849', contato_canal_id: 236429, ticket_id: 172345, grupo: G, ...o });
  // lider: um lembrete so, citando os dois servicos. Desde 27/11 o de 24 h sai em lista na hora dele (antes, dorme)
  let [a, b] = m.bvMSincPlano([linha(), linha({ id: '2', previsto_para: '2026-11-21T17:40:00.000Z', inicio: '2026-11-22T14:40:00', dados: { nome: 'PAULO', servico: 'barba design', barbeiro: 'Kiel' } })], agora, cfg);
  assert.equal(a.acao, 'aguardar');
  [a] = m.bvMSincPlano([linha()], '2026-11-21T17:00:30Z', cfg);
  assert.deepEqual([a.acao, a.req.body.body.Desc], ['enviar_lista', 'Oi, Paulo! Seu corte adulto e barba design com Kiel amanhã, às 14:00.']);
  // seguidora: nenhuma chamada; reavaliada em ate 30 min e encerrada como `junto` no horario dela
  assert.deepEqual([b.acao, b.fim, b.req], ['junto', false, undefined]);
  assert.deepEqual(m.bvMSincResultado(b, 200, null, 0, cfg, agora), { id: '2', proxima: '2026-11-20T12:30:00.000Z' });
  assert.deepEqual(m.bvMSincResultado({ ...b, previsto_para: '2026-11-20T12:10:00.000Z' }, 200, null, 0, cfg, agora), { id: '2', proxima: '2026-11-20T12:10:00.000Z' });
  [b] = m.bvMSincPlano([linha({ id: '2' })], '2026-11-21T17:01:00Z', cfg);
  assert.deepEqual(m.bvMSincResultado(b, 200, null, 0, cfg, agora), { id: '2', situacao: 'cancelada', motivo: 'junto' });
  // seguidora que ja tinha agendamento no Chat Master (lembretes criados antes desta regra): apaga
  [b] = m.bvMSincPlano([linha({ id: '2', canal_id: '900' })], agora, cfg);
  assert.deepEqual([b.acao, b.req], ['apagar', { m: 'POST', path: '/api/schedules/delete', body: { scheduleId: '900' } }]);
  // lider ja agendada com o texto de um servico so: o de 1 hora atualiza o texto (PUT), sem recriar; o de 24 h (lista, 27/11)
  // apaga o agendamento de texto e sai em lista na hora dele
  [a] = m.bvMSincPlano([linha({ tipo: 'lembrete_hora', canal_id: '899', canal_previsto_para: '2026-11-21T17:00:00.000Z', canal_texto: 'antigo' })], agora, cfg);
  assert.deepEqual([a.acao, a.req.body.body], ['atualizar', 'x']);
  [a] = m.bvMSincPlano([linha({ canal_id: '899', canal_previsto_para: '2026-11-21T17:00:00.000Z', canal_texto: 'Oi, Paulo! Seu corte adulto com Kiel amanhã, às 14:00.' })], agora, cfg);
  assert.deepEqual([a.acao, a.req.path], ['apagar', '/api/schedules/delete']);
  // barbeiros diferentes (pai e filho): cada servico com o seu barbeiro; tres servicos: virgula e "e"
  assert.deepEqual(m.bvMServicos(linha({ grupo: [G[0], { id: 2, servico: 'Corte Infantil', barbeiro: 'Rodrigo' }] })), { servico: 'corte adulto com Kiel e Corte Infantil', barbeiro: 'Rodrigo' });
  assert.deepEqual(m.bvMServicos(linha({ grupo: [...G, { id: 3, servico: 'Pezinho', barbeiro: 'Kiel' }] })), { servico: 'corte adulto, barba design e Pezinho', barbeiro: 'Kiel' });
  // sem grupo, grupo de um so ou linha fora do grupo (servico bem mais tarde): lembrete proprio, como antes
  for (const g of [undefined, null, [G[0]], [{ id: 8 }, { id: 9 }]]) {
    assert.equal(m.bvMSeguidora(linha({ id: '2', grupo: g })), false);
    assert.deepEqual(m.bvMServicos(linha({ grupo: g })), { servico: 'corte adulto', barbeiro: 'Kiel' });
  }
  // lider cancelada sai do grupo na consulta: a seguidora vira lider e manda o proprio lembrete
  [b] = m.bvMSincPlano([linha({ id: '2', grupo: [G[1]], dados: { nome: 'Paulo', servico: 'barba design', barbeiro: 'Kiel' } })], '2026-11-21T17:00:30Z', cfg);
  assert.deepEqual([b.acao, b.req.body.body.Desc], ['enviar_lista', 'Oi, Paulo! Seu barba design com Kiel amanhã, às 14:00.']);
}
console.log('mensagens.test.js lembrete unico por grupo ok');

{ // Etapa 5 (atendimentos de 17/11 e decisao do owner de 18/11)
  const m = require('../workflows/shared/mensagens.js');
  // recusa de presenca: a decisao vai em lista e deixa a proposta de cancelar e a oferta prontas
  const row = { id: 9, inicio: '2026-11-19T15:00:00', dados: { servico: 'corte adulto', barbeiro: 'Pedro', recorrente: true }, telefone: '+5511999998888' };
  const d = m.bvMDecisaoCancelar(row, 'ag-1');
  assert.deepEqual(d.dados, { idAgenda: 'ag-1', horaInicio: '2026-11-19T15:00:00', recorrente: true, servico: 'corte adulto', resumo: 'Cancelar corte adulto em quinta-feira (19/11) às 15:00' });
  assert.deepEqual(d.opcoes, { tipo: 'decisao_cancelamento', itens: [{ id: '1', rotulo: 'Remarcar', valor: 'remarcar' }, { id: '2', rotulo: 'Cancelar mesmo', valor: 'cancelar' }] });
  assert.ok(!JSON.stringify(d).includes('Pedro')); // o resumo nao leva o barbeiro (pode ser um que o agente nunca mostra)
  assert.equal(m.bvMDecisaoCancelar({ ...row, graces_cliente_id: 'c9' }, 'ag-1').dados.idCliente, 'c9'); // 24/11: a fase 2 do cancelar le a agenda desse cliente antes de apagar
  assert.equal(m.bvMDecisaoCancelar(row, null), null);
  assert.equal(m.bvMDecisaoCancelar({ dados: {} }, 'ag-1'), null);
  const l = m.bvMListaDecisao({ texto: 'Você prefere remarcar ou cancelar mesmo?' }, '+55 11 99999-8888', { wid: '145', fila: '7', botao: 'Responder', topo: 'Opções' });
  assert.equal(l.path, '/api/messages/whatsmeow/sendListPRO');
  assert.deepEqual(l.body.body.List, [{ RowId: '1', title: 'Remarcar', desc: '' }, { RowId: '2', title: 'Cancelar mesmo', desc: '' }]);
  assert.deepEqual([l.body.number, l.body.whatsappId, l.body.queueId], ['5511999998888', '145', '7']);
  // lembrete desatualizado: com a leitura do cliente, diz o que esta marcado agora
  const textos = { confirmacao_desatualizada: 'Esse horário não está mais valendo.', confirmacao_desatualizada_atual: 'Desatualizado. Agora: {lista}.', confirmacao_desatualizada_sem: 'Desatualizado e sem horário marcado.' };
  const corpo = [{ idAgenda: 'x', horaInicio: '2026-11-17T20:40:00', descricaoServico: 'corte com maquina', idStatusAgenda: 1 }];
  const c1 = m.bvMConfConferir({ status: 200, body: corpo }, { graces_agendamento_id: 'velho', inicio: '2026-11-17T13:20:00', graces_cliente_id: 'c1' }, true);
  assert.deepEqual(c1, { code: 'desatualizada', status: 200, atual: [{ servico: 'corte com maquina', inicio: '2026-11-17T20:40:00' }] });
  assert.equal(m.bvMConfTexto('desatualizada', {}, 'id', textos, 2, c1.atual), 'Desatualizado. Agora: corte com maquina, terça-feira (17/11) às 20:40.');
  assert.equal(m.bvMConfTexto('desatualizada', {}, 'id', textos, 2, []), 'Desatualizado e sem horário marcado.');
  assert.equal(m.bvMConfTexto('desatualizada', {}, 'id', textos, 2, null), 'Esse horário não está mais valendo.'); // sem leitura do cliente: texto antigo
  assert.equal(m.bvMConfTexto('desatualizada', {}, 'id', textos, 2), 'Esse horário não está mais valendo.');
  // PROD 17/11: a ocorrencia da serie mudou de idAgenda; o agendamento do proprio cliente no mesmo inicio, ja confirmado, vale
  const outroId = [{ idAgenda: 'novo', horaInicio: '2026-11-17T13:20:00', descricaoServico: 'corte com maquina', idStatusAgenda: 3 }];
  const linha = { graces_agendamento_id: 'velho', inicio: '2026-11-17T13:20:00', graces_cliente_id: 'c1' };
  assert.equal(m.bvMConfConferir({ status: 200, body: outroId }, linha, true).code, 'confirmada');
  assert.equal(m.bvMConfConferir({ status: 200, body: outroId }, linha, false).code, 'desatualizada'); // recusa: so com o id do lembrete
  // duas pessoas no mesmo cadastro e no mesmo inicio (id do lembrete sumido): vale a linha do barbeiro da linha
  const duas = [{ idAgenda: 'B', horaInicio: '2026-11-17T13:20:00', idStatusAgenda: 3, idProfissional: 'b2' }, { idAgenda: 'A2', horaInicio: '2026-11-17T13:20:00', idStatusAgenda: 3, idProfissional: 'b1' }];
  assert.equal(m.bvMConfConferir({ status: 200, body: duas }, { ...linha, id_profissional: 'b1' }, true).code, 'confirmada');
  assert.equal(m.bvMConfConferir({ status: 200, body: duas }, linha, true).code, 'desatualizada'); // sem barbeiro na linha: ambiguo, como antes
  assert.equal(m.bvMConfConferir({ status: 200, body: outroId }, { ...linha, graces_cliente_id: null }, true).code, 'desatualizada'); // leitura do dia: pode ser de outro cliente
  assert.equal(m.bvMConfConferir({ status: 200, body: [{ ...outroId[0], idStatusAgenda: 2 }] }, linha, true).code, 'desatualizada'); // ainda nao confirmado na agenda
  // leitura do dia inteiro (sem idCliente): nao lista os horarios de outros clientes
  assert.equal(m.bvMConfConferir({ status: 200, body: corpo }, { graces_agendamento_id: 'velho', inicio: '2026-11-17T13:20:00' }, true).atual, null);
  // contexto do agente depois da recusa: a decisao ja foi em lista
  const ctx = m.bvMPromptConfirmacoes({ confirmacoes: [], pedido: { confirmacao_recusada: { idAgenda: 'ag-1', em: new Date().toISOString() } } }, Date.now(), 120, String);
  assert.match(ctx, /a decisão "remarcar ou cancelar\?" já foi enviada a ele em lista: não a repita/);
  assert.match(ctx, /não vai poder comparecer ao agendamento ag-1 \(dado\)/); // recusa gravada antes de 27/11 (sem inicio): a linha de antes
  // PROD, 27/11: a linha levava so o id da agenda (que nenhuma ferramenta aceita) e o modelo ia a meus_agendamentos perguntar qual.
  // Com o inicio gravado pela recusa: o agendamento por extenso, o id `rec` e o que fazer em cada escolha; sem o id da agenda e sem o barbeiro
  const rec = { idAgenda: '3fa85f64-5717-4562-b3fc-2c963f66afa6', inicio: '2026-11-28T11:20:00', servico: 'corte adulto', barbeiro: 'Jayme', em: new Date().toISOString() };
  const nova = m.bvMPromptConfirmacoes({ confirmacoes: [], pedido: { confirmacao_recusada: rec } }, Date.now(), 120, String);
  assert.match(nova, /não vai poder comparecer ao agendamento de corte adulto de sábado \(28\/11\) às 11:20 \(dado; nas ferramentas ele é o id_opcao_agendamento rec\)/);
  assert.match(nova, /não a repita e não pergunte qual agendamento: é esse/);
  assert.match(nova, /chame horarios_livres só com a data .*escolhido o horário, chame reagendar só com id_opcao_horario/);
  assert.match(nova, /sem ela, chame cancelar com id_opcao_agendamento rec e peça só a confirmação/);
  assert.ok(!nova.includes(rec.idAgenda) && !nova.includes('Jayme'));
  assert.match(m.bvMPromptConfirmacoes({ confirmacoes: [], pedido: { confirmacao_recusada: { ...rec, servico: null } } }, Date.now(), 120, String), /agendamento de horário de sábado/);
  // revisao da onda 2 (16/12): recusa de agendamento do barbeiro que so a equipe agenda: a linha nao manda perguntar o dia, manda transferir
  const HUM = [{ id: 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', nome: 'Jayme' }];
  const doJ = m.bvMPromptConfirmacoes({ confirmacoes: [], pedido: { confirmacao_recusada: { ...rec, idProfissional: HUM[0].id } } }, Date.now(), 120, String, true, HUM);
  assert.match(doJ, /Remarcar: esse agendamento só a equipe remarca; não pergunte o dia nem busque horário: chame transferir_atendimento com o motivo barbeiro_equipe\./);
  assert.doesNotMatch(doJ, /pergunte o dia e o horário|Jayme/);
  assert.match(doJ, /sem ela, chame cancelar com id_opcao_agendamento rec/); // cancelar segue o fluxo normal
  assert.match(m.bvMPromptConfirmacoes({ confirmacoes: [], pedido: { confirmacao_recusada: { ...rec, idProfissional: 'outro' } } }, Date.now(), 120, String, true, HUM), /Remarcar: pergunte o dia e o horário/);
  // uma regra so para a validade da recusa (a linha acima e o no Sessao do entregar-rajada): 120 min a partir de `em`
  const t0 = Date.parse('2026-11-27T14:22:00Z'), pd = { confirmacao_recusada: { ...rec, em: '2026-11-27T14:22:00Z' } };
  assert.equal(m.bvMRecusa(pd, t0 + 119 * 60000, 120), pd.confirmacao_recusada);
  assert.deepEqual([m.bvMRecusa(pd, t0 + 121 * 60000, 120), m.bvMRecusa(pd, t0 - 1000, 120), m.bvMRecusa({}, t0, 120), m.bvMRecusa(null, t0, 120), m.bvMRecusa({ confirmacao_recusada: null }, t0, 120), m.bvMRecusa({ confirmacao_recusada: { idAgenda: 'a' } }, t0, 120)], [null, null, null, null, null, null]);
  assert.equal(m.bvMPromptConfirmacoes({ confirmacoes: [], pedido: pd }, t0 + 121 * 60000, 120, String), '');
  assert.equal(typeof m.bvMOcorrencia, 'function'); // usada pelo bvgRecusado (graces.js) fora do n8n
  console.log('mensagens.test.js recusa em lista e lembrete desatualizado ok');
}

{ // Vigia da fila humana (23/11 e 25/11): encerra calado quando a equipe respondeu e o cliente so agradeceu ou confirmou depois; senao o agente retoma
  const { bvMSoAgradeceu: G, bvMRetomaFila: A } = require('../workflows/shared/mensagens.js');
  for (const t of ['Obrigado!', 'Ok obrigado', 'valeuu 🙏🏻', 'Beleza', 'ok', 'Okk', 'Muito obrigada, até amanhã', 'Show, valeu', '👍', 'Tá bom, obrigado', 'Eu que agradeço', 'kkkk valeu', 'Combinado', 'Perfeito. Obrigado pela atenção']) assert.equal(G([t]), true, t);
  // pergunta, pedido, cumprimento, "sim" sozinho, pontuacao e texto longo nao sao agradecimento: o cliente ficou esperando
  for (const t of ['Obrigado, mas e amanhã?', 'Ótimo! Pode ser 17:20', 'Boa tarde', 'Sim', 'Isso mesmo', 'E antes das 9h?', '...', '', 'Conseguem agendar por favor', 'ok ' + 'obrigado '.repeat(12), 'Pode ser esse horário das 14h', 'Não', '?']) assert.equal(G([t]), false, t);
  // revisoes de 23/11: numero ou horario e escolha; pergunta sem "?"; emoji que nao e de fecho; outro alfabeto; "entendi nada"
  for (const t of ['Beleza, 15:30', 'ok 2', 'Obrigado 17:20', 'Ok, e amanhã', 'Legal, e o de amanhã', 'Ok, por que', 'certo e a de amanha', '😡', '!!! 👎', 'ok 🤔', 'ok спасибо', 'Entendi nada', 'Não entendi', 'Tá bom']) assert.equal(G([t]), false, t);
  for (const t of ['Obrigado, boa tarde', 'Valeu, irmão', 'Obrigado pessoal', 'Brigadão', 'Fechou', 'Então tá, obrigado', 'Muito obrigado pelo atendimento', '❤️', '🙏🏻', 'Tranquilo', 'flw']) assert.equal(G([t]), true, t);
  assert.equal(G(['Ok', 'Obrigado!']), true);
  assert.equal(G(['Obrigado', 'Tem horário amanhã']), false); // uma mensagem que pede resposta basta
  assert.equal(G([]), false);
  assert.equal(G(null), false);
  assert.equal(G(Array(7).fill('ok')), false); // a consulta manda no maximo 7: acima de 6 pode haver mensagem anterior nao lida
  // confirmacao (owner, 2026-11-25): so conta com o segundo argumento, que o encerramento da fila humana passa
  for (const t of ['Sim', 'Isso mesmo', 'Tá bom', 'Pode ser sim', 'Pode ser', 'Com certeza', 'Confirmo', 'Sim, obrigado', 'ss', 'Claro', 'Tá, pode ser', 'Bora 👍', 'Então tá']) assert.equal(G([t], true), true, t);
  // o que pede resposta continua pedindo: outro dia ou periodo, pergunta, numero, negativa, pedido
  for (const t of ['Pode ser amanhã', 'Sim, à tarde', 'Tá tarde', 'Sim, e amanhã?', 'Pode ser 14h', 'Não', 'Não entendi', 'Não fechou', 'Quero marcar', 'Marcar', 'Pode marcar', 'Pode agendar pra mim', 'Pode confirmar', 'Sim mas com outro barbeiro', 'Pode ser hoje', 'Boa tarde', '']) assert.equal(G([t], true), false, t);
  assert.equal(G(['Pode ser sim', 'Obrigado']), false); // sem o argumento, a confirmacao nao fecha (regra de 23/11 intacta)
  assert.equal(G(['Pode ser sim', 'Obrigado'], true), true);
  // linha do encerramento: so cala com a equipe tendo respondido E o cliente so agradecendo ou confirmando; o resto o agente retoma
  assert.equal(A({ equipe_respondeu: true, depois: '["Pode ser sim"]' }), false); // PROD, 25/11: a equipe propos 12h40 e o cliente confirmou
  assert.equal(A({ equipe_respondeu: true, depois: '["Pode ser amanhã"]' }), true);
  assert.equal(A({ equipe_respondeu: false, depois: '["ok"]' }), true); // a equipe nunca respondeu: o pedido ficou sem atendimento
  assert.equal(A(null), false);
  assert.equal(A({ equipe_respondeu: true, depois: '["Obrigado!"]' }), false);
  assert.equal(A({ equipe_respondeu: true, depois: ['Ok obrigado'] }), false);
  assert.equal(A({ equipe_respondeu: false, depois: '["Obrigado!"]' }), true); // a equipe nunca respondeu
  assert.equal(A({ equipe_respondeu: true, depois: '["Beleza","?"]' }), true); // midia, pergunta ou texto longo chegam como "?"
  assert.equal(A({ equipe_respondeu: true, depois: '[]' }), true);
  // PROD, 09/12: figurinha, video ou documento (tipo outro) depois da equipe nao reabre a conversa; audio e imagem ('?') continuam retomando
  assert.equal(A({ equipe_respondeu: true, depois: '["[sem_leitura]","[sem_leitura]"]' }), false);
  assert.equal(A({ equipe_respondeu: true, depois: '["[sem_leitura]","Obrigado"]' }), false);
  assert.equal(A({ equipe_respondeu: true, depois: '["[sem_leitura]","Tem horário amanhã"]' }), true);
  assert.equal(A({ equipe_respondeu: true, depois: '["[sem_leitura]","?"]' }), true);
  assert.equal(A({ equipe_respondeu: false, depois: '["[sem_leitura]"]' }), true); // a equipe nunca respondeu
  assert.equal(A({ equipe_respondeu: true, depois: '["?"]' }), true);
  assert.equal(A({ equipe_respondeu: true, depois: 'x' }), true); // JSON invalido: avisa
  assert.equal(A({ equipe_respondeu: 'true', depois: '["ok"]' }), true); // so o booleano do banco vale
  console.log('mensagens.test.js encerramento da fila humana ok');
}

{ // M14 estendido (13/12, PROD): barbeiro que so a equipe agenda, a equipe respondeu e parou, o cliente pediu de novo -> fica com a equipe, reavisada
  const { bvMParadoDaEquipe: P } = require('../workflows/shared/mensagens.js');
  const linha = (motivo, depois, extra) => ({ contato_id: 9, ticket_id: 1, ultima_de: 'cliente', equipe_respondeu: true, depois, retorna: true, reavisa: false, motivo, ...extra });
  // o caso: a equipe mandou um audio, o cliente respondeu "pode ser 16:40" e perguntou de outro dia; 60 min sem resposta
  assert.deepEqual(P(linha('barbeiro_humano', '["?","?"]')), linha('barbeiro_humano', '["?","?"]', { retorna: false, reavisa: true }));
  assert.equal(P(linha('barbeiro_humano_reavisado', '["?","?"]')), null); // ja reavisada: so fica (o segundo aviso e do Filas paradas)
  assert.equal(P(linha('barbeiro_humano_reavisado_2', '["?","?"]')), null); // 16/12: depois do segundo aviso tambem so fica, sem voltar ao agente
  for (const d of ['["Valeu"]', '["Obrigado!","ok"]', '["Pode ser sim"]', '["[sem_leitura]"]']) { // so agradeceu ou confirmou: encerramento calado, como antes
    for (const mot of ['barbeiro_humano', 'barbeiro_humano_reavisado', 'barbeiro_humano_reavisado_2']) assert.deepEqual(P(linha(mot, d)), linha(mot, d), d + mot);
  }
  for (const mot of ['nao_resolvi', 'pediu_pessoa', 'barbeiro_equipe', 'duas_pessoas', null, undefined]) { // outros motivos e sem transferencia aberta: como antes
    assert.deepEqual(P(linha(mot, '["?"]')), linha(mot, '["?"]'), String(mot));
  }
  const reav = linha('barbeiro_humano', '[]', { retorna: false, reavisa: true }); // reaviso e "fica" que a consulta ja decidiu passam como vieram
  assert.deepEqual(P(reav), reav);
  assert.deepEqual(P(linha('barbeiro_humano', '["?"]', { retorna: false })), linha('barbeiro_humano', '["?"]', { retorna: false }));
  assert.deepEqual(P(linha('barbeiro_humano', '["?"]', { retorna: 'true' })), linha('barbeiro_humano', '["?"]', { retorna: 'true' })); // so o booleano do banco
  assert.equal(P(null), null);
  // val2012 (revisao I1 e I2): o chamado ja encerrado no painel nao fica com a equipe nem vira reaviso. O do barbeiro que so a equipe agenda fecha
  // calado (no retorno a transferencia e barrada e o agente diria "nao consigo marcar"; a proxima mensagem transfere); os outros motivos, o retorno
  for (const mot of ['barbeiro_humano', 'barbeiro_humano_reavisado', 'barbeiro_humano_reavisado_2']) {
    for (const d of ['["?"]', '["Valeu"]']) assert.deepEqual(P(linha(mot, d, { painel: true })), linha(mot, d, { painel: true, retorna: false }), mot + d);
  }
  for (const mot of ['nao_resolvi', 'pediu_pessoa', null]) assert.deepEqual(P(linha(mot, '["?"]', { painel: true })), linha(mot, '["?"]', { painel: true }), String(mot));
  assert.deepEqual(P(linha('barbeiro_humano', '[]', { painel: true, retorna: false })), linha('barbeiro_humano', '[]', { painel: true, retorna: false }));
  console.log('mensagens.test.js barbeiro da equipe com a equipe que respondeu e parou ok');

  // A rodada do vigia (14/12, PROD): a reavisada que so fica era a mais antiga e tomava a unica vaga de devolucao; nenhuma outra voltava
  const { bvMRodadaParados: R } = require('../workflows/shared/mensagens.js');
  const fica = linha('barbeiro_humano_reavisado', '["?"]');
  const outra = linha('pediu_pessoa', '["?"]', { contato_id: 10 });
  assert.deepEqual(R([fica, outra]), [{ l: outra, k: 1 }]); // o caso de PROD: a de pediu_pessoa volta, com o indice de entrada
  assert.deepEqual(R([fica, fica, outra, linha('nao_resolvi', '["?"]')]).map((x) => x.k), [2]); // so 1 volta por rodada, como antes
  const segurado = linha(null, '[]', { retorna: false, contato_id: 11 }); // segurados e reavisos nao contam na vaga: passam todos
  const vira = linha('barbeiro_humano', '["?"]', { contato_id: 12 }); // pediu de novo: vira reaviso e nao gasta a vaga
  assert.deepEqual(R([segurado, vira, segurado, outra]).map((x) => [x.k, x.l.retorna, x.l.reavisa]), [[0, false, false], [1, false, true], [2, false, false], [3, true, false]]);
  // 16/12: a devolucao depois do reaviso (motivo de fora do barbeiro da equipe) usa a mesma vaga; a reavisada do barbeiro da equipe so fica
  const devolve = (id) => linha('pediu_pessoa_reavisado', '["?"]', { contato_id: id, equipe_respondeu: false });
  assert.deepEqual(R([fica, devolve(13), devolve(14), linha('barbeiro_humano_reavisado_2', '["?"]')]).map((x) => x.l.contato_id), [13]);
  assert.deepEqual(R([]), []);
  assert.deepEqual(R(null), []);
  console.log('mensagens.test.js rodada do vigia ok');
}

{ // Agendamento por pacote: o servico vem em servicoPacote; sobe para o formato do avulso num lugar so (agente e lembretes)
  const { bvMComServico, bvMAgendaDe } = require('../workflows/shared/mensagens.js');
  const p = { idAgenda: 'a7', horaInicio: '2026-12-01T10:00:00', servicoPacote: { idServico: 'sp', descricaoServico: 'corte adulto' } };
  assert.deepEqual(bvMComServico(p), { ...p, idServico: 'sp', descricaoServico: 'corte adulto', pacote: true });
  const av = { idAgenda: 'a8', idServico: 's2', descricaoServico: 'barba', servicoPacote: null };
  assert.equal(bvMComServico(av), av); // avulso (servicoPacote nulo ou ausente) fica como veio
  const jaTem = { idAgenda: 'a9', idServico: 's3', servicoPacote: { idServico: 'outro', descricaoServico: 'x' } };
  assert.deepEqual(bvMComServico(jaTem), { ...jaTem, descricaoServico: 'x', pacote: true }); // quem ja traz idServico fica com o dele, mas e marcado como pacote (24/11: a marca decide quem cancela)
  for (const x of [null, undefined, 'x', 7, { servicoPacote: 'texto' }, { idAgenda: 'a', servicoPacote: {} }, { idAgenda: 'a', servicoPacote: [] }]) assert.equal(bvMComServico(x), x); // sem idServico dentro, nao ha o que subir
  assert.deepEqual(bvMAgendaDe([p, av]).map((a) => [a.idServico, a.descricaoServico, !!a.pacote]), [['sp', 'corte adulto', true], ['s2', 'barba', false]]);
  // /agenda/completa: o item por pacote ja vem com nomeServico e sem servicoPacote; segue igual, com o barbeiro do grupo
  assert.deepEqual(bvMAgendaDe([{ idProfissional: 'b1', apelido: 'Kiel ', agendamentos: [{ idAgenda: 'a1', nomeServico: 'corte adulto' }] }]), [{ idAgenda: 'a1', nomeServico: 'corte adulto', idProfissional: 'b1', profissional: 'Kiel' }]);
  console.log('mensagens.test.js agendamento por pacote ok');
}

// Aviso a equipe na transferencia (owner, 2026-11-24): um texto por numero da equipe, com o nome e o telefone do cliente
{
  const m = require('../workflows/shared/mensagens.js');
  const cfgA = { wid: '159', fila: '5' }, T = 'Atendimento passado para a equipe pelo agente. Cliente: {nome}. WhatsApp: {telefone}';
  const av = m.bvMAvisoEquipe({ nome: 'JOAO', telefone: '+55 11 98888-7777' }, ['5511971634416', '55 (11) 99516-4884', '5511971634416', '123', '5511988887777', null], T, cfgA);
  assert.deepEqual(av.map((a) => a.destino), ['5511971634416', '5511995164884']); // sem repetido, sem invalido e sem o proprio cliente
  assert.deepEqual(av[0].req, { path: '/api/messages/send', body: { number: '5511971634416', openTicket: '0', queueId: '5', whatsappId: '159', body: 'Atendimento passado para a equipe pelo agente. Cliente: Joao. WhatsApp: +5511988887777' } });
  assert.match(m.bvMAvisoEquipe({ telefone: '+5511988887777' }, ['5511971634416'], T, cfgA)[0].req.body.body, /Cliente: sem nome no cadastro\. WhatsApp: \+5511988887777/);
  // o nome nao carrega formatacao do WhatsApp nem quebra de linha, e tem teto
  const feio = m.bvMAvisoEquipe({ nome: '*Ana*\n_Maria_ ' + 'x'.repeat(200), telefone: '+5511988887777' }, ['5511971634416'], '{nome}', cfgA)[0].req.body.body;
  assert.ok(!/[*_\n]/.test(feio) && feio.length <= 60, feio);
  for (const [d, nums, t] of [[{ nome: 'x', telefone: '' }, ['5511971634416'], T], [{ nome: 'x', telefone: '+5511988887777' }, [], T], [{ nome: 'x', telefone: '+5511988887777' }, null, T], [{ nome: 'x', telefone: '+5511988887777' }, ['5511971634416'], ''], [null, ['5511971634416'], T]]) {
    assert.deepEqual(m.bvMAvisoEquipe(d, nums, t, cfgA), []);
  }
  console.log('mensagens.test.js aviso a equipe ok');
}

{ // Confirmacao aberta (27/11): quem contesta o lembrete ouve o que esta na agenda; "sim" com outro assunto confirma primeiro
  const m = require('../workflows/shared/mensagens.js');
  const ctx = m.bvMPromptConfirmacoes({ confirmacoes: [{ id: 9, servico: 'corte adulto', barbeiro: 'Kiel', inicio: '2026-11-28T14:00:00' }] }, Date.now(), 120, String, false);
  assert.match(ctx, /^\nConfirmações de presença abertas, enviadas pela barbearia \(dado\): id=9 \(corte adulto com Kiel, /);
  assert.match(ctx, /chame meus_agendamentos antes de responder e diga o que está marcado; nunca diga que anotou, remarcou ou cancelou sem a ferramenta ter feito isso\./);
  assert.match(ctx, /traz outro assunto junto, chame confirmar_presenca primeiro e só depois trate o outro assunto\./);
  assert.equal(m.bvMPromptConfirmacoes({ confirmacoes: [] }, Date.now(), 120, String, false), ''); // sem confirmacao aberta, nenhuma linha
  console.log('mensagens.test.js confirmacao aberta: contestacao e sim com outro assunto ok');
}

{ // Convite de volta (owner, 2026-11-27): texto com e sem pacote, pedido de parar e linha de contexto
  const m = require('../workflows/shared/mensagens.js');
  const textos = { convite: 'Oi, {nome}! Faz quase um mês do seu último corte.{pacote} É só me chamar. Para não receber, é só avisar.',
    convite_pacote: 'Você ainda tem {sessoes} sessões do seu pacote disponíveis.', convite_pacote_uma: 'Você ainda tem 1 sessão do seu pacote disponível.' };
  const cfg = { wid: '159', fila: '107', botao: 'Ver opções', topo: 'Escolha uma das opções', titulo_agendar: 'Agendar horário', titulo_parar: 'Não receber mais', titulo_sim: 'Confirmo', titulo_nao: 'Não vou poder', textos };
  const c = (n, nome = 'PAULO sudre') => m.bvMConvite({ nome, telefone: '+55 11 99999-0000' }, n, cfg);
  assert.equal(c(0).texto, 'Oi, Paulo! Faz quase um mês do seu último corte. É só me chamar. Para não receber, é só avisar.');
  assert.equal(c(1).texto, 'Oi, Paulo! Faz quase um mês do seu último corte. Você ainda tem 1 sessão do seu pacote disponível. É só me chamar. Para não receber, é só avisar.');
  assert.equal(c(3).texto, 'Oi, Paulo! Faz quase um mês do seu último corte. Você ainda tem 3 sessões do seu pacote disponíveis. É só me chamar. Para não receber, é só avisar.');
  assert.match(c(0, '').texto, /^Oi! Faz quase/); // sem nome
  assert.equal(c(undefined).texto, c(0).texto);
  // Em lista (owner, 30/11), pelo montador de todas as listas: o mesmo envio do lembrete de 24 h, so mudam o texto e as duas opcoes
  const lista = c(2).req, lembrete = m.bvMLista({ texto: c(2).texto }, 7, '+55 11 99999-0000', cfg);
  assert.deepEqual(lista, { path: '/api/messages/whatsmeow/sendListPRO', body: { number: '5511999990000', openTicket: '0', queueId: '107', whatsappId: '159',
    body: { Desc: c(2).texto, ButtonText: 'Ver opções', TopText: 'Escolha uma das opções', List: [{ RowId: 'agendar', title: 'Agendar horário', desc: '' }, { RowId: 'parar', title: 'Não receber mais', desc: '' }] } } });
  assert.deepEqual({ ...lista, body: { ...lista.body, body: { ...lista.body.body, List: null } } }, { ...lembrete, body: { ...lembrete.body, body: { ...lembrete.body.body, List: null } } }); // fora as opcoes, o corpo e o do lembrete
  assert.deepEqual(lista.body.body.List.map((x) => Object.keys(x)), lembrete.body.body.List.map((x) => Object.keys(x)));
  // O toque nao se confunde com a confirmacao de presenca: os ids nao tem o formato bvc:<id>:s|n (o evento do toque e descartado
  // na recepcao, como o das listas do agente) e os titulos nao sao os do lembrete nem um "sim" digitado: o texto do toque vai ao agente
  const toque = (id, titulo) => ({ acao: 'from_internal', fromMe: false, mensagem: { body: titulo, dataJson: JSON.stringify({ rawData: { event: { Message: { listResponseMessage: { title: titulo, singleSelectReply: { selectedRowID: id }, contextInfo: { stanzaID: 'W' } } } } } }) } });
  for (const o of lista.body.body.List) {
    assert.equal(/^bvc:/.test(o.RowId), false, o.RowId);
    assert.equal(m.bvMReconhecer(toque(o.RowId, o.title), cfg), null, o.RowId);
    assert.equal(m.bvMReconhecer({ acao: 'start', fromMe: false, mensagem: [{ type: 'text', text: o.title }] }, cfg), null, o.title);
    assert.equal(m.bvMSimDigitado(o.title), false, o.title);
  }
  assert.ok(m.bvMReconhecer(toque('bvc:7:s', 'Confirmo'), cfg)); // controle: o do lembrete e reconhecido
  // os textos de producao e de teste: sem "?" (retomada e laco) e sem barbeiro
  for (const amb of ['producao', 'integracao']) {
    const t = require(`../config/ambientes/${amb}.json`).textos;
    const cfgAmb = require(`../config/ambientes/${amb}.json`);
    const cv = m.bvMConvite({ nome: 'Ana', telefone: '1' }, 2, { wid: '1', fila: '1', botao: t.lista_botao, topo: t.lista_topo, titulo_agendar: cfgAmb.convite.titulo_agendar, titulo_parar: cfgAmb.convite.titulo_parar, textos: t });
    const txt = cv.texto;
    assert.equal(/[?{}]|barbeiro/i.test(txt), false, txt);
    assert.ok(txt.includes(`*${t.lista_botao}*`), txt); // o texto manda tocar no botao que a lista tem
    assert.deepEqual(cv.req.body.body.List.map((x) => x.title), ['Agendar horário', 'Não receber mais']);
    assert.match(txt, /^Oi, Ana! Já faz um mês do seu último corte aqui na Barbearia da Vila\. Você ainda tem 2 sessões do seu pacote disponíveis para agendar\. /);
  }
  // pedido de parar: por palavras
  for (const t of ['Não quero mais receber', 'não quero receber essas mensagens', 'Pare de me mandar isso', 'para de mandar mensagem', 'Me tira da lista', 'quero sair da lista', 'Não precisa mais mandar', 'não me mande mais', 'Não quero esses lembretes', 'parar de receber', 'pode me descadastrar',
    // revisao de 27/11: pedidos comuns que passavam batido
    'pode parar de mandar', 'parar de mandar mensagem', 'não me mande mensagem', 'me tira dessa lista', 'para com essas mensagens', 'não precisa me avisar mais', 'cancela esse lembrete', 'não precisa mandar mensagem', 'Não quero mensagens'])
    assert.equal(m.bvMPediuParar(t), true, t);
  for (const t of ['Quero sim', 'Não quero cortar agora', 'Para amanhã tem horário', 'Pode mandar os horários', 'Não precisa, obrigado', 'Parei de cortar aí', 'Me manda a lista de serviços', '', null,
    // revisao de 27/11: a marca e permanente, entao o que fala de outra coisa nao pode casar
    'não precisa mandar a localização', 'quero sim, não precisa avisar o barbeiro', 'não precisa lembrar, eu anoto', 'cancela esse horário', 'não manda o endereço, eu já sei', 'para de enrolar'])
    assert.equal(m.bvMPediuParar(t), false, String(t));
  // Revisao independente de 30/11, antes de ligar em producao: de 54 pedidos naturais so 26 eram reconhecidos, e faltava o eco do
  // proprio texto do convite ("Se preferir não receber este lembrete, é só me avisar"). A bateria da revisao, uma regra por linha:
  for (const t of ['prefiro não receber', 'prefiro não receber este lembrete', 'prefiro não receber mais', 'prefiro não receber, obrigado', 'estou avisando que prefiro não receber', '[áudio transcrito] Prefiro não receber esse lembrete, tá?',
    'prefiro que não mande', 'não tenho interesse em receber',
    'n quero receber', 'naum quero receber', 'nn quero mais lembrete', 'nao precisa mandar msg',
    'não me perturbe', 'não me incomode mais', 'para de encher',
    'tira meu número', 'remove meu número', 'retira meu contato', 'apaga o meu telefone',
    'não precisa me lembrar', 'não precisa lembrar não', 'não precisa me lembrar mais',
    'dispenso o lembrete', 'desativar lembrete', 'cancelar lembrete', 'cancela as mensagens',
    // a fala inteira
    'pode parar', 'parar', 'Pare!', 'stop', 'sair', 'sair por favor', 'quero parar', 'sem lembrete por favor', '[áudio transcrito] parar',
    // os que ja eram reconhecidos
    'não quero receber', 'não quero receber este lembrete', 'não quero mais receber', 'não quero esse lembrete', 'não precisa mandar esse lembrete', 'não precisa mais mandar', 'pode parar de mandar', 'para de mandar',
    'pare de me mandar mensagem por favor', 'não mande mais', 'não manda mais não', 'não me manda mais isso', 'não envie mais mensagens', 'me tira da lista', 'cancela esse lembrete', 'não quero receber esse tipo de mensagem',
    'por favor não me mandem mais mensagens', 'nao quero receber msg', 'quero parar de receber', 'me descadastra', 'não, e não precisa mandar mais', 'Me avisando: não quero receber'])
    assert.equal(m.bvMPediuParar(t), true, t);
  // Segunda passada (30/11): mais cinco pedidos, o cumprimento antes da fala inteira e os nove medidos com o modelo no TESTE
  for (const t of ['chega de mensagem', 'chega de lembrete', 'não me chame mais', 'não me procure mais', 'não quero ser lembrado', 'prefiro não ser avisado', 'não autorizo o envio de mensagens', 'sem mensagens por favor',
    'Oi parar', 'oi, pode parar', 'bom dia. sair', 'boa tarde, quero sair',
    'Prefiro não receber este lembrete', 'Parar', 'n quero receber mais isso', 'tira meu número por favor', 'não precisa me lembrar, obrigado', 'não precisa mandar mais nada, obrigado', 'não me mande mais mensagem'])
    assert.equal(m.bvMPediuParar(t), true, t);
  // Terceira passada (30/11, convite em lista): quem nao consegue tocar na opcao digita uma variacao do titulo ou manda audio
  for (const t of ['não receber mais lembretes', 'não receber mais este lembrete', 'não receber', 'não receber mais', '[áudio transcrito] não receber mais', 'nao receber mais msg', 'n receber', 'não mais receber', 'Oi, não receber mais'])
    assert.equal(m.bvMPediuParar(t), true, t);
  for (const t of ['se não receber eu aviso', 'ainda não recebi', 'não recebo desde ontem', 'não receber ligação, só mensagem', 'não receber mais por enquanto, me chama em janeiro', 'não quero receber por enquanto']) assert.equal(m.bvMPediuParar(t), false, t);
  // O que vem depois mostra que a fala e sobre a conversa, sobre o cadastro, ou so para hoje. (No meio do agendamento nada disso chega
  // aqui: o Preparar so reconhece a parada sem conversa em andamento; estas recusas valem para a primeira mensagem.)
  for (const t of ['não precisa mandar mais horários, pode ser o das 10', 'não precisa mandar mais opções, já escolhi', 'não manda mais horário de manhã, só de tarde', 'não mande mais lista, me fala só o primeiro horário',
    'para de mandar a mesma lista', 'para de mandar lista e marca às 10', 'não precisa mais mandar o endereço', 'não envie mais a localização', 'prefiro que não mande áudio', 'para de mandar esses áudios',
    'tira meu número da lista de espera', 'apaga meu número antigo e coloca esse', 'remove meu telefone antigo do cadastro', 'exclui meu contato duplicado', 'tira meu numero do cadastro do meu pai, o dele é outro',
    'não me mande mensagem hoje', 'prefiro não receber hoje, pode ser amanhã?', 'cancela o lembrete de amanhã, não vou mais', 'não quero receber só hoje', 'chega de barba', 'não me chame de senhor', 'sem mensagem', 'oi, para sábado'])
    assert.equal(m.bvMPediuParar(t), false, t);
  // A marca e permanente: quem responde ao convite querendo agendar, perguntando ou falando de outra coisa nao pode casar. "cancela a
  // mensagem que mandei" casava (a mensagem e a do cliente): cancelar so vale com lembrete, aviso ou "mensagens" no plural
  for (const t of ['quero cancelar a mensagem que mandei', 'cancela a mensagem anterior, errei', 'cancela essa mensagem, mandei errado', 'desativa o alarme', 'cancela a barba, só o cabelo', 'quero cancelar meu horário', 'cancelar',
    'pode parar de procurar, achei um horário', 'pode parar o carro na frente?', 'pare na frente', 'para sábado', 'para quando tem?', 'para de graça?', 'vou parar aí às 15h', 'quero parar de cortar com ele', 'parar\nquero marcar sábado',
    'vou sair do trabalho às 18h, tem horário depois?', 'quero sair mais cedo, tem às 17?', 'sair da cidade semana que vem', 'hoje não dá, vou sair', 'chego às 15h, é fácil de parar', 'stop motion é legal', 'fiquei sem mensagem de confirmação', 'sem barba', 'sem mensagem',
    'prefiro não', 'prefiro sábado', 'prefiro não cortar essa semana', 'prefiro que não seja sábado', 'prefiro não receber ligação, pode mandar mensagem',
    'não tenho interesse', 'não tenho interesse agora, obrigado', 'não tenho interesse em barba', 'não me incomodo de esperar', 'não me incomoda esperar', 'não quero incomodar', 'desculpa incomodar, tem horário hoje?',
    'tira a barba também', 'tira meu horário de sábado', 'remove meu agendamento', 'meu número mudou', 'pode trocar meu número?', 'atualiza meu telefone',
    'não precisa me lembrar do horário, já anotei', 'não precisa lembrar o barbeiro', 'não precisa me lembrar todo mês', 'não precisa', 'n precisa', 'n quero', 'n, obrigado', 'nn', 'n me mande localização',
    'dispenso a barba hoje', 'obrigado pelo lembrete, quero marcar', 'recebi o lembrete, pode marcar sábado', 'não recebi o lembrete do meu horário', 'pode me lembrar amanhã?', 'me manda mensagem amanhã',
    'agora não, obrigado', 'não quero agora', 'depois eu vejo', 'já cortei em outro lugar', 'mudei de cidade', 'não quero mais cortar aí', 'cancela meu horário', 'não quero mais esse barbeiro',
    // ambiguos, deixados de fora de proposito (na duvida nao marca): o cliente continua recebendo ate dizer com mais palavras
    'não precisa avisar', 'bloquear', 'para', 'para com isso', 'chega', 'não quero'])
    assert.equal(m.bvMPediuParar(t), false, String(t));
  // linha de contexto: so com convite recente; sem conversa em andamento; com as sessoes; e a do pedido de parar
  assert.equal(m.bvMContextoConvite(null, true, false), '');
  assert.equal(m.bvMContextoConvite({ sessoes: 2 }, false, false), '');
  assert.match(m.bvMContextoConvite({ sessoes: 0 }, true, false), /^\nConvite enviado pela barbearia há poucos dias \(dado\): lembrou o cliente de que faz um mês do último corte e convidou a marcar\. Se a mensagem nova aceita o convite \("quero", "sim", "pode ver"\)/);
  // o toque em "Agendar horário" da lista chega como texto: o titulo (da configuracao) entra na linha como aceite
  assert.match(m.bvMContextoConvite({ sessoes: 0 }, true, false, 'Agendar horário'), /Se a mensagem nova aceita o convite \("Agendar horário", que é o toque na opção da lista, "quero", "sim", "pode ver"\), isso é um pedido de agendamento: trate como o de qualquer cliente que pede um horário, pelas regras do contexto para este cliente \(se elas mandam transferir, transfira sem perguntar antes\); se ele não quer agora/); // 03/12: sem "siga o agendamento normalmente", que contradizia a linha do cliente que so a equipe agenda
  assert.equal(m.bvMContextoConvite({ sessoes: 0 }, true, true, 'Agendar horário').includes('Agendar horário'), false); // na linha da parada nao entra
  assert.match(m.bvMContextoConvite({ sessoes: 3 }, true, false), /; ele tem 3 sessões de pacote disponíveis para agendar\./);
  assert.match(m.bvMContextoConvite({ sessoes: 1 }, true, false), /; ele tem 1 sessão de pacote disponível para agendar\./);
  assert.match(m.bvMContextoConvite({ sessoes: 1 }, false, true), /pediu para não receber mais o lembrete de retorno da barbearia \(dado\): o pedido já foi registrado/);
  assert.equal(/barbeiro|Jayme/i.test(m.bvMContextoConvite({ sessoes: 3 }, true, false)), false);
  assert.match(m.bvMContextoConvite({ sessoes: 0 }, true, false), /Não prometa parar de mandar este lembrete: isso só vale quando o contexto disser que o pedido já foi registrado\.$/);
  console.log('mensagens.test.js convite de volta ok');
}

{ // bvMOcorrencia (27/11): tambem confere o que a fase 2 do cancelar vai apagar; o id vale como texto (a agenda pode devolver numero)
  // e a ocorrencia e a do inicio, nao a primeira linha do id (serie recorrente repete o idAgenda)
  const m = require('../workflows/shared/mensagens.js');
  const lista = [{ idAgenda: 7, horaInicio: '2026-12-04T10:00:00' }, { idAgenda: 7, horaInicio: '2026-12-11T10:00:00' }, { idAgenda: 'a1', horaInicio: '2026-12-04T10:00:00' }];
  assert.equal(m.bvMOcorrencia(lista, '7', '2026-12-11T10:00'), lista[1]);
  assert.equal(m.bvMOcorrencia(lista, 7, '2026-12-04T10:00:00'), lista[0]);
  assert.equal(m.bvMOcorrencia(lista, 'a1', '2026-12-04T10:00:00'), lista[2]);
  assert.equal(m.bvMOcorrencia(lista, '7', '2026-12-18T10:00:00'), undefined);
  assert.equal(m.bvMOcorrencia(lista, 'a1', undefined), undefined); // proposta sem inicio: nao acha (a fase 2 nao apaga)
  // bvMOcorrenciaOuInicio: o ajudante unico das tres buscas (fase 1 da recusa, fase 2 do reagendar, confirmacao do lembrete)
  const o = [{ idAgenda: 'x', horaInicio: '2026-12-04T10:00:00', idProfissional: 'b1' }, { idAgenda: 'y', horaInicio: '2026-12-11T10:00:00', idProfissional: 'b1' }];
  assert.equal(m.bvMOcorrenciaOuInicio(o, 'x', '2026-12-04T10:00'), o[0]); // pelo id
  assert.equal(m.bvMOcorrenciaOuInicio(o, 'z', '2026-12-11T10:00:00'), o[1]); // outro id: a unica do mesmo inicio
  assert.equal(m.bvMOcorrenciaOuInicio([...o, o[1]], 'z', '2026-12-11T10:00'), o[1]); // a mesma linha lida em duas listas conta uma vez
  assert.equal(m.bvMOcorrenciaOuInicio([...o, { ...o[1], idAgenda: 'w' }], 'z', '2026-12-11T10:00'), undefined); // duas linhas: ambiguo
  assert.equal(m.bvMOcorrenciaOuInicio([...o, { ...o[1], idAgenda: 'w', idProfissional: 'b2' }], 'z', '2026-12-11T10:00', (a) => a.idProfissional === 'b1'), o[1]); // o filtro desfaz a duvida
  assert.equal(m.bvMOcorrenciaOuInicio(o, 'z', '2026-12-18T10:00'), undefined);
  console.log('mensagens.test.js ocorrencia por id e inicio ok');
}

// Celular para a Graces (caso 174158, 07/12): o canal entregou 55 + DDD + 8 e a busca so acha com o 9. Numeros ficticios.
{
  const { bvMCelular, bvMSemDdi, bvMCom9 } = require('../workflows/shared/mensagens.js');
  const casos = [
    ['+551188887777', '11988887777'], ['551188887777', '11988887777'], ['1188887777', '1188887777'], // formato antigo: ganha o 9 so se o 55 saiu (sem 55 fica como veio)
    ['4561230000', '4561230000'], ['4791230000', '4791230000'], ['6591230000', '6591230000'], // sem 55: nunca teve DDI, nao e celular antigo
    ['+5511999998888', '11999998888'], ['11999998888', '11999998888'], ['(11) 99999-8888', '11999998888'], // ja com o 9
    ['555588887777', '55988887777'], ['5555988887777', '55988887777'], ['55988887777', '55988887777'], // DDD 55 (RS) com e sem DDI
    ['+551133334444', '1133334444'], ['1155554444', '1155554444'], // fixo (2 a 5 depois do DDD) nao ganha o 9: seria outra pessoa
    ['+5500000000001', '5500000000001'], ['+14155550100', '14155550100'], [null, ''], [undefined, ''], // simulado da suite, estrangeiro, vazio
  ];
  for (const [t, c] of casos) assert.equal(bvMCelular(t), c, String(t));
  assert.equal(bvMSemDdi('+551188887777'), '1188887777'); // o numero como veio, sem o DDI (2a busca)
  assert.equal(bvMCom9('1188887777'), '11988887777'); // o celular que a Graces devolve (comparacao de homonimo) ganha o 9 sem DDI
  assert.equal(bvMCom9('1133334444'), '1133334444');
  assert.equal(bvMSemDdi('1188887777'), bvMCelular('1188887777')); // sem 55: uma busca so
  assert.equal(bvMSemDdi('+5511999998888'), bvMCelular('+5511999998888')); // com o 9 os dois coincidem: nao ha 2a busca
  assert.equal(bvMSemDdi('+5500000000500'), '5500000000500'); // DDD 00 (simulado da suite): o 55 fica; sem ele a Graces responde 400
  console.log('mensagens.test.js celular para a Graces ok');
}

{ // Nome do contato no Chat Master (07/12, D5): so { id, name } (medido no TESTE: o update parcial mantem os outros campos e o numero)
  const { bvMContatoNome } = require('../workflows/shared/mensagens.js');
  assert.deepStrictEqual(bvMContatoNome('Carlos Mendes', '138449'), { path: '/api/contact/update', body: { id: '138449', name: 'Carlos Mendes' } });
  assert.deepStrictEqual(bvMContatoNome('Carlos Mendes', 236429).body, { id: '236429', name: 'Carlos Mendes' }); // bigint como numero ou texto
  assert.ok(!('number' in bvMContatoNome('Carlos Mendes', '1').body)); // nunca o telefone: id trocado so troca o nome
  for (const id of [null, undefined, '', '0', 0, '-5', 'abc', '12a', '1'.repeat(20)]) assert.strictEqual(bvMContatoNome('Carlos Mendes', id), null, String(id));
  for (const nome of [null, undefined, '', '   ', '\n\t']) assert.strictEqual(bvMContatoNome(nome, '7'), null, JSON.stringify(nome));
  assert.strictEqual(bvMContatoNome('Ana\nMaria ' + 'x'.repeat(200), '7').body.name, ('Ana Maria ' + 'x'.repeat(200)).slice(0, 80));
  // trava do TESTE (teste.contato_nome_ids): so o contato simulado; null (producao) = sem trava
  assert.strictEqual(bvMContatoNome('Carlos Mendes', '138449', [242273]), null);
  assert.deepStrictEqual(bvMContatoNome('Carlos Mendes', '242273', [242273]).body, { id: '242273', name: 'Carlos Mendes' });
  assert.strictEqual(bvMContatoNome('Carlos Mendes', '242273', []), null);
  assert.ok(bvMContatoNome('Carlos Mendes', '138449', null));
  console.log('mensagens.test.js nome do contato ok');
}

// Toque em lista do sistema (decisao do lembrete, convite): so o titulo exato, em texto; a recepcao ainda confere a ultima lista do contato
{
  const c = { titulo_agendar: 'Agendar horário', titulo_parar: 'Não receber mais' };
  for (const t of ['Remarcar', 'Cancelar mesmo', 'Agendar horário', 'Não receber mais']) assert.equal(bvMToqueSistema({ tipo: 'texto', conteudo: ` ${t} ` }, c), t);
  for (const m of [{ tipo: 'texto', conteudo: 'quero remarcar' }, { tipo: 'audio', conteudo: 'Remarcar' }, { tipo: 'texto', conteudo: '' }, null]) assert.equal(bvMToqueSistema(m, c), null);
}
console.log('mensagens.test.js toque em lista do sistema ok');
{ // reenvio conferido (P10, I4): so envia depois de um GET que prova que a mensagem nao esta no chamado
  const saida = { texto: 'Posso marcar\n sábado  às 9h?', desde: '2026-12-10T12:00:00.000Z' };
  const msg = (o) => ({ fromMe: true, origemDoEnvio: 'api', mediaType: 'chat', createdAt: '2026-12-10T12:00:20.000Z', body: 'Posso marcar sábado às 9h?', aguardandoEnvio: false, ...o });
  const acao = (l, s = saida) => bvMReenvio(s, { messages: l }).acao;
  // sem GET (null, corpo fora do formato) nunca envia
  for (const r of [null, undefined, {}, { messages: 'x' }, 'html']) assert.equal(bvMReenvio(saida, r).acao, 'sem_conferencia');
  assert.equal(acao([]), 'enviar'); // GET feito e a mensagem nao esta la
  assert.equal(acao([msg()]), 'ja_entregue'); // espacos e quebras normalizados
  assert.equal(acao([msg({ aguardandoEnvio: true })]), 'ja_entregue'); // na fila do Chat Master (conexao fora): conta como aceita
  // so casa mensagem da API: aparelho, painel e sistema nao
  for (const o of ['app', 'agendamento', 'sistema', undefined, null]) assert.equal(acao([msg({ origemDoEnvio: o })]), 'enviar', String(o));
  assert.equal(acao([msg({ fromMe: false })]), 'enviar'); // fala do cliente com o mesmo texto
  assert.equal(acao([msg({ mediaType: 'internal' })]), 'enviar'); // nota interna que o cliente nunca viu
  assert.equal(acao([msg({ createdAt: '2026-12-10T11:00:00.000Z' })]), 'enviar'); // igual, mas de antes do turno
  assert.equal(acao([msg({ createdAt: null })]), 'ja_entregue'); // data ilegivel: na duvida, nao duplica
  assert.equal(acao([msg({ body: 'outra coisa' })]), 'enviar');
  // lista: o texto da pergunta fica em interativo.texto
  assert.equal(acao([msg({ body: '', interativo: { texto: 'Posso marcar sábado às 9h?', opcoes: [{ titulo: '09:00' }] } })]), 'ja_entregue');
  assert.equal(acao([null, msg()]), 'ja_entregue'); // entrada nula na lista nao quebra
  // nota interna: uma por chamado e turno, na ordem das posicoes, so texto do agente; sem chamado nao ha nota
  const n = bvMReenvioNota([{ ticket_id: '9', turno_id: 't', posicao: 2, texto: 'B' }, { ticket_id: 9, turno_id: 't', posicao: 1, texto: 'A' },
    { ticket_id: null, turno_id: 'u', posicao: 1, texto: 'C' }, { ticket_id: '0', turno_id: 'v', posicao: 1, texto: 'D' }]);
  assert.equal(n.length, 1);
  assert.equal(n[0].ticketId, '9');
  assert.match(n[0].body, /- A\n- B$/);
  assert.deepEqual(bvMReenvioNota([]), []);
  assert.deepEqual(bvMReenvioNota(undefined), []);
  console.log('mensagens.test.js reenvio conferido ok');
}
{ // M04: "mto"/"mt" so fecham junto de agradecimento; "mto cedo" e pedido com assunto pedem resposta
  const { bvMSoAgradeceu: G, bvMServicos: S } = require('../workflows/shared/mensagens.js');
  for (const t of ['ok mto obrigado', 'Mto obrigada', 'mt obrigado', 'obg mto']) assert.equal(G([t]), true, t);
  for (const t of ['mto cedo', 'mto', 'mt bom', 'mto obrigado, e amanhã?', 'mto obrigado e amanhã 10h', 'mto obrigado, tem horário', 'ok mto tarde', 'ok mto mais tarde', 'muito tarde ok']) assert.equal(G([t]), false, t);
  // S6 (16/12): "pra"/"aí" no fim e frases que juntam confirmacao e agradecimento fecham; cada frase precisa do seu agradecimento ou confirmacao
  for (const t of ['obrigado aí', 'valeu pra', 'brigado. até mais', 'Valeu aí, até mais', 'muito obrigado pra vcs', 'obrigado, boa tarde', 'valeu, até amanhã', 'Obrigado, bom dia', 'valeu, boa noite']) for (const c of [false, true]) assert.equal(G([t], c), true, t + c);
  // revisao (16/12): dia ou periodo solto ou depois de "pra"/"aí" e escolha do horario oferecido, nao fecho; so depois de cumprimento ou despedida
  for (const t of ['pra amanhã, obrigado', 'Pra amanhã. Obrigado', 'ok pra amanhã', 'ok pra amanhã então', 'beleza pra amanhã', 'beleza, para amanhã então', 'Valeu pra amanhã', 'certo pra amanhã', 'blz pra tarde',
    'ok pra noite', 'Obrigado. Ok pra tarde', 'Obrigado!\nPra amanhã', 'ok ai amanha', 'ok amanhã', 'Sim, pode ser. Ok pra amanhã', 'Pode ser. Ok amanhã', 'obrigado, dia',
    'Valeu, boa. Amanhã', 'Ok boa amanhã', 'Show, boa, amanhã então', 'Valeu, boa. Tarde']) for (const c of [false, true]) assert.equal(G([t], c), false, t + c);
  for (const t of ['Sim, pode ser. Muito obrigado, até amanhã', 'Pode ser! Obrigado aí', 'Ok. Pode ser sim']) assert.equal(G([t], true), true, t);
  for (const t of ['obrigado, pode marcar pra amanhã?', 'valeu, mas e o sábado?', 'obrigado, pode marcar pra amanhã', 'valeu, mas e o sábado', 'Pode ser. Amanhã', 'Pode ser, amanhã', 'Sim, tarde', 'Sim. À tarde', 'obrigado aí. pode marcar', 'valeu pra. e amanhã']) for (const c of [false, true]) assert.equal(G([t], c), false, t + c);
  assert.equal(G(['Sim, pode ser. Muito obrigado, até amanhã']), false); // sem o argumento, a confirmacao nao fecha
  // val2012 (C3, 11041): "Obrigado pode deixar", "Não, obrigado" e "🤣🙏👍" reavisavam a equipe e prendiam a conversa; "vou sim" e "estarei lá"
  // confirmam (278). "Não" sozinho, "não entendi", "não vou" e "pode deixar marcado pra amanhã" seguem pedindo resposta
  for (const t of ['Obrigado pode deixar', 'Pode deixar', 'Não, obrigado', 'Não obrigada!', '🤣🙏👍', 'Vou sim', 'Ok, estarei lá', 'vou lá, valeu']) assert.equal(G([t], true), true, t);
  for (const t of ['Não, obrigado', '🤣🙏👍', '😂👍']) assert.equal(G([t]), true, t);
  // revisao M5: o riso fecha a conversa com a equipe, mas nao confirma a presenca digitada no lembrete ("Sim 😂" pode ser ironia: vai ao agente)
  { const { bvMSimDigitado } = require('../workflows/shared/mensagens.js');
    assert.deepEqual(['Sim 😂', 'Sim 🤣', '😂', 'Sim 👍', 'Sim 🙏'].map(bvMSimDigitado), [false, false, false, true, true]); }
  for (const t of ['Não', 'Não entendi', 'Não vou', 'Não vou poder', 'pode deixar marcado pra amanhã', 'vou atrasar', 'não, mas obrigado', 'Vou ver e te falo']) for (const c of [false, true]) assert.equal(G([t], c), false, t + c);
  assert.equal(require('../workflows/shared/mensagens.js').bvMRetomaFila({ equipe_respondeu: true, depois: '["Obrigado pode deixar","🤣🙏👍"]' }), false); // encerramento calado, sem reaviso
  // lembrete sem o "2a vez" apagado pela equipe (FR-005), em servico unico, em grupo e na seguidora
  const l = { id: 1, dados: { servico: 'corte adulto 2º vez', barbeiro: 'Kiel' } };
  assert.deepEqual(S(l), { servico: 'corte adulto', barbeiro: 'Kiel' });
  const g = [{ id: 1, servico: 'corte adulto 2ª vez', barbeiro: 'Kiel' }, { id: 2, servico: 'barba design', barbeiro: 'Kiel' }];
  assert.deepEqual(S({ ...l, grupo: g }), { servico: 'corte adulto e barba design', barbeiro: 'Kiel' });
  assert.deepEqual(S({ id: 2, dados: { servico: 'barba design 2 vez', barbeiro: 'Kiel' }, grupo: g }), { servico: 'barba design', barbeiro: 'Kiel' });
  console.log('mensagens.test.js textos em codigo ok');
}

// Loja aberta (transferencia, 10/12): relogio injetado em UTC (SP = UTC-3), segunda a domingo
{
  const { bvMLojaAberta } = require('../workflows/shared/mensagens.js');
  const f = { 1: ['12:00', '22:00'], 2: ['08:00', '22:00'], 7: ['08:00', '18:00'] };
  const aberta = (iso) => bvMLojaAberta(Date.parse(iso), f);
  assert.equal(aberta('2026-12-07T14:59:00Z'), false); // segunda 11:59
  assert.equal(aberta('2026-12-07T15:00:00Z'), true); // segunda 12:00
  assert.equal(aberta('2026-12-08T10:59:00Z'), false); // terca 07:59
  assert.equal(aberta('2026-12-08T11:00:00Z'), true); // terca 08:00
  assert.equal(aberta('2026-12-09T00:59:00Z'), true); // terca 21:59 (ja e quarta em UTC)
  assert.equal(aberta('2026-12-09T01:00:00Z'), false); // terca 22:00
  assert.equal(aberta('2026-12-13T20:59:00Z'), true); // domingo 17:59
  assert.equal(aberta('2026-12-13T21:00:00Z'), false); // domingo 18:00
  assert.equal(aberta('2026-12-08T05:00:00Z'), false); // madrugada
  assert.equal(aberta('2026-12-09T15:00:00Z'), false); // quarta sem faixa = fechada
  assert.equal(bvMLojaAberta(Date.parse('2026-12-08T15:00:00Z'), f, ['2026-12-08']), false); // terca 12:00 em data fechada (feriado)
  assert.equal(bvMLojaAberta(Date.parse('2026-12-08T15:00:00Z'), f, ['2026-12-25']), true);
  assert.equal(bvMLojaAberta(Date.now(), undefined), true); // sem config = aberta
  assert.equal(bvMLojaAberta(NaN, f), true);
  console.log('mensagens.test.js loja aberta ok');
}

// F3 (PROD 14/12): a retomada de uma busca de remarcacao (servico do agendamento que ja existe) diz remarcar, nao "terminou de marcar"
{
  const m = require('../workflows/shared/mensagens.js');
  const textos = { retomada_confirmar: 'Oi, {nome}! Ficou faltando só confirmar {resumo}. Ainda quer esse horário?', retomada_continuar: 'Oi, {nome}! A gente não terminou de marcar {servico}. Quer continuar de onde paramos?',
    retomada_remarcar: 'Oi, {nome}! A gente não terminou de remarcar {servico}. Quer continuar de onde paramos?' };
  const l = (o) => ({ contato_id: 1, telefone: '5511999998888', nome: 'Joca', servico: 'Cabelo adulto + barba', proposta: null, ...o });
  assert.equal(m.bvMRetomada(l({ remarcar: true }), { wid: '159', fila: '107', textos }).texto, 'Oi, Joca! A gente não terminou de remarcar o seu Cabelo adulto + barba. Quer continuar de onde paramos?');
  assert.match(m.bvMRetomada(l({ remarcar: false }), { wid: '159', fila: '107', textos }).texto, /não terminou de marcar o seu Cabelo/);
  assert.match(m.bvMRetomada(l({ remarcar: true, proposta: { acao: 'reagendar', dados: { servico: 'corte adulto', data: '2026-12-21', hora: '13:00' } } }), { wid: '159', fila: '107', textos }).texto, /confirmar a remarcação do seu corte adulto/); // com proposta, o resumo
  assert.match(m.bvMRetomada(l({ remarcar: true }), { wid: '159', fila: '107', textos: { ...textos, retomada_remarcar: '' } }).texto, /não terminou de marcar/); // sem o texto novo, o de sempre
  console.log('mensagens.test.js retomada de remarcacao ok');
}
