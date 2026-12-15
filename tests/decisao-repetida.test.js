// Lista de decisao repetida (PROD, 14/12/2026, contatos 426 e 1050). Falas inventadas, sem dado de cliente.
const assert = require('node:assert/strict');
const a = require('../workflows/shared/agente.js');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAYME = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
const cfg = { ambiente: 'integracao', redirecionar: true, testeId: TESTE, cadastroLiberado: false, lista: { max_itens: 10, max_titulo: 24 },
  graces: { outro_dia_dias: 6, max_consultas_estagio: 20 }, humanos: [{ id: JAYME, nome: 'Jayme' }] };
const cfgA = { saida: { max_mensagens: 4, max_chars_mensagem: 700 }, lista: { max_itens: 10, max_titulo: 24 }, digitando: {} };
const T1 = '11111111-1111-4111-8111-111111111111', T2 = '22222222-2222-4222-8222-222222222222';
const base = { contato_id: '7', telefone: '+5500000000001', turno_id: T2, ambiente: 'integracao' };
const entrada = (o) => { const n = g.bvGNormalizar({ ...base, ...o }, cfg); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const ok = (b) => ({ status: 200, body: b });
const D = '2026-12-14', EM = '2026-12-14T20:46:13.561Z';
const SV = { idServico: 's1', nome: 'Cabelo adulto + barba', preco: 150, minutos: 80, opcao_id: '1' };
const RODRIGO = { idProfissional: 'r1', apelido: 'Rodrigo' }, KIEL = { idProfissional: 'k1', apelido: 'Kiel' };

// 1. "Ver outros barbeiros" (1050): o id do item e resolvido em codigo, como o "Outro dia com ele"; antes ele caia no modo de
// encadeamento e voltava opcao_desconhecida ("mande a lista de novo")
{
  const outros = { acao: 'outros_barbeiros', data: D, ag: null, periodo: null, a_partir: '19:00', hora: null };
  const dec = (v = outros) => ({ tipo: 'decisao_sem_horario', em: EM, itens: [{ id: '1', rotulo: 'Outro dia com ele', valor: { acao: 'outro_dia', data: D, ag: null, periodo: null, a_partir: '19:00' } }, { id: '2', rotulo: 'Ver outros barbeiros', valor: v }] });
  const barbeiros = [{ opcao_id: '1', ...RODRIGO }, { opcao_id: '2', idProfissional: 'p1', apelido: 'Pedro Henrique' }, { opcao_id: '3', ...KIEL }, { opcao_id: '4', idProfissional: JAYME, apelido: 'Jayme' }, { opcao_id: '5', idProfissional: TESTE, apelido: 'ZZ TESTE' }];
  const ctx = (v) => ({ opcoes: dec(v), pedido: { idCliente: 'c1', servico: SV, barbeiro: RODRIGO, barbeiros }, agora_ms: Date.parse('2026-12-14T20:50:00Z') });
  // o modelo manda o id (e lixo junto: outro barbeiro, outra hora): vale o item
  const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '2', data: D, id_opcao_barbeiro: '1', hora: '10:00' }), ctx(), cfg);
  assert.equal(p.final, undefined, JSON.stringify(p.final));
  const livres = p.reqs.filter((q) => q.path === '/agenda/horarios-livres');
  assert.deepEqual(livres.map((q) => [q.qs.idProfissional, q.qs.data, q.qs.idServico]), [['r1', D, 's1'], ['p1', D, 's1'], ['k1', D, 's1']]); // sem Jayme nem o de teste
  assert.deepEqual([p.st.meta.qualquer, p.st.meta.aPartir, p.st.meta.hora, p.st.meta.dias], [true, '19:00', undefined, undefined]);
  // a busca acha o Kiel as 19:20 (o que a equipe ofereceu a mao em 1050); a lista e de horarios, nao a decisao de novo
  const grade = (hs) => ok({ minutos: 80, horarios: hs, funcionamento: { horaFim: '21:00' } });
  const r = g.bvGPasso(p.st, [grade(['09:00']), grade([]), grade(['19:20']), ok({ horarios: [] }), ok({ horarios: [] }), ok({ horarios: [] })], cfg).final;
  assert.deepEqual([r.efeitos.opcoes.tipo, r.resultado.opcoes.map((o) => `${o.hora} ${o.barbeiro}`)], ['horario', ['19:20 Kiel']]);
  // item gravado antes desta versao (sem a faixa) tambem resolve; data nova: so o qualquer vale
  const velho = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '2', data: D }), ctx({ acao: 'outros_barbeiros', data: D, ag: null }), cfg);
  assert.deepEqual([velho.final, velho.st.meta.qualquer, velho.st.meta.aPartir], [undefined, true, undefined]);
  const outraData = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '2', data: '2026-12-15', id_opcao_barbeiro: '1' }), ctx(), cfg);
  assert.deepEqual([outraData.final, outraData.st.meta.qualquer, outraData.st.meta.data, outraData.st.meta.aPartir], [undefined, true, '2026-12-15', undefined]);
  // o item nasce com a faixa da busca que falhou
  const pb = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, a_partir: '19:00' }), { opcoes: {}, pedido: { idCliente: 'c1', servico: SV, barbeiro: RODRIGO, barbeiros: barbeiros.slice(0, 3) }, agora_ms: Date.parse('2026-12-14T20:45:00Z') }, cfg);
  const sem = g.bvGPasso(pb.st, [grade(['09:00']), ok({ horarios: [] })], cfg).final;
  assert.deepEqual(sem.efeitos.opcoes.itens.find((x) => x.valor.acao === 'outros_barbeiros').valor, outros);
  // o contexto do turno seguinte manda o id, nao a busca montada pelo modelo
  assert.match(a.bvContextoOferta(dec()), /"Ver outros barbeiros" = chame horarios_livres com id_opcao 2 e data 2026-12-14: a ferramenta busca os outros barbeiros/);
  console.log('decisao-repetida.test.js ver outros barbeiros ok');
}

// 2. Sequencia sem barbeiro unico (426): a orientacao diz qual servico o barbeiro escolhido nao faz; o horario tocado no turno nao se perde
{
  const ofS = { tipo: 'servico', itens: [{ id: '1', rotulo: 'Cabelo adulto + barba', valor: { idServico: 's1', nome: 'Cabelo adulto + barba', preco: 150, minutos: 80 } }, { id: '2', rotulo: 'MÃO MASCULINO', valor: { idServico: 's3', nome: 'MÃO MASCULINO', preco: 45, minutos: 30 } }] };
  const vistos = ofS.itens.map((x) => ({ id: x.id, ...x.valor }));
  const profs = (ids) => ok(ids.map((id) => ({ idProfissional: id, apelido: { k1: 'Kiel', r1: 'Rodrigo', p1: 'Pedro Henrique', [TESTE]: 'ZZ TESTE' }[id] })));
  const seq = (opcoes, extra = {}) => g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-12-17', ...extra }), { opcoes, pedido: { idCliente: 'c1', barbeiro: KIEL, servicos_vistos: vistos } }, cfg);
  // so o de teste faz a mao (como em PROD): ninguem oferecivel faz, entao separar ou trocar de barbeiro nao resolve. Sem a lista de
  // decisao: o resto com o Kiel e a mao com a equipe, oferecida em pergunta
  let f = g.bvGPasso(seq(ofS).st, [profs(['k1', 'r1', 'p1']), profs([TESTE])], cfg).final;
  assert.deepEqual([f.resultado.sem_barbeiro_unico, f.efeitos.opcoes], [true, undefined]);
  assert.equal(f.resultado.orientacao, 'nenhum barbeiro disponível faz MÃO MASCULINO: diga isso e proponha agendar Cabelo adulto + barba com Kiel (se ele topar, chame horarios_livres de novo só com esse serviço); MÃO MASCULINO não tem horário por aqui (se ele quiser, ofereça a equipe da loja)');
  // outro barbeiro faz a mao e nao tem a sequencia no dia: o servico que o Kiel nao faz segue nomeado, com a decisao
  const grade = (q) => (q.path === '/agenda/horarios' ? ok({ horarios: [] }) : ok({ minutos: 40, horarios: [] }));
  let e = g.bvGPasso(seq(ofS).st, [profs(['k1', 'r1']), profs(['r1'])], cfg);
  f = g.bvGPasso(e.st, e.reqs.map(grade), cfg).final;
  assert.equal(f.efeitos.opcoes.tipo, 'modo_encadeamento');
  assert.equal(f.resultado.orientacao, 'Kiel, que o cliente escolheu, não faz MÃO MASCULINO: diga isso e proponha agendar Cabelo adulto + barba com Kiel e MÃO MASCULINO à parte (opção Agendar separado) ou com barbeiros diferentes; as opções vão em lista junto');
  // o Kiel faz os dois e nao tem a sequencia: diz isso, sem inventar servico
  e = g.bvGPasso(seq(ofS).st, [profs(['k1']), profs(['k1'])], cfg);
  f = g.bvGPasso(e.st, e.reqs.map(grade), cfg).final;
  assert.match(f.resultado.orientacao, /^Kiel não tem os serviços em sequência nesse dia, nem outro barbeiro: diga isso e pergunte se prefere barbeiros diferentes ou agendar separado/);
  // sem barbeiro escolhido e ninguem faz a mao: nomeia o servico
  f = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-12-17' }), { opcoes: ofS, pedido: { idCliente: 'c1', servicos_vistos: vistos } }, cfg).st, [profs(['k1', 'r1']), profs([])], cfg).final;
  assert.equal(f.resultado.orientacao, 'nenhum barbeiro disponível faz MÃO MASCULINO: diga isso e proponha agendar Cabelo adulto + barba (se ele topar, chame horarios_livres de novo só com esse serviço); MÃO MASCULINO não tem horário por aqui (se ele quiser, ofereça a equipe da loja)');

  // turno misto: tocou em 16:00 na lista do Kiel e perguntou da sequencia no mesmo turno (sinais.escolha, do fluxo)
  const EMH = '2026-12-14T13:22:58.000Z';
  const ofH = { tipo: 'horario', em: EMH, completa: true, itens: [{ id: '11', rotulo: '16:00', valor: { data: '2026-12-17', hora: '16:00', idProfissional: 'k1', apelido: 'Kiel', idServico: 's1', servico: 'Cabelo adulto + barba', preco: 150, minutos: 80 } }] };
  // mao: quem faz a mao (so o de teste, como em PROD, ou outro barbeiro); data: a da busca da sequencia
  const misto = (escolha, mao = ['r1'], data = '2026-12-17') => {
    const r = g.bvGPasso(seq(ofH, { sinais: JSON.stringify({ escolha }), data }).st, [profs(['k1', 'r1', 'p1']), profs(mao)], cfg);
    return (r.final ? r : g.bvGPasso(r.st, r.reqs.map(grade), cfg)).final;
  };
  f = misto(`11@${EMH}`);
  assert.equal(f.resultado.sem_barbeiro_unico, true);
  assert.equal(f.efeitos.opcoes, undefined); // a oferta de horarios fica: o id 11 segue valendo
  assert.deepEqual(f.efeitos.pedido.servicos.map((s) => s.nome), ['Cabelo adulto + barba', 'MÃO MASCULINO']);
  assert.match(f.resultado.orientacao, /^Kiel, que o cliente escolheu, não faz MÃO MASCULINO, então não dá tudo em sequência\. O cliente já tocou em "16:00" \(id 11\) na lista de horários: não perca essa escolha\. .*chame agendar com id_opcao_horario 11 neste turno \(devolve o resumo para ele confirmar\) e diga que MÃO MASCULINO fica para agendar à parte$/);
  // como em PROD (so o de teste faz a mao): o toque segue, e a mao fica com a equipe
  const fp = misto(`11@${EMH}`, [TESTE]);
  assert.equal(fp.efeitos.opcoes, undefined);
  assert.match(fp.resultado.orientacao, /^nenhum barbeiro disponível faz MÃO MASCULINO, então não dá tudo em sequência\. .*id_opcao_horario 11 .*e diga que MÃO MASCULINO não tem horário por aqui \(se ele quiser, ofereça a equipe da loja\)$/);
  // e o agendar do mesmo turno acha o horario: resumo para confirmar, nada gravado sem o sim
  const ag = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '11' }), { opcoes: ofH, pedido: { idCliente: 'c1', barbeiro: KIEL, busca: { turno: T1, n: 1, chave: 'x' }, ...f.efeitos.pedido } }, cfg);
  const fa = (ag.reqs && ag.reqs.every((q) => q.path === '/agenda/pacotes') ? g.bvGPasso(ag.st, ag.reqs.map(() => ok([])), cfg) : ag).final;
  assert.deepEqual([fa.resultado.aguardando_confirmacao, fa.efeitos.proposta_nova.dados.hora, fa.efeitos.proposta_nova.dados.idServico], [true, '16:00', 's1']);
  // escolha de outra oferta (outro `em`) ou ausente: a decisao de sempre
  for (const x of [`11@2026-12-14T13:00:00.000Z`, '']) assert.equal(misto(x).efeitos.opcoes.tipo, 'modo_encadeamento', x);
  // tocou o 16:00 de quinta e, no mesmo turno, pediu a sequencia na sexta: o toque e de outro dia e nao vale na busca de sexta
  f = misto(`11@${EMH}`, ['r1'], '2026-12-18');
  assert.equal(f.efeitos.opcoes.tipo, 'modo_encadeamento');
  assert.doesNotMatch(f.resultado.orientacao, /id_opcao_horario/);
  console.log('decisao-repetida.test.js sem barbeiro unico ok');
}

// 3. A mesma lista de decisao nao sai uma terceira vez, contada pelo conteudo (426: cada busca gravou oferta nova, `em` novo)
{
  const modo = { tipo: 'modo_encadeamento', em: '2026-12-14T13:24:01.767Z', itens: [{ id: '1', rotulo: 'Barbeiros diferentes', valor: 'barbeiros_diferentes' }, { id: '2', rotulo: 'Agendar separado', valor: 'separados' }] };
  const lista = (conteudo, criado_em, rotulos) => ({ direcao: 'saida', tipo: 'lista', conteudo, criado_em, equipe: false, lista: rotulos.map((r, k) => ({ id: String(k + 1), rotulo: r })) });
  const entrada = (conteudo, criado_em) => ({ direcao: 'entrada', tipo: 'texto', conteudo, criado_em, equipe: false });
  const DEC = ['Barbeiros diferentes', 'Agendar separado'];
  const hist = [lista('Nenhum barbeiro faz tudo em sequência na sexta. O que você prefere?', '2026-12-14T13:19:57Z', DEC), entrada('muda pra quinta', '2026-12-14T13:20:27Z'),
    lista('Para quinta, você prefere barbeiros diferentes ou agendar separado?', '2026-12-14T13:20:47Z', DEC), entrada('tudo com ele', '2026-12-14T13:21:15Z'),
    lista('Estes são os horários com ele na quinta. Qual fica melhor pra você?', '2026-12-14T13:22:58Z', ['09:20', '16:00']), entrada('16:00', '2026-12-14T13:23:20Z')];
  // a vez de 10:24: oferta nova (outro `em`), a contagem pela oferta dizia 0
  assert.equal(a.bvVezesDaLista(hist, modo), 0);
  const out = 'Para fazer tudo na sequência na quinta-feira, não há um barbeiro único disponível para todos os serviços. Você prefere barbeiros diferentes ou agendar cada serviço separadamente?';
  const composta = a.bvCompor(out, modo, cfgA, true);
  assert.equal(composta[composta.length - 1].tipo, 'lista');
  const s = a.bvSemDecisaoRepetida(composta, modo, hist);
  assert.deepEqual(s, [{ n: 1, tipo: 'texto', texto: 'Para fazer tudo na sequência na quinta-feira, não há um barbeiro único disponível para todos os serviços. Quer que eu passe para a equipe da loja resolver isso com você?' }]);
  assert.equal(a.bvOfereceEquipe(s[0].texto), true); // o aceite e o sinal oferta_equipe_aceita: a transferencia segue so com sinal do fluxo
  // so o fecho, sem explicacao: o motivo fixo (1050, terceira vez)
  assert.deepEqual(a.bvSemDecisaoRepetida(a.bvCompor('Claro! Você prefere uma destas opções:', modo, cfgA, true), modo, hist).map((m) => m.texto), ['Por aqui não consegui resolver essa escolha. Quer que eu passe para a equipe da loja resolver isso com você?']);
  // segunda vez sai como antes; outra decisao (outros titulos) e lista de horarios repetida tambem
  assert.deepEqual(a.bvSemDecisaoRepetida(composta, modo, hist.slice(0, 2)), composta);
  const ds = { tipo: 'decisao_sem_horario', itens: [{ id: '1', rotulo: 'Outro dia com ele', valor: {} }, { id: '2', rotulo: 'Ver outros barbeiros', valor: {} }] };
  const cds = a.bvCompor('O Rodrigo não tem horário hoje.', ds, cfgA, true);
  assert.deepEqual(a.bvSemDecisaoRepetida(cds, ds, hist), cds);
  const oh = { tipo: 'horario', itens: [{ id: '1', rotulo: '09:20', valor: {} }, { id: '2', rotulo: '16:00', valor: {} }] };
  const ch = a.bvCompor('Tenho estes.', oh, cfgA, true), h3 = [hist[4], hist[5], hist[4]];
  assert.deepEqual(a.bvSemDecisaoRepetida(ch, oh, h3), ch);
  // a equipe e o cliente nao contam; lista sem os itens gravados (legado) tambem nao
  assert.deepEqual(a.bvSemDecisaoRepetida(composta, modo, [{ ...hist[0], equipe: true }, hist[2]]), composta);
  assert.deepEqual(a.bvSemDecisaoRepetida(composta, modo, [{ ...hist[0], lista: null }, hist[2]]), composta);
  assert.deepEqual(a.bvSemDecisaoRepetida([], modo, hist), []);
  // a decisao do cancelamento repete com razao (um agendamento por vez): fica de fora
  const dc = { tipo: 'decisao_cancelamento', itens: [{ id: '1', rotulo: 'Remarcar', valor: 'remarcar' }, { id: '2', rotulo: 'Cancelar mesmo', valor: 'cancelar' }] };
  const cdc = a.bvCompor('Seu corte de quinta.', dc, cfgA, true), lc = (q) => lista('Quer remarcar?', q, ['Remarcar', 'Cancelar mesmo']);
  assert.deepEqual(a.bvSemDecisaoRepetida(cdc, dc, [lc('2026-12-14T13:00:00Z'), lc('2026-12-14T13:05:00Z')]), cdc);
  // comportamento escolhido (rotulos iguais, a regra pedida): buscas diferentes sem horario (outro barbeiro, outro dia) somam; a terceira
  // decisao igual nao sai e o cliente recebe o motivo do modelo com a oferta da equipe (o aceite e o sinal do fluxo; nada e transferido)
  const DS = ['Outro dia com ele', 'Ver outros barbeiros'];
  const tres = [lista('O Rodrigo não tem horário na sexta. O que você prefere?', '2026-12-14T13:00:00Z', DS), lista('O Kiel não tem horário no sábado. O que você prefere?', '2026-12-14T13:02:00Z', DS)];
  assert.deepEqual(a.bvSemDecisaoRepetida(a.bvCompor('O Pedro Henrique não tem horário no domingo.', ds, cfgA, true), ds, tres).map((m) => m.texto), ['O Pedro Henrique não tem horário no domingo. Quer que eu passe para a equipe da loja resolver isso com você?']);
  console.log('decisao-repetida.test.js decisao repetida ok');
}

// 4. "Você prefere:" sem as opcoes nao vira "Você prefere. O que você prefere?" (426 e 1050)
{
  const modo = { tipo: 'modo_encadeamento', itens: [{ id: '1', rotulo: 'Barbeiros diferentes', valor: 'barbeiros_diferentes' }, { id: '2', rotulo: 'Agendar separado', valor: 'separados' }] };
  const t = (out) => a.bvCompor(out, modo, cfgA, true).map((m) => m.texto).join(' ');
  assert.equal(t('Nenhum barbeiro faz todos os serviços em sequência na sexta-feira. Você prefere:\n\nOPCOES:\n1 | Barbeiros diferentes\n2 | Agendar separado'), 'Nenhum barbeiro faz todos os serviços em sequência na sexta-feira. O que você prefere?');
  assert.equal(t('Claro! Você prefere:'), 'Claro! O que você prefere?');
  assert.equal(t('Você prefere:'), 'O que você prefere?');
  assert.equal(t('Para quinta-feira, você prefere:'), 'Para quinta-feira. O que você prefere?');
  assert.equal(t('Você prefere uma destas opções:'), 'O que você prefere?');
  // o verbo nao precisa abrir a oracao (revisao de 14/12): as quatro variantes viravam "<gancho>. O que você prefere?"
  for (const x of ['O que você prefere:', 'Qual opção você prefere:', 'Como você prefere seguir:', 'Me diz o que você prefere:']) assert.equal(t(x), 'O que você prefere?', x);
  assert.equal(t('Para quinta, me diz o que você prefere:'), 'Para quinta. O que você prefere?');
  // e na terceira vez o resto do gancho nao fica como explicacao: sai o motivo fixo
  const h2 = [1, 2].map((k) => ({ direcao: 'saida', tipo: 'lista', conteudo: 'O que você prefere?', criado_em: `2026-12-14T13:0${k}:00Z`, lista: modo.itens.map((x) => ({ id: x.id, rotulo: x.rotulo })) }));
  assert.deepEqual(a.bvSemDecisaoRepetida(a.bvCompor('O que você prefere:', modo, cfgA, true), modo, h2).map((m) => m.texto), ['Por aqui não consegui resolver essa escolha. Quer que eu passe para a equipe da loja resolver isso com você?']);
  for (const x of ['Nenhum barbeiro faz tudo. Você prefere:', 'Claro! Você prefere:', 'Você quer:', 'E você gostaria:']) assert.doesNotMatch(t(x), /(?:prefere|quer|gostaria)\. /, x);
  // o que nao e gancho fica como era
  assert.equal(t('O Rodrigo não tem horário amanhã.'), 'O Rodrigo não tem horário amanhã. O que você prefere?');
  assert.equal(t('Seus horários são:'), 'Seus horários são estes. O que você prefere?');
  // "quer" dentro de outra palavra ou longe do fim, numa frase que informa, nao e gancho
  assert.equal(t('Escolha qualquer um:'), 'Escolha qualquer um. O que você prefere?');
  assert.equal(t('Os horários do Kiel na quinta para o corte que você quer:'), 'Os horários do Kiel na quinta para o corte que você quer. O que você prefere?');
  console.log('decisao-repetida.test.js gancho ok');
}

// 5. A lista de barbeiros nao sai sob texto que pede o horario (426: "Primeiro, escolha o horário" com Rodrigo, Pedro Henrique e Black)
{
  const ob = { tipo: 'barbeiro', itens: [{ id: '1', rotulo: 'Rodrigo' }, { id: '2', rotulo: 'Pedro Henrique' }, { id: '3', rotulo: 'Black' }, { id: '4', rotulo: 'Qualquer barbeiro' }] };
  const out = 'Perfeito! Vamos fazer tudo com ele na quinta-feira, dia 17. Primeiro, escolha o horário para Cabelo adulto + barba.';
  assert.equal(a.bvAssuntoPergunta(out), 'horario');
  assert.deepEqual(a.bvCompor(out, ob, cfgA, true).map((m) => m.tipo), ['texto']);
  assert.deepEqual(a.bvCompor(out + ' Qual fica melhor pra você?', ob, cfgA, true).map((m) => m.tipo), ['texto']);
  // escolha de barbeiro (pergunta ou pedido) segue com a lista
  for (const x of ['Escolha o barbeiro para quinta.', 'Escolha o barbeiro e depois vemos o horário.', 'Com qual barbeiro você prefere?', 'Os barbeiros são estes:'])
    assert.deepEqual(a.bvCompor(x, ob, cfgA, true).map((m) => m.tipo), ['lista'], x);
  assert.equal(a.bvAssuntoPergunta('O horário de quinta está livre. Escolha uma opção.'), ''); // pedido sem dia, hora nem barbeiro: nada muda
  console.log('decisao-repetida.test.js lista de barbeiros ok');
}
