// Desistencia em cima da hora (owner, 20/12, item 20 da validacao de 20/12; PROD 1011, 967): faltando ate graces.cancelar_direto_min
// do horario, a desistencia dita cancela na mesma chamada da fase 1, sem a lista "Remarcar / Cancelar mesmo", e o cliente ouve que pode
// remarcar quando quiser. So com um agendamento so na janela, sem pedido de remarcar na fala, fora do pacote e do barbeiro que so a
// equipe agenda. A fase 2 inteira roda (agenda relida, DELETE so da ocorrencia, com ?data=). Tambem o "2a vez" fora do que o cliente le (D21).
const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAY = 'id-jay', T2 = '22222222-2222-4222-8222-222222222222';
const cfgT = { ambiente: 'integracao', redirecionar: true, testeId: TESTE, cadastroLiberado: false, lista: { max_itens: 10, max_titulo: 24 }, cancelarDiretoMin: 120 };
const cfgP = { ...cfgT, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }] };
const ok = (body) => ({ status: 200, body });
const AGORA = Date.parse('2026-12-21T13:00:00-03:00'); // segunda 13:00 em SP
const ag = (hora, extra = {}) => ({ idAgenda: `a${hora.replace(':', '')}`, horaInicio: `2026-12-21T${hora}:00`, idServico: 's1', descricaoServico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE ', recorrente: false, ...extra });
const ent = (o, c) => { const n = g.bvGNormalizar({ contato_id: '7', telefone: '+5511999998888', turno_id: T2, ambiente: c.ambiente, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
// meus_agendamentos e cancelar (fase 1) no mesmo turno, como o prompt manda
function cancelar(texto, ags, { c = cfgT, agora = AGORA, pedido = {} } = {}) {
  const e = g.bvGPasso(g.bvGPlano(ent({ operacao: 'meus_agendamentos' }, c), { pedido: { idCliente: 'c1' }, agora_ms: agora }, c).st, [ok(ags)], c).final.efeitos;
  return g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1', texto_cliente: texto }, c), { opcoes: e.opcoes, pedido: { idCliente: 'c1', ...e.pedido, ...pedido }, agora_ms: agora }, c);
}
const lista = (p) => !!(p.final && p.final.efeitos.opcoes && p.final.efeitos.opcoes.tipo === 'decisao_cancelamento');

// o caso: uma hora antes, "nao vou conseguir ir" cancela direto
{
  const p = cancelar('Boa tarde, não vou conseguir ir hoje', [ag('14:00'), ag('18:00', { idAgenda: 'amanha', horaInicio: '2026-12-22T18:00:00' })]);
  assert.deepEqual(p.reqs.map((q) => [q.m, q.path]), [['GET', '/agenda/agendamentos']]); // a fase 2: a agenda relida antes de apagar
  const d = g.bvGPasso(p.st, [ok([{ idAgenda: 'a1400', horaInicio: '2026-12-21T14:00:00', idServico: 's1', descricaoServico: 'corte adulto' }])], cfgT);
  assert.deepEqual(d.reqs, [{ m: 'DELETE', path: '/agenda/a1400', qs: { data: '2026-12-21' } }]); // so a ocorrencia, com o dia dela
  const f = g.bvGPasso(d.st, [ok({ sucesso: true })], cfgT).final;
  assert.match(f.resultado.feito, /^Cancelado: corte adulto em segunda-feira, 21\/12 às 14:00$/);
  assert.match(f.resultado.orientacao, /numa frase só e sem pergunta, diga que ele pode remarcar quando quiser/);
  assert.doesNotMatch(f.resultado.orientacao, /ofereça marcar outro horário/);
  assert.deepEqual([f.efeitos.proposta_nova.acao, f.efeitos.proposta_nova.estado, f.efeitos.pedido.direta], ['cancelar', 'executada', T2]);
  assert.deepEqual(f.efeitos.pedido.futuros.map((x) => x.idAgenda), ['amanha']);
  // o Persistir grava a proposta ja encerrada, com o turno deste: $5 acao, $7 sem proposta a atualizar, $8 o estado
  const pr = g.bvGParams({ contato_id: 7, turno_id: T2 }, f.efeitos);
  assert.deepEqual([pr[3], pr[4], pr[6], pr[7]], [T2, 'cancelar', '', 'executada']);
  // o campo derivado nao entra de fora, e a hora dita tem de ser a do agendamento
  assert.equal(g.bvGNormalizar({ contato_id: '7', telefone: '+5511999998888', turno_id: T2, ambiente: 'integracao', operacao: 'cancelar', id_opcao_agendamento: '1', desistiu: { horas: [] } }, cfgT).resultado.code, 'campo_desconhecido');
  assert.ok(lista(cancelar('não vou conseguir ir no das 15h', [ag('14:00')])));
  // DELETE que falhou: nada dado por cancelado, e a proposta registrada como falhou
  const fr = g.bvGPasso(d.st, [{ status: 409, body: { code: 'CONFLITO' } }], cfgT).final;
  assert.deepEqual([fr.efeitos.proposta_nova.estado, fr.resultado.feito], ['falhou', undefined]);
  // agenda relida sem a ocorrencia (outra pessoa ja limpou): nada e apagado
  assert.equal(g.bvGPasso(p.st, [ok([])], cfgT).final.resultado.code, 'agendamento_nao_encontrado');
  // o que o cliente diz para desistir, com o horario dele dito ou nao
  for (const t of ['cancela', 'pode cancelar meu horário de hoje', 'Não vou poder ir', 'não vai dar pra ir hoje, desculpa', 'não consigo ir às 14h', 'nao vou mais', 'desisti do corte', 'vou faltar hoje', 'Não vou conseguir ir no das 14:00', 'não vou conseguir ir, estou passando mal', 'espero que entenda, não vou poder ir']) {
    assert.ok(!lista(cancelar(t, [ag('14:00')])) && cancelar(t, [ag('14:00')]).reqs, t);
  }
  // sem desistencia explicita, com pedido de remarcar, atraso ou negacao: a lista de sempre
  for (const t of ['quero ver meu horário', 'como faço pra cancelar?', 'não vou conseguir ir, dá pra remarcar?', 'não vou conseguir ir, consigo às 16h?', 'não vou conseguir ir hoje, pode ser amanhã?',
    'não vou conseguir chegar a tempo', 'vou me atrasar uns 10 minutos', 'não precisa cancelar', 'desisti de cancelar', 'não vou conseguir ir, me espera?', 'não vou conseguir ir, passa pra outro dia', 'não vou conseguir ir sábado', 'não vou conseguir ir, pode passar o meu pras 18h?', 'não vou conseguir ir, dá pra esperar uns minutos?']) {
    assert.ok(lista(cancelar(t, [ag('14:00')])), t);
  }
  // falta ou desistencia negada e presenca (lote B C1): nem desistencia nem cancelamento direto
  for (const t of ['não vou faltar', 'obrigado, não vou faltar', 'n vou faltar', 'nao irei faltar', 'não desisti', 'não vou desistir', 'nunca vou faltar',
    'pode deixar, não vou faltar', 'beleza, não vou faltar não', 'não vou ter que faltar']) {
    assert.equal(require('../workflows/shared/agente.js').bvgDesistiu(t), null, t);
    assert.ok(lista(cancelar(t, [ag('14:00')])), t);
  }
  // so a desistencia inequivoca do agendamento inteiro (revisao de 21/12, B1): pergunta, hesitacao, outro horario, dia, barbeiro ou
  // pessoa, parte do servico, atraso ou duvida seguem a lista de sempre
  for (const t of ['acho que não vou conseguir ir', 'acho que não vou conseguir ir hoje', 'acho que não consigo ir', 'acho que não vai dar pra ir', 'talvez eu não consiga ir',
    'talvez não consiga ir', 'capaz que eu não consiga ir', 'se eu não conseguir ir te aviso', 'não sei se vou conseguir ir', 'não vou conseguir ir, tem mais cedo?',
    'não vou conseguir ir, tem à noite?', 'tem mais cedo?', 'não vou conseguir ir, consegue um encaixe mais pro final do dia?', 'me encaixa no próximo horário livre?',
    'não vou conseguir ir hoje, me encaixa no próximo horário livre?', 'nao vou conseguir ir. Pode me avisar quando tiver vaga?', 'Pode me avisar quando tiver vaga?',
    'não vou conseguir ir, pode ser com outro barbeiro?', 'não vou conseguir ir, vou mandar meu irmão no meu lugar', 'não vou conseguir ir, meu filho vai no meu lugar',
    'não vou conseguir ir, o Lucas vai', 'não vou conseguir ir às 15h, dá pra mais pro fim do dia?', 'não consigo ir no horário, tem vaga às 18?', 'não vou conseguir ir agora, só mais à noite',
    'desisti do corte, só a barba', 'desisti, vou fazer só a barba', 'cancela a barba e deixa só o corte', 'cancela só a barba', 'cancela a barba', 'cancela apenas o corte',
    'não vou poder ir com meu filho', 'meu filho não vai poder ir', 'nao vou mais conseguir chegar ai a tempo', 'vou faltar no trabalho pra ir, tranquilo', 'pode cancelar?',
    'vocês podem cancelar?', 'vcs cancelam se eu não for?', 'cancelaram meu horário?', 'quem cancelou?', 'o barbeiro cancelou?', 'desistiram de mim?', 'nao vou mais esperar',
    'não vou conseguir ir pro corte de 14h nem pro do meu filho', 'cancela o do meu filho', 'não vou ir nem fudendo kkk brincadeira já to indo', 'to indo, não vou conseguir ir antes',
    'não vai dar pra ir, pode cancelar?', 'não vou conseguir ir nesse horário', 'cancela os dois', 'a gente não vai conseguir ir', 'não vou conseguir ir, ainda não sei',
    // rodada 3 (revisao de 21/12): pedido de remarcar sem "?" e sem palavra de lista negra; a prova virou lista branca
    'não vou conseguir ir, dá pra empurrar meia hora', 'não vou conseguir ir, empurra um pouco', 'não vou conseguir ir, dá pra jogar pra frente', 'nao vou conseguir ir, posso ir mais pra frente',
    'não vou conseguir ir\nposso ir mais pra frente', 'nao vou conseguir ir, me ve um horario', 'não vou conseguir ir, consigo umas oito', 'não vou conseguir ir, o Pedro pode ir no meu horário',
    'dá pra empurrar meia hora', 'empurra um pouco', 'jogar pra frente', 'não vou conseguir ir no horário', 'cancela, vou marcar outro', 'não vou conseguir ir, tô atrasado']) {
    assert.ok(lista(cancelar(t, [ag('14:00')])), t);
  }
  // o que sobra alem da lista branca so pode ser o servico ou o barbeiro do proprio agendamento; servico composto citado e parte dele
  const kiel = { idProfissional: 'kiel', profissional: 'Kiel' };
  assert.ok(!lista(cancelar('não vou conseguir ir no corte com o Kiel', [ag('14:00', kiel)], { c: cfgP })));
  assert.ok(lista(cancelar('não vou conseguir ir no corte com o Pedro', [ag('14:00', kiel)], { c: cfgP })));
  assert.ok(lista(cancelar('desisti da barba', [ag('14:00')]))); // corte adulto: a barba nao e dele
  assert.ok(!lista(cancelar('desisti da barba', [ag('14:00', { descricaoServico: 'barba' })])));
  assert.ok(lista(cancelar('cancela a barba', [ag('14:00', { descricaoServico: 'corte e barba' })]))); // so parte do servico
  assert.ok(!lista(cancelar('não vou conseguir ir', [ag('14:00', { descricaoServico: 'cabelo + barba' })])));
  // a desistencia clara segue direta, com cumprimento, desculpa ou motivo junto
  for (const t of ['cancela, não quero mais', 'não vou mais precisar, obrigado', 'Ah não vou conseguir ir no corte não', 'não vou conseguir ir não', 'nem vou ir', 'n vou ir',
    'não dá pra ir', 'cancela ai', 'Cancela por favor', 'mano desisti kkk', 'eu desisto', 'não vou conseguir ir, tô preso no trânsito', 'nao vou conseguir ir hj',
    'tive um imprevisto, cancela', 'Oi, tudo bem? Não vou conseguir ir hoje', 'Bom dia! Só pra avisar que não vou conseguir ir', 'pode cancelar meu horário']) {
    assert.ok(!lista(cancelar(t, [ag('14:00')])), t);
  }
}
// a janela e a ambiguidade: fora das 2 h, ja comecou, dois agendamentos na janela, chave desligada, pacote, barbeiro so da equipe
{
  const t = 'não vou conseguir ir';
  assert.ok(lista(cancelar(t, [ag('16:00')]))); // 3 h antes
  assert.ok(!lista(cancelar(t, [ag('15:00')]))); // 2 h antes: ainda vale
  assert.ok(lista(cancelar(t, [ag('14:00'), ag('14:40', { idServico: 's2', descricaoServico: 'barba' })]))); // dois na janela (pai e filho): qual?
  assert.ok(lista(cancelar(t, [ag('14:00')], { c: { ...cfgT, cancelarDiretoMin: 0 } })));
  assert.ok(lista(cancelar(t, [ag('14:00')], { c: { ...cfgT, cancelarDiretoMin: undefined } }))); // sem a chave: desligada
  assert.ok(lista(cancelar(t, [ag('14:00')], { agora: Date.parse('2026-12-21T14:05:00-03:00') }))); // ja comecou
  assert.ok(lista(cancelar(t, [ag('14:00', { pacote: true })])));
  assert.ok(lista(cancelar(t, [ag('14:00')], { pedido: { direta: T2 } }))); // uma escrita direta por turno
  assert.ok(lista(cancelar(t, [ag('14:00')], { pedido: { retorno: T2 } }))); // turno de retorno do vigia (I3): a fala era para a equipe
  // outro agendamento no mesmo dia, mesmo fora das 2 h (I4): "nao vou conseguir ir hoje" pode ser os dois
  assert.ok(lista(cancelar('não vou conseguir ir hoje', [ag('14:00'), ag('17:30', { idServico: 's2', descricaoServico: 'corte infantil' })])));
  assert.ok(!lista(cancelar(t, [ag('14:00'), ag('17:30', { idAgenda: 'amanha', horaInicio: '2026-12-22T17:30:00' })]))); // o outro e amanha: segue direto
  // a agenda relida na hora de apagar (I2): outro agendamento na janela ou no mesmo dia, que os futuros nao traziam, e nada e apagado
  for (const outro of [{ idAgenda: 'novo', horaInicio: '2026-12-21T14:40:00', idServico: 's2' }, { idAgenda: 'novo', horaInicio: '2026-12-21T19:00:00', idServico: 's2' }]) {
    const p = cancelar(t, [ag('14:00')]);
    const f = g.bvGPasso(p.st, [ok([{ idAgenda: 'a1400', horaInicio: '2026-12-21T14:00:00', idServico: 's1' }, outro])], cfgT);
    assert.equal(f.reqs, undefined, JSON.stringify(f.reqs));
    assert.deepEqual([f.final.resultado.code, f.final.efeitos.proposta_nova.estado], ['agenda_mudou', 'falhou']);
    assert.match(f.final.resultado.orientacao, /nada foi cancelado/);
  }
  // PROD liberada: o barbeiro real cancela direto; o que so a equipe agenda segue a regra dele (a lista de sempre, nada direto)
  assert.ok(!lista(cancelar(t, [ag('14:00', { idProfissional: 'kiel', profissional: 'Kiel' })], { c: cfgP })));
  assert.ok(lista(cancelar(t, [ag('14:00', { idProfissional: JAY, profissional: 'Jayme' })], { c: cfgP })));
  // TESTE: agendamento de barbeiro real nunca e mexido (escrita_fora_do_teste, como antes)
  assert.equal(cancelar(t, [ag('14:00', { idProfissional: 'kiel', profissional: 'Kiel' })]).final.resultado.code, 'escrita_fora_do_teste');
  console.log('cancelar-direto.test.js desistencia em cima da hora ok');
}
// A linha do contexto do turno (revisao de 21/12, I5): o bvPrompt nao fala do cancelamento direto; a linha so sai no caso elegivel
{
  const a = require('../workflows/shared/agente.js');
  const agora = '2026-12-21 13:00:00', fut = [{ servico: 'corte adulto', horaInicio: '2026-12-21T14:00:00' }, { servico: 'corte adulto', horaInicio: '2026-12-28T14:00:00' }];
  const n = (s) => String(s);
  // o bvPrompt fica como era (fixo por deploy, para o cache, e igual em PROD com a chave em 0): nada de desistencia nem de cancelamento direto
  const pr = a.bvPrompt({ saida: { max_mensagens: 3 } });
  assert.ok(pr.includes('Pedido de cancelamento: com um só agendamento') && !/não vou conseguir ir|em cima da hora|remarcar quando quiser/.test(pr));
  const linha = a.bvContextoEmCima(a.bvgDesistiu('não vou conseguir ir'), fut, agora, 120, [{ id: JAY, nome: 'Jayme' }], n);
  assert.match(linha, /^\nDesistência em cima da hora \(dado\): o cliente desistiu de corte adulto às 14:00, que começa em menos de 120 min\. Neste turno chame meus_agendamentos e cancelar \(fase 1\)/);
  // chave em 0, sem desistencia, fora da janela, dois no mesmo dia, hora dita diferente, barbeiro que so a equipe agenda: nada
  for (const [d, f, min, hum] of [[a.bvgDesistiu('não vou conseguir ir'), fut, 0, []], [null, fut, 120, []], [a.bvgDesistiu('acho que não vou conseguir ir'), fut, 120, []],
    [a.bvgDesistiu('não vou conseguir ir'), [{ servico: 'corte', horaInicio: '2026-12-21T16:00:00' }], 120, []],
    [a.bvgDesistiu('não vou conseguir ir hoje'), [...fut, { servico: 'corte infantil', horaInicio: '2026-12-21T17:30:00' }], 120, []],
    [a.bvgDesistiu('não vou conseguir ir no das 15h'), fut, 120, []], [a.bvgDesistiu('não vou conseguir ir'), [{ ...fut[0], idProfissional: JAY }], 120, [{ id: JAY, nome: 'Jayme' }]]]) {
    assert.equal(a.bvContextoEmCima(d, f, agora, min, hum, n), '', JSON.stringify([d, f, min]));
  }
  // bvEmCima: o unico na janela e no dia; os de ontem e os que ja comecaram nao contam
  assert.equal(a.bvEmCima([{ horaInicio: '2026-12-21T12:00:00' }, fut[0]], agora, 120), fut[0]);
  assert.equal(a.bvEmCima([fut[0], { idAgenda: 'x', horaInicio: '2026-12-21T14:40:00' }], agora, 120), null);
  assert.equal(a.bvAgoraSP(AGORA), agora);
  assert.deepEqual([a.bvEmCima(fut, a.bvAgoraSP(undefined), 120), a.bvEmCima(fut, '', 120), a.bvEmCima(fut, agora, NaN)], [null, null, null]); // sem relogio ou sem chave: nada
  console.log('cancelar-direto.test.js linha do contexto ok');
}
// D21 (PROD 1011, 2666): "2º vez" nao chega ao cliente pela lista nem pelo modelo; o servico guardado segue o da Graces (FR-005)
{
  const ags = [ag('14:00', { descricaoServico: 'corte adulto 2º vez' })];
  const f = g.bvGPasso(g.bvGPlano(ent({ operacao: 'meus_agendamentos' }, cfgT), { pedido: { idCliente: 'c1' }, agora_ms: AGORA }, cfgT).st, [ok(ags)], cfgT).final;
  assert.equal(f.efeitos.opcoes.itens[0].rotulo, '21/12 14:00 corte adulto');
  assert.equal(f.resultado.agendamentos[0].servico, 'corte adulto');
  assert.equal(f.efeitos.opcoes.itens[0].valor.servico, 'corte adulto 2º vez');
  const p = cancelar('quero cancelar', ags, { agora: Date.parse('2026-12-20T09:00:00-03:00') });
  assert.equal(p.final.resultado.resumo, 'Cancelar corte adulto em segunda-feira, 21/12 às 14:00');
  // M2 (revisao de 21/12): o resumo do cancelamento de varios tambem
  const dois = [...ags, ag('16:00', { descricaoServico: 'barba 2ª vez' })];
  const e = g.bvGPasso(g.bvGPlano(ent({ operacao: 'meus_agendamentos' }, cfgT), { pedido: { idCliente: 'c1' }, agora_ms: AGORA }, cfgT).st, [ok(dois)], cfgT).final.efeitos;
  const pc = g.bvGPlano(ent({ operacao: 'cancelar', id_opcoes_agendamentos: ['1', '2'], texto_cliente: 'cancela os dois' }, cfgT), { opcoes: e.opcoes, pedido: { idCliente: 'c1', ...e.pedido }, agora_ms: Date.parse('2026-12-20T09:00:00-03:00') }, cfgT);
  assert.equal(pc.final.resultado.resumo, 'Cancelar corte adulto em segunda-feira, 21/12 às 14:00 e barba em segunda-feira, 21/12 às 16:00');
  console.log('cancelar-direto.test.js segunda vez fora do texto ok');
}
