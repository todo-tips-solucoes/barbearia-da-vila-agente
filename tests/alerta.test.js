const assert = require('node:assert/strict');
const { bvAlertaConexao, bvAlertaDecidir, bvAlertaFiltrar } = require('../workflows/shared/alerta.js');

const cfg = { rotulo: 'PROD', limiar: 3, reserva_limiar: 5, janela_min: 10, repetir_min: 60 };
assert.equal(bvAlertaDecidir(null, cfg)[0].tipo, 'postgres');
assert.match(bvAlertaDecidir(null, cfg)[0].texto, /PROD.*Postgres/);
assert.deepEqual(bvAlertaDecidir(2, cfg), []);
assert.equal(bvAlertaDecidir('3', cfg)[0].tipo, 'agente');
assert.match(bvAlertaDecidir(5, cfg)[0].texto, /5 falhas .*10 min.*OpenAI/);

// listas do lembrete de 24 h que nao sairam (27/11): uma ja avisa; contagem ausente (consulta falhou) ou zero nao avisa
assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED', 0), []);
assert.deepEqual(bvAlertaDecidir(null, cfg, 'CONNECTED', undefined).map((a) => a.tipo), ['postgres']);
assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED', '2').map((a) => [a.tipo, a.reserva]), [['lembrete', false]]);
assert.match(bvAlertaDecidir(0, cfg, null, 1)[0].texto, /PROD.*1 lembrete\(s\) de 24 h não saíram nos últimos 60 min/);
// lembrete de 1 h (10/12): tipo proprio, mesmo limiar; 24 h e 1 h juntos saem na ordem; conexao fora so avisa o whatsapp
assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED', 0, null, null, null, 1).map((a) => [a.tipo, a.reserva]), [['lembrete_hora', false]]);
assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED', 0, null, null, null, '2').map((a) => a.tipo), ['lembrete_hora']);
for (const v of [0, undefined, null]) assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED', 0, null, null, null, v), []);
assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED', 1, null, null, null, 1).map((a) => a.tipo), ['lembrete', 'lembrete_hora']);
assert.deepEqual(bvAlertaDecidir(0, cfg, 'DISCONNECTED', 0, null, null, null, 1).map((a) => a.tipo), ['whatsapp']);
assert.match(bvAlertaDecidir(0, cfg, null, 0, null, null, null, 1)[0].texto, /PROD.*1 lembrete\(s\) de 1 h não saíram nos últimos 60 min/);
{ // repete por tipo: o de 1 h nao bloqueia nem e bloqueado pelo de 24 h
  const e4 = {};
  const t0b = 2_000_000_000_000;
  const al4 = (m, l24, l1) => bvAlertaFiltrar(bvAlertaDecidir(0, cfg, 'CONNECTED', l24, null, null, null, l1), e4, t0b + m * 60000, cfg, 'CONNECTED').map((a) => a.tipo);
  assert.deepEqual(al4(0, 1, 0), ['lembrete']);
  assert.deepEqual(al4(5, 1, 1), ['lembrete_hora']);
}
// conexao da loja fora: as listas falham por causa dela e o alerta e um por queda (owner, 22/11); o tipo lembrete nao sai junto
assert.deepEqual(bvAlertaDecidir(5, cfg, 'DISCONNECTED', 3).map((a) => [a.tipo, a.reserva]), [['whatsapp', true], ['agente', true]]);
assert.deepEqual(bvAlertaDecidir(0, cfg, 'AUSENTE', 3).map((a) => a.tipo), ['whatsapp']);
// resposta nao entregue (P3, 08/12, D9): uma so ja avisa, com ou sem escrita; agente_falhou segue com limiar 3
const cfgE = { ...cfg, envio_limiar: 1 };
const t0 = 1_000_000_000_000;
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 2, escrita: 0 }).map((a) => a.tipo), ['envio']);
assert.match(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 2, escrita: 0 })[0].texto, /2 resposta\(s\).*0 em turno com escrita/);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 1, escrita: 0 }).map((a) => a.tipo), ['envio']);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 0, escrita: 0 }), []);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, null), []);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0), []);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 2, escrita: 1 }).map((a) => [a.tipo, a.reserva]), [['envio', false]]);
assert.match(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 2, escrita: 1 })[0].texto, /PROD.*2 resposta\(s\).*60 min, 1 em turno com escrita/);
assert.deepEqual(bvAlertaDecidir(2, cfgE, 'CONNECTED', 0, { total: 0, escrita: 0 }), []);
assert.deepEqual(bvAlertaDecidir(3, cfgE, 'CONNECTED', 0, { total: 0, escrita: 0 }).map((a) => a.tipo), ['agente']);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'DISCONNECTED', 0, { total: 5, escrita: 5 }).map((a) => a.tipo), ['whatsapp']); // queda da conexao: um alerta so
// modelo de reserva em uso sustentado (10/12): 5 turnos na janela avisam; 4, ausente ou consulta falha nao; o tipo e proprio e tambem sai com o alerta de falhas
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 0, escrita: 0 }, 5).map((a) => [a.tipo, a.reserva]), [['modelo_reserva', false]]);
assert.match(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, null, '7')[0].texto, /PROD.*7 turno\(s\).*modelo de reserva.*60 min/);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: 0, escrita: 0 }, 4), []);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, null, undefined), []);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, null, null), []);
assert.deepEqual(bvAlertaDecidir(3, cfgE, 'CONNECTED', 0, null, 9).map((a) => a.tipo), ['agente', 'modelo_reserva']);
assert.deepEqual(bvAlertaDecidir(0, cfgE, 'DISCONNECTED', 0, null, 9).map((a) => [a.tipo, a.reserva]), [['whatsapp', true], ['modelo_reserva', true]]);
{ // no maximo um aviso por repetir_min; a folga de 1 min deixa o aviso da rodada seguinte a 60 min sair
  const e3 = {};
  const al = (m) => bvAlertaFiltrar(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, null, 6), e3, t0 + m * 60000 + (m === 10 ? 900 : 0), cfgE, 'CONNECTED').length;
  assert.deepEqual([10, 20, 60, 70].map(al), [1, 0, 0, 1]);
}
// linha do tempo (rodada a cada 10 min, janela de contagem = repetir_min como o Checar banco): falha de envio que cai 10 a 60 min depois
// de um alerta nao se perde; ela sai na primeira rodada em que o alerta anterior ja pode repetir
{
  const e2 = {};
  const falhasEm = [2, 15]; // minutos
  const atraso = { 10: 900 }; // o Decidir da 1a rodada atrasa 900 ms: sem a folga a falha dos 15 min nunca seria avisada
  const alertasEm = [];
  for (let m = 10; m <= 80; m += 10) {
    const n = falhasEm.filter((f) => f <= m && f > m - cfgE.repetir_min).length;
    if (bvAlertaFiltrar(bvAlertaDecidir(0, cfgE, 'CONNECTED', 0, { total: n, escrita: n }), e2, t0 + m * 60000 + (atraso[m] || 0), cfgE, 'CONNECTED').length) alertasEm.push(m);
  }
  assert.deepEqual(alertasEm, [10, 70]);
}
// mesmo tipo so de hora em hora; tipos diferentes nao se bloqueiam
const est = {};
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(null, cfg), est, t0, cfg).length, 1);
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(null, cfg), est, t0 + 59 * 60000, cfg).length, 0);
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(4, cfg), est, t0 + 60000, cfg).length, 1);
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(null, cfg), est, t0 + 60 * 60000, cfg).length, 1);
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(0, cfg, null, 1), est, t0, cfg).length, 1);
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(0, cfg, null, 4), est, t0 + 50 * 60000, cfg).length, 0); // a mesma lista perdida fica 55 min na contagem: um aviso so

// WhatsApp da loja fora do ar: estado lido da lista de conexoes; sem resposta util nao alerta; com a conexao fora tudo sai pela reserva
const st = (s) => ({ whatsapps: [{ id: 145, status: 'CONNECTED', hubtoken: 'segredo' }, { id: 159, status: s }] });
assert.equal(bvAlertaConexao(st('CONNECTED'), '159'), 'CONNECTED');
assert.equal(bvAlertaConexao(st('DISCONNECTED'), 159), 'DISCONNECTED');
assert.equal(bvAlertaConexao(st('qr<code>\n'), '159'), 'qrcode'); // o estado vai ao texto do alerta: so letras
assert.equal(bvAlertaConexao(st(null), '159'), 'SEM_STATUS');
assert.equal(bvAlertaConexao({ whatsapps: [{ id: 145, status: 'CONNECTED' }] }, '159'), 'AUSENTE');
for (const r of [null, undefined, {}, { error: 'timeout' }, { whatsapps: 'x' }, 'texto']) assert.equal(bvAlertaConexao(r, '159'), null);
assert.deepEqual(bvAlertaDecidir(0, cfg, 'CONNECTED'), []);
assert.deepEqual(bvAlertaDecidir(0, cfg, null), []);
const fora = bvAlertaDecidir(0, cfg, 'DISCONNECTED');
assert.deepEqual(fora.map((a) => [a.tipo, a.reserva]), [['whatsapp', true]]);
assert.match(fora[0].texto, /PROD.*WhatsApp da loja está fora do ar.*estado: DISCONNECTED/);
assert.doesNotMatch(JSON.stringify(fora), /segredo/);
assert.deepEqual(bvAlertaDecidir(null, cfg, 'AUSENTE').map((a) => [a.tipo, a.reserva]), [['whatsapp', true], ['postgres', true]]);
assert.deepEqual(bvAlertaDecidir(5, cfg, 'CONNECTED').map((a) => [a.tipo, a.reserva]), [['agente', false]]);
assert.equal(bvAlertaFiltrar(fora, est, t0, cfg).length, 1);
// um alerta por queda: nao repete nem depois de uma hora, nem se a consulta do estado falhar no meio; volta a valer quando a conexao e vista no ar
const rodada = (c, ms) => bvAlertaFiltrar(bvAlertaDecidir(0, cfg, c), est, ms, cfg, c).length;
assert.equal(rodada('DISCONNECTED', t0 + 10 * 60000), 0);
assert.equal(rodada('DISCONNECTED', t0 + 5 * 3600000), 0);
assert.equal(rodada(null, t0 + 6 * 3600000), 0);
assert.equal(rodada('DISCONNECTED', t0 + 7 * 3600000), 0);
assert.equal(rodada('CONNECTED', t0 + 8 * 3600000), 0);
assert.equal(rodada('DISCONNECTED', t0 + 8 * 3600000 + 600000), 1);
// conexao que cai e volta em seguida: dentro da hora nao repete
assert.equal(rodada('CONNECTED', t0 + 8 * 3600000 + 1200000), 0);
assert.equal(rodada('DISCONNECTED', t0 + 8 * 3600000 + 1800000), 0);
// estado guardado pela versao anterior (so o horario do ultimo alerta, queda em curso): nao alerta de novo depois do deploy
assert.equal(bvAlertaFiltrar(fora, { ultimo: { whatsapp: t0 } }, t0 + 2 * 3600000, cfg, 'DISCONNECTED').length, 0);
// 12 horas com a conexao fora e listas vencendo a cada rodada: nenhum alerta de lembrete; a conexao volta e a lista perdida ainda avisa
{
  const e2 = {}, r2 = (c, ms, n) => bvAlertaFiltrar(bvAlertaDecidir(0, cfg, c, n), e2, ms, cfg, c).map((a) => a.tipo);
  let saidas = [];
  for (let k = 0; k < 72; k++) saidas = saidas.concat(r2('DISCONNECTED', t0 + k * 600000, 2));
  assert.deepEqual(saidas, ['whatsapp']);
  assert.deepEqual(r2('CONNECTED', t0 + 72 * 600000, 1), ['lembrete']);
}
// os outros tipos seguem de hora em hora
assert.equal(bvAlertaFiltrar(bvAlertaDecidir(null, cfg), est, t0 + 20 * 3600000, cfg, null).length, 1);
// reenvio vencido (P10): a resposta nao foi entregue nem reenviada; alerta ja com o limiar, so quando avaliado (null = nao avaliado)
{
  const c2 = { ...cfg, reenvio_limiar: 1 };
  assert.deepEqual(bvAlertaDecidir(0, c2, 'CONNECTED', 0, null, null, 0), []);
  assert.deepEqual(bvAlertaDecidir(0, c2, 'CONNECTED', 0, null, null, null), []);
  const a = bvAlertaDecidir(0, c2, 'CONNECTED', 0, null, null, 2);
  assert.equal(a.length, 1);
  assert.equal(a[0].tipo, 'reenvio');
  assert.match(a[0].texto, /PROD.*2 resposta\(s\).*não foram entregues nem reenviadas/);
  assert.ok(!/cliente|telefone|\d{8}/i.test(a[0].texto.replace(/2|60/g, ''))); // so numeros: nenhum texto de conversa
  assert.deepEqual(bvAlertaDecidir(0, c2, 'DISCONNECTED', 0, null, null, 2).map((x) => x.tipo), ['whatsapp']); // conexao fora: um alerta so
  // repete so depois de repetir_min (menos 1 min de folga, como o envio)
  const e3 = {};
  assert.equal(bvAlertaFiltrar(a, e3, t0, c2, 'CONNECTED').length, 1);
  assert.equal(bvAlertaFiltrar(a, e3, t0 + 30 * 60000, c2, 'CONNECTED').length, 0);
  assert.equal(bvAlertaFiltrar(a, e3, t0 + 59 * 60000 + 1000, c2, 'CONNECTED').length, 1);
}
console.log('alerta.test.js ok');
