// "Mais tarde", "das X em diante" e o periodo sem horario com horario depois dele no mesmo dia (PROD, 14/12/2026: o agente disse que
// o barbeiro nao tinha mais tarde e a busca tinha cortado a noite). Falas inventadas; nenhum dado de cliente. Roda no CI pela tupla
// de test_logica_pura_em_node (tests/test_workflows_agente.py).
const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943';
const cfg = { ambiente: 'integracao', redirecionar: true, testeId: TESTE, cadastroLiberado: false, lista: { max_itens: 10, max_titulo: 24 }, humanos: [] };
const base = { contato_id: '7', telefone: '+5500000000001', turno_id: '33333333-3333-4333-8333-333333333333', ambiente: 'integracao' };
const D = '2026-12-21';
const norm = (o) => { const n = g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: D, ...o }, cfg); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const ok = (b) => ({ status: 200, body: b });
const grade = (hs) => ok({ minutos: 40, horarios: hs });
const livre = () => ok({ horarios: [] });
const SV = { idServico: 's1', nome: 'barba design', preco: 70, minutos: 40, opcao_id: '1' };
const PEDRO = { idProfissional: 'b1', apelido: 'Pedro' }, BLACK = { idProfissional: 'b2', apelido: 'Black' }, KIEL = { idProfissional: 'b3', apelido: 'Kiel' };
const escolhido = { idCliente: 'c1', servico: SV, barbeiro: PEDRO }; // barbeiro escolhido na conversa
const habitual = { idCliente: 'c1', ultimo: { servico: SV, barbeiro: PEDRO } }; // barbeiro de costume (ultimo atendimento)
const todos = { idCliente: 'c1', servico: SV, barbeiros: [{ opcao_id: '1', ...BLACK }, { opcao_id: '2', ...KIEL }] };
const busca = (o, pedido, grades, opcoes = {}) => {
  const p = g.bvGPlano(norm(o), { opcoes, pedido }, cfg);
  assert.ok(p.reqs, JSON.stringify(p.final));
  return g.bvGPasso(p.st, [...grades, ...grades.map(livre)], cfg);
};
const horas = (r) => r.final.resultado.opcoes.map((x) => (x.barbeiro && x.barbeiro !== 'Pedro' ? `${x.hora} ${x.barbeiro}` : x.hora));

// 1. a fala vira hora minima e o periodo sai: a busca vai ate o fechamento
{
  const v = (o) => { const n = norm(o); return [n.a_partir, n.hora, n.periodo]; };
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'Não tem mais tarde ?' }), ['12:00', undefined, undefined]);
  assert.deepEqual(v({ periodo: 'tarde', hora: '13:20', texto_cliente: 'tem mais tarde que isso?' }), ['13:20', undefined, undefined]);
  assert.deepEqual(v({ periodo: 'noite', texto_cliente: 'um pouco mais pra tarde, pode ser?' }), ['18:00', undefined, undefined]);
  assert.deepEqual(v({ periodo: 'manha', texto_cliente: 'nao tem mais tarde?' }), [undefined, undefined, undefined]); // manha + mais tarde = o dia todo
  for (const t of ['teria das 12h30 em diante?', 'de 12:30 pra frente', 'a partir das 12h30']) assert.deepEqual(v({ hora: '12:30', texto_cliente: t }), ['12:30', undefined, undefined], t);
  assert.deepEqual(v({ hora: '12:00', texto_cliente: '[áudio transcrito] das 12 horas em diante dá' }), ['12:00', undefined, undefined]);
  assert.deepEqual(v({ hora: '18:00', periodo: 'tarde', texto_cliente: 'das 18 horas em diante' }), ['18:00', undefined, undefined]);
  assert.deepEqual(v({ hora: '16:00', periodo: 'tarde', texto_cliente: 'hoje à tarde depois das 16h' }), ['16:00', undefined, undefined]);
  // PROD 18/12, contato 3788: "começando às 19" ficava 19:00 +-60 min (a lista trouxe 18:00 e 18:40)
  for (const t of ['Então pode ser em horários diferentes mas começando às 19?', 'pode começar às 19', 'Começa as 19h', 'começando a partir das 19', 'começo às 19:00'])
    assert.deepEqual(v({ hora: '19:00', texto_cliente: t }), ['19:00', undefined, undefined], t);
  assert.deepEqual(v({ hora: '19:00', texto_cliente: 'Queria marcar dois cortes hoje às 19' }), [undefined, '19:00', undefined]); // sem "começando": perto das 19
  assert.deepEqual(v({ hora: '19:00', texto_cliente: 'começando às 18, mas pode ser 19' }), [undefined, '19:00', undefined]); // so a hora dita depois de "começando" vira minima
  // o que nao e hora minima fica como estava
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'Tem horário hoje a tarde ?' }), [undefined, undefined, 'tarde']);
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'tem mais cedo?' }), [undefined, undefined, 'tarde']);
  assert.deepEqual(v({ hora: '18:00', texto_cliente: 'umas 18h' }), [undefined, '18:00', undefined]);
  assert.deepEqual(v({ hora: '18:00', texto_cliente: 'de 2026 em diante, às 18h' }), [undefined, '18:00', undefined]);
  assert.deepEqual(v({ periodo: 'tarde' }), [undefined, undefined, 'tarde']); // sem a fala do turno, nada muda
  // "mais tarde" negado na mesma oracao nao e hora minima; fora dela, conta
  assert.deepEqual(v({ hora: '15:00', texto_cliente: 'umas 15h, mais tarde não dá' }), [undefined, '15:00', undefined]);
  assert.deepEqual(v({ hora: '15:00', texto_cliente: 'Não posso mais tarde que 15h' }), [undefined, '15:00', undefined]);
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'mais tarde n, mais cedo' }), [undefined, undefined, 'tarde']);
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'nem mais pra tarde nem de manhã' }), [undefined, undefined, 'tarde']);
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'não sei, mais tarde tem?' }), ['12:00', undefined, undefined]);
  assert.deepEqual(v({ periodo: 'tarde', texto_cliente: 'n teria mais pra tarde' }), ['12:00', undefined, undefined]); // pergunta sem "?"
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'listar_barbeiros', periodo: 'tarde', texto_cliente: 'mais tarde' }, cfg).in.periodo, 'tarde'); // so horarios_livres
}

// 2. o caso de 14/12 (barbeiro escolhido): "mais tarde" depois da lista de tarde traz a noite do mesmo dia
{
  const r = busca({ periodo: 'tarde', texto_cliente: 'Não tem mais tarde ?' }, escolhido, [grade(['13:20', '20:40', '21:20'])]);
  assert.deepEqual(horas(r), ['13:20', '20:40', '21:20']);
  assert.equal(r.final.resultado.orientacao, undefined);
}

// 3. "das 12h30 em diante" (14/12): do horario dito ate o fechamento, nao so os inicios perto dele
{
  const r = busca({ hora: '12:30', texto_cliente: 'teria das 12h30 em diante?' }, escolhido, [grade(['12:00', '12:40', '13:20', '16:00', '20:20'])]);
  assert.deepEqual(horas(r), ['12:40', '13:20', '16:00', '20:20']);
  assert.doesNotMatch(r.final.resultado.orientacao || '', /mais próximos/);
}

// 4. periodo sem horario e horario depois dele no mesmo dia: a decisao segue a mesma, e o texto diz o primeiro horario seguinte (sem
// "nao tem nesse dia"), da mesma consulta. Com "Outro dia com ele" ligado, a busca dos proximos dias continua na orientacao.
{
  const c6 = { ...cfg, graces: { outro_dia_dias: 6, max_consultas_estagio: 20 } };
  const p = g.bvGPlano(norm({ periodo: 'tarde', texto_cliente: 'à tarde, qualquer dia, o primeiro que tiver' }), { opcoes: {}, pedido: escolhido }, c6);
  const r = g.bvGPasso(p.st, [grade(['10:00', '19:20', '20:00']), livre()], c6);
  assert.equal(r.final.efeitos.opcoes.tipo, 'decisao_sem_horario');
  assert.deepEqual(r.final.resultado.opcoes.map((x) => x.rotulo), ['Outro horário no dia', 'Outro dia com ele', 'Ver outros barbeiros']);
  assert.match(r.final.resultado.orientacao, /^Pedro não tem horário de tarde nesse dia, mas tem depois, a partir das 19:20 /);
  assert.match(r.final.resultado.orientacao, /busca os próximos dias dele de uma vez/);
  assert.equal(r.final.efeitos.pedido.busca.n, 0);
  // horario so antes do periodo: a decisao e o texto de sempre
  const antes = busca({ periodo: 'tarde' }, escolhido, [grade(['10:00'])]);
  assert.deepEqual(antes.final.resultado.opcoes.map((x) => x.rotulo), ['Outro horário no dia', 'Outro dia com ele', 'Ver outros barbeiros']);
  assert.match(antes.final.resultado.orientacao, /^Pedro não tem horário de tarde nesse dia \(você só consultou ele/);
  // com hora minima e periodo juntos, o "depois" respeita a hora minima
  const m = busca({ periodo: 'tarde', a_partir: '19:30' }, escolhido, [grade(['10:00', '19:20', '20:00'])]);
  assert.match(m.final.resultado.orientacao, /mas tem depois, a partir das 20:00 /);
  const m0 = busca({ periodo: 'tarde', a_partir: '20:30' }, escolhido, [grade(['10:00', '19:20', '20:00'])]);
  assert.doesNotMatch(m0.final.resultado.orientacao, /mas tem depois/);
}

// 5. qualquer barbeiro: a decisao de sempre, com o primeiro horario depois do periodo no texto
{
  const r = busca({ periodo: 'tarde', qualquer: true }, todos, [grade(['10:00', '19:20']), grade(['20:00'])]);
  assert.deepEqual(r.final.resultado.opcoes.map((x) => x.rotulo), ['Outro horário no dia', 'Outro dia']);
  assert.match(r.final.resultado.orientacao, /^sem horário livre de tarde nesse dia, mas tem depois, a partir das 19:20 /);
  // com horario no periodo, a lista e a contagem seguem sendo as do periodo
  const p = busca({ periodo: 'tarde', qualquer: true }, todos, [grade(['13:20', '19:20']), grade(['20:00'])]);
  assert.deepEqual(horas(p), ['13:20 Black']);
  assert.equal(p.final.resultado.quem_tem_horario, 'Black a partir de 13:20 (só esse horário); Kiel sem horário');
}

// 6. barbeiro de costume: sem horario no pedido, segue para os outros barbeiros (como antes), e o aviso diz a hora minima pedida
{
  let s = busca({ periodo: 'tarde' }, habitual, [grade(['19:20'])]);
  assert.deepEqual(s.reqs, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: 's1' } }]);
  s = busca({ hora: '18:00', texto_cliente: 'só consigo depois das 18h' }, habitual, [grade(['13:20', '14:00'])]);
  s = g.bvGPasso(s.st, [ok([PEDRO, BLACK, KIEL])], cfg);
  assert.deepEqual(s.reqs.map((q) => q.qs.idProfissional), ['b2', 'b3', 'b2', 'b3']);
  const r = g.bvGPasso(s.st, [grade(['12:00', '18:40']), grade(['21:20']), livre(), livre()], cfg);
  assert.deepEqual(horas(r), ['18:40 Black', '21:20 Kiel']);
  assert.match(r.final.resultado.orientacao, /^Pedro, o barbeiro de costume do cliente, não tem horário a partir das 18:00 nesse dia: diga isso ao cliente e que os horários da lista são de outros barbeiros/);
  // D5 (owner, 17/12): com os proximos dias ligados, o item "Outro dia com Pedro" leva a hora minima pedida para a busca dos dias
  const rd = g.bvGPasso(s.st, [grade(['12:00', '18:40']), grade(['21:20']), livre(), livre()], { ...cfg, graces: { outro_dia_dias: 6, max_consultas_estagio: 20 } });
  assert.deepEqual(rd.final.efeitos.opcoes.itens.map((x) => [x.rotulo, x.valor.a_partir || null]), [['18:40 Black', null], ['21:20 Kiel', null], ['Outro dia com Pedro', '18:00']]);
}

console.log('mais-tarde.test.js ok');
