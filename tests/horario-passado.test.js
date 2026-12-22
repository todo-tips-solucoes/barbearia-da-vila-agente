// Horario de hoje que ja passou (owner, 21/12; val2012 C10, contato 2413): o agente respondeu "Te esperamos!" 1h12 depois do horario
// marcado, no turno de retorno do vigia. O codigo acha o agendamento de hoje que ja comecou (bvHorarioPassou), a linha do contexto diz
// isso ao modelo (bvContextoPassou) e a barreira do Compor reconhece a confirmacao de chegada (bvConfirmaChegada).
const assert = require('node:assert/strict');
const a = require('../workflows/shared/agente.js');
const ag = (hora, extra = {}) => ({ horaInicio: `2026-12-21T${hora}:00`, servico: 'corte adulto', ...extra });
const AGORA = '2026-12-21 12:32:10'; // o caso: horario das 11:20, resposta 1h12 depois

// o caso: comecou ha 72 min, nada mais hoje
assert.deepEqual(a.bvHorarioPassou([ag('11:20')], AGORA), { horaInicio: '2026-12-21T11:20:00', servico: 'corte adulto', min: 72 });
// tolerancia (15 min): o atraso avisado logo depois do inicio segue a regra do atraso
assert.equal(a.BV_PASSOU_TOL_MIN, 15);
assert.equal(a.bvHorarioPassou([ag('12:20')], AGORA), null);
assert.equal(a.bvHorarioPassou([ag('12:17')], AGORA).min, 15);
// outro agendamento hoje ainda por vir (ou comecado ha menos da tolerancia): a fala pode ser dele
assert.equal(a.bvHorarioPassou([ag('11:20'), ag('15:00')], AGORA), null);
assert.equal(a.bvHorarioPassou([ag('09:20'), ag('12:25')], AGORA), null);
// de outro dia nao conta; o ultimo de hoje que ja passou e o citado; repetido (pedido e lembrete) nao atrapalha
assert.equal(a.bvHorarioPassou([ag('11:20', { horaInicio: '2026-12-20T11:20:00' }), ag('15:00', { horaInicio: '2026-12-22T15:00:00' })], AGORA), null);
assert.equal(a.bvHorarioPassou([ag('09:20'), ag('11:20', { servico: 'barba' }), ag('11:20')], AGORA).servico, 'barba');
// formatos de entrada: espaco no lugar do T (lembrete do Ler contexto e futuros da Graces), sem segundos
assert.equal(a.bvHorarioPassou([{ horaInicio: '2026-12-21 11:20:00', servico: 'corte' }], AGORA).min, 72);
// sem relogio ou sem lista: nada
assert.deepEqual([a.bvHorarioPassou([ag('11:20')], ''), a.bvHorarioPassou(null, AGORA), a.bvHorarioPassou([{ servico: 'x' }, null], AGORA)], [null, null, null]);
// ate 3 h depois do inicio: mais tarde, "to chegando" e outra visita
assert.equal(a.bvHorarioPassou([ag('09:32')], AGORA).min, 180);
assert.equal(a.bvHorarioPassou([ag('09:31')], AGORA), null);
// virada do dia: as 00:10 o de 23:50 e de ontem
assert.equal(a.bvHorarioPassou([{ horaInicio: '2026-12-20T23:50:00' }], '2026-12-21 00:10:00'), null);

// a linha: dado do codigo, servico neutralizado e sem "2a vez", sem dizer de quem e o agendamento (M9); sem o caso, nada
const l = a.bvContextoPassou(a.bvHorarioPassou([ag('11:20', { servico: 'Corte adulto 2ª vez' })], AGORA), a.bvNeutralizar);
assert.match(l, /^\nHorário de hoje que já passou \(dado\): o agendamento de hoje às 11:20 neste cadastro \(Corte adulto\) começou há 72 min, e a mensagem nova fala de chegar/);
assert.match(l, /não confirme a chegada \(nada de "te esperamos", "pode vir" ou "até já"\) nem transfira por atraso \(isto vale mais que outra linha sobre atraso\): diga que o horário era às 11:20 e ofereça ver outro horário, sem cancelar nada\. Se ele disser que já está na loja ou que já foi atendido, não fale do horário\.$/);
assert.equal(a.bvContextoPassou(null, a.bvNeutralizar), '');
assert.match(a.bvContextoPassou({ horaInicio: '2026-12-21T11:20:00', servico: '', min: 72 }, a.bvNeutralizar), /às 11:20 neste cadastro \(horário\)/);

// a fala de chegada (lista branca curta) e o outro dia (revisao FC, C1 e I1); hoje (segunda, 21/12) nao e outro dia (R2-M1)
for (const t of ['chego em 2 minutos', 'Tô chegando', 'vou chegar uns 10 min atrasado', 'to atrasado', 'tô atrasado, ainda dá?', 'Já estou a caminho', 'saindo agora', 'to indo', 'to vindo',
  'preso no trânsito', 'to na porta', 'estarei aí', 'confirmo', 'chego hoje, segunda', 'chego 21/12'])
  assert.equal(a.bvFalaChegada(t, AGORA), true, t);
for (const t of ['valeu, ficou ótimo o corte', 'já fui atendido, obrigado', 'cheguei', 'seja bem-vindo', 'qual o endereço?', 'quero marcar pro meu filho', 'confirmo o de amanhã, estarei aí',
  'chego na terça', 'to indo dia 28/12', ''])
  assert.equal(a.bvFalaChegada(t, AGORA), false, t);
for (const t of ['Por nada! Te esperamos amanhã às 10:00 😊', 'Fechado, presença confirmada! Te esperamos terça-feira (22/12) às 10:00.', 'Que bom! Te esperamos na próxima', 'Confirmado para segunda, 28/12, às 11:20. Te esperamos!'])
  assert.equal(a.bvCitaOutroDia(t, AGORA), true, t);
for (const t of ['Te esperamos! Seu horário era às 11:20.', 'Te esperamos! Seu horário é hoje, 21/12, às 11:20.', 'Te esperamos hoje, segunda!'])
  assert.equal(a.bvCitaOutroDia(t, AGORA), false, t);
assert.equal(a.bvCitaOutroDia('Te esperamos segunda!', '2026-12-22 10:00:00'), true); // na terça, "segunda" e outro dia

// quando vale dizer (bvPassouDoTurno): fala, confirmacao aberta ou proposta pendente, barbeiro que so a equipe agenda, fala da equipe depois do inicio
const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', HUM = [{ id: JAY, nome: 'Jayme', apelidos: ['Jaime'] }];
const base = { fs: [ag('11:20', { idProfissional: 'kiel' })], agora: AGORA, fala: 'chego em 2 minutos', historico: [], confirmacoes: [], pendente: null, humanos: HUM, ultimo: null };
assert.deepEqual(a.bvPassouDoTurno(base), { horaInicio: '2026-12-21T11:20:00', servico: 'corte adulto', min: 72, equipe: false });
assert.equal(a.bvPassouDoTurno({ ...base, fala: 'tô atrasado, ainda dá?' }).horaInicio, '2026-12-21T11:20:00'); // R2-I2: a pergunta de atraso tambem
assert.equal(a.bvPassouDoTurno({ ...base, fala: 'valeu, ficou ótimo o corte' }), null); // R142
assert.equal(a.bvPassouDoTurno({ ...base, fala: 'confirmo o de amanhã' }), null); // R143
assert.equal(a.bvPassouDoTurno({ ...base, fala: 'confirmo', confirmacoes: [{ id: 9, inicio: '2026-12-22T10:00:00' }] }), null); // o "confirmo" e da confirmacao aberta
assert.equal(a.bvPassouDoTurno({ ...base, fala: 'Confirmo', pendente: { id: 1, acao: 'agendar', resumo: 'corte hoje 15:00' } }), null); // R2-I1: e do resumo pendente
// I2: o agendamento com o barbeiro que so a equipe agenda (o id vem do lembrete; a mesma hora sem id, da Graces, nao salva) e o cliente dele
assert.equal(a.bvPassouDoTurno({ ...base, fs: [ag('11:20'), ag('11:20', { idProfissional: JAY })] }), null);
assert.equal(a.bvPassouDoTurno({ ...base, fs: [ag('11:20', { profissional: 'Jayme' })] }), null);
assert.equal(a.bvPassouDoTurno({ ...base, ultimo: { humano: 'Jayme' } }), null);
// I3 e R2-C1: a equipe falou depois do inicio (o C10: 11:30 em SP = 14:30Z): segue, marcado (linha neutra, barreira com o texto neutro);
// a fala dela antes do inicio nao marca
assert.equal(a.bvPassouDoTurno({ ...base, historico: [{ equipe: true, criado_em: '2026-12-21T14:30:00.000Z' }] }).equipe, true);
assert.equal(a.bvPassouDoTurno({ ...base, historico: [{ equipe: true, criado_em: '2026-12-21T14:10:00.000Z' }, { equipe: false, criado_em: '2026-12-21T14:40:00.000Z' }] }).equipe, false);
const le = a.bvContextoPassou({ ...a.bvHorarioPassou(base.fs, AGORA), equipe: true }, a.bvNeutralizar);
assert.equal(le, '\nHorário de hoje já começado (dado): a equipe já falou com o cliente depois do início do agendamento de hoje às 11:20 neste cadastro. Não confirme a chegada (nada de "te esperamos", "pode vir" ou "até já") e não diga que o horário passou: responda curto; se ele pedir outro horário, ajude.');

// a barreira: confirmacao de chegada no texto do agente
for (const t of ['Te esperamos!', 'Combinado, estamos te esperando 😊', 'Beleza! Te aguardamos.', 'Pode vir tranquilo!', 'Até já!', 'Esperamos você!', 'Ok, te espero'])
  assert.equal(a.bvConfirmaChegada(t), true, t);
for (const t of ['Seu horário de hoje era às 11:20 e já passou. Quer que eu veja outro horário pra você?', 'Esperamos que tenha gostado!', 'Até amanhã!', 'Quer que eu veja outro horário?', ''])
  assert.equal(a.bvConfirmaChegada(t), false, t);
// bvBarraChegada -> o texto no lugar, ou '': so a do horario que passou (a sonda da revisao, casos a-d, sai intacta), sem lista; com pergunta
// na fala tambem (R2-I2); com a equipe depois do inicio ou o fixo ja enviado, o neutro (R2-C1, sem repetir o fixo)
const FIXO = 'Seu horário de hoje era às 11:20 e já passou. Quer que eu veja outro horário pra você?', NEUTRO = 'Se precisar de outro horário, é só me falar por aqui.';
const tx = (t) => [{ n: 1, tipo: 'texto', texto: t }], barra = (s, hist = [], equipe = false) => a.bvBarraChegada(s, hist, FIXO, NEUTRO, equipe, AGORA);
assert.equal(barra(tx('Te esperamos!')), FIXO);
assert.equal(barra(tx('Pode vir, te esperamos!')), FIXO); // a resposta a "tô atrasado, ainda dá?"
assert.equal(barra(tx('Te esperamos! Seu horário é hoje, 21/12, às 11:20.')), FIXO); // hoje nao e outro dia (R2-M1)
for (const t of ['Por nada! Te esperamos amanhã às 10:00 😊', 'Fechado, presença confirmada! Te esperamos terça-feira (22/12) às 10:00.', 'Que bom! Te esperamos na próxima',
  'Seu corte adulto com o Kiel já está confirmado para segunda, 28/12, às 11:20. Te esperamos!', 'Seu horário era às 11:20 e já passou. Quer ver outro?'])
  assert.equal(barra(tx(t)), '', t);
assert.equal(barra(tx('Que bom! Te esperamos!'), [{ direcao: 'saida', conteudo: `Oi! ${FIXO}` }]), NEUTRO); // o fixo nao se repete
assert.equal(barra(tx('Te esperamos!'), [], true), NEUTRO); // o C10: a equipe falou depois do inicio
assert.equal(barra([{ n: 1, tipo: 'lista', texto: 'Pode vir! Escolha:', opcoes: [] }]), ''); // M1
assert.equal(barra([]), '');

console.log('horario-passado.test.js: ok');
