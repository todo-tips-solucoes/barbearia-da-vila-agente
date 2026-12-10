// "Outro dia com ele" busca sozinho os proximos dias do mesmo barbeiro (owner, 10/12/2026; graces.outro_dia_dias)
const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAYME = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', S = 's1';
const cfg = { ambiente: 'integracao', redirecionar: true, testeId: TESTE, cadastroLiberado: false, lista: { max_itens: 10, max_titulo: 24 }, graces: { outro_dia_dias: 6, max_consultas_estagio: 20 },
  humanos: [{ id: JAYME, nome: 'Jayme' }] };
const off = { ...cfg, graces: { outro_dia_dias: 0, max_consultas_estagio: 20 } };
const base = { contato_id: '7', telefone: '+5500000000001', turno_id: '22222222-2222-4222-8222-222222222222', ambiente: 'integracao' };
const entrada = (o, c = cfg) => { const n = g.bvGNormalizar({ ...base, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const ok = (b) => ({ status: 200, body: b });
const AGORA = Date.parse('2026-12-10T14:00:00Z'); // quinta 10/12
const B1 = { idProfissional: 'b1', apelido: 'Pedro' };
const SV = { idServico: S, nome: 'corte adulto', preco: 85, minutos: 40, opcao_id: '1' };
const item = (v = {}) => ({ acao: 'outro_dia', data: '2026-12-11', ag: null, periodo: null, a_partir: null, ...v });
const decisao = (v) => ({ tipo: 'decisao_sem_horario', itens: [{ id: '1', rotulo: 'Outro horário no dia', valor: { acao: 'outro_horario' } }, { id: '2', rotulo: 'Outro dia com ele', valor: item(v) }, { id: '3', rotulo: 'Ver outros barbeiros', valor: { acao: 'outros_barbeiros', data: '2026-12-11', ag: null } }] });
const ctxDe = (v, pedido = {}, extra = {}) => ({ opcoes: decisao(v), pedido: { idCliente: 'c1', servico: SV, barbeiro: B1, ...pedido }, agora_ms: AGORA, ...extra });
const plano = (o = {}, ctx = ctxDe(), c = cfg) => g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '2', data: '2026-12-11', ...o }, c), ctx, c);
const D6 = ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
const vazio = () => ok({ minutos: 40, horarios: [], funcionamento: { horaFim: '20:00' } });
const dia = (hs) => ok({ minutos: 40, horarios: hs, funcionamento: { horaFim: '20:00' } });
const ocup = () => ok({ horarios: [] });
const passo = (p, grades, c = cfg) => g.bvGPasso(p.st, [...grades, ...grades.map(ocup)], c);

// 1. a cauda guarda a busca que falhou; desligado, o item e o de sempre
{
  const bu = (c, extra = {}) => { const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '1', data: '2026-12-11', periodo: 'tarde', ...extra }, c), { opcoes: {}, pedido: { idCliente: 'c1', servico: SV, barbeiros: [{ opcao_id: '1', ...B1 }, { opcao_id: '2', idProfissional: 'b2', apelido: 'Rafa' }] }, agora_ms: AGORA }, c); return g.bvGPasso(p.st, [vazio(), ocup()], c).final; };
  const l = bu(cfg), v = l.efeitos.opcoes.itens.find((x) => x.valor.acao === 'outro_dia');
  assert.deepEqual(v.valor, { acao: 'outro_dia', data: '2026-12-11', ag: null, periodo: 'tarde', a_partir: null });
  assert.match(l.resultado.orientacao, new RegExp(`id_opcao ${v.id} e a mesma data \\(2026-12-11\\)`));
  const d = bu(off);
  assert.deepEqual(d.efeitos.opcoes.itens.find((x) => x.valor.acao === 'outro_dia').valor, { acao: 'outro_dia' });
  assert.doesNotMatch(d.resultado.orientacao, /id_opcao/);
}

// 2. plano: 6 grades e 6 ocupacoes do mesmo barbeiro; os campos do modelo sao ignorados
{
  const p = plano({ qualquer: true, periodo: 'manha', hora: '15:00', id_opcao_barbeiro: '9', id_opcao_servico: '9' });
  assert.equal(p.reqs.length, 12);
  assert.deepEqual(p.reqs.slice(0, 6).map((q) => q.qs.data), D6);
  assert.ok(p.reqs.every((q) => q.qs.idProfissional === 'b1' && q.qs.idServico === S));
  assert.deepEqual(p.reqs.slice(6).map((q) => q.path), Array(6).fill('/agenda/horarios'));
  assert.deepEqual(p.st.meta.dias, D6);
}

// 3. primeiro dia com horario no periodo: pula o vazio e o que so tem tarde (periodo manha)
{
  const p = plano({}, ctxDe({ periodo: 'manha' }));
  const r = passo(p, [vazio(), dia(['14:00']), dia(['09:00', '10:20']), vazio(), vazio(), vazio()]).final;
  assert.equal(r.resultado.data, '2026-12-14');
  assert.equal(r.efeitos.opcoes.tipo, 'horario');
  assert.deepEqual(r.efeitos.opcoes.itens.map((x) => x.valor.data), ['2026-12-14', '2026-12-14']);
  assert.match(r.resultado.orientacao, /^próximo dia com horário de Pedro: segunda-feira, 14\/12\. Diga qual é o dia/);
  assert.ok(r.efeitos.pedido.busca.n > 0);
  assert.equal(r.efeitos.falha, undefined);
  // depois de achar, outra busca no turno (inclusive a do dia-base) e lista_ja_definida
  const ctx2 = { opcoes: r.efeitos.opcoes, pedido: { ...ctxDe().pedido, ...r.efeitos.pedido }, agora_ms: AGORA };
  for (const o of [{ id_opcao: undefined, data: '2026-12-11' }, { id_opcao: undefined, data: '2026-12-15' }]) {
    const x = g.bvGPlano(entrada({ operacao: 'horarios_livres', ...o }), ctx2, cfg).final;
    assert.equal(x.resultado.code, 'lista_ja_definida');
  }
}

// 4. dia fechado (400) e pulado; 5xx antes do achado fica registrado; sem nenhuma grade valida e falha
{
  const fechado = { status: 400, body: { code: 'PARAMETRO_INVALIDO' } };
  let r = passo(plano(), [fechado, dia(['10:00']), vazio(), vazio(), vazio(), vazio()]).final;
  assert.equal(r.resultado.data, '2026-12-13');
  assert.equal(r.efeitos.falha, undefined);
  r = passo(plano(), [{ status: 500, body: {} }, dia(['10:00']), vazio(), vazio(), vazio(), vazio()]).final;
  assert.equal(r.resultado.data, '2026-12-13');
  assert.equal(r.efeitos.falha.status, 500);
  r = passo(plano(), Array(6).fill(fechado)).final;
  assert.equal(r.resultado.ok, false);
  r = passo(plano(), [{ status: 500, body: {} }, ...Array(5).fill(vazio())]).final; // nenhum dia e um falhou: nunca afirma "nao tem"
  assert.equal(r.resultado.ok, false);
}

// 5. nenhum dia: a decisao volta sem "Outro horario no dia", o item avanca, "Ver outros barbeiros" intacto
{
  const r = passo(plano({}, ctxDe({ periodo: 'tarde' })), Array(6).fill(vazio())).final;
  assert.deepEqual(r.efeitos.opcoes.itens.map((x) => x.rotulo), ['Outro dia com ele', 'Ver outros barbeiros']);
  assert.deepEqual(r.efeitos.opcoes.itens[0].valor, item({ data: '2026-12-17', periodo: 'tarde' }));
  assert.deepEqual(r.efeitos.opcoes.itens[1].valor, { acao: 'outros_barbeiros', data: '2026-12-11', ag: null });
  assert.match(r.resultado.orientacao, /^Pedro não tem horário de tarde até quinta-feira, 17\/12 \(você só consultou ele\)/);
  assert.equal(r.efeitos.pedido.busca.n, 0);
  // com um item so, sem lista
  const c1 = ctxDe(); c1.opcoes = { tipo: 'decisao_sem_horario', itens: [c1.opcoes.itens[1]] };
  const u = passo(plano({}, c1), Array(6).fill(vazio())).final;
  assert.deepEqual([u.efeitos.opcoes, u.resultado.opcoes], [{}, undefined]);
  assert.match(u.resultado.orientacao, /pergunte qual outro dia ele prefere$/);
}

// 6. teto: 10 dias com max_consultas_estagio 6 dao 3 dias
{
  const c = { ...cfg, graces: { outro_dia_dias: 10, max_consultas_estagio: 6 } };
  assert.deepEqual(plano({}, ctxDe(), c).st.meta.dias, D6.slice(0, 3));
}

// 7. remarcacao: leva o agendamento, o barbeiro dele e a marca rec; dia que ele ja tem o mesmo servico fica fora
{
  const agd = { opcao_id: '5', idAgenda: 'a1', horaInicio: '2026-12-11T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro' };
  const fut = [{ idAgenda: 'a2', idServico: S, horaInicio: '2026-12-13T10:00:00', idProfissional: 'b1' }];
  const ctx = ctxDe({ ag: '5' }, { agendamentos: [agd], futuros: fut, barbeiro: undefined });
  const p = plano({}, ctx);
  assert.deepEqual(p.st.meta.dias, D6.filter((d) => d !== '2026-12-13'));
  assert.ok(p.reqs.every((q) => q.qs.idProfissional === 'b1'));
  const r = passo(p, [dia(['09:00']), ...Array(4).fill(vazio())]).final;
  assert.equal(r.efeitos.opcoes.itens[0].valor.rec.idAgenda, 'a1');
}
// agendamento novo: dia com agendamento dele com barbeiro so da equipe fica fora
{
  const ctx = ctxDe({}, { futuros: [{ idAgenda: 'a2', idServico: 's2', horaInicio: '2026-12-13T10:00:00', idProfissional: JAYME }] });
  assert.ok(!plano({}, ctx).st.meta.dias.includes('2026-12-13'));
}

// 8. clausula petrea
{
  const eq = plano({}, ctxDe({}, { ultimo: { humano: true } })).final;
  assert.equal(eq.resultado.code, 'encaminhar_equipe');
  const jay = plano({}, ctxDe({}, { barbeiro: { idProfissional: JAYME, apelido: 'Jayme' } }));
  assert.equal((jay.final || {}).resultado && jay.final.resultado.ok, false);
  assert.ok(!jay.reqs);
  const teste = plano({ ambiente: 'producao' }, ctxDe({}, { barbeiro: { idProfissional: TESTE, apelido: 'ZZ TESTE' } }), { ...cfg, ambiente: 'producao' });
  assert.ok(!teste.reqs);
}

// 9. dia dito: busca comum da data do modelo, sem dias
{
  const p = plano({ data: '2026-12-15', texto_cliente: 'pode ser na terça' });
  assert.equal(p.reqs.length, 2);
  assert.equal(p.st.meta.dias, undefined);
}

// 9b. mesma data do item com dia dito (sexta, ou o primeiro dia que tiver): vale a busca de varios dias; data nova sem dia dito: busca comum
{
  const p = plano({ data: '2026-12-11', texto_cliente: 'quero sexta de manhã com ele, ou o primeiro dia que tiver' });
  assert.equal(p.reqs.length, 12);
  assert.deepEqual(p.st.meta.dias, D6);
  const q = plano({ data: '2026-12-20', texto_cliente: 'tenta dia 20 então' });
  assert.equal(q.reqs.length, 2);
  assert.equal(q.st.meta.dias, undefined);
}

// 11. oferta sem data com id_opcao: opcao_desconhecida; desligado, nao muda
{
  const c = ctxDe(); c.opcoes.itens[1].valor = { acao: 'outro_dia' };
  assert.equal(plano({}, c).final.resultado.code, 'opcao_desconhecida');
  const d = plano({}, ctxDe(), off);
  assert.ok(!d.st || !d.st.meta.dias);
}

// 12. piso: base no passado comeca em hoje
assert.deepEqual([g.bvgProximosDias('2026-12-01', 2, AGORA), g.bvgProximosDias('2026-12-10', 2, AGORA), g.bvgProximosDias('2026-12-11', 1, NaN)], [['2026-12-10', '2026-12-11'], ['2026-12-11', '2026-12-12'], ['2026-12-12']]);
console.log('ok outro-dia');
