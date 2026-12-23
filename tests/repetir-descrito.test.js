// Servico descrito com as palavras do cliente (owner, 22/12; PROD 18 a 22/12, contato 325): quem fez corte com maquina e BARBA EXPRESS com o
// Rodrigo disse "barba e cabelo", recebeu a lista dos combinados e marcou outro servico com outro barbeiro. Com o pedido generico e compativel
// com a visita do ultimo corte, a ferramenta manda propor repetir a visita com o de costume. Falas inventadas; ids ficticios.
const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const a = require('../workflows/shared/agente.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943', JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
const T2 = '22222222-2222-4222-8222-222222222222';
const cfg = { ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, testeId: TESTE, cadastroLiberado: false, humanos: [{ id: JAY, nome: 'Jayme', apelidos: ['Jaime'] }],
  agendamentosMaxDia: 3, confirmaAteDias: 3, lista: { max_itens: 10, max_titulo: 24 }, textos: { encaminhar_equipe: 'TEXTO EQUIPE' }, repetirDescrito: true };
const desl = { ...cfg, repetirDescrito: false };
const ok = (b) => ({ status: 200, body: b });
const ROD = { idProfissional: 'rod', apelido: 'Rodrigo ' }; // o apelido da Graces pode vir com espaco no fim
const DOIS = { rank: ['rod', 'blk'], servicos: ['corte com maquina', 'BARBA EXPRESS'], barbeiro: ROD };
const UM = (nome, id = 'm1') => ({ rank: ['rod'], servico: { idServico: id, nome, preco: 70, minutos: 40, opcao_id: 'ult' }, barbeiro: ROD });
const FALA = 'E ae Tem agenda para amanha ou dia 24? Barba e cabelo';
const cat = [{ idServico: 'c1', descricaoAgenda: 'corte adulto', valorPadrao: 90 }, { idServico: 'm1', descricaoAgenda: 'corte com maquina', valorPadrao: 70 },
  { idServico: 'b1', descricaoAgenda: 'barba design', valorPadrao: 70 }, { idServico: 'b2', descricaoAgenda: 'BARBA EXPRESS', valorPadrao: 45 },
  { idServico: 'k1', descricaoAgenda: 'Cabelo adulto + barba', valorPadrao: 150 }, { idServico: 'k2', descricaoAgenda: 'Cabelo máquina + barba', valorPadrao: 130 }];
// a Graces filtra o catalogo por trecho do nome (sem caixa nem acento, como no agente)
const catDe = (texto) => cat.filter((s) => !texto || a.bvNormalizarDescricao(s.descricaoAgenda).toLowerCase().includes(a.bvNormalizarDescricao(texto).toLowerCase()));
const sec = (k) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(k).padStart(12, '0')}`;
const pacote = (...ids) => ok(ids.length ? [{ idClientePacote: 'p1', descricao: 'Pacote', dataValidade: null, secoes: ids.map((x, k) => ({ idClienteItemPacote: sec(k), idProdutoServico: x, descricaoAgendaOnline: x })) }] : []);
const ent = ({ falas, sn = {}, ...o } = {}, c = cfg) => { const fala = o.texto_cliente === undefined ? FALA : o.texto_cliente, n = g.bvGNormalizar({ contato_id: '7', telefone: '+5500000000001', turno_id: T2, ambiente: c.ambiente, operacao: 'listar_servicos', texto: 'cabelo e barba', texto_cliente: fala, sinais: JSON.stringify({ falas: falas || [fala], ...sn }), ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const ctxDe = (pedido = {}, opcoes = {}) => ({ pedido: { idCliente: 'cli-1', cliente_nome: 'Cliente', futuros: [], ultimo: DOIS, ...pedido }, opcoes });
// o turno inteiro da ferramenta: plano, leituras (catalogo, pacote) e a conferencia de quem faz cada servico
const rodar = (o, pedido, opcoes, c = cfg, pac = pacote()) => {
  let r = g.bvGPlano(ent(o, c), ctxDe(pedido, opcoes), c);
  for (let k = 0; r.reqs && k < 4; k++) r = g.bvGPasso(r.st, r.reqs.map((q) => (q.path === '/agenda/pacotes' ? pac : q.path === '/servicos/profissionais' ? ok([{ idProfissional: 'rod', apelido: 'Rodrigo' }]) : ok(catDe(q.qs.texto)))), c);
  return r.final;
};
const nomes = (f) => (f.resultado.servicos || []).map((x) => x.nome);
const repetiu = (f, txt) => { assert.equal(f.resultado.code, 'repetir_ultimo', txt); assert.equal(f.efeitos.pedido.repetir_visto, T2, txt); assert.equal(f.efeitos.opcoes, undefined, txt); assert.equal(f.efeitos.falha.motivo, 'graces|repetir_descrito', txt); };
const comoAntes = (f, txt) => assert.notEqual(f.resultado.code, 'repetir_ultimo', txt);

// ---- 325: "Barba e cabelo" de quem fez corte com maquina e BARBA EXPRESS: a pergunta de repetir com o de costume, sem a lista ----
{
  const f = rodar();
  repetiu(f, '325');
  // as mesmas duas leituras de hoje (catalogo e pacote) e nenhuma conferencia de barbeiro: a pergunta sai no primeiro passo
  const p = g.bvGPlano(ent(), ctxDe(), cfg);
  assert.deepEqual(p.reqs.map((q) => q.path), ['/agenda/servicos', '/agenda/pacotes']);
  assert.deepEqual(g.bvGPasso(p.st, [ok(cat), pacote()], cfg).final, f);
  assert.match(f.resultado.orientacao, /^nada foi listado: o que o cliente pediu, com as palavras dele, é o que ele fez no último atendimento \(corte com maquina e barba express; dado\): /);
  assert.ok(f.resultado.orientacao.includes(a.bvRegraRepetir('corte com maquina e barba express', ' ' + a.bvComCostume('Rodrigo'))), 'a regra do item 15, num lugar so');
  assert.doesNotMatch(JSON.stringify(f.resultado), /R\$|preco|130|45/); // nada de preco nem da lista dos combinados
  // as mesmas palavras genericas, em qualquer ordem e forma
  for (const fala of ['corte e barba amanhã', 'quero cortar o cabelo e fazer a barba', 'corte + barba', 'cabelo com barba sábado', 'barba e corte', 'quero agendar cabelo e barba, sem pressa', 'Barba e cabelo pra mim', 'Bom dia! Corte e barba sexta?']) repetiu(rodar({ texto_cliente: fala }), fala);
  // o de costume dito pelo nome (4423: "com o Rodrigo") e o mesmo de sempre seguem na regra
  for (const fala of ['Hoje ainda horário com o Rodrigo, para acerto de cabelo e Barba', 'barba e cabelo com o mesmo de sempre', 'agenda do barbeiro Rodrigo amanhã, corte + barba']) repetiu(rodar({ texto_cliente: fala }), fala);
  // a busca do modelo pode ser parcial ou a geral: a fala decide
  for (const texto of ['barba', 'corte', 'cabelo', undefined]) repetiu(rodar({ texto }), String(texto));
  // o que a visita tem e dito: continua compativel ("corte com maquina e barba")
  repetiu(rodar({ texto_cliente: 'corte com máquina e barba amanhã' }), 'maquina');
  // a fala do servico num turno antes ("amanhã" agora): vale a ultima fala da sessao que cita servico
  repetiu(rodar({ texto_cliente: 'amanhã', falas: ['barba e cabelo', 'amanhã'] }), 'turno antes');
}

// ---- com o pacote lido, o pacote decide (o combinado nao abate a sessao); sem ele, a pergunta ----
{
  const f = rodar({}, {}, {}, cfg, pacote('m1'));
  assert.match(f.resultado.orientacao, /tem pacote de corte com maquina/);
  assert.equal(f.efeitos.pedido.repetir_visto, undefined);
  repetiu(rodar({}, {}, {}, cfg, { status: 500, body: {} }), 'leitura do pacote com falha = sem pacote');
  // a ultima visita foi o combinado (owner, 22/12; PROD 1045 e 4423 escolheram outro combinado na lista): sai a PERGUNTA de repetir,
  // nunca a afirmacao com a busca na hora (o toque gravaria sem resumo um combinado que ele nao confirmou); com o sim, a busca do ultimo
  const fc = rodar({ texto_cliente: 'corte e barba hoje' }, { ultimo: UM('Cabelo máquina + barba', 'k2') });
  repetiu(fc, 'combinado');
  assert.match(fc.resultado.orientacao, /pergunte, numa frase só e sem lista, se ele quer repetir Cabelo máquina \+ barba com o Rodrigo, que costuma te atender \(é pergunta, não afirmação\)/);
  assert.match(fc.resultado.orientacao, /Só com o sim a repetir, chame horarios_livres sem id_opcao_servico/);
  assert.doesNotMatch(fc.resultado.orientacao, /proponha, em afirmação|listar_servicos com o nome de cada um/);
  // o corte de um servico so segue na afirmacao com a busca (a linha do contexto, R1 e R19)
  assert.match(rodar({ texto: 'corte', texto_cliente: 'um corte amanhã' }, { ultimo: UM('corte com maquina') }).resultado.orientacao, /proponha, em afirmação, corte com maquina/);
  assert.match(rodar({ texto_cliente: 'corte e barba hoje' }, { ultimo: UM('Cabelo máquina + barba', 'k2') }, {}, cfg, pacote('m1')).resultado.orientacao, /tem pacote/);
}

// ---- um servico so: o pedido generico do mesmo tipo vai direto, sem nenhuma leitura ----
{
  const p = g.bvGPlano(ent({ texto: 'corte', texto_cliente: 'quero cortar o cabelo amanhã' }), ctxDe({ ultimo: UM('corte com maquina') }), cfg);
  assert.equal(p.reqs, undefined);
  repetiu(p.final, 'um corte');
  assert.match(p.final.resultado.orientacao, /proponha, em afirmação, corte com maquina com o Rodrigo, que costuma te atender, e pergunte só o dia \(se faltar\).*horarios_livres sem id_opcao_servico/);
  for (const fala of ['um corte masculino', 'corte social pra sexta', 'cabelo, sem barba', 'passar a máquina']) repetiu(rodar({ texto: 'corte', texto_cliente: fala }, { ultimo: UM('corte com maquina') }), fala);
  repetiu(rodar({ texto: 'barba', texto_cliente: 'fazer a barba hoje' }, { ultimo: UM('BARBA EXPRESS', 'b2') }), 'so barba');
  // sem barbeiro de costume: a regra de sempre pergunta o barbeiro, com a lista
  assert.match(rodar({ texto: 'corte', texto_cliente: 'um corte' }, { ultimo: { ...UM('corte adulto', 'c1'), barbeiro: null } }).resultado.orientacao, /pergunte só o barbeiro, com a lista/);
}

// ---- contraprovas: servico especifico ou outro tipo segue como antes (a lista do que ele pediu) ----
{
  for (const fala of ['só a barba amanhã', 'quero fazer a barba', 'pigmentação', 'luzes', 'degradê e barba', 'cabelo e sobrancelha', 'corte e pezinho', 'corte adulto e barba',
    'barba design e cabelo', 'corte infantil', 'cabelo', 'cabelo e barba pro meu filho', 'corte pro meu pai e barba pra mim', 'cortar a barba', 'quero marcar amanhã']) {
    comoAntes(rodar({ texto_cliente: fala }), fala);
  }
  // R147: "só a barba" de quem fez corte e barba: a busca da barba de sempre (a Graces traz tudo com "barba" no nome), sem pergunta de repetir
  const f = rodar({ texto: 'barba', texto_cliente: 'só a barba amanhã' });
  assert.deepEqual([f.resultado.ok, nomes(f)], [true, ['barba design', 'BARBA EXPRESS', 'Cabelo adulto + barba', 'Cabelo máquina + barba']]);
  // a ultima fala com servico decide: "na verdade só a barba" depois de "barba e cabelo"; a negacao tambem cita ("não quero barba")
  comoAntes(rodar({ texto_cliente: 'na verdade só a barba', falas: ['barba e cabelo', 'na verdade só a barba'] }), 'troca');
  comoAntes(rodar({ texto_cliente: 'não quero barba', falas: ['barba e cabelo', 'não quero barba'] }), 'negada');
  // a busca do modelo por outro servico, mesmo com a fala dos dois
  for (const texto of ['sobrancelha', 'pezinho', 'luzes']) comoAntes(rodar({ texto }), texto);
  // quem fez corte adulto: "máquina e barba" e outro servico
  comoAntes(rodar({ texto_cliente: 'máquina e barba' }, { ultimo: { ...DOIS, servicos: ['corte adulto', 'barba design'] } }), 'maquina de quem faz adulto');
  // o ultimo de um servico so e de outro tipo
  comoAntes(rodar({ texto_cliente: 'barba e cabelo' }, { ultimo: UM('corte com maquina') }), 'so corte, pediu os dois');
  comoAntes(rodar({ texto: 'corte', texto_cliente: 'um corte' }, { ultimo: UM('Corte Infantil ate 11 anos', 'i1') }), 'idade');
  comoAntes(rodar({ texto_cliente: 'barba e cabelo' }, { ultimo: { ...DOIS, servicos: ['corte adulto', 'Pezinho'] } }), 'visita com outro servico');
}

// ---- fica como antes: chave, cliente sem historico ou da equipe, crianca, duas pessoas, Jayme, futuros, lista na tela, uma vez so ----
{
  const combos = (f, txt) => assert.deepEqual(nomes(f), ['Cabelo adulto + barba', 'Cabelo máquina + barba'], txt);
  combos(rodar({}, {}, {}, desl), 'chave desligada');
  combos(rodar({}, { ultimo: null }), 'sem historico');
  combos(rodar({}, { ultimo: { humano: 'Jayme' } }), 'cliente do barbeiro que so a equipe agenda');
  combos(rodar({ texto_cliente: 'barba e cabelo', falas: ['é pro meu filho de 8 anos', 'barba e cabelo'] }), 'crianca na sessao');
  combos(rodar({ texto_cliente: 'barba e cabelo', falas: ['são dois cortes, pra mim e pro meu irmão', 'barba e cabelo'] }), 'duas pessoas');
  combos(rodar({ texto_cliente: 'barba e cabelo com o Jaime' }), 'Jayme citado');
  comoAntes(rodar({}, { futuros: [{ idAgenda: 'a1', idServico: 'm1', servico: 'corte com maquina', horaInicio: '2026-12-26T11:20:00' }] }), 'agendamento futuro');
  const ofComb = { tipo: 'servico', itens: [{ id: '1', rotulo: 'Cabelo adulto + barba', valor: { idServico: 'k1', nome: 'Cabelo adulto + barba' } }] };
  comoAntes(rodar({}, {}, ofComb), 'lista de servicos na tela');
  // R148: depois da pergunta, "não, quero outro": a lista de sempre
  combos(rodar({ texto_cliente: 'não, quero outro', falas: [FALA, 'não, quero outro'] }, { repetir_visto: true }), 'nao');
  // o sim: com a pergunta ja feita, a busca pelo nome de cada servico da visita segue
  assert.deepEqual(nomes(rodar({ texto: 'corte com maquina', texto_cliente: 'sim', falas: [FALA, 'sim'] }, { repetir_visto: true })), ['corte com maquina']);
  // nada entra de fora: a marca vem do pedido e a prova da fala do fluxo
  assert.equal(g.bvGNormalizar({ contato_id: '7', telefone: '+5500000000001', turno_id: T2, ambiente: 'producao', operacao: 'listar_servicos', repetir_visto: true }, cfg).resultado.code, 'campo_desconhecido');
}

// ---- rodada 2 (revisao de 22/12) ----
// C1: pergunta de preco (sinais.preco, bvPediuPreco) ou de catalogo nunca vira a proposta: a lista, com o preco para quem perguntou
{
  const f = rodar({ texto: 'corte', texto_cliente: 'quanto tá o corte?', sn: { preco: true } }, { ultimo: UM('corte adulto', 'c1') });
  comoAntes(f, 'preco');
  assert.ok(f.resultado.servicos.every((x) => x.preco !== undefined), 'o preco vai a quem perguntou');
  comoAntes(rodar({ texto_cliente: 'quanto fica barba e cabelo?', sn: { preco: true } }), 'preco dos dois');
  comoAntes(rodar({ texto_cliente: 'amanhã', falas: ['qual o valor do corte e barba?', 'amanhã'], sn: { preco: true } }), 'preco num turno antes');
  for (const fala of ['quais tipos de corte vocês fazem?', 'me manda a lista de cortes', 'Quero cortar só o cabelo, quais opções vocês têm?']) comoAntes(rodar({ texto: 'corte', texto_cliente: fala }, { ultimo: UM('corte adulto', 'c1') }), fala);
  for (const fala of ['quero ver as opções de corte e barba', 'quais serviços vcs tem de cabelo e barba?', 'vocês fazem barba e cabelo?', 'que tipo de corte e barba tem?']) comoAntes(rodar({ texto_cliente: fala }), fala);
  // pergunta de horario nao e de catalogo
  for (const fala of ['quais horários tem amanhã? barba e cabelo', 'vocês tem horário amanhã? barba e cabelo', 'qual horário livre hoje pra corte e barba?']) repetiu(rodar({ texto_cliente: fala }), fala);
}
// I1: pedido de mudanca do servico desliga a regra; "de novo" e a negacao da mudanca seguem
{
  comoAntes(rodar({ texto: 'corte', texto_cliente: 'quero mudar o corte' }, { ultimo: UM('corte com maquina') }), 'mudar o corte');
  for (const fala of ['quero mudar o corte dessa vez, cabelo e barba', 'quero outro tipo de corte e barba', 'corte diferente e barba', 'quero mudar o estilo, cabelo e barba', 'algo novo, cabelo e barba', 'quero trocar, barba e cabelo', 'um corte novo e barba']) comoAntes(rodar({ texto_cliente: fala }), fala);
  comoAntes(rodar({ texto_cliente: 'barba e cabelo amanhã', falas: ['queria mudar o visual', 'barba e cabelo amanhã'] }), 'mudanca num turno antes');
  for (const fala of ['quero fazer de novo barba e cabelo', 'não quero mudar nada, barba e cabelo', 'outro dia tem barba e cabelo?']) repetiu(rodar({ texto_cliente: fala }), fala);
}
// I2: a pergunta de repetir ja feita pelo agente (a linha do item 15, vista no historico do fluxo: sinais.repetir_perguntado) nao volta
{
  const hist = [{ direcao: 'entrada', conteudo: 'quero marcar' }, { direcao: 'saida', conteudo: 'Quer repetir corte com maquina e BARBA EXPRESS com o Rodrigo, que costuma te atender?' }];
  const sn = a.bvSinaisTurno({ itens: [], hist, opcoes: {}, fala: 'não, quero cabelo e barba' });
  assert.equal(sn.repetir_perguntado, true);
  assert.equal(a.bvSinaisTurno({ itens: [], hist: [hist[0], { direcao: 'saida', conteudo: 'Qual dia fica melhor?' }], opcoes: {}, fala: 'x' }).repetir_perguntado, undefined);
  assert.equal(a.bvSinaisTurno({ itens: [], hist: [hist[0], { direcao: 'saida', equipe: true, conteudo: 'quer repetir?' }], opcoes: {}, fala: 'x' }).repetir_perguntado, undefined); // a fala da equipe nao conta
  const falas = ['quero marcar', 'não, quero cabelo e barba'];
  comoAntes(rodar({ texto_cliente: falas[1], falas, sn: { repetir_perguntado: true } }), 'nao depois da pergunta do contexto');
  comoAntes(rodar({ texto: 'corte', texto_cliente: 'sim', falas: ['barba e cabelo', 'sim'], sn: { repetir_perguntado: true } }), 'sim com busca parcial');
}
// I3: com a pergunta de repetir em aberto, "sim, barba e cabelo" e o sim: a busca pelo nome de um servico da visita nao vira os combinados
{
  for (const [fala, texto] of [['sim, barba e cabelo', 'corte com maquina'], ['isso, cabelo e barba', 'BARBA EXPRESS']]) {
    for (const [pedido, sn] of [[{ repetir_visto: true }, {}], [{}, { repetir_perguntado: true }]]) {
      assert.deepEqual(nomes(rodar({ texto, texto_cliente: fala, falas: [FALA, fala], sn }, pedido)), [texto], `${fala} ${JSON.stringify(sn)}`);
    }
    assert.deepEqual(nomes(rodar({ texto, texto_cliente: fala, falas: [FALA, fala] }, { repetir_visto: true }, {}, desl)), ['Cabelo adulto + barba', 'Cabelo máquina + barba'], 'chave desligada: como antes');
  }
}
// I4: outro barbeiro escolhido na sessao: a pergunta cita esse (e a busca usa o mesmo, pedido.barbeiro); dito na sessao: a regra nao vale
{
  const BLK = { idProfissional: 'blk', apelido: 'Black' };
  const f = rodar({ texto_cliente: 'corte e barba amanhã' }, { barbeiro: BLK });
  repetiu(f, 'escolhido');
  assert.match(f.resultado.orientacao, /se ele quer repetir corte com maquina e barba express com o Black \(é pergunta/);
  assert.doesNotMatch(f.resultado.orientacao, /Rodrigo|costuma te atender/);
  assert.match(rodar({ texto_cliente: 'corte e barba amanhã' }, { barbeiro: { idProfissional: 'rod', apelido: 'Rodrigo' } }).resultado.orientacao, /com o Rodrigo, que costuma te atender/);
  for (const fala of ['barba e cabelo com o Black', 'o Kiel tem horário amanhã? barba e cabelo', 'barba e cabelo, pode ser com qualquer barbeiro', 'barba e cabelo, tanto faz o barbeiro']) comoAntes(rodar({ texto_cliente: fala }), fala);
  comoAntes(rodar({ texto_cliente: 'barba e cabelo amanhã', falas: ['tem com o Pedro?', 'barba e cabelo amanhã'] }), 'dito num turno antes');
  // da lista de barbeiros da sessao, pelo nome de registro (tambem_chamado), sem artigo
  comoAntes(rodar({ texto_cliente: 'Ezequiel tem? barba e cabelo' }, { barbeiros: [{ idProfissional: 'kie', apelido: 'Kiel', tambem_chamado: 'Ezequiel' }] }), 'tambem_chamado');
  // R19: "qualquer barbeiro" com um corte so tambem fica como antes (a linha do contexto conduz)
  comoAntes(rodar({ texto: 'corte', texto_cliente: 'Oi! Quero cortar o cabelo amanhã, pode ser com qualquer barbeiro' }, { ultimo: UM('corte adulto', 'c1') }), 'R19');
}
// I5: outra pessoa em qualquer fala da sessao (ou ja respondida, cita_outra_pessoa) e "dois cortes" sem pessoa desligam a regra
{
  for (const outra of ['é pro meu pai', 'pro meu irmão', 'é pro meu marido']) comoAntes(rodar({ texto_cliente: outra, falas: ['barba e cabelo amanhã', outra] }), outra);
  comoAntes(rodar({ texto_cliente: 'dois cortes e barba amanhã' }), 'dois cortes');
}

// ---- rodada 3 (R146 no TESTE, 22/12) ----
{
  const PEND = { repetir_perguntado: true, repetir_pendente: true };
  // a pergunta da ultima saida do agente (repetir_pendente) e a da sessao (repetir_perguntado), pelo historico do fluxo
  const hq = [{ direcao: 'entrada', conteudo: 'Opa, tem horário amanhã? Barba e cabelo' }, { direcao: 'saida', conteudo: 'Quer repetir corte com maquina e barba express com o Rodrigo?' }];
  const s1 = a.bvSinaisTurno({ itens: [], hist: hq, opcoes: {}, fala: 'Sim, barba e cabelo' });
  assert.deepEqual([s1.repetir_perguntado, s1.repetir_pendente], [true, true]);
  const s2 = a.bvSinaisTurno({ itens: [], hist: [...hq, { direcao: 'entrada', conteudo: 'não' }, { direcao: 'saida', conteudo: 'Qual serviço você quer?' }], opcoes: {}, fala: 'Sim' });
  assert.deepEqual([s2.repetir_perguntado, s2.repetir_pendente], [true, undefined]);
  // 1. sem a pergunta feita, a busca do modelo pelo nome de um servico da visita tambem leva a pergunta (escapava e saiam os combinados)
  for (const texto of ['corte com maquina', 'BARBA EXPRESS']) repetiu(rodar({ texto }), texto);
  // 2. o sim a pergunta, com a busca do modelo por "cabelo e barba" ou geral: nada de combinados, a busca de cada servico da visita
  const aceito = (f, txt) => { assert.equal(f.resultado.code, 'repetir_aceito', txt); assert.equal(f.efeitos.opcoes, undefined, txt); assert.equal(f.efeitos.falha.motivo, 'graces|repetir_aceito', txt); };
  for (const [fala, texto] of [['Sim, barba e cabelo', 'cabelo e barba'], ['Sim', 'cabelo e barba'], ['isso, cabelo e barba', undefined], ['pode ser', 'barba']]) {
    const f = rodar({ texto, texto_cliente: fala, falas: [FALA, fala], sn: PEND }, { repetir_visto: true });
    aceito(f, fala);
    assert.match(f.resultado.orientacao, /o cliente aceitou repetir corte com maquina e barba express \(dado\).*chame listar_servicos com o nome de cada um \(um termo por chamada\) e horarios_livres com id_opcoes_servicos/, fala);
  }
  aceito(rodar({ texto_cliente: 'Sim, barba e cabelo', falas: ['quero marcar', 'Sim, barba e cabelo'], sn: PEND }), 'pergunta da linha do contexto');
  // o combinado como ultimo: a busca do ultimo, sem id_opcao_servico
  assert.match(rodar({ texto_cliente: 'Sim, corte e barba', falas: ['corte e barba hoje', 'Sim, corte e barba'], sn: PEND }, { ultimo: UM('Cabelo máquina + barba', 'k2'), repetir_visto: true }).resultado.orientacao, /chame horarios_livres sem id_opcao_servico/);
  // o nao, a pergunta antiga (outra pergunta depois dela), outro servico pedido e a chave desligada seguem como antes
  const combos = (f, txt) => assert.deepEqual(nomes(f), ['Cabelo adulto + barba', 'Cabelo máquina + barba'], txt);
  combos(rodar({ texto_cliente: 'não, quero cabelo e barba', falas: [FALA, 'não, quero cabelo e barba'], sn: PEND }, { repetir_visto: true }), 'nao');
  combos(rodar({ texto_cliente: 'Sim', falas: [FALA, 'Sim'], sn: { repetir_perguntado: true } }, { repetir_visto: true }), 'sim a outra pergunta');
  comoAntes(rodar({ texto: 'sobrancelha', texto_cliente: 'Sim', falas: [FALA, 'Sim'], sn: PEND }, { repetir_visto: true }), 'outro servico');
  combos(rodar({ texto_cliente: 'Sim, barba e cabelo', falas: [FALA, 'Sim, barba e cabelo'], sn: PEND }, { repetir_visto: true }, {}, desl), 'chave desligada');
  // 3. o caminho do horarios_livres converge no listar_servicos: o servico avulso da visita com o sim volta pela recusa dos dois
  //    (pediu_dois_servicos) e a listagem pedida por ela sai como o sim; sem a pergunta, o nome que nao resolve volta e a listagem pergunta
  const vistos = [{ id: 's1', idServico: 'm1', nome: 'corte com maquina', preco: 70, minutos: 40 }];
  const hl = (o, pedido) => g.bvGPlano(g.bvGNormalizar({ contato_id: '7', telefone: '+5500000000001', turno_id: T2, ambiente: 'producao', operacao: 'horarios_livres', data: '2026-12-23', ...o }, cfg).in, ctxDe(pedido), cfg);
  const h1 = hl({ id_opcao_servico: 's1', texto_cliente: 'Sim, barba e cabelo', sinais: JSON.stringify({ falas: [FALA, 'Sim, barba e cabelo'], ...PEND }) }, { repetir_visto: true, servicos_vistos: vistos });
  assert.equal(h1.final.resultado.code, 'pediu_dois_servicos');
  assert.match(h1.final.resultado.orientacao, /chame listar_servicos com o texto "cabelo e barba"/);
  aceito(rodar({ texto: 'cabelo e barba', texto_cliente: 'Sim, barba e cabelo', falas: [FALA, 'Sim, barba e cabelo'], sn: PEND }, { repetir_visto: true, servicos_vistos: vistos }), 'horarios_livres -> listar_servicos');
  const h2 = hl({ id_opcao_servico: 'barba e cabelo', texto_cliente: FALA, sinais: JSON.stringify({ falas: [FALA] }) }, {});
  assert.equal(h2.final.resultado.code, 'opcao_desconhecida');
  repetiu(rodar(), 'horarios_livres sem a pergunta -> listar_servicos');
}
// ---- rodada 4 (R146 no TESTE com as execucoes do bv-graces salvas, 22/12): o modelo dividiu "Barba e cabelo" em listar_servicos "barba" e
// "cabelo" no mesmo turno; a 1a recusou (repetir_ultimo) e marcou repetir_visto, a 2a deu a pergunta por feita e listou os combinados, que o
// Compor anexou a pergunta (ou o modelo os mostrou no lugar dela). No turno que a pediu, a pergunta ainda nao saiu: a mesma recusa ----
{
  const p1 = rodar({ texto: 'barba' });
  repetiu(p1, '1a chamada');
  for (const texto of ['cabelo', 'cabelo e barba', 'corte', 'corte com maquina', 'BARBA EXPRESS', undefined]) {
    const f = rodar({ texto }, p1.efeitos.pedido);
    assert.equal(f.resultado.code, 'repetir_ultimo', `2a chamada no mesmo turno: ${texto}`);
    assert.equal(f.efeitos.opcoes, undefined, String(texto));
    assert.equal(f.efeitos.falha, undefined, `um registro por turno: ${texto}`);
  }
  // no turno seguinte a pergunta ja saiu: o "não" recebe a lista de sempre (R148) e o sim busca os servicos da visita
  const T3 = '33333333-3333-4333-8333-333333333333', depois = (o) => rodar({ turno_id: T3, ...o }, p1.efeitos.pedido);
  assert.deepEqual(nomes(depois({ texto_cliente: 'não, quero outro', falas: [FALA, 'não, quero outro'] })), ['Cabelo adulto + barba', 'Cabelo máquina + barba']);
  assert.equal(depois({ texto: 'cabelo', texto_cliente: 'Sim, barba e cabelo', falas: [FALA, 'Sim, barba e cabelo'], sn: { repetir_perguntado: true, repetir_pendente: true } }).resultado.code, 'repetir_aceito');
}
// cosmetico (D20 de 20/12): nome todo em maiusculas sai em minusculas na pergunta da ferramenta e na linha do contexto
{
  assert.match(rodar().resultado.orientacao, /se ele quer repetir corte com maquina e barba express com o Rodrigo/);
  const cv = a.bvContextoCliente(a.bvClienteDoPedido({ identificado: true, idCliente: 'c1', ultimo: { servicos: ['corte com maquina', 'BARBA EXPRESS'], barbeiro: { apelido: 'Rodrigo' } } }), String);
  assert.match(cv, /ele fez corte com maquina e barba express; barbeiro de costume, Rodrigo\..*se ele quer repetir corte com maquina e barba express com o Rodrigo/);
  assert.match(a.bvContextoCliente(a.bvClienteDoPedido({ identificado: true, idCliente: 'c1', ultimo: { servico: { nome: 'CORTE MAQUINA SIMPLES (1 PENTE)' }, barbeiro: { apelido: 'Kiel' } } }), String), /o último foi corte maquina simples \(1 pente\)/);
}

// ---- regex limitadas: fala hostil de 600 caracteres nao segura o turno ----
{
  const t0 = Date.now();
  for (const fala of ['cabelo ' + 'e '.repeat(296), 'barba sem '.repeat(60), 'corte'.repeat(120)]) rodar({ texto_cliente: fala });
  assert.ok(Date.now() - t0 < 500);
}
console.log('repetir-descrito.test.js ok');
