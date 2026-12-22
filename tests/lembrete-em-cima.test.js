// Recusa ao lembrete em cima da hora (owner, 21/12; lote pos-validacao de 20/12, frente B). A recusa de presenca dada ao lembrete de
// 24 h (toque em "Não vou poder" ou texto) ou ao de 1 h, faltando ate graces.cancelar_direto_min para o horario, com esse lembrete
// como o unico aberto, segue o item 20: cancela direto e diz que pode remarcar quando quiser. O toque vira turno do agente (a rota do
// titulo manda o "Não vou poder" ao agente e o id nao reivindica); a recusa curta vale como desistencia so com esse lembrete
// (bvgDesistiu com o lembrete, a hora dele amarrando o agendamento). Chave graces.cancelar_direto_lembrete; desligada, nada muda.
const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const a = require('../workflows/shared/agente.js');
const m = require('../workflows/shared/mensagens.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAY = 'id-jay', T2 = '22222222-2222-4222-8222-222222222222';
const cfgT = { ambiente: 'integracao', redirecionar: true, testeId: TESTE, cadastroLiberado: false, lista: { max_itens: 10, max_titulo: 24 }, cancelarDiretoMin: 120 };
const ok = (body) => ({ status: 200, body });
const AGORA = Date.parse('2026-12-21T13:00:00-03:00'); // segunda 13:00 em SP
const LEMB = { inicio: '2026-12-21T14:00:00' };
const ag = (hora, extra = {}) => ({ idAgenda: `a${hora.replace(':', '')}`, horaInicio: `2026-12-21T${hora}:00`, idServico: 's1', descricaoServico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE ', recorrente: false, ...extra });
const ent = (o) => { const n = g.bvGNormalizar({ contato_id: '7', telefone: '+5511999998888', turno_id: T2, ambiente: 'integracao', ...o }, cfgT); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
// meus_agendamentos e cancelar (fase 1) no mesmo turno, como a linha do contexto manda; sinais: o que o Preparar leva a ferramenta
function cancelar(texto, ags, sinais) {
  const e = g.bvGPasso(g.bvGPlano(ent({ operacao: 'meus_agendamentos' }), { pedido: { idCliente: 'c1' }, agora_ms: AGORA }, cfgT).st, [ok(ags)], cfgT).final.efeitos;
  return g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1', texto_cliente: texto, ...(sinais ? { sinais } : {}) }), { opcoes: e.opcoes, pedido: { idCliente: 'c1', ...e.pedido }, agora_ms: AGORA }, cfgT);
}
const lista = (p) => !!(p.final && p.final.efeitos.opcoes && p.final.efeitos.opcoes.tipo === 'decisao_cancelamento');
const direto = (p) => !p.final && p.reqs.length === 1 && p.reqs[0].m === 'GET' && p.reqs[0].path === '/agenda/agendamentos'; // a fase 2: a agenda relida antes de apagar

// a recusa curta do lembrete ("Não vou poder", o titulo do toque) so e desistencia com o lembrete em cima da hora
{
  assert.equal(a.bvgDesistiu('Não vou poder'), null); // o item 20 sozinho nao a reconhece (a causa do toque cair na lista)
  assert.deepEqual(a.bvgDesistiu('Não vou poder', LEMB), { horas: ['14:00'], resto: [], lembrete: true });
  for (const t of ['Não vou poder', 'não vou conseguir', 'Não posso', 'não consigo', 'não vai dar', 'não vou poder não', 'não vou poder, desculpa', 'Oi, não vou poder hoje',
    'não vou conseguir ir', 'não vou poder às 14h', 'infelizmente não vou poder, surgiu um imprevisto']) {
    const d = a.bvgDesistiu(t, LEMB);
    assert.ok(d && a.bvDesistiuDe(d, ag('14:00')), t);
  }
  // pergunta, outro horario, outro dia, atraso, negacao do cancelamento ou palavra fora da lista branca: a lista de sempre
  for (const t of ['não vou poder?', 'não vou poder às 15h', 'não vou poder, remarca pra amanhã', 'não consigo chegar no horário', 'não posso, dá pra mais tarde?',
    'não vou poder, mas não cancela', 'não', 'Confirmo', 'não vou poder, o Lucas vai no meu lugar']) {
    const d = a.bvgDesistiu(t, LEMB);
    assert.ok(!d || !a.bvDesistiuDe(d, ag('14:00')), t);
  }
  // o lembrete amarra o agendamento: a hora dele tem de ser a do agendamento em cima da hora; lembrete sem inicio valido nao conta
  assert.ok(!a.bvDesistiuDe(a.bvgDesistiu('Não vou poder', { inicio: '2026-12-21T14:30:00' }), ag('14:00')));
  assert.equal(a.bvgDesistiu('Não vou poder', { inicio: 'x' }), null);
  assert.deepEqual(a.bvgDesistiu('não vou conseguir ir'), { horas: [], resto: [] }); // sem o lembrete, o item 20 como era
}

// presenca dita com faltar ou desistir negado (revisao da frente B, C1): nunca o cancelamento direto, com ou sem o lembrete. A recusa curta
// nunca casa antes de faltar ou desistir, nem com poder ou conseguir no meio (os casos que esta frente abriria). A falta negada sem o
// modal ("não vou faltar", "não desisti") e da correcao da desistencia negada (BVG_DESISTE_NEGADA, outra branch): conferida so com ela
{
  const nunca = (t, l) => { const d = a.bvgDesistiu(t, l); return !d || !a.bvDesistiuDe(d, ag('14:00')); };
  for (const t of ['não vou poder faltar', 'não posso faltar', 'não vou poder desistir', 'não vou conseguir desistir', 'não vou desistir', 'não vou conseguir faltar',
    'não vou mais poder faltar', 'obrigado, não vou poder faltar não']) {
    assert.ok(nunca(t, LEMB) && nunca(t), t);
    assert.equal(a.bvContextoEmCima(a.bvgDesistiu(t, LEMB), [ag('14:00')], '2026-12-21 13:00:00', 120, [], String), '', t);
  }
  const negada = a.bvgDesistiu('não vou faltar') === null; // a correcao da desistencia negada ja esta na arvore (depois da integracao)
  if (!negada) console.log('lembrete-em-cima.test.js: sem a BVG_DESISTE_NEGADA nesta arvore; "não vou faltar" e afins conferidos so depois da integracao');
  for (const t of negada ? ['não vou faltar', 'Não vou faltar!', 'obrigado, não vou faltar', 'n vou faltar', 'nao irei faltar', 'nem vou faltar', 'não desisti', 'nunca vou faltar'] : []) {
    assert.ok(nunca(t, LEMB), t);
  }
}

// o lembrete a que a recusa curta responde: o unico aberto, em cima da hora
{
  const c = (inicio, o = {}) => ({ id: 9, servico: 'corte adulto', barbeiro: 'Kiel', inicio, ...o });
  const L = (cs, lh, agora = AGORA, min = 120) => m.bvMLembreteEmCima(cs, lh, agora, min);
  assert.deepEqual(L([c('2026-12-21T14:00:00')], null), c('2026-12-21T14:00:00'));
  assert.equal(L([c('2026-12-21T16:00:00')], null), null); // a 3 h: fora da janela (a lista de sempre)
  assert.ok(L([c('2026-12-21T15:00:00')], null)); // exatamente 2 h: dentro
  assert.equal(L([c('2026-12-21T12:59:00')], null), null); // ja comecou
  assert.equal(L([c('2026-12-21T13:00:30')], null), null); // comeca em menos de 1 min: o Ler contexto ja pode nao ve-la (M4)
  assert.ok(L([c('2026-12-21T13:02:00')], null));
  assert.equal(L([c('2026-12-21T14:00:00'), c('2026-12-22T10:00:00', { id: 10 })], null), null); // dois lembretes abertos: de qual ele fala?
  assert.equal(L([c('2026-12-21T14:00:00')], null, AGORA, 0), null); // chave em 0
  // sem confirmacao aberta (a de 24 h ja respondida), o lembrete de 1 h
  assert.deepEqual(L([], { servico: 'corte adulto', inicio: '2026-12-21T13:50:00' }), { servico: 'corte adulto', inicio: '2026-12-21T13:50:00' });
  assert.equal(L([c('2026-12-22T10:00:00')], { servico: 'corte adulto', inicio: '2026-12-21T13:50:00' }), null); // a de amanha aberta: ambiguo
  // R2-I1: a de 24 h sem resposta e o de 1 h do mesmo horario (o lembrete_ms do SQL ja e o envio mais recente dos dois); R3-M2: de
  // horarios diferentes, nenhum
  assert.deepEqual(L([c('2026-12-21T14:00:00', { lembrete_ms: 5000 })], { inicio: '2026-12-21T14:00:00', lembrete_ms: 5000 }), c('2026-12-21T14:00:00', { lembrete_ms: 5000 }));
  assert.equal(L([c('2026-12-21T14:00:00', { lembrete_ms: 1000 })], { inicio: '2026-12-21T13:50:00', lembrete_ms: 5000 }), null);
  assert.equal(L(undefined, undefined), null);
  assert.equal(L([{ id: 1 }], null), null); // linha sem inicio (contexto antigo): nunca em cima, sem quebrar o no
  assert.equal(m.bvMEmCima('x', AGORA, 120), false);
  // o lembrete e a ultima saida da barbearia (I2): nada do agente nem da equipe depois do envio (a ultima saida gravada); sem o envio, nao vale
  const env = AGORA - 3600000;
  assert.equal(m.bvMLembreteUltimo({ lembrete_ms: env }, null), true); // nenhuma saida gravada
  assert.equal(m.bvMLembreteUltimo({ lembrete_ms: env }, env + 20000), true); // a propria lista (folga de 60 s)
  assert.equal(m.bvMLembreteUltimo({ lembrete_ms: env }, env - 60000), true); // so antes
  assert.equal(m.bvMLembreteUltimo({ lembrete_ms: env }, env + 600000), false); // o agente ou a equipe falou depois ("não dá" a uma lista sem "?")
  assert.equal(m.bvMLembreteUltimo({ lembrete_ms: env }, String(env + 600000)), false); // bigint do Postgres em texto
  assert.equal(m.bvMLembreteUltimo({ enviada_ms: env }, null), false); // o envio vem do lembrete_ms (SQL), nao do enviada_ms da linha
  assert.equal(m.bvMLembreteUltimo({}, null), false);
  // o toque vai ao agente: chave ligada, o unico aberto em cima da hora, a lista do lembrete como a ultima saida, sem transferencia aberta e
  // fora da fila humana (I1), fora do barbeiro que so a equipe agenda e, no TESTE, so o de teste
  const cfg = { ligada: true, min: 120, humanos: [{ id: JAY, nome: 'Jayme' }], testeId: TESTE, filaHumana: 78 };
  // o lembrete desse horario (lembrete_ms: o envio mais recente, de 24 h ou de 1 h) e a ultima saida (ultima_saida_ms), a regra do Preparar
  const ab = (inicio, prof = TESTE) => ({ inicio, id_profissional: prof, lembrete_ms: env });
  const ok = { ultima_saida_ms: env + 1000, handoff_aberto: false, fila_id: 520 };
  assert.equal(m.bvMRecusaAoAgente([ab('2026-12-21T14:00:00')], AGORA, cfg, ok), true);
  assert.equal(m.bvMRecusaAoAgente([ab('2026-12-21T14:00:00')], AGORA, cfg, { ...ok, fila_id: null, handoff_aberto: 'f' }), true); // sem fila conhecida; booleano do Postgres
  assert.equal(m.bvMRecusaAoAgente([ab('2026-12-21T14:00:00')], AGORA, cfg, { ...ok, ultima_saida_ms: null }), true); // nenhuma saida gravada (o de 1 h sai pelo Chat Master)
  // R2-I1: a lista de 24 h, depois uma fala do agente, depois o de 1 h (que nao entra em mensagens): o de 1 h e o lembrete mais recente
  assert.equal(m.bvMRecusaAoAgente([{ ...ab('2026-12-21T14:00:00'), lembrete_ms: env + 3600000 }], AGORA, cfg, { ...ok, ultima_saida_ms: env + 600000 }), true);
  // R3-M2: com o lembrete de 1 h do mesmo horario, como o Preparar; com o de outro horario, nao (o Preparar tambem nao); sem a aberta, nao
  assert.equal(m.bvMRecusaAoAgente([ab('2026-12-21T14:00:00')], AGORA, cfg, { ...ok, lembrete_hora: { inicio: '2026-12-21T14:00:00', lembrete_ms: env } }), true);
  assert.equal(m.bvMRecusaAoAgente([ab('2026-12-21T14:00:00')], AGORA, cfg, { ...ok, lembrete_hora: { inicio: '2026-12-21T13:40:00', lembrete_ms: env } }), false);
  assert.equal(m.bvMRecusaAoAgente([], AGORA, cfg, { ...ok, lembrete_hora: { inicio: '2026-12-21T14:00:00', lembrete_ms: env } }), false);
  for (const [abs, c2, x] of [[[ab('2026-12-21T14:00:00')], { ...cfg, ligada: false }, ok], [[ab('2026-12-21T16:00:00')], cfg, ok], [[ab('2026-12-21T14:00:00', JAY)], { ...cfg, testeId: '' }, ok],
    [[ab('2026-12-21T14:00:00', 'real')], cfg, ok], [[ab('2026-12-21T14:00:00'), ab('2026-12-22T10:00:00')], cfg, ok], [[], cfg, ok], [undefined, cfg, ok],
    [[ab('2026-12-21T14:00:00')], cfg, { ...ok, ultima_saida_ms: env + 600000 }], [[{ ...ab('2026-12-21T14:00:00'), lembrete_ms: null }], cfg, ok],
    [[ab('2026-12-21T14:00:00')], cfg, { ...ok, handoff_aberto: true }], [[ab('2026-12-21T14:00:00')], cfg, { ...ok, handoff_aberto: 't' }],
    [[ab('2026-12-21T14:00:00')], cfg, { ...ok, fila_id: 78 }], [[ab('2026-12-21T14:00:00')], cfg, undefined]]) {
    assert.equal(m.bvMRecusaAoAgente(abs, AGORA, c2, x), false, JSON.stringify([abs, c2, x]));
  }
  assert.equal(m.bvMRecusaAoAgente([ab('2026-12-21T14:00:00', 'real')], AGORA, { ...cfg, testeId: '' }, ok), true); // PROD: barbeiro real
  assert.deepEqual([m.bvMHumano(JAY, cfg.humanos), m.bvMHumano('real', cfg.humanos), m.bvMHumano(JAY, null)], [true, false, false]);
}

// a rota do titulo: o toque em cima da hora vai ao agente; o gemeo ja respondido segue consumido
{
  const R = m.bvMTituloRota;
  assert.equal(R({ sim: false, abertas: 1, propostas: 0, ultima_lista: true, ao_agente: true }), 'agente');
  assert.equal(R({ sim: false, abertas: 1, propostas: 0, ultima_lista: true, ao_agente: false }), 'consumir'); // fora da janela: como hoje
  assert.equal(R({ sim: false, recentes: 1, ao_agente: true }), 'consumir'); // o id ja respondeu (lista enviada): o titulo nao vira turno
}

// o claim do toque: em cima da hora o id nao reivindica (o titulo do mesmo toque e do agente); o titulo e o agente reivindicam como sempre
{
  const E = m.bvMConfEscolher;
  const row = (o) => ({ id: 3, situacao: 'enviada', resposta: null, motivo: null, id_profissional: TESTE, futuro: true, repetidas: 0, inicio: '2026-12-21T14:00:00',
    lembrete_ms: AGORA - 3600000, ultima_saida_ms: AGORA - 3599000, handoff_aberto: false, fila_id: 520, ...o });
  const emCima = { ligada: true, min: 120, humanos: [], testeId: TESTE, filaHumana: 78 };
  const cfg = { testeId: TESTE, emCima, agoraMs: AGORA };
  const id = { origem: 'id', confirmado: false, mensagem_id: '3' };
  assert.deepEqual(E([row()], id, cfg), { acao: 'fim', code: 'ao_agente', row: row() });
  assert.equal(E([row()], { ...id, confirmado: true }, cfg).acao, 'claim'); // "Confirmo" no toque: como sempre
  assert.equal(E([row()], { ...id, origem: 'agente' }, cfg).acao, 'claim'); // o agente recusando pela ferramenta
  assert.equal(E([row()], { origem: 'titulo', confirmado: false, mensagem_id: null }, cfg).acao, 'claim'); // o titulo depois da espera: como sempre
  assert.equal(E([row({ inicio: '2026-12-21T16:00:00' })], id, cfg).acao, 'claim'); // a 3 h: a lista de sempre
  assert.equal(E([row()], id, { ...cfg, emCima: { ...emCima, ligada: false } }).acao, 'claim');
  assert.equal(E([row()], id, { testeId: TESTE }).acao, 'claim'); // sem a configuracao (no antigo): como sempre
  assert.equal(E([row(), row({ id: 4, inicio: '2026-12-22T10:00:00' })], id, cfg).acao, 'claim'); // outra confirmacao aberta: a do toque e a lista
  assert.equal(E([row({ resposta: 'recusada' })], id, cfg).code, 'repetida');
  // I1: com a conversa na equipe, outra saida depois da lista ou transferencia aberta, o id responde como sempre (a recusa e a lista)
  for (const o of [{ fila_id: 78 }, { ultima_saida_ms: AGORA - 600000 }, { handoff_aberto: true }]) assert.equal(E([row(o)], id, cfg).acao, 'claim', JSON.stringify(o));
  // M2: o id atrasado, com o horario ja cancelado pelo agente e ainda em cima da hora, fica calado; fora da janela ou sem a chave, como antes
  assert.deepEqual(E([row({ motivo: 'cancelada_agente' })], id, cfg), { acao: 'fim', code: 'ao_agente', row: row({ motivo: 'cancelada_agente' }) });
  assert.equal(E([row({ motivo: 'cancelada_agente', inicio: '2026-12-21T16:00:00' })], id, cfg).code, 'desatualizada');
  assert.equal(E([row({ motivo: 'cancelada_agente' })], id, { ...cfg, emCima: { ...emCima, ligada: false } }).code, 'desatualizada');
  assert.equal(E([row({ motivo: 'reagendada' })], id, cfg).code, 'desatualizada');
  // R2-M1: com a conversa na equipe, o id de um horario ja cancelado segue o caminho de sempre (o "nao esta mais valendo"), nunca calado
  for (const o of [{ fila_id: 78 }, { handoff_aberto: true }]) assert.equal(E([row({ motivo: 'cancelada_agente', ...o })], id, cfg).code, 'desatualizada', JSON.stringify(o));
  assert.deepEqual([m.bvMNaEquipe({ handoff_aberto: 't' }, 78), m.bvMNaEquipe({ fila_id: '78' }, 78), m.bvMNaEquipe(undefined, 78), m.bvMNaEquipe({ fila_id: 520, handoff_aberto: false }, 78)], [true, true, true, false]);
}

// a linha do contexto do turno manda cancelar sem passar pela confirmacao de presenca; a ferramenta cancela direto com o lembrete do fluxo
{
  const d = a.bvgDesistiu('Não vou poder', LEMB);
  const l = a.bvContextoEmCima(d, [ag('14:00')], '2026-12-21 13:00:00', 120, [], String);
  assert.match(l, /Desistência em cima da hora/);
  assert.match(l, /não chame confirmar_presenca/);
  assert.doesNotMatch(a.bvContextoEmCima(a.bvgDesistiu('não vou conseguir ir hoje'), [ag('14:00')], '2026-12-21 13:00:00', 120, [], String), /confirmar_presenca/); // item 20 como era
  const s = { lembrete_em_cima: LEMB };
  const p = cancelar('Não vou poder', [ag('14:00')], s);
  assert.ok(direto(p));
  assert.deepEqual([p.st.meta.proposta.dados.em_cima, p.st.meta.proposta.dados.lembrete], [true, true]); // a marca para medir em PROD
  assert.equal(cancelar('não vou conseguir ir hoje', [ag('14:00')]).st.meta.proposta.dados.lembrete, undefined); // o item 20 sem lembrete
  assert.ok(direto(cancelar('Não vou poder', [ag('14:00')], JSON.stringify(s)))); // o fluxo manda o texto JSON, como nas outras ferramentas
  assert.ok(lista(cancelar('Não vou poder', [ag('14:00')]))); // sem o lembrete do fluxo: a lista de sempre
  assert.ok(lista(cancelar('Não vou poder', [ag('14:00')], { lembrete_em_cima: { inicio: '2026-12-21T14:30:00' } }))); // lembrete de outro horario
  assert.ok(lista(cancelar('Não vou poder', [ag('14:00'), ag('17:00')], s))); // outro agendamento no mesmo dia (I4)
  assert.ok(lista(cancelar('não vou poder, remarca pra amanhã', [ag('14:00')], s)));
  // o campo derivado segue sem entrar de fora
  assert.equal(g.bvGNormalizar({ contato_id: '7', telefone: '+5511999998888', turno_id: T2, ambiente: 'integracao', operacao: 'cancelar', id_opcao_agendamento: '1', lembrete_em_cima: LEMB }, cfgT).resultado.code, 'campo_desconhecido');
}

console.log('lembrete-em-cima.test.js ok');
