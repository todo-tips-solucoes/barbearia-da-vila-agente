// Remarcar para outro dia sem hora dita (owner, 21/12; PROD 19/12, contato 589): a busca procura primeiro a hora do agendamento, com o
// barbeiro dele; livre, sai direto o resumo da remarcacao; ocupada, a lista do dia diz que ela nao esta livre. Falas inventadas.
const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
const T2 = '22222222-2222-4222-8222-222222222222';
const cfg = { ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, testeId: TESTE, cadastroLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }],
  agendamentosMaxDia: 3, confirmaAteDias: 3, lista: { max_itens: 10, max_titulo: 24 }, textos: { encaminhar_equipe: 'TEXTO EQUIPE' }, remarcarNoAgendar: true, remarcarMesmaHora: true };
const desl = { ...cfg, remarcarMesmaHora: false };
const ok = (b) => ({ status: 200, body: b });
const D = '2026-12-22'; // terca; o agendamento e de segunda, 21/12 15:20 (barba do pacote, com o Rodrigo)
const AG = { opcao_id: '1', idAgenda: 'ag1', horaInicio: '2026-12-21T15:20:00', idServico: 'sv-barba', servico: 'barba', idProfissional: 'rod', profissional: 'Rodrigo', recorrente: false };
const FUT = { idAgenda: 'ag1', idServico: 'sv-barba', horaInicio: '2026-12-21T15:20:00', servico: 'barba', idProfissional: 'rod', fim: '16:00', pacote: true };
const ped = (extra = {}) => ({ idCliente: 'c1', cliente_nome: 'Cliente', agendamentos: [AG], futuros: [FUT], ...extra });
const FALA = 'desmarcar segunda e passar pra terça';
const FALAS = ['tem horário segunda ou terça de tarde?', '15:20', 'Sim', FALA]; // a sessao do 589: a 15:20 foi escolhida antes, para a segunda
const ent = (o, c = cfg) => { const n = g.bvGNormalizar({ contato_id: '7', telefone: '+5500000000001', turno_id: T2, ambiente: c.ambiente, operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', texto_cliente: FALA, sinais: JSON.stringify({ falas: FALAS }), ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const plano = (o = {}, ctx = {}, c = cfg) => g.bvGPlano(ent(o, c), { opcoes: {}, pedido: ped(), dia: { agendados: 0 }, ...ctx }, c);
// a grade do barbeiro do agendamento no dia de destino (horarios-livres e horarios, uma consulta por barbeiro)
const grade = (p, horarios, c = cfg) => g.bvGPasso(p.st, [...p.reqs.filter((q) => q.path === '/agenda/horarios-livres').map(() => ok({ minutos: 40, horarios })), ...p.reqs.filter((q) => q.path === '/agenda/horarios').map(() => ok([]))], c).final;
const nova = (f) => f.efeitos.proposta_nova;

// ---- 589: a mesma hora livre vai direto ao resumo da remarcacao (nada e gravado antes do sim) ----
{
  const p = plano();
  assert.deepEqual(p.reqs.map((q) => [q.path, q.qs.idProfissional, q.qs.data]), [['/agenda/horarios-livres', 'rod', D], ['/agenda/horarios', 'rod', D]]); // o barbeiro do agendamento, o dia todo
  assert.equal(p.st.meta.mesmaHora, '15:20');
  const f = grade(p, ['14:40', '15:20', '16:00']);
  assert.deepEqual([f.resultado.ok, f.resultado.aguardando_confirmacao, f.resultado.resumo], [true, true, 'Remarcar barba de 21/12 15:20 para terça-feira, 22/12 às 15:20 com Rodrigo']);
  assert.deepEqual([nova(f).acao, nova(f).dados.idAgenda, nova(f).dados.hora, nova(f).dados.idProfissional, nova(f).dados.pacote, nova(f).dados.mesma_hora], ['reagendar', 'ag1', '15:20', 'rod', true, true]);
  assert.match(f.resultado.orientacao, /^a mesma hora do agendamento está livre nesse dia: mande o resumo como veio e peça a confirmação, sem lista; com o sim, chame reagendar só com o proposta_id/);
  assert.equal(f.resultado.opcoes, undefined); // o modelo nao recebe a lista: o Compor nao a manda sob o resumo (proposta nova no turno)
  assert.deepEqual([f.efeitos.opcoes.tipo, f.efeitos.opcoes.itens.length, f.efeitos.pedido.mesma_hora_vista, f.efeitos.pedido.busca.livre], ['horario', 3, `${D},*`, '2']); // a lista do dia fica guardada; '*': uma vez por sessao (M6)
  assert.deepEqual(f.efeitos.pedido.barbeiro, { idProfissional: 'rod', apelido: 'Rodrigo' });
  assert.equal(g.bvGParams({ contato_id: '7', turno_id: T2 }, f.efeitos)[4], 'reagendar'); // o Persistir grava a proposta pendente
  // com o cancelar da lista "Remarcar / Cancelar mesmo" do mesmo agendamento aguardando: sai o resumo, sem aviso de pendente descartada
  const canc = { acao: 'cancelar', mesmo_turno: false, dados: { idAgenda: 'ag1', horaInicio: AG.horaInicio, recorrente: false, servico: 'barba', barbeiro: 'Rodrigo', resumo: 'Cancelar barba' } };
  const fc = grade(plano({}, { pendente: canc }), ['15:20']);
  assert.deepEqual([nova(fc).acao, fc.resultado.pendente_descartada], ['reagendar', undefined]);
  // a hora dita igual a do agendamento ("o das 15:20"), em qualquer fala da sessao, nao e outra hora; "no mesmo horário" tambem nao
  for (const falas of [['passa o das 15:20 de segunda pra terça'], ['remarca pra terça no mesmo horário'], ['tem às 15:20 na terça?', 'sim, muda pra lá']]) {
    assert.equal(plano({ texto_cliente: falas[falas.length - 1], sinais: JSON.stringify({ falas }) }).st.meta.mesmaHora, '15:20', falas.join(' | '));
  }
  // o 589 com a proposta de terca pendente (val-2012-a, A5): agendar de outro horario no destino segue pendente e sai a lista, como hoje (I4);
  // a pendente na mesma hora, ou em outro dia, nao muda a regra
  const ag16 = { acao: 'agendar', mesmo_turno: false, dados: { idServico: 'sv-barba', servico: 'barba', idProfissional: 'rod', data: D, hora: '16:00', resumo: 'Agendar barba' } };
  const pt = plano({}, { pendente: ag16 });
  assert.equal(pt.st.meta.mesmaHora, undefined);
  const ft = grade(pt, ['14:40', '15:20', '16:00']);
  assert.deepEqual([nova(ft), ft.resultado.opcoes.length], [undefined, 3]);
  for (const pend of [{ ...ag16, dados: { ...ag16.dados, hora: '15:20' } }, { ...ag16, dados: { ...ag16.dados, data: '2026-12-23' } }, { ...ag16, acao: 'reagendar', dados: { ...ag16.dados, hora: '15:20' } }]) {
    assert.equal(plano({}, { pendente: pend }).st.meta.mesmaHora, '15:20', JSON.stringify(pend));
  }
  for (const pend of [{ ...ag16, acao: 'reagendar' }, { ...ag16, acao: 'agendar_conjunto', dados: { itens: [{ data: D, hora: '17:20' }] } }]) assert.equal(plano({}, { pendente: pend }).st.meta.mesmaHora, undefined, pend.acao);
  // M1: a segunda busca do turno, depois do resumo, manda o resumo (o cliente o recebe sem lista), nao "a lista montada"
  const rm = { acao: 'reagendar', mesmo_turno: true, dados: { ...nova(f).dados } };
  const seg = plano({ data: '2026-12-23' }, { opcoes: f.efeitos.opcoes, pedido: { ...ped(), ...f.efeitos.pedido }, pendente: rm });
  assert.match(seg.final.resultado.orientacao, /^neste turno já saiu o resumo da remarcação na mesma hora do agendamento \("Remarcar barba de 21\/12 15:20 para terça-feira, 22\/12 às 15:20 com Rodrigo"\)/);
  // M7: a fase 1 que recusa (a troca recusada neste turno) deixa a lista do dia, sem proposta
  const tr = grade(plano({}, { pedido: ped({ troca_recusada: { turno: T2, idAgenda: 'ag1', inicio: '2026-12-21T15:20' } }) }), ['15:20', '16:00']);
  assert.deepEqual([nova(tr), tr.resultado.opcoes.length], [undefined, 2]);
  console.log('remarcar-mesma-hora 589 ok');
}

// ---- a mesma hora ocupada: a lista do dia, como hoje, com a frase de que a hora dele nao esta livre ----
{
  const f = grade(plano(), ['14:40', '16:00']);
  assert.equal(nova(f), undefined);
  assert.deepEqual(f.resultado.opcoes.map((x) => x.hora), ['14:40', '16:00']);
  assert.match(f.resultado.orientacao, /^a hora do agendamento dele \(15:20\) não está livre em terça-feira, 22\/12: diga isso numa frase e pergunte qual horário da lista ele prefere/);
  assert.deepEqual([f.efeitos.opcoes.itens.length, f.efeitos.pedido.mesma_hora_vista], [2, D]); // sem resumo, so o dia (a regra vale em outro dia)
  // dia sem horario nenhum: a frase nao entra (vale a do dia sem horario, como hoje)
  const v = grade(plano(), []);
  assert.ok(!/15:20/.test(v.resultado.orientacao), v.resultado.orientacao);
  // a segunda busca do mesmo dia (o cliente nao quis o resumo ou pediu outro horario) mostra a lista, sem resumo nem frase; depois de
  // um resumo, a regra nao volta na sessao, nem em outro dia (M6: "não, esse horário não dá" e depois "e quarta?")
  for (const vista of [D, `${D},*`]) {
    const s = grade(plano({ data: vista === D ? D : '2026-12-23' }, { pedido: ped({ mesma_hora_vista: vista }) }), ['14:40', '15:20']);
    assert.deepEqual([nova(s), s.resultado.opcoes.length, /não está livre/.test(s.resultado.orientacao || '')], [undefined, 2, false]);
  }
  console.log('remarcar-mesma-hora ocupada ok');
}

// ---- fora da regra: segue como hoje (a lista do dia toda, sem resumo) ----
{
  const fora = (o, ctx, c = cfg) => { const p = plano(o, ctx, c); assert.ok(!p.final, JSON.stringify(p.final)); assert.equal(p.st.meta.mesmaHora, undefined, JSON.stringify(o)); return p; };
  const comoHoje = (o, ctx, c) => { const f = grade(fora(o, ctx, c), ['14:40', '15:20', '16:00'], c); assert.equal(nova(f), undefined); assert.equal(f.efeitos.pedido.mesma_hora_vista, undefined); };
  comoHoje({}, {}, desl); // chave desligada: tudo como era
  const so = (fala, falas = [fala]) => ({ texto_cliente: fala, sinais: JSON.stringify({ falas }) });
  // hora, periodo ou hora minima ditos na chamada ou nas falas desde a remarcacao
  fora({ hora: '17:00' });
  fora({ periodo: 'tarde' });
  for (const fala of ['passa pra terça às 17h', 'passa pra terça as 5 da tarde', 'muda pra terça de manhã', 'remarca pra terça mais tarde', 'remarca pra terça depois das 18',
    'muda pra terça a partir das 17', 'muda pra terça à noite', 'remarca pra terça meio-dia',
    // I2: as formas curtas da hora (o leitor da hora curta do campo hora)
    'muda pra terça pras 17', 'passa pra terça 17 horas', 'remarca pra terça umas 17', 'passa pra terça lá pelas 5',
    // I1: a recusa da hora ("outro horário", "mais cedo", a hora negada)
    'muda pra terça, mas em outro horário', 'passa pra terça, nesse horário não dá', 'muda pra terça, não pode ser no mesmo horário', 'passa pra terça mais cedo',
    'remarca pra terça, esse horário não', 'desmarca e passa pra terça, não consigo nesse horário']) fora(so(fala));
  fora(so('terça', ['quero remarcar meu corte pra às 17h', 'terça'])); // a hora dita antes, na mesma remarcacao
  // I3: a hora diferente dita em qualquer fala da sessao, antes da mudanca tambem (o padrao do 589: o modelo nao a levou)
  fora(so('sim, muda', ['tem horário terça às 17?', 'sim, muda']));
  fora(so('terça', ['muda meu horário de segunda pras 17', 'terça']));
  fora(so('terça', ['boa tarde, tem às 10?', 'quero remarcar meu corte', 'terça']));
  // a negacao que nao fala da hora nao e recusa dela ("agora", "senhora" nao sao hora)
  for (const fala of ['não vou conseguir ir segunda, passa pra terça', 'agora não dá, remarca pra terça', 'a senhora pode passar pra terça? segunda não dá']) {
    assert.equal(plano(so(fala)).st.meta.mesmaHora, '15:20', fala);
  }
  // "boa tarde" nao e periodo; periodo antes da mudanca (outro pedido da sessao) nao conta
  assert.equal(plano(so('terça', ['boa tarde', 'tem segunda de manhã?', 'quero remarcar meu corte', 'terça'])).st.meta.mesmaHora, '15:20');
  // sem a prova da remarcacao (nenhuma mudanca dita na sessao, sem recusa do lembrete) ou sem as falas do fluxo
  fora(so('terça', ['oi', 'terça']));
  fora({ sinais: undefined });
  // o mesmo dia do agendamento, outro barbeiro escolhido ou qualquer barbeiro, e os proximos dias ("Outro dia com ele")
  fora({ data: '2026-12-21' });
  fora({ qualquer: true });
  fora({}, { pedido: ped({ barbeiro: { idProfissional: 'kiel', apelido: 'Kiel' }, barbeiro_ag: 'ag1' }) });
  assert.equal(plano({}, { pedido: ped({ barbeiro: { idProfissional: 'rod', apelido: 'Rodrigo' }, barbeiro_ag: 'ag1' }) }).st.meta.mesmaHora, '15:20'); // o mesmo, escolhido de novo
  // gente por marcar no pedido; outro agendamento dele que comeca nessa hora no destino ou a cobre (M4); outro no dia de origem (M2)
  fora({}, { pedido: ped({ pessoas: { pedidas: 2, marcadas: 1 } }) });
  const outro = (horaInicio, extra = {}) => ped({ futuros: [FUT, { ...FUT, idAgenda: 'ag2', idServico: 'sv-corte', horaInicio, ...extra }] });
  fora({}, { pedido: outro(`${D}T15:20:00`) });
  fora({}, { pedido: outro(`${D}T15:00:00`, { fim: '15:40' }) });
  fora({}, { pedido: outro(`${D}T15:40:00`, { fim: '16:20' }) }); // a barba das 15:20 vai ate as 16:00
  fora({}, { pedido: outro('2026-12-21T16:00:00', { fim: '16:40' }) });
  assert.equal(plano({}, { pedido: outro(`${D}T16:00:00`, { fim: '16:40' }) }).st.meta.mesmaHora, '15:20'); // logo depois, sem encostar: vale
  // M3: outro barbeiro dito na sessao (com a lista de barbeiros lida) e o modelo sem o id_opcao_barbeiro
  const barbs = ped({ barbeiros: [{ opcao_id: '1', idProfissional: 'rod', apelido: 'Rodrigo' }, { opcao_id: '2', idProfissional: 'kiel', apelido: 'Kiel' }] });
  fora(so('passa pra terça com o Kiel'), { pedido: barbs });
  assert.equal(plano(so('passa pra terça com o Rodrigo'), { pedido: barbs }).st.meta.mesmaHora, '15:20');
  // a clausula do Jayme segue antes de tudo: o agendamento dele encaminha
  const jay = ped({ agendamentos: [{ ...AG, idProfissional: JAY, profissional: 'Jayme' }], futuros: [{ ...FUT, idProfissional: JAY }] });
  assert.equal(plano({}, { pedido: jay }).final.resultado.code, 'encaminhar_equipe');
  console.log('remarcar-mesma-hora fora da regra ok');
}

// ---- recusa do lembrete (`rec`): a recusa em pauta e a prova da remarcacao ----
{
  // o que o Registrar do bv-confirmacao grava, da linha do lembrete
  const rec = { idAgenda: 'ag1', inicio: '2026-12-21T15:20:00', servico: 'barba', barbeiro: 'Rodrigo', idProfissional: 'rod', idCliente: 'c1', em: '2026-12-20T14:50:00Z' };
  const p = g.bvGPlano(ent({ id_opcao_agendamento: 'rec', texto_cliente: 'pode ser terça', sinais: JSON.stringify({ falas: ['Não vou conseguir ir', 'pode ser terça'] }) }),
    { opcoes: {}, pedido: ped({ agendamentos: null, confirmacao_recusada: rec }), agora_ms: Date.parse('2026-12-20T15:00:00Z') }, { ...cfg, recusaJanelaMin: 60 });
  assert.equal(p.st.meta.mesmaHora, '15:20', JSON.stringify(p.final));
  const f = grade(p, ['15:20']);
  assert.deepEqual([nova(f).acao, nova(f).dados.idAgenda, nova(f).dados.hora], ['reagendar', 'ag1', '15:20']);
  console.log('remarcar-mesma-hora recusa do lembrete ok');
}

// ---- TESTE: o agendamento semeado e do barbeiro de teste, que nao e oferecido; a mesma hora e procurada entre os barbeiros do servico ----
{
  const tst = { ...cfg, ambiente: 'integracao', redirecionar: true, escritaLiberada: false };
  const agT = { ...AG, idProfissional: TESTE, profissional: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' };
  const pt = ped({ agendamentos: [agT], futuros: [{ ...FUT, idProfissional: TESTE }] });
  const p = plano({}, { pedido: pt }, tst);
  assert.deepEqual([p.reqs[0].path, p.st.meta.etapa, p.st.meta.agQualquer, p.st.meta.mesmaHora], ['/servicos/profissionais', 'ag_prof', true, '15:20']);
  const p2 = g.bvGPasso(p.st, [ok([{ idProfissional: 'kiel', apelido: 'Kiel' }, { idProfissional: TESTE, apelido: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' }, { idProfissional: 'rod', apelido: 'Rodrigo' }])], tst);
  assert.ok(!p2.reqs.some((q) => q.qs.idProfissional === TESTE)); // o de teste nunca e consultado nem oferecido
  const f = grade(p2, ['15:20'], tst);
  assert.deepEqual([nova(f).acao, nova(f).dados.hora, nova(f).dados.idAgenda], ['reagendar', '15:20', 'ag1']);
  assert.ok(!/TESTE/.test(f.resultado.resumo), f.resultado.resumo);
  // "com qualquer barbeiro" dito: fora da regra (a lista de todos, como hoje)
  assert.equal(plano({ qualquer: true }, { pedido: pt }, tst).st.meta.mesmaHora, undefined);
  // I5: a uniao so vale para o barbeiro de teste; outro barbeiro que o filtro tire nunca vira resumo com outro
  const fil = ped({ agendamentos: [{ ...AG, idProfissional: 'x9', profissional: 'Fulano Teste' }], futuros: [{ ...FUT, idProfissional: 'x9' }] });
  const pf = plano({}, { pedido: fil });
  assert.deepEqual([pf.st.meta.etapa, pf.st.meta.mesmaHora], ['ag_prof', undefined]);
  console.log('remarcar-mesma-hora TESTE ok');
}

// ---- a hora dita na chamada segue o caminho de antes: livre, o modelo chama reagendar com o id e o resumo sai sem lista ----
{
  const p = plano({ hora: '16:00', texto_cliente: 'passa pra terça às 16h', sinais: JSON.stringify({ falas: ['passa pra terça às 16h'] }) });
  assert.equal(p.st.meta.mesmaHora, undefined);
  const f = grade(p, ['14:40', '15:20', '16:00']);
  assert.equal(f.resultado.horario_pedido_livre, '2'); // a lista perto da hora (bvgPertoDaHora): 15:20 e 16:00
  assert.match(f.resultado.orientacao, /^o horário pedido está livre: chame reagendar com id_opcao_agendamento 1 e id_opcao_horario 2/);
  // a remarcacao no mesmo turno nao e barrada como escolha que o cliente nao fez (busca.livre)
  const r = g.bvGPlano(ent({ operacao: 'reagendar', id_opcao_horario: '2', data: undefined }), { opcoes: f.efeitos.opcoes, pedido: { ...ped(), ...f.efeitos.pedido }, dia: { agendados: 0 } }, cfg);
  assert.deepEqual([r.final.efeitos.proposta_nova.acao, r.final.efeitos.proposta_nova.dados.hora], ['reagendar', '16:00']);
  console.log('remarcar-mesma-hora hora dita ok');
}

// a escrita apaga a marca do dia ja tentado
assert.equal(g.BVG_PEDIDO_FEITO.mesma_hora_vista, null);
console.log('remarcar-mesma-hora.test.js ok');
