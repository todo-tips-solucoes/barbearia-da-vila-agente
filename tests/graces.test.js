const assert = require('node:assert/strict');
const g = require('../workflows/shared/graces.js');
const TESTE = '1cee0bb9-e58b-4428-9e9b-1db184db7943';
const cfg = { ambiente: 'integracao', redirecionar: true, testeId: TESTE, cadastroLiberado: false, lista: { max_itens: 10, max_titulo: 24 } };
const T1 = '11111111-1111-4111-8111-111111111111', T2 = '22222222-2222-4222-8222-222222222222';
const base = { contato_id: '7', telefone: '+5511999998888', turno_id: T2, ambiente: 'integracao' };
const entrada = (o) => { const n = g.bvGNormalizar({ ...base, ...o }, cfg); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
const resp = (status, body) => ({ status, body });
const ok = (arr) => resp(200, arr);
// Proposta de agendar (item 12): antes do resumo ha um estagio de leitura do pacote; aqui a agenda responde "nenhum pacote".
const IDADE = '{"idade_dita":true}'; // sinais do fluxo (bvIdadeDita): o cliente disse a idade ou escolheu o servico de faixa de idade (14/12)
const semPacote = (p) => (p.reqs && p.reqs.every((q) => q.path === '/agenda/pacotes') ? g.bvGPasso(p.st, p.reqs.map(() => ok([])), cfg) : p);
// listar_servicos confere quem faz cada servico (14/12): aqui o estagio responde um barbeiro real por servico, salvo os ids de `so` (so o de teste)
const conferidos = (r, c = cfg, so = []) => (r.reqs && r.st.meta.etapa === 'servico_prof' ? g.bvGPasso(r.st, r.reqs.map((q) => ok(so.includes(q.qs.idServico) ? [{ idProfissional: TESTE, apelido: 'ZZ TESTE INTEGRACAO' }] : [{ idProfissional: 'b9', apelido: 'Kiel' }])), c) : r);

// Normalizar: campo desconhecido, ambiente, formatos.
assert.equal(g.bvGNormalizar({ ...base, operacao: 'meus_agendamentos', idCliente: 'x' }, cfg).resultado.code, 'campo_desconhecido');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'meus_agendamentos', ambiente: 'producao' }, cfg).resultado.code, 'ambiente_incorreto');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', qualquer: true, data: '2026-13-45' }, cfg).resultado.code, 'entrada_invalida');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'escolher_cliente', id_opcao: "1'; DROP" }, cfg).resultado.code, 'entrada_invalida');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar' }, cfg).resultado.code, 'faltam_dados');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'meus_agendamentos', texto: '', qualquer: '' }, cfg).ok, true);
// Sinais do turno (07/12): vem do fluxo como JSON; invalido, ausente ou que nao e objeto vale {} (nunca derruba a chamada)
assert.deepEqual(entrada({ operacao: 'transferir_atendimento', sinais: '{"laco_ativo":true,"origem":"fluxo"}' }).sinais, { laco_ativo: true, origem: 'fluxo' });
for (const sinais of [undefined, null, '', '{x', '[1,2]', '"texto"', '7', 'null']) assert.deepEqual(entrada({ operacao: 'transferir_atendimento', sinais }).sinais, {}, String(sinais));

// identificar_cliente: 0, 1 e varios; telefone so em digitos; FR-020: idCliente nunca vem do modelo.
let p = g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, cfg);
assert.deepEqual(p.reqs[0].qs, { celular: '11999998888' }); // sem o DDI (bvMCelular); a Graces acha igual com ou sem
let r = g.bvGPasso(p.st, [ok([])], cfg).final;
assert.equal(r.resultado.encontrado, false);
assert.equal(r.efeitos.pedido.cliente_sem_cadastro, true);
// 1 cliente: identificado ja no 1o estagio do pedido; o nome do cliente e so a 1a palavra do nomeCliente
let st1 = g.bvGPasso(p.st, [ok([{ idCliente: 'c1', nomeCliente: 'Ana Paula', sobrenomeCliente: 'Souza' }])], cfg);
// 26/11/2026: o historico cobre as 5 visitas do habitual (10 linhas por visita; antes 10 no total, so a ultima visita)
assert.deepEqual(st1.reqs, [{ m: 'GET', path: '/agenda/historico', qs: { idCliente: 'c1', pageSize: 100 } }, { m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: 'c1', proximos: true } }]);
// historico com falha ou vazio: segue identificado, sem sugestao
r = g.bvGPasso(st1.st, [resp(500, { code: 'ERRO_INTERNO' })], cfg).final;
assert.equal(r.efeitos.pedido.idCliente, 'c1');
assert.equal(r.efeitos.pedido.cliente_nome, 'Ana');
assert.equal(r.efeitos.pedido.identificado, true);
assert.deepEqual(r.efeitos.pedido.ultimo, { reler: true });
assert.equal(r.resultado.ultimo, undefined);
assert.ok(!JSON.stringify(r.resultado).includes('c1'));
assert.equal(g.bvGPasso(st1.st, [ok([])], cfg).final.resultado.nome, 'Ana');
// agendamentos futuros (revisao de 17/11): lidos junto do historico, vao ao pedido e ao resultado; falha na leitura = lista vazia
assert.deepEqual(r.efeitos.pedido.futuros, []);
const FUT = [{ idAgenda: 'ag1', idServico: 's1', horaInicio: '2026-11-20T15:00:00', descricaoServico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro' }];
r = g.bvGPasso(st1.st, [ok([]), ok(FUT)], cfg).final;
// o barbeiro vai so pelo id (o nome nunca entra nos futuros); sem horaFim na resposta, sem a chave `fim`
assert.deepEqual(r.efeitos.pedido.futuros, [{ idAgenda: 'ag1', idServico: 's1', horaInicio: '2026-11-20T15:00:00', servico: 'corte adulto', idProfissional: 'b1' }]);
assert.deepEqual(g.bvGPasso(st1.st, [ok([]), ok([{ ...FUT[0], horaFim: '2026-11-20T15:40:00' }])], cfg).final.efeitos.pedido.futuros[0].fim, '15:40');
assert.ok(!JSON.stringify(r.efeitos.pedido.futuros).includes('Pedro'));
assert.deepEqual(r.resultado.futuros, [{ servico: 'corte adulto', horaInicio: '2026-11-20T15:00:00' }]); // ao modelo so o servico e o inicio; ids e barbeiro ficam no pedido
// em PROD o agendamento com o barbeiro de teste nao aparece para cliente comum
assert.deepEqual(g.bvGPasso(st1.st, [ok([]), ok([{ ...FUT[0], idProfissional: TESTE }])], { ...cfg, ambiente: 'producao' }).final.efeitos.pedido.futuros, []);
// historico: mais recente primeiro; confere servico no catalogo e barbeiro do servico
const H = [{ idServico: '046519b1-e111-44b4-8779-3e64366f9d8f', descricaoServico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro Henrique ' }, { idServico: '23f2faf7-e848-45e3-b822-ef16af69a2df', idProfissional: 'b2' }];
const st2 = g.bvGPasso(st1.st, [ok(H)], cfg);
assert.deepEqual(st2.reqs.map((q) => [q.path, q.qs]), [['/agenda/servicos', {}], ['/servicos/profissionais', { idServico: H[0].idServico }]]);
const CAT = ok([{ idServico: H[0].idServico, descricaoAgenda: 'corte adulto', valorPadrao: 85, tempoPadrao: 40, ativo: true }]);
r = g.bvGPasso(st2.st, [CAT, ok([{ idProfissional: 'b1', apelido: 'Pedro Henrique ' }, { idProfissional: TESTE, apelido: 'ZZ' }])], cfg).final;
assert.deepEqual(r.efeitos.pedido.ultimo, { rank: ['b1'], servico: { idServico: H[0].idServico, nome: 'corte adulto', preco: 85, minutos: 40, opcao_id: 'ult' }, barbeiro: { idProfissional: 'b1', apelido: 'Pedro Henrique' } });
assert.deepEqual(r.resultado.ultimo, { servico: 'corte adulto', barbeiro: 'Pedro Henrique' });
const pedUlt = r.efeitos.pedido;
assert.deepEqual(g.bvGPasso(g.bvGPasso(st1.st, [ok(H), ok(FUT)], cfg).st, [CAT, ok([])], cfg).final.efeitos.pedido.futuros.map((a) => a.idAgenda), ['ag1']); // os futuros atravessam o estagio do catalogo
// barbeiro que nao faz mais o servico: so o servico; servico fora do catalogo (ou "2a vez"): sem sugestao
assert.equal(g.bvGPasso(st2.st, [CAT, ok([{ idProfissional: 'b9', apelido: 'Kiel' }])], cfg).final.efeitos.pedido.ultimo.barbeiro, null);
assert.deepEqual(g.bvGPasso(st2.st, [ok([{ idServico: H[0].idServico, descricaoAgenda: 'corte 2ª vez', ativo: true }]), ok([])], cfg).final.efeitos.pedido.ultimo, { rank: ['b1'], barbeiro: null });
assert.deepEqual(g.bvGPasso(st2.st, [resp(500, {}), resp(500, {})], cfg).final.efeitos.pedido.ultimo, { rank: ['b1'], barbeiro: null });
// historico com o barbeiro de teste: nunca sugerido a cliente comum
assert.equal(g.bvGPasso(st2.st, [CAT, ok([{ idProfissional: 'b1', apelido: 'ZZ TESTE INTEGRACAO' }, { idProfissional: 'b9', apelido: 'Kiel' }])], cfg).final.efeitos.pedido.ultimo.barbeiro, null);
// servico que so o de teste faz (sem barbeiro real agendavel, 14/12): nem o servico e proposto; leitura dos barbeiros que falhou nao tira a sugestao
assert.equal(g.bvGPasso(st2.st, [CAT, ok([{ idProfissional: 'b1', apelido: 'ZZ TESTE INTEGRACAO' }])], cfg).final.efeitos.pedido.ultimo.servico, undefined);
assert.equal(g.bvGPasso(st2.st, [CAT, ok([])], cfg).final.efeitos.pedido.ultimo.servico, undefined);
assert.equal(g.bvGPasso(st2.st, [CAT, resp(500, {})], cfg).final.efeitos.pedido.ultimo.servico.nome, 'corte adulto');
r = g.bvGPasso(p.st, [ok([{ idCliente: 'c1', nomeCliente: 'Ana' }, { idCliente: 'c2', nomeCliente: 'Ana Maria' }])], cfg).final;
assert.equal(r.efeitos.opcoes.tipo, 'cliente');
assert.equal(r.efeitos.pedido.identificado, true);
assert.ok(!JSON.stringify(r.resultado).includes('c2'));
const ctxOp = (opcoes, pedido = {}, extra = {}) => ({ opcoes, pedido, ...extra });
let esc = g.bvGPlano(entrada({ operacao: 'escolher_cliente', id_opcao: '2' }), ctxOp(r.efeitos.opcoes), cfg);
assert.deepEqual(esc.reqs.map((q) => [q.path, q.qs.idCliente]), [['/agenda/historico', 'c2'], ['/agenda/agendamentos', 'c2']]);
esc = g.bvGPasso(esc.st, [ok(H), ok(FUT)], cfg);
esc = g.bvGPasso(esc.st, [CAT, ok([{ idProfissional: 'b1', apelido: 'Pedro Henrique ' }])], cfg).final;
assert.deepEqual([esc.efeitos.pedido.idCliente, esc.efeitos.pedido.cliente_nome, esc.efeitos.pedido.ultimo.barbeiro.apelido, esc.efeitos.pedido.futuros.length, 'contato_nome' in esc.efeitos.pedido], ['c2', 'Ana', 'Pedro Henrique', 1, false]);
assert.deepEqual(esc.resultado.ultimo, { servico: 'corte adulto', barbeiro: 'Pedro Henrique' });
assert.deepEqual(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'escolher_cliente', id_opcao: '2' }), ctxOp(r.efeitos.opcoes), cfg).st, [resp(500, {}), ok([])], cfg).final.efeitos.pedido.ultimo, { reler: true }); // falha: o turno seguinte rele
assert.equal(g.bvGPlano(entrada({ operacao: 'escolher_cliente', id_opcao: '9' }), ctxOp(r.efeitos.opcoes), cfg).final.resultado.code, 'opcao_desconhecida');

// cadastrar_cliente (owner, 2026-11-14): nome e sobrenome separados, celular do contato, genero M, nascimento opcional.
assert.equal(g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Novo Cliente' }), ctxOp({}, { cliente_sem_cadastro: true }), cfg).final.resultado.code, 'cadastro_desabilitado');
const aberto = { ...cfg, cadastroLiberado: true };
const prodCad = { ...aberto, redirecionar: false };
assert.equal(g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Novo Cliente' }), ctxOp({}, {}), prodCad).final.resultado.code, 'identifique_primeiro');
for (const nome of ['Novo', 'joão da', '  Ana  ']) assert.equal(g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome }), ctxOp({}, { cliente_sem_cadastro: true }), prodCad).final.resultado.code, 'nome_incompleto', nome);
assert.equal(entrada({ operacao: 'cadastrar_cliente', nome: 'A B', nascimento: '3/5/1990' }).nascimento, '1990-05-03');
assert.equal(entrada({ operacao: 'cadastrar_cliente', nome: 'A B', nascimento: 'não informado' }).nascimento, undefined);
for (const nascimento of ['31/02/1990', '1990-02-30', '1899-12-31', '2999-01-01', '1990']) assert.equal(g.bvGNormalizar({ ...base, operacao: 'cadastrar_cliente', nome: 'A B', nascimento }, cfg).resultado.code, 'entrada_invalida', nascimento);
assert.equal(g.bvGNormalizar({ ...base, operacao: 'cadastrar_cliente', nome: 'A B', como_conheceu: 'x'.repeat(81) }, cfg).resultado.code, 'entrada_invalida');
p = g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'joão PEDRO DA silva', nascimento: '1990-05-13', como_conheceu: 'Instagram' }), ctxOp({}, { cliente_sem_cadastro: true }), prodCad);
assert.deepEqual(p.reqs[0].qs, { busca: 'João Pedro da Silva' }); // homonimo com outro celular antes do POST
let stc = g.bvGPasso(p.st, [ok([])], prodCad);
assert.deepEqual(stc.reqs[0].body, { nomeCliente: 'João', sobrenomeCliente: 'Pedro da Silva', ddiCelular: '55', celular: '11999998888', genero: 'M', dataNascimento: '1990-05-13' });
r = g.bvGPasso(stc.st, [ok({ sucesso: true, idCliente: 'n1' })], prodCad).final;
assert.deepEqual(r.efeitos.pedido, { idCliente: 'n1', cliente_sem_cadastro: false, cliente_nome: 'João', identificado: true, futuros: [], contato_nome: 'João Pedro Da Silva' }); // cadastro novo: sem agendamentos; contato_nome = o nome gravado na Graces (D5)
assert.equal(g.bvGParams(base, r.efeitos)[17], 'Instagram'); // como_conheceu -> contatos ($18)
assert.equal(g.bvGParams(base, r.efeitos).length, 18);
assert.equal(g.bvGPasso(stc.st, [ok({ sucesso: false, mensagem: 'x' })], prodCad).final.resultado.ok, false);
// sem nascimento: nao manda o campo; nome com grafia propria fica como escrito
p = g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Ana McDonald' }), ctxOp({}, { cliente_sem_cadastro: true }), prodCad);
stc = g.bvGPasso(p.st, [ok([])], prodCad);
assert.deepEqual(stc.reqs[0].body, { nomeCliente: 'Ana', sobrenomeCliente: 'McDonald', ddiCelular: '55', celular: '11999998888', genero: 'M' });
// mesmo nome completo com outro celular: nao cadastra, encaminha
assert.equal(g.bvGPasso(p.st, [ok([{ idCliente: 'x', nomeCliente: 'Ana', sobrenomeCliente: 'McDonald', celular: '11911112222' }])], prodCad).final.resultado.code, 'encaminhar_equipe');
// TESTE (redirecionar): nada vai a Graces, a conversa vira o cliente de teste
const testeCad = { ...cfg, cadastroLiberado: true, clienteTesteId: 'ct-1' };
r = g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Novo Cliente', como_conheceu: 'indicação' }), ctxOp({}, { cliente_sem_cadastro: true }), testeCad).final;
assert.equal(r.efeitos.pedido.idCliente, 'ct-1');
assert.equal(r.efeitos.contato.como_conheceu, 'indicação');
assert.equal(g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Novo Cliente' }), ctxOp({}, { cliente_sem_cadastro: true }), { ...testeCad, clienteTesteId: '' }).final.resultado.code, 'cadastro_desabilitado');

// horarios_livres pelo ultimo atendimento: sem servico nem barbeiro escolhidos, usa os do historico
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-20', hora: '15:00' }), ctxOp({}, pedUlt), cfg);
assert.deepEqual(p.reqs.map((q) => [q.path, q.qs.idServico, q.qs.idProfissional]), [['/agenda/horarios-livres', H[0].idServico, 'b1'], ['/agenda/horarios', H[0].idServico, 'b1']]);
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['14:20', '15:00', '15:40'] }), resp(500, {})], cfg).final;
assert.equal(r.resultado.horario_pedido_livre, '2'); // hora exata livre: direto ao resumo
assert.match(r.resultado.orientacao, /chame agendar com id_opcao_horario 2/);
assert.equal(r.efeitos.pedido.servico.nome, 'corte adulto');
assert.equal(g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['14:20', '15:40'] }), resp(500, {})], cfg).final.resultado.horario_pedido_livre, undefined);
// outro servico escolhido (owner, 17/12, D1): o de costume vale para qualquer servico que ele faca; um estagio le quem faz
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-20' }), ctxOp({}, { ...pedUlt, servico: { idServico: 's9', nome: 'barba' } }), cfg);
assert.deepEqual(p.reqs, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: 's9' } }]);
assert.deepEqual(g.bvGPasso(p.st, [ok([{ idProfissional: 'b7', apelido: 'Kiel' }, { idProfissional: 'b1', apelido: 'Pedro Henrique' }])], cfg).reqs.map((q) => [q.path, q.qs.idServico, q.qs.idProfissional]), [['/agenda/horarios-livres', 's9', 'b1'], ['/agenda/horarios', 's9', 'b1']]);
assert.equal(g.bvGPasso(p.st, [ok([{ idProfissional: 'b7', apelido: 'Kiel' }])], cfg).final.resultado.code, 'barbeiro_nao_escolhido'); // ninguem do ranking faz
// sem ranking (ultimo atendimento sem barbeiro): pede o barbeiro
assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-20' }), ctxOp({}, { ...pedUlt, ultimo: { ...pedUlt.ultimo, barbeiro: null, rank: [] } }), cfg).final.resultado.code, 'barbeiro_nao_escolhido');

// listar_servicos: sem "2a vez" nem inativos; listar_barbeiros: trim e sem o de teste.
p = g.bvGPlano(entrada({ operacao: 'listar_servicos' }), null, cfg);
r = conferidos(g.bvGPasso(p.st, [ok([{ idServico: 's1', descricaoAgenda: 'corte adulto', tempoPadrao: 40, valorPadrao: 85, ativo: true }, { idServico: 's2', descricaoAgenda: 'corte 2ª vez', valorPadrao: 50 }, { idServico: 's3', descricaoAgenda: 'barba', ativo: false }])], cfg)).final;
assert.deepEqual(r.resultado.servicos.map((s) => s.nome), ['corte adulto']);
// um servico so nao vira oferta (PROD, 07/12); o id dele vale pelo servicos_vistos
assert.equal(r.efeitos.opcoes, undefined);
p = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 's1' }), ctxOp({}, { servicos_vistos: r.efeitos.pedido.servicos_vistos }), cfg);
assert.deepEqual(p.reqs[0].qs, { idServico: 's1' });
r = g.bvGPasso(p.st, [ok([{ idProfissional: 'b1', apelido: 'Rodrigo ' }, { idProfissional: TESTE, apelido: 'Zé' }, { idProfissional: 'b3', apelido: 'X', nomeCompleto: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' }, { idProfissional: 'b2', apelido: 'Kiel' }])], cfg).final;
assert.deepEqual(r.resultado.barbeiros.map((b) => b.nome), ['Rodrigo', 'Kiel', 'Qualquer barbeiro']); // com 2 ou mais, a lista traz a opcao de qualquer um
assert.deepEqual(r.efeitos.opcoes.itens[2].valor, { qualquer: true });
assert.deepEqual(r.efeitos.pedido.barbeiros.map((b) => b.apelido), ['Rodrigo', 'Kiel']); // so barbeiro de verdade entra no pedido
let pedido = r.efeitos.pedido, opcoesBarb = r.efeitos.opcoes;
assert.ok(!JSON.stringify(r).includes(TESTE));
// nome de registro diferente do apelido vai ao modelo e fica na oferta (owner, 05/12: "Ezequiel" e o Kiel); igual ao apelido, nada
{
  const lr = g.bvGPasso(p.st, [ok([{ idProfissional: 'b2', apelido: 'Kiel', nomeCompleto: 'ezequiel da Silva' }, { idProfissional: 'b4', apelido: 'Pedro Henrique ', nomeCompleto: 'Pedro Souza' }, { idProfissional: 'b1', apelido: 'Rodrigo ' }])], cfg).final;
  assert.deepEqual(lr.resultado.barbeiros, [{ id: '1', nome: 'Kiel', tambem_chamado: 'Ezequiel' }, { id: '2', nome: 'Pedro Henrique' }, { id: '3', nome: 'Rodrigo' }, { id: '4', nome: 'Qualquer barbeiro' }]);
  assert.deepEqual(lr.efeitos.opcoes.itens.map((x) => x.valor.registro), ['Ezequiel', undefined, undefined, undefined]);
  assert.ok(!JSON.stringify(lr).includes('Silva'));
}

// horarios_livres: um pedido por barbeiro real no "qualquer"; dia fechado e lotado.
const ctxH = ctxOp(opcoesBarb, pedido);
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20' }), ctxH, cfg);
assert.deepEqual(p.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/horarios-livres', '/agenda/horarios', '/agenda/horarios']); // grades, depois ocupacoes
assert.ok(p.reqs.every((q) => q.qs.idServico === 's1' && q.qs.idProfissional !== TESTE));
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['14:00', '14:40'] }), ok({ minutos: 40, horarios: ['14:00', '15:20'] })], cfg).final;
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['14:00', '14:40', '15:20']);
assert.equal(r.resultado.total, 3);
assert.equal(g.bvGPasso(p.st, [resp(400, { code: 'PARAMETRO_INVALIDO' }), resp(400, {})], cfg).final.resultado.orientacao, 'dia fechado ou fora do prazo; sugira outro dia');
assert.match(g.bvGPasso(p.st, [ok({ horarios: [] }), ok({ horarios: [] })], cfg).final.resultado.orientacao, /lotado/);
const opcoesHora = r.efeitos.opcoes;
// periodo (suite R1): pediu tarde, so horarios de 12:00 a 17:59; nada no periodo vira orientacao, nao "dia lotado"
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', periodo: 'tarde' }), ctxH, cfg);
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['08:00', '11:40', '12:00', '17:20', '18:00'] }), ok({ minutos: 40, horarios: [] })], cfg).final;
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['12:00', '17:20']);
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['08:00'] }), ok({ minutos: 40, horarios: [] })], cfg).final;
assert.match(r.resultado.orientacao, /^sem horário livre de tarde nesse dia\. Diga isso e pergunte o que ele prefere; as opções vão em lista junto$/);
assert.deepEqual([r.efeitos.opcoes.tipo, r.resultado.opcoes.map((o) => o.rotulo)], ['decisao_sem_horario', ['Outro horário no dia', 'Outro dia']]); // todos consultados: sem "outros barbeiros"
{ // dia lotado (ninguem tem horario): pergunta aberta, sem lista de decisao
  const lot = g.bvGPasso(p.st, [ok({ horarios: [] }), ok({ horarios: [] })], cfg).final;
  assert.deepEqual([lot.resultado.orientacao, lot.efeitos.opcoes.tipo, lot.efeitos.opcoes.itens.length], ['dia lotado; sugira outro dia', 'horario', 0]);
}
{ // "Qualquer barbeiro" escolhido na lista de barbeiros vale como qualquer=true
  const pq = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '3', data: '2026-10-20' }), ctxH, cfg);
  const pt = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20' }), ctxH, cfg);
  assert.deepEqual(pq.reqs, pt.reqs);
  assert.deepEqual([pq.st.in.qualquer, pq.st.in.id_opcao_barbeiro], [true, undefined]);
  // a mesma busca pelo item "Qualquer barbeiro", repetida no turno (retentativa do agente), roda de novo
  const fq = g.bvGPasso(pq.st, [ok({ minutos: 40, horarios: ['10:00'] }), ok({ minutos: 40, horarios: ['11:00'] }), resp(500, {}), resp(500, {})], cfg).final;
  const ctxQ = { opcoes: fq.efeitos.opcoes, pedido: { ...pedido, ...fq.efeitos.pedido } };
  assert.ok(Array.isArray(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '3', data: '2026-10-20' }), ctxQ, cfg).reqs)); // a oferta ja e a de horarios: o item vale pelo pedido
}
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', periodo: 'madrugada' }, cfg).resultado.code, 'entrada_invalida');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', periodo: '' }, cfg).ok, true);
// hora aproximada (owner, 2026-10-28): so inicios ate 60 min da hora dita; sem nenhum, os 2 mais proximos de cada lado, com aviso
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', hora: '14:00' }), ctxH, cfg);
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['08:00', '12:40', '13:20', '14:00', '15:20', '18:00'] }), ok({ minutos: 40, horarios: ['14:40'] })], cfg).final;
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['13:20', '14:00', '14:40']);
assert.equal(r.resultado.total, 3);
assert.ok(!/mais próximos/.test(r.resultado.orientacao || ''));
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['08:00', '08:40', '09:20', '17:20', '18:00', '18:40'] }), ok({ minutos: 40, horarios: [] })], cfg).final;
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['08:40', '09:20', '17:20', '18:00']);
assert.match(r.resultado.orientacao, /não há horário perto das 14:00.*mais próximos.*quem_tem_horario/);
assert.match(g.bvGPasso(p.st, [ok({ horarios: [] }), ok({ horarios: [] })], cfg).final.resultado.orientacao, /lotado/);
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', periodo: 'tarde', hora: '12:30' }), ctxH, cfg);
r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['11:20', '12:00', '13:20', '14:00'] }), ok({ horarios: [] })], cfg).final;
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['12:00', '13:20']);
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', hora: '25:00' }, cfg).resultado.code, 'entrada_invalida');
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', hora: '9:00' }, cfg).resultado.code, 'entrada_invalida');
// Encaixe (owner, 2026-10-28, ajuste 2): a loja lancou 09:30-10:50 fora da grade de 40; 10:50 cabe ate 11:30 e entra;
// 14:00 (fim do bloqueio) nao cabe (outro bloqueio em 14:00); 19:00 nao cabe (fecha 19:30); 07:50 fica antes do 1o inicio da grade.
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '2', data: '2026-10-20' }), ctxH, cfg);
const grade = ok({ minutos: 40, funcionamento: { horaInicio: '08:00', horaFim: '19:30' }, horarios: ['08:00', '08:40', '11:20', '12:00'] });
const ocup = ok({ minutos: 40, horarios: [{ horaInicio: '07:00', horaFim: '07:50', tipo: 2 }, { horaInicio: '09:30', horaFim: '10:50', tipo: 1 }, { horaInicio: '12:40', horaFim: '14:00', tipo: 2 }, { horaInicio: '14:00', horaFim: '18:20', tipo: 2 }, { horaInicio: '18:20', horaFim: '19:00', tipo: 1 }] });
r = g.bvGPasso(p.st, [grade, ocup], cfg).final;
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['08:00', '08:40', '10:50', '11:20', '12:00']);
assert.equal(r.efeitos.opcoes.itens.find((x) => x.valor.hora === '10:50').valor.minutos, 40);
// ocupacoes sem 200, grade sem funcionamento ou grade vazia: fica so a grade (nunca supoe livre)
assert.deepEqual(g.bvGPasso(p.st, [grade, resp(500, {})], cfg).final.resultado.opcoes.map((o) => o.hora), ['08:00', '08:40', '11:20', '12:00']);
assert.deepEqual(g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['08:00'] }), ocup], cfg).final.resultado.opcoes.map((o) => o.hora), ['08:00']);
assert.match(g.bvGPasso(p.st, [ok({ minutos: 40, funcionamento: { horaFim: '19:30' }, horarios: [] }), ocup], cfg).final.resultado.orientacao, /lotado/);
// periodo e hora valem tambem para o encaixe
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '2', data: '2026-10-20', hora: '11:00' }), ctxH, cfg);
assert.deepEqual(g.bvGPasso(p.st, [grade, ocup], cfg).final.resultado.opcoes.map((o) => o.hora), ['10:50', '11:20', '12:00']);
const comBarbeiro = entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '2', data: '2026-10-20' });
assert.equal(g.bvGPlano(comBarbeiro, ctxH, cfg).reqs.length, 2);
assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '99', data: '2026-10-20' }), ctxH, cfg).final.resultado.code, 'opcao_desconhecida');

// Memoria do barbeiro (teste do owner, 2026-10-22): escolheu o Kiel, trocou o servico e nao precisa escolher de novo.
{
  const pl = g.bvGPlano(comBarbeiro, ctxH, cfg);
  const rb = g.bvGPasso(pl.st, [ok({ minutos: 40, horarios: ['10:00'] })], cfg).final;
  assert.deepEqual(rb.efeitos.pedido.barbeiro, { idProfissional: 'b2', apelido: 'Kiel' });
  assert.equal(rb.resultado.por_barbeiro, undefined);
  const ped = { ...pedido, ...rb.efeitos.pedido, servico: { idServico: 's9', nome: 'barba', opcao_id: '3' } }; // conversas.pedido || efeitos
  const sem = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-21', turno_id: '33333333-3333-4333-8333-333333333333' }), ctxOp({}, ped), cfg); // turno seguinte: no mesmo turno vale a primeira busca
  assert.deepEqual(sem.reqs.map((q) => [q.qs.idProfissional, q.qs.idServico]), [['b2', 's9'], ['b2', 's9']]); // grade + ocupacoes
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-21' }), ctxOp({}, pedido), cfg).final.resultado.code, 'barbeiro_nao_escolhido');
  const lb = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: '3' }), ctxOp({}, ped), cfg);
  const fala = (lista) => g.bvGPasso(lb.st, [ok(lista)], cfg).final.resultado.orientacao;
  assert.match(fala([{ idProfissional: 'b1', apelido: 'Rodrigo' }, { idProfissional: 'b2', apelido: 'Kiel' }]), /já escolheu Kiel/);
  assert.match(fala([{ idProfissional: 'b1', apelido: 'Rodrigo' }]), /Kiel, que o cliente escolheu, não faz/);
}

// funcionamento (suite-validacao R3; owner, 16/12): o horario fixo da loja, de handoff.funcionamento, sem chamada a Graces (para marcar
// vale a grade de horarios_livres); config vazia ou malformada: oferecer a equipe.
{
  const dono = [['Segunda-feira', '12:00', '21:00'], ['Terça-feira', '09:20', '21:00'], ['Quarta-feira', '09:20', '21:00'], ['Quinta-feira', '09:20', '21:00'],
    ['Sexta-feira', '09:20', '21:00'], ['Sábado', '09:20', '19:00'], ['Domingo', '09:20', '15:00']].map(([dia, abre, fecha]) => ({ dia, abre, fecha }));
  for (const amb of ['producao', 'integracao']) {
    const f = g.bvGPlano(entrada({ operacao: 'funcionamento' }), ctxOp({}, {}), { ...cfg, handoff: { funcionamento: require(`../config/ambientes/${amb}.json`).handoff.funcionamento } });
    assert.equal(f.reqs, undefined, amb); // nenhum request
    assert.deepEqual(f.final.resultado.horarios, dono, amb);
    // owner, 17/12: o horario da loja nao limita a marcacao; pergunta so sobre a loja nao puxa agenda de barbeiro
    assert.match(f.final.resultado.orientacao, /^este é o horário de funcionamento da loja; não limita a marcação \(os horários para marcar vêm de horarios_livres\)\. Pergunta só sobre o horário da loja \(abre, fecha, está aberto agora\): responda com ele, sem falar de agenda de barbeiro\. Dia fora da lista/);
  }
  // owner, 17/12: o horario da loja nao filtra a oferta; vale a grade da Graces. Domingo 20/12 (fixo 09:20-15:00): Kiel abre 08:40, Rodrigo vai ate 16:40
  const c2 = { ...cfg, handoff: { funcionamento: require('../config/ambientes/producao.json').handoff.funcionamento } };
  const [ab, fe] = c2.handoff.funcionamento['7'];
  assert.ok(ab > '08:40' && fe < '16:00'); // premissa: 08:40, 16:00 e 16:40 ficam fora do fixo de domingo
  const gR = ok({ minutos: 40, funcionamento: { horaInicio: '08:00', horaFim: '18:00' }, horarios: ['14:00', '16:00', '16:40'] });
  const gK = ok({ minutos: 40, funcionamento: { horaInicio: '08:00', horaFim: '18:00' }, horarios: ['08:40', '09:20'] });
  const dom = (o) => { const pl = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-12-20', ...o }), ctxH, c2); return g.bvGPasso(pl.st, [gR, gK, ok({ horarios: [] }), ok({ horarios: [] })], c2).final.resultado; };
  const horas = (o) => dom(o).opcoes.map((x) => x.hora);
  assert.deepEqual(horas({}), ['08:40', '09:20', '14:00', '16:00', '16:40']);
  assert.deepEqual(horas({ periodo: 'manha' }), ['08:40', '09:20']);
  assert.deepEqual(horas({ periodo: 'tarde', texto_cliente: 'tem mais tarde?' }), ['14:00', '16:00', '16:40']);
  assert.deepEqual(horas({ hora: '15:00', texto_cliente: 'depois das 15h' }), ['16:00', '16:40']);
  assert.equal(dom({ hora: '16:40' }).horario_pedido_livre, '2');
  for (const c of [cfg, { ...cfg, handoff: { funcionamento: {} } }, { ...cfg, handoff: { funcionamento: { 1: ['12:00'], 2: 'x' } } }]) {
    const v = g.bvGPlano(entrada({ operacao: 'funcionamento' }), ctxOp({}, {}), c);
    assert.equal(v.reqs, undefined);
    assert.deepEqual(v.final.resultado.horarios, []);
    assert.equal(v.final.resultado.orientacao, 'sem horário de funcionamento; ofereça passar para a equipe');
  }
}

// meus_agendamentos: usa so pedido.idCliente (FR-020); nunca /agenda/completa.
assert.equal(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, { cliente_sem_cadastro: true }), cfg).final.resultado.code, 'cliente_nao_identificado');
// sem cliente na sessao: identifica e lista no mesmo passo (R8); 0 cadastros devolve a identificacao
p = g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, {}), cfg);
assert.deepEqual(p.reqs[0].qs, { celular: '11999998888' }); // sem o DDI (bvMCelular); a Graces acha igual com ou sem
assert.equal(g.bvGPasso(p.st, [ok([])], cfg).final.resultado.encontrado, false);
let pi = g.bvGPasso(p.st, [ok([{ idCliente: 'c9', nomeCliente: 'Ana' }])], cfg);
assert.deepEqual(pi.reqs[0], { m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: 'c9', proximos: true } });
r = g.bvGPasso(pi.st, [ok([])], cfg).final;
assert.equal(r.efeitos.pedido.idCliente, 'c9');
assert.equal(r.resultado.nome, 'Ana');
p = g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, { idCliente: 'c1' }), cfg);
assert.deepEqual(p.reqs[0], { m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: 'c1', proximos: true } });
const agBruto = [{ idAgenda: 'a1', horaInicio: '2026-10-20T14:00:00', idServico: 's1', descricaoServico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE ', recorrente: false }];
const ctxCli = { pedido: { idCliente: 'c1' } };
r = g.bvGPasso(p.st, [ok(agBruto)], cfg).final;
const opcoesAg = r.efeitos.opcoes;
assert.equal(opcoesAg.itens.length, 1);
assert.equal(g.bvGPasso(p.st, [ok(agBruto)], { ...cfg, ambiente: 'producao' }).final.efeitos.opcoes.itens.length, 0); // FR-012 em producao
{
  // horario fixo semanal (PROD, 12/12): a hora dita sem dia e a ocorrencia mais proxima da serie; o resto segue com a lista
  const sab = (d, extra = {}) => ({ idAgenda: 'sr', horaInicio: `${d}T13:20:00`, idServico: 's1', descricaoServico: 'corte com maquina', idProfissional: TESTE, profissional: 'ZZ TESTE', recorrente: true, ...extra });
  const serie = [sab('2026-12-19'), sab('2026-12-12'), sab('2026-12-26'), { ...sab('2026-12-15'), idAgenda: 'av', horaInicio: '2026-12-15T10:00:00', recorrente: false }];
  const SAB_1134 = Date.parse('2026-12-12T11:34:00-03:00'), DOM = Date.parse('2026-12-13T09:00:00-03:00');
  const lista = (texto, ags = serie, agora = SAB_1134) => g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos', texto_cliente: texto }), ctxOp({}, { idCliente: 'c1' }, { agora_ms: agora }), cfg).st, [ok(ags)], cfg).final;
  const inis = (f) => f.efeitos.opcoes.itens.map((x) => x.valor.horaInicio.slice(5, 10));
  assert.deepEqual(entrada({ operacao: 'meus_agendamentos', texto_cliente: 'Tenho um horário às 13:20, preciso que seja mais tarde!!' }).hora_sem_dia, { horas: ['13:20'], hoje: false });
  const f = lista('Tenho um horário às 13:20, preciso que seja mais tarde!!');
  assert.deepEqual([inis(f), f.efeitos.pedido.futuros.length, f.efeitos.pedido.agendamentos.length], [['12-12'], 4, 1]);
  assert.match(f.resultado.orientacao, /citou 13:20, o horário fixo semanal dele: este é o mais próximo, sábado, 12\/12; siga com ele dizendo esse dia ao cliente, sem perguntar qual/);
  assert.deepEqual(inis(lista('passa o meu de 13h20 pra 17h')), ['12-12']);
  assert.deepEqual(inis(lista('meu horário de hoje às 13:20')), ['12-12']);
  assert.equal(inis(lista('meu horário de hoje às 13:20', serie, DOM)).length, 4); // hoje sem ocorrencia hoje: a lista
  assert.deepEqual(inis(lista('o de 13:20', serie, DOM)), ['12-19']); // sem dia: a mais proxima, mesmo noutro dia
  for (const t of ['o de sábado às 13:20', 'dia 19/12 às 13:20', 'o 13:20 de 19/12', 'quero mudar todos os de 13:20', 'meu horário fixo das 13:20', 'meus horários de 13:20', 'semana que vem às 13:20', 'amanhã 13:20', 'quero remarcar', '']) {
    assert.equal(inis(lista(t)).length, 4, t);
  }
  assert.equal(inis(lista('o de 13:20', [sab('2026-12-12'), sab('2026-12-19', { idServico: 's2' })])).length, 2); // outro servico: nao e a serie
  assert.equal(inis(lista('o de 13:20', [sab('2026-12-12'), sab('2026-12-17')])).length, 2); // outro dia da semana
  assert.equal(inis(lista('o de 10:00')).length, 4); // uma ocorrencia so na hora dita: a lista de sempre
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'meus_agendamentos', hora_sem_dia: { horas: ['13:20'] } }, cfg).resultado.code, 'campo_desconhecido'); // derivado, nunca de fora
}

// Escrita fase 1: so cria proposta (nenhuma chamada HTTP), cancelar sugere remarcar.
const horaItem = opcoesHora.itens[0];
const ctxE = (opcoes, extra = {}) => ({ opcoes, pedido: { idCliente: 'c1', ...extra } });
p = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora), cfg));
assert.ok(!p.reqs && p.final.efeitos.proposta_nova.acao === 'agendar' && p.final.resultado.aguardando_confirmacao);
const dadosAg = p.final.efeitos.proposta_nova.dados;
assert.equal(dadosAg.hora, '14:00');
p = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), ctxE(opcoesAg), cfg);
assert.equal(p.final.resultado.sugerir_remarcar, true);
assert.deepEqual(p.final.efeitos.opcoes.itens.map((x) => x.valor), ['remarcar', 'cancelar']); // R7: decisao por lista
const dadosCanc = p.final.efeitos.proposta_nova.dados;
// horarios_livres com o agendamento e sem barbeiro: barbeiros do servico no mesmo passo, sem o de teste (R8)
p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-26' }), ctxE(opcoesAg), cfg);
assert.deepEqual(p.reqs, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: 's1' } }]);
pi = g.bvGPasso(p.st, [ok([{ idProfissional: TESTE, apelido: 'Zé' }, { idProfissional: 'b2', apelido: 'Kiel ' }])], cfg);
assert.deepEqual(pi.reqs, [{ m: 'GET', path: '/agenda/horarios-livres', qs: { idServico: 's1', idProfissional: 'b2', data: '2026-10-26' } }, { m: 'GET', path: '/agenda/horarios', qs: { idServico: 's1', idProfissional: 'b2', data: '2026-10-26' } }]);
r = g.bvGPasso(pi.st, [ok({ minutos: 40, horarios: ['10:00'] })], cfg).final;
assert.deepEqual(r.resultado.opcoes, [{ id: '1', hora: '10:00', barbeiro: 'Kiel' }]);
assert.equal(r.efeitos.opcoes.itens[0].valor.idServico, 's1');
// C7 (2026-10-25): o modelo chama meus_agendamentos de novo antes de reagendar; a oferta troca, mas o horario mostrado continua valendo
const oHoraRe = r.efeitos.opcoes;
const pm = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), { opcoes: oHoraRe, pedido: { idCliente: 'c1' } }, cfg).st, [ok(agBruto)], cfg).final.efeitos;
assert.deepEqual(pm.pedido.horarios_oferta, oHoraRe);
const reag = (pedido) => g.bvGPlano(entrada({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1' }), ctxE(pm.opcoes, pedido), cfg).final;
assert.equal(reag(pm.pedido).efeitos.proposta_nova.dados.hora, '10:00');
assert.equal(reag({ agendamentos: pm.pedido.agendamentos }).resultado.code, 'opcao_desconhecida'); // sem a oferta guardada: o defeito
assert.equal(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, { idCliente: 'c1' }), cfg).st, [ok(agBruto)], cfg).final.efeitos.pedido.horarios_oferta, undefined);
assert.equal(g.bvGPasso(p.st, [ok([{ idProfissional: TESTE, apelido: 'Zé' }])], cfg).final.resultado.total, 0);
// recusas: producao, sem redirecionamento, barbeiro de teste vindo do modelo, agenda de barbeiro real, sem cliente
assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora), { ...cfg, ambiente: 'producao' })).final.resultado.code, 'escrita_desabilitada');
assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora), { ...cfg, redirecionar: false })).final.resultado.code, 'escrita_desabilitada');
const oHoraTeste = { tipo: 'horario', itens: [{ id: '1', rotulo: '14:00', valor: { ...horaItem.valor, idProfissional: TESTE } }] };
assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(oHoraTeste), cfg)).final.resultado.code, 'opcao_desconhecida');
const oAgReal = { tipo: 'agendamento', itens: [{ id: '1', rotulo: 'x', valor: { ...opcoesAg.itens[0].valor, idProfissional: 'real' } }] };
assert.equal(g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), ctxE(oAgReal), cfg).final.resultado.code, 'escrita_fora_do_teste');
assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: opcoesHora, pedido: {} }, cfg)).final.resultado.code, 'cliente_nao_identificado');
assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '7' }), ctxE(opcoesHora), cfg)).final.resultado.code, 'opcao_desconhecida');

// Fase 2 (FR-007): sem proposta reivindicada -> recusa pelo motivo; nada vai a Graces.
const PID = '33333333-3333-4333-8333-333333333333';
const f2 = (o, ctx, c = cfg) => g.bvGPlano(entrada({ proposta_id: PID, ...o }), ctx, c);
assert.equal(f2({ operacao: 'agendar' }, { pedido: {}, info: { estado: 'pendente', mesmo_turno: true } }).final.resultado.code, 'confirmacao_no_mesmo_turno');
assert.equal(f2({ operacao: 'agendar' }, { pedido: {}, info: { estado: 'executada', mesmo_turno: false } }).final.resultado.code, 'proposta_nao_pendente');
assert.equal(f2({ operacao: 'agendar' }, { pedido: {}, info: { estado: 'pendente', mesmo_turno: false } }).final.resultado.code, 'proposta_expirada');
assert.equal(f2({ operacao: 'agendar' }, { pedido: {} }).final.resultado.code, 'proposta_invalida');
// P8b: vencida (ou anterior a passagem pela equipe, que o Contexto tira de valida) registra a falha e manda refazer a fase 1 sem proposta_id;
// valida mas reivindicada por outra ferramenta tem codigo proprio e nao diz "venceu"
const fExp = f2({ operacao: 'agendar' }, { pedido: {}, info: { estado: 'pendente', valida: false, mesmo_turno: false } }).final;
assert.equal(fExp.resultado.code, 'proposta_expirada');
assert.deepEqual(fExp.efeitos.falha, { motivo: 'graces|proposta_expirada', operacao: 'agendar', code: 'proposta_expirada', status: 0, trace: null });
assert.match(fExp.resultado.orientacao, /fase 1[^]*sem proposta_id/);
const fFer = f2({ operacao: 'cancelar' }, { pedido: {}, info: { estado: 'pendente', valida: true, acao: 'agendar', mesmo_turno: false } }).final;
assert.equal(fFer.resultado.code, 'proposta_outra_ferramenta');
assert.doesNotMatch(fFer.resultado.orientacao, /venceu|não vale mais/);
assert.deepEqual(fFer.efeitos, {});
// corrida: a propria ferramenta da proposta valida (outra chamada do mesmo turno a reivindicou antes) nao e "outra acao"
const fCor = f2({ operacao: 'agendar' }, { pedido: {}, info: { estado: 'pendente', valida: true, acao: 'agendar', mesmo_turno: false } }).final;
assert.equal(fCor.resultado.code, 'proposta_nao_pendente');
assert.doesNotMatch(fCor.resultado.orientacao, /outra ação|nada foi feito/);
const prop = (acao, dados) => ({ pedido: { idCliente: 'c1' }, proposta: { id: PID, acao, dados } });
// Fase 2 de cancelar (24/11): antes do DELETE a agenda do cliente e lida e conferida. `conferido` devolve o passo seguinte (o DELETE)
// de um plano de cancelamento cujos alvos estao na agenda e nao sao de pacote.
const conferido = (pl, c = cfg) => {
  assert.deepEqual(pl.reqs.map((q) => [q.m, q.path, q.qs.pageSize]), [['GET', '/agenda/agendamentos', 200]]);
  const dd = pl.st.meta.proposta.dados;
  return g.bvGPasso(pl.st, [ok((dd.itens || [dd]).map((x) => ({ idAgenda: x.idAgenda, horaInicio: x.horaInicio, idServico: 's1', descricaoServico: 'corte adulto' })))], c);
};
{ // Encaixe na fase 2 (ajuste 2): 10:50 (fim de ocupacao) revalida pelas ocupacoes; sem elas, vale so a grade
  const pe = f2({ operacao: 'agendar' }, prop('agendar', { ...dadosAg, hora: '10:50' }));
  assert.deepEqual(pe.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios']);
  const ge = ok({ minutos: 40, funcionamento: { horaFim: '19:30' }, horarios: ['08:00', '11:20'] });
  const oe = ok({ horarios: [{ horaInicio: '09:30', horaFim: '10:50', tipo: 1 }] });
  assert.equal(g.bvGPasso(pe.st, [ge, ok([]), oe], cfg).reqs[0].body.horaInicio, '10:50');
  assert.equal(g.bvGPasso(pe.st, [ge, ok([]), resp(500, {})], cfg).final.resultado.code, 'horario_indisponivel');
}
assert.equal(f2({ operacao: 'agendar' }, prop('agendar', dadosAg), { ...cfg, ambiente: 'producao' }).final.efeitos.proposta_upd.estado, 'falhou');
// PROD com o de teste liberado: so escreve no de teste; barbeiro real recusa; a fase 2 vai sempre ao de teste
const cfgP = { ...cfg, ambiente: 'producao', redirecionar: false, testeLiberado: true };
assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora), cfgP)).final.resultado.code, 'escrita_fora_do_teste');
assert.ok(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(oHoraTeste), cfgP)).final.efeitos.proposta_nova);
assert.equal(g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), ctxE(oAgReal), cfgP).final.resultado.code, 'escrita_fora_do_teste');
assert.equal(f2({ operacao: 'agendar' }, prop('agendar', { ...dadosAg, idProfissional: 'real' }), cfgP).reqs[0].qs.idProfissional, TESTE);
assert.equal(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, { idCliente: 'c1' }), cfgP).st, [ok(agBruto)], cfgP).final.efeitos.opcoes.itens.length, 1);

// agendar fase 2: revalida (barbeiro de teste), horario tomado -> falhou + novas opcoes; ok -> POST so no barbeiro de teste.
p = f2({ operacao: 'agendar' }, prop('agendar', dadosAg));
assert.equal(p.reqs[0].path, '/agenda/horarios-livres');
assert.equal(p.reqs[0].qs.idProfissional, TESTE);
r = g.bvGPasso(p.st, [ok({ horarios: ['15:20', '16:00'] })], cfg).final;
assert.equal(r.resultado.code, 'horario_indisponivel');
assert.deepEqual(r.resultado.opcoes.map((o) => o.hora), ['15:20', '16:00']);
assert.equal(r.efeitos.proposta_upd.estado, 'falhou');
let s2 = g.bvGPasso(p.st, [ok({ horarios: ['14:00', '15:20'] })], cfg);
assert.equal(s2.reqs[0].m, 'POST');
assert.equal(s2.reqs[0].body.idProfissional, TESTE);
assert.equal(s2.reqs[0].body.horaInicio, '14:00');
assert.equal(s2.reqs[0].body.idCliente, 'c1');
r = g.bvGPasso(s2.st, [ok({ sucesso: true, idAgenda: 'n1' })], cfg).final;
assert.equal(r.resultado.ok, true);
assert.equal(r.efeitos.proposta_upd.estado, 'executada');
{ // P2 (08/12): a escrita zera servico_consultado; no merge raso a linha "Serviço consultado" nao volta ao contexto (inclusive o mesmo servico)
  const { bvContextoPedido, bvNeutralizar } = require('../workflows/shared/agente.js');
  const vistos = [{ id: 's3', idServico: 'u-bt', nome: 'Barboterapia' }];
  assert.equal(r.efeitos.pedido.servico_consultado, null);
  assert.equal('faltantes' in r.efeitos.pedido, false); // o que difere fica local: a escrita simples nao zera faltantes
  const antes = { servicos_vistos: vistos, servico_consultado: 's3' };
  assert.match(bvContextoPedido(antes, false, bvNeutralizar), /Serviço consultado/);
  assert.doesNotMatch(bvContextoPedido({ ...antes, ...r.efeitos.pedido }, false, bvNeutralizar), /consultado/);
  assert.equal(g.BVG_PEDIDO_FEITO.servico_consultado, null);
}
{ // Revisao de 17/11: resumo com dia da semana, texto final e agendamentos futuros saem do codigo, nao da memoria do modelo
  assert.match(dadosAg.resumo, /em (domingo|sábado|(segunda|terça|quarta|quinta|sexta)-feira), \d{2}\/\d{2} às 14:00/);
  assert.equal(r.resultado.feito, `Agendado: ${dadosAg.resumo}`);
  assert.deepEqual(r.efeitos.pedido.futuros, [{ idAgenda: 'n1', idServico: dadosAg.idServico, horaInicio: `${dadosAg.data}T14:00:00`, servico: dadosAg.servico, fim: '14:40', idProfissional: dadosAg.idProfissional }]); // fim = inicio + minutos da proposta
  assert.equal(r.efeitos.pedido.agendamentos, null); // a lista com ids segue apagada: reagendar pede meus_agendamentos de novo
  assert.equal(r.efeitos.pedido.pediu_numero, null); // C2 (07/12): a escrita feita apaga a marca do pedido do numero do cadastro
  assert.ok('pacote_abatido' in r.efeitos.pedido && r.efeitos.pedido.pacote_abatido === null); // 296 (16/12): a escrita avulsa desfaz a marca do pacote
  // proposta antiga, sem resumo nos dados: escreve igual, so nao devolve o texto
  const semResumo = { ...dadosAg }; delete semResumo.resumo;
  const pv = f2({ operacao: 'agendar' }, prop('agendar', semResumo));
  assert.equal(g.bvGPasso(g.bvGPasso(pv.st, [ok({ horarios: ['14:00'] })], cfg).st, [ok({ sucesso: true, idAgenda: 'n2' })], cfg).final.resultado.feito, undefined);
  // duplicidade: mesmo dia ou mesmo servico de um agendamento futuro sai com aviso; desde 28/11 (owner), outro dia e outro servico tambem
  const comFut = (fut) => semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora, { futuros: [fut] }), cfg)).final.resultado;
  assert.match(comFut({ idAgenda: 'x', idServico: 'outro', horaInicio: `${dadosAg.data}T09:00:00`, servico: 'barba' }).ja_tem, /^barba em .* às 09:00$/);
  assert.match(comFut({ idAgenda: 'x', idServico: dadosAg.idServico, horaInicio: '2027-01-04T09:00:00', servico: 'corte adulto' }).ja_tem, /^corte adulto em segunda-feira, 04\/01 às 09:00$/);
  // mesmo dia vem antes de mesmo servico
  assert.match(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora, { futuros: [{ idAgenda: 'x', idServico: dadosAg.idServico, horaInicio: '2027-01-04T09:00:00', servico: 'corte adulto' }, { idAgenda: 'y', idServico: 'outro', horaInicio: `${dadosAg.data}T09:00:00`, servico: 'barba' }] }), cfg)).final.resultado.ja_tem, /^barba /);
  assert.match(comFut({ idAgenda: 'x', idServico: 'outro', horaInicio: `${dadosAg.data}T09:00:00`, servico: 'barba' }).orientacao, /pergunte só se pode confirmar mais este/);
  // PROD, 25/11: corte infantil no sabado com o corte adulto da sexta de pe saiu sem aviso. Qualquer agendamento futuro avisa, e a
  // orientacao diz o caminho da troca que o codigo sabe: outro servico = agendar com substituicao; mesmo servico = reagendar
  const outroDia = comFut({ idAgenda: 'x', idServico: 'outro', horaInicio: '2027-01-04T09:00:00', servico: 'barba' });
  assert.deepEqual([outroDia.ja_tem, outroDia.aguardando_confirmacao], ['barba em segunda-feira, 04/01 às 09:00', true]);
  assert.match(outroDia.orientacao, /pergunte só se pode confirmar mais este \(o sim dele confirma.*para trocar aquele, ou para cancelar aquele, não chame cancelar: chame agendar com este id_opcao_horario e substitui_id_opcao_agendamento com o id dele \(o id vem de meus_agendamentos\)$/);
  assert.match(comFut({ idAgenda: 'x', idServico: dadosAg.idServico, horaInicio: '2027-01-04T09:00:00', servico: 'corte adulto' }).orientacao, /não chame cancelar: chame reagendar com o id_opcao_agendamento dele e este id_opcao_horario \(o id vem de meus_agendamentos\)$/);
  // sem nenhum no mesmo dia nem do mesmo servico vale o mais proximo do dia pedido (antes ou depois); mesmo servico segue vindo antes
  const varios = (futuros) => semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora, { futuros }), cfg)).final.resultado.ja_tem;
  const noDia = (n, extra = {}) => { const d = new Date(`${dadosAg.data}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return { idAgenda: `f${n}`, idServico: 'outro', horaInicio: `${d.toISOString().slice(0, 10)}T09:00:00`, servico: `barba${n}`, ...extra }; };
  assert.match(varios([noDia(30), noDia(-2), noDia(5)]), /^barba-2 /);
  assert.match(varios([noDia(30), noDia(3), noDia(-5)]), /^barba3 /);
  assert.match(varios([noDia(1), noDia(40, { idServico: dadosAg.idServico })]), /^barba40 /);
  assert.equal(varios([{ idAgenda: 'sem-inicio', idServico: 'outro', servico: 'barba' }]), undefined); // futuro sem inicio nao gera aviso
  // em cada degrau vale o mais proximo do dia pedido: serie semanal do mesmo servico cita a ocorrencia vizinha, nao a primeira da lista
  const serie = [-20, -13, -6, 1].map((n) => noDia(n, { idAgenda: 'serie', idServico: dadosAg.idServico, recorrente: true }));
  assert.match(varios(serie), /^barba1 /);
  assert.match(varios([...serie].reverse()), /^barba1 /);
  assert.match(varios([noDia(0, { horaInicio: `${dadosAg.data}T18:00:00`, servico: 'tarde' }), noDia(1, { idServico: dadosAg.idServico })]), /^tarde /); // mesmo dia segue antes de mesmo servico
  assert.match(varios([noDia(3, { servico: 'depois' }), noDia(-3, { servico: 'antes' })]), /^depois /); // empate: a ordem recebida
  // sequencia (varios servicos): o aviso sai e a orientacao e a de antes (reagendar e troca sao de um horario so)
  const ofSeqJ = { tipo: 'sequencia', itens: [{ id: '1', rotulo: '14:00 Pedro', valor: { data: dadosAg.data, itens: [{ idServico: 'sA', servico: 'corte', idProfissional: 'b1', apelido: 'Pedro', hora: '14:00', minutos: 40, valor: 80 }, { idServico: 'sB', servico: 'barba', idProfissional: 'b1', apelido: 'Pedro', hora: '14:40', minutos: 20, valor: 50 }] } }] };
  const seqJ = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(ofSeqJ, { futuros: [noDia(9)] }), cfg)).final;
  assert.deepEqual([seqJ.efeitos.proposta_nova.acao, seqJ.resultado.ja_tem.slice(0, 7)], ['agendar_conjunto', 'barba9 ']);
  assert.match(seqJ.resultado.orientacao, /para trocar aquele, ou para cancelar aquele, use meus_agendamentos e reagendar$/);
  assert.equal(varios([]), undefined);
  // cancelar: sai da lista de futuros e devolve o texto final
  const pc = conferido(f2({ operacao: 'cancelar' }, { pedido: { idCliente: 'c1', futuros: [{ idAgenda: dadosCanc.idAgenda, horaInicio: dadosCanc.horaInicio, servico: 'corte adulto' }, { idAgenda: 'fica', horaInicio: '2027-01-04T09:00:00', servico: 'barba' }] }, proposta: { id: PID, acao: 'cancelar', dados: dadosCanc } }));
  const rc = g.bvGPasso(pc.st, [ok({ sucesso: true })], cfg).final;
  assert.match(rc.resultado.feito, /^Cancelado: corte adulto em terça-feira, 20\/10 às 14:00$/); // o barbeiro de teste nao entra no resumo
  assert.deepEqual(rc.efeitos.pedido.futuros.map((x) => x.idAgenda), ['fica']);
  // meus_agendamentos atualiza os futuros
  assert.deepEqual(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, { idCliente: 'c1' }), cfg).st, [ok(agBruto)], cfg).final.efeitos.pedido.futuros, [{ idAgenda: 'a1', idServico: 's1', horaInicio: '2026-10-20T14:00:00', servico: 'corte adulto', idProfissional: TESTE }]);
}
// erro de escrita nao repete: 409 -> falhou; timeout/5xx -> incerta, com orientacao de conferir antes
r = g.bvGPasso(s2.st, [resp(409, { code: 'CONFLITO', traceId: '00-abc-01' })], cfg).final;
assert.equal(r.efeitos.proposta_upd.estado, 'falhou');
assert.equal(r.efeitos.falha.trace, '00-abc-01');
assert.ok(!JSON.stringify(r.efeitos).includes('c1'));
r = g.bvGPasso(s2.st, [{ status: undefined }], cfg).final;
assert.equal(r.efeitos.proposta_upd.estado, 'incerta');
assert.match(r.resultado.orientacao, /meus_agendamentos/);
assert.equal(g.bvGPasso(s2.st, [resp(503, {})], cfg).final.efeitos.proposta_upd.estado, 'incerta');

// reagendar fase 2: PUT com horaInicioOriginal e data/hora novas.
const dadosRe = { ...dadosCanc, idServico: 's1', servico: 'corte adulto', idProfissional: 'b1', data: '2026-10-21', hora: '10:00' };
p = f2({ operacao: 'reagendar' }, prop('reagendar', dadosRe));
s2 = g.bvGPasso(p.st, [ok({ horarios: ['10:00'] })], cfg);
assert.deepEqual(s2.reqs[0], { m: 'PUT', path: '/agenda/a1', body: { horaInicioOriginal: '2026-10-20T14:00:00', horaInicioNovo: '2026-10-21T10:00:00', idProfissional: TESTE } });

// cancelar fase 2: DELETE direto, sempre com ?data= do dia da ocorrencia; trocar_servico: POST e so depois DELETE do antigo.
p = conferido(f2({ operacao: 'cancelar' }, prop('cancelar', dadosCanc)));
assert.deepEqual(p.reqs[0], { m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-10-20' } });
r = g.bvGPasso(p.st, [ok({ sucesso: true })], cfg).final;
assert.equal(r.efeitos.proposta_upd.estado, 'executada');
const dadosTroca = { ...dadosAg, antigo: { idAgenda: 'a1', horaInicio: '2026-10-20T14:00:00', recorrente: false } };
p = f2({ operacao: 'agendar' }, prop('trocar_servico', dadosTroca));
// 24/11: o antigo so e apagado se estiver na agenda lida neste estagio e nao for de pacote; sem a leitura, nada e escrito
assert.equal(g.bvGPasso(p.st, [ok({ horarios: ['14:00'] })], cfg).final.resultado.code, 'nao_conferido');
assert.equal(g.bvGPasso(p.st, [ok({ horarios: ['14:00'] }), ok([]), ok({ horarios: [] })], cfg).final.resultado.code, 'agendamento_nao_encontrado');
s2 = g.bvGPasso(p.st, [ok({ horarios: ['14:00'] }), ok([{ idAgenda: 'a1', horaInicio: '2026-10-20T14:00:00', idServico: 's9', descricaoServico: 'barba' }]), ok({ horarios: [] })], cfg);
const s3 = g.bvGPasso(s2.st, [ok({ sucesso: true, idAgenda: 'n2' })], cfg);
assert.deepEqual(s3.reqs[0], { m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-10-20' } });
assert.equal(g.bvGPasso(s3.st, [ok({ sucesso: true })], cfg).final.efeitos.proposta_upd.estado, 'executada');
assert.equal(g.bvGPasso(s2.st, [resp(409, { code: 'CONFLITO' })], cfg).final.efeitos.proposta_upd.estado, 'falhou'); // POST falhou: nao apaga o antigo
assert.equal(g.bvGPasso(s3.st, [resp(500, {})], cfg).final.resultado.code, 'novo_criado_antigo_nao_cancelado');

// u1/u3: oferta completa (14 inicios, sem corte), uniao "qualquer barbeiro" sem o barbeiro de teste, ordem cronologica.
{
  const h14 = Array.from({ length: 14 }, (_, k) => `${String(9 + Math.floor(k * 40 / 60)).padStart(2, '0')}:${String(k * 40 % 60).padStart(2, '0')}`);
  const pedidoU = { servico: { idServico: 's1', nome: 'corte adulto', preco: 85 }, barbeiros: [{ opcao_id: '1', idProfissional: 'b1', apelido: 'Rodrigo' }, { opcao_id: '9', idProfissional: TESTE, apelido: 'Zé' }, { opcao_id: '2', idProfissional: 'b2', apelido: 'Kiel' }] };
  const pu = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20' }), ctxOp({}, pedidoU), cfg);
  assert.equal(pu.reqs.length, 4); // o de teste fora
  const ru = g.bvGPasso(pu.st, [ok({ minutos: 40, horarios: h14.slice(0, 8) }), ok({ minutos: 40, horarios: h14.slice(4) })], cfg).final;
  assert.deepEqual(ru.efeitos.opcoes.itens.map((x) => x.valor.hora), h14);
  assert.equal(ru.efeitos.opcoes.completa, true);
  assert.match(ru.resultado.orientacao, /quem_tem_horario/);
  // a lista esconde o Kiel em 09:00-11:40 (o Rodrigo vem antes): o resumo diz quantos inicios cada um tem
  assert.deepEqual(ru.resultado.por_barbeiro, [{ barbeiro: 'Rodrigo', total: 8, primeiro: '09:00' }, { barbeiro: 'Kiel', total: 10, primeiro: '11:40' }]);
  assert.equal(ru.efeitos.pedido.barbeiro, undefined); // "qualquer" nao vira escolha do cliente
  assert.equal(ru.efeitos.opcoes.itens[5].valor.apelido, 'Rodrigo'); // inicio livre nos dois: o primeiro da ordem de listar_barbeiros
  assert.ok(ru.efeitos.opcoes.itens.every((x) => x.valor.idProfissional !== TESTE));
}

// u8: "2a vez" (5 variantes) recusado nas fases 1 e 2 e removido da busca por nome; cancelar segue permitido.
for (const nome of ['corte adulto 2º vez', 'BARBA 2a VEZ', 'corte 2ª vez', 'Corte 2 Vez', 'corte 2o vez']) {
  const o = { tipo: 'horario', itens: [{ id: '1', rotulo: '10:00', valor: { data: '2026-10-20', hora: '10:00', idProfissional: 'b1', apelido: 'R', idServico: 's9', servico: nome } }] };
  assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxOp(o, { idCliente: 'c1' }), cfg)).final.resultado.code, 'servico_nao_oferecido', nome);
  const oa = { tipo: 'agendamento', itens: [{ id: '1', rotulo: 'x', valor: { idAgenda: 'a1', horaInicio: '2026-10-20T14:00:00', idServico: 's9', servico: nome, idProfissional: TESTE, profissional: 'ZZ TESTE' } }] };
  assert.equal(g.bvGPlano(entrada({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1' }), ctxOp(oa, { idCliente: 'c1' }), cfg).final.resultado.code, 'servico_nao_oferecido', nome);
  const pr = { id: 'p1', acao: 'agendar', dados: { idCliente: 'c1', idServico: 's9', servico: nome, idProfissional: 'b1', data: '2026-10-20', hora: '10:00' } };
  const f2u = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: T1 }), { pedido: {}, opcoes: {}, proposta: pr }, cfg).final;
  assert.equal(f2u.resultado.code, 'servico_nao_oferecido', nome);
  assert.equal(f2u.efeitos.proposta_upd.estado, 'falhou');
  // cancelar a variante continua permitido: segue para a conferencia da agenda (24/11) e, dela, para o DELETE
  assert.equal(conferido(g.bvGPlano(entrada({ operacao: 'cancelar', proposta_id: T1 }), { pedido: { idCliente: 'c1' }, opcoes: {}, proposta: { id: 'p1', acao: 'cancelar', dados: { idAgenda: 'a1', servico: nome } } }, cfg)).reqs[0].m, 'DELETE');
}
{
  const pb = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'corte adulto 2ª vez' }), null, cfg);
  assert.deepEqual(pb.reqs[0].qs, { texto: 'corte adulto' });
  assert.match(conferidos(g.bvGPasso(pb.st, [ok([{ idServico: 's1', descricaoAgenda: 'corte adulto', valorPadrao: 85 }])], cfg)).final.resultado.orientacao, /regular/);
}

// Falha de leitura: registra code/traceId sem PII e orienta.
p = g.bvGPlano(entrada({ operacao: 'listar_servicos' }), null, cfg);
r = g.bvGPasso(p.st, [resp(401, { code: 'NAO_AUTENTICADO', traceId: '00-zz-01', detail: 'segredo' })], cfg).final;
assert.equal(r.resultado.ok, false);
assert.ok(!JSON.stringify(r).includes('segredo'));
assert.deepEqual(g.bvGParams(base, r.efeitos).slice(9, 14), ['graces|configuracao', 'listar_servicos', 'NAO_AUTENTICADO', 401, '00-zz-01']);
assert.equal(g.bvGParams({ ...base }, {}).length, 18);

// ---- FASE 3: escrita incerta (u9-u12), erros por code (u13) ----
{
  const dA = { idCliente: 'c1', idServico: 's1', servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'R', data: '2026-10-20', hora: '14:00', valor: 85 };
  const novo = { idAgenda: 'n1', idServico: 's1', idProfissional: TESTE, horaInicio: '2026-10-20T14:00:00' };
  const escreve = () => { // reval ok + linha de base vazia -> POST
    const pl = f2({ operacao: 'agendar' }, prop('agendar', dA));
    assert.equal(pl.reqs.length, 3); // horarios + linha de base + ocupacoes
    return g.bvGPasso(pl.st, [ok({ horarios: ['14:00'] }), ok([{ idAgenda: 'velho' }])], cfg);
  };
  let w = escreve();
  assert.equal(w.reqs[0].m, 'POST');
  // u9: status 0, item novo na leitura -> executada, verificada, 1 POST
  let v = g.bvGPasso(w.st, [resp(0)], cfg);
  assert.equal(v.reqs[0].path, '/agenda/agendamentos');
  r = g.bvGPasso(v.st, [ok([{ idAgenda: 'velho' }, novo])], cfg).final;
  assert.equal(r.efeitos.proposta_upd.estado, 'executada');
  assert.equal(r.resultado.verificada, true);
  // u10: status 0, item ausente, repeticao 200 -> executada com exatamente 2 POST
  const v2 = g.bvGPasso(w.st, [resp(0)], cfg);
  const rep = g.bvGPasso(v2.st, [ok([{ idAgenda: 'velho' }])], cfg);
  assert.equal(rep.reqs[0].m, 'POST');
  r = g.bvGPasso(rep.st, [ok({ sucesso: true, idAgenda: 'n1' })], cfg).final;
  assert.equal(r.efeitos.proposta_upd.estado, 'executada');
  assert.equal(r.efeitos.falha.motivo, 'graces|escrita_repetida');
  // u11: 503 duas vezes, item ausente nas duas leituras -> incerta, 2 POST, sem terceira escrita
  const v3 = g.bvGPasso(rep.st, [resp(503, { traceId: 'tr-1' })], cfg);
  assert.equal(v3.reqs[0].path, '/agenda/agendamentos');
  r = g.bvGPasso(v3.st, [ok([{ idAgenda: 'velho' }])], cfg).final;
  assert.equal(r.efeitos.proposta_upd.estado, 'incerta');
  assert.equal(r.efeitos.falha.motivo, 'graces|escrita_incerta');
  // u12: status 0 e a leitura falha -> incerta, 1 POST so
  r = g.bvGPasso(v.st, [resp(500, {})], cfg).final;
  assert.equal(r.efeitos.proposta_upd.estado, 'incerta');
  // DELETE incerto: id ausente na releitura = aplicada
  const pc = conferido(f2({ operacao: 'cancelar' }, prop('cancelar', dadosCanc)));
  const vc = g.bvGPasso(g.bvGPasso(pc.st, [resp(0)], cfg).st, [ok([])], cfg);
  assert.equal(vc.final.efeitos.proposta_upd.estado, 'executada');
  // u13: reacao pelo code; detail (en/pt) nunca na saida
  const casos = [['PARAMETRO_INVALIDO', 'parametro_invalido'], ['CORPO_INVALIDO', 'parametro_invalido'], ['NAO_AUTENTICADO', 'configuracao'], ['LOJA_FORA_ESCOPO', 'configuracao'],
    ['ACESSO_NEGADO', 'configuracao'], ['NAO_ENCONTRADO', 'nao_encontrado'], ['CONFLITO', 'conflito'], ['OUTRO', 'code_desconhecido']];
  for (const [code, tipo] of casos) for (const detail of ['Invalid token secret-xyz', 'Token inválido segredo-xyz']) {
    const e = g.bvGErro({ status: 400, body: { code, detail, traceId: 't-1' } }, 'listar_servicos');
    assert.equal(e.falha.motivo, `graces|${tipo}`, code);
    assert.ok(!JSON.stringify(e).includes('xyz'));
  }
  assert.equal(g.bvGErro({ status: 0 }, 'x').falha.motivo, 'graces|sem_resposta');
  assert.equal(g.bvGErro({ status: 502, body: { detail: 'x' } }, 'x').incerto, true);
  assert.match(g.bvGErro({ status: 409, body: { code: 'CONFLITO' } }, 'agendar').orientacao, /recarregue a grade/);
  // 200 com sucesso:false (08/12, D6): sem code vira agenda_recusou, nao incerto; o motivo saneado so em `msg`; `detail` nunca e lido
  const rec200 = (body, op = 'reagendar') => g.bvGErro({ status: 200, body: { sucesso: false, ...body } }, op);
  const r1 = rec200({ mensagem: 'Conflito de horario' });
  assert.deepEqual([r1.code, r1.tipo, r1.incerto, r1.msg, r1.falha.motivo], ['agenda_recusou', 'agenda_recusou', false, 'Conflito de horario', 'graces|agenda_recusou']);
  assert.match(r1.orientacao, /continua marcado/);
  assert.match(rec200({ mensagem: 'x' }, 'agendar').orientacao, /nada foi feito/);
  assert.equal(rec200({ mensagem: 'Serie ABC de Maria Silva, tel 11999998888, a@b.com, 3fa85f64-5717-4562-b3fc-2c963f66afa6 e 7' }).msg, 'Serie de tel ###########, , e #');
  assert.equal(rec200({ mensagem: 'a'.repeat(500) }).msg.length, 120);
  assert.equal(rec200({ detail: 'segredo-xyz', idAgenda: 'x', foo: 1 }).msg, 'chaves: sucesso,detail,idAgenda,foo'); // sem campo de texto: so os nomes das chaves, sem valores
  assert.equal(rec200({ code: 'CONFLITO' }).tipo, 'conflito'); // com code conhecido, vale o code
  assert.equal('msg' in g.bvGErro({ status: 400, body: { code: 'CONFLITO', mensagem: 'Oi' } }, 'agendar'), false); // so 2xx com sucesso:false
}

// ---- FASE 3: encadeamento (u14-u16) ----
{
  const ofS = { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: { idServico: 's1', nome: 'corte adulto', preco: 85, minutos: 40 } }, { id: '2', rotulo: 'barba', valor: { idServico: 's2', nome: 'barba', preco: 40, minutos: 30 } }] };
  const profs = (ids) => ok(ids.map((id) => ({ idProfissional: id, apelido: id.toUpperCase() })));
  const plE = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-10-20' }), ctxOp(ofS), cfg);
  assert.equal(plE.reqs.length, 2);
  // u14: b1 e b2 fazem os dois; so b1 tem a sequencia (corte 40min -> barba na grade)
  const e1 = g.bvGPasso(plE.st, [profs(['b1', 'b2', TESTE]), profs(['b1', 'b2'])], cfg);
  assert.equal(e1.reqs.length, 6); // 2 barbeiros reais x 2 servicos (grades) + 1 ocupacao por barbeiro, sem o de teste
  assert.deepEqual(e1.reqs.slice(4).map((q) => [q.path, q.qs.idProfissional, q.qs.idServico]), [['/agenda/horarios', 'b1', 's1'], ['/agenda/horarios', 'b2', 's1']]);
  const e2 = g.bvGPasso(e1.st, [ok({ minutos: 40, horarios: ['10:00', '11:00'] }), ok({ minutos: 30, horarios: ['10:40', '15:00'] }),
    ok({ minutos: 40, horarios: ['10:00'] }), ok({ minutos: 30, horarios: ['12:00'] })], cfg).final;
  assert.deepEqual(e2.resultado.opcoes.map((o) => `${o.hora} ${o.barbeiro}`), ['10:00 B1']);
  const sq = e2.efeitos.opcoes.itens[0].valor;
  assert.deepEqual(sq.itens.map((x) => x.hora), ['10:00', '10:40']);
  // u15: nenhum barbeiro comum -> sem_barbeiro_unico com oferta de modo
  const n1 = g.bvGPasso(plE.st, [profs(['b1']), profs(['b2'])], cfg).final;
  assert.equal(n1.resultado.sem_barbeiro_unico, true);
  assert.equal(n1.efeitos.opcoes.tipo, 'modo_encadeamento');
  assert.ok(!n1.resultado.opcoes.some((o) => o.hora));
  // idem quando ha comuns mas nenhuma sequencia cabe
  const n2 = g.bvGPasso(e1.st, [ok({ minutos: 40, horarios: ['10:00'] }), ok({ minutos: 30, horarios: ['11:00'] }), ok({ minutos: 40, horarios: [] }), ok({ minutos: 30, horarios: [] })], cfg).final;
  assert.equal(n2.resultado.sem_barbeiro_unico, true);
  // u15b (block-002 C): "barbeiros diferentes" -> sequencia com barbeiro por servico, resumo unico; "separados" -> um servico por vez
  const ctxM = ctxOp(n1.efeitos.opcoes, n1.efeitos.pedido);
  const idModo = (v) => n1.efeitos.opcoes.itens.find((x) => x.valor === v).id;
  const sep = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: idModo('separados'), data: '2026-10-20' }), ctxM, cfg).final;
  assert.equal(sep.resultado.modo, 'separados');
  assert.equal(sep.efeitos.pedido.servico.idServico, 's1');
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '9', data: '2026-10-20' }), ctxM, cfg).final.resultado.code, 'opcao_desconhecida');
  const dp = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: idModo('barbeiros_diferentes'), data: '2026-10-20' }), ctxM, cfg);
  assert.equal(dp.reqs.length, 2);
  const dg = g.bvGPasso(dp.st, [profs(['b1', TESTE]), profs(['b2'])], cfg);
  assert.equal(dg.reqs.length, 4); // b1 p/ corte, b2 p/ barba (sem o de teste), grade + ocupacoes
  const dr = g.bvGPasso(dg.st, [ok({ minutos: 40, horarios: ['10:00', '11:00'] }), ok({ minutos: 30, horarios: ['10:40'] })], cfg).final;
  assert.deepEqual(dr.resultado.opcoes.map((o) => `${o.hora} ${o.barbeiros.join('+')}`), ['10:00 B1+B2']);
  { // etapa 7: nenhuma sequencia cabe nem com barbeiros diferentes => as alternativas vao em lista (principio X), e a resposta volta por id_opcao
    const semSeq = g.bvGPasso(dg.st, [ok({ minutos: 40, horarios: ['10:00'] }), ok({ minutos: 30, horarios: ['15:00'] })], cfg).final;
    assert.deepEqual([semSeq.resultado.total, semSeq.resultado.opcoes], [0, [{ id: '1', rotulo: 'Outro dia' }, { id: '2', rotulo: 'Agendar separado' }]]);
    assert.match(semSeq.resultado.orientacao, /^nenhuma sequência cabe nesse dia, nem com barbeiros diferentes\. Diga isso e pergunte o que ele prefere; as opções vão em lista junto$/);
    assert.equal(semSeq.efeitos.opcoes.tipo, 'modo_encadeamento');
    const ctxA = ctxOp(semSeq.efeitos.opcoes, { ...n1.efeitos.pedido, ...semSeq.efeitos.pedido });
    assert.equal(semSeq.efeitos.pedido.seq_dia, '2026-10-20');
    const od = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '1', data: '2026-10-20' }), ctxA, cfg).final; // o toque, ainda sem o dia novo
    assert.match(od.resultado.orientacao, /^pergunte qual outro dia ele prefere; com a resposta, chame horarios_livres com este mesmo id_opcao e a data nova$/);
    assert.equal(od.efeitos.opcoes, undefined);
    const od2 = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '1', data: '2026-10-21' }), ctxA, cfg); // com o dia novo: busca a mesma sequencia
    assert.deepEqual(od2.reqs.map((q) => [q.path, q.qs.idServico]), [['/servicos/profissionais', 's1'], ['/servicos/profissionais', 's2']]);
    assert.deepEqual([od2.st.meta.etapa, od2.st.meta.data, od2.st.meta.servicos.length], ['enc_prof', '2026-10-21', 2]);
    // o modelo tambem pode pedir os mesmos servicos de novo: vale a sequencia do pedido; com outra quantidade, a opcao nao existe
    const od3 = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-10-21' }), ctxA, cfg);
    assert.deepEqual(od3.reqs.map((q) => q.qs.idServico), ['s1', 's2']);
    assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2', '3'], data: '2026-10-21' }), ctxA, cfg).final.resultado.code, 'opcao_desconhecida');
    assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '2', data: '2026-10-20' }), ctxA, cfg).final.resultado.modo, 'separados');
  }
  // hora aproximada tambem filtra as sequencias (mesmo barbeiro e barbeiros diferentes)
  const plH = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-10-20', hora: '10:30' }), ctxOp(ofS), cfg);
  const eH = g.bvGPasso(plH.st, [profs(['b1']), profs(['b1'])], cfg);
  const grades = [ok({ minutos: 40, horarios: ['08:00', '10:00', '11:00', '16:00'] }), ok({ minutos: 30, horarios: ['08:40', '10:40', '11:40', '16:40'] })];
  assert.deepEqual(g.bvGPasso(eH.st, grades, cfg).final.resultado.opcoes.map((o) => o.hora), ['10:00', '11:00']);
  const plL = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-10-20', hora: '13:00' }), ctxOp(ofS), cfg);
  const rL = g.bvGPasso(g.bvGPasso(plL.st, [profs(['b1']), profs(['b1'])], cfg).st, grades, cfg).final;
  assert.deepEqual(rL.resultado.opcoes.map((o) => o.hora), ['10:00', '11:00', '16:00']);
  assert.match(rL.resultado.orientacao, /mais próximos/);
  const dpH = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: idModo('barbeiros_diferentes'), data: '2026-10-20', hora: '16:00' }), ctxM, cfg);
  const dgH = g.bvGPasso(dpH.st, [profs(['b1']), profs(['b2'])], cfg);
  assert.deepEqual(g.bvGPasso(dgH.st, grades, cfg).final.resultado.opcoes.map((o) => o.hora), ['16:00']);
  // encaixe na sequencia (ajuste 2): corte as 09:30 (fim de ocupacao) e barba as 10:10, fora da grade da barba, cabem no livre
  const eE = g.bvGPasso(plE.st, [profs(['b1']), profs(['b1'])], cfg);
  const fx = (min, hs) => ok({ minutos: min, funcionamento: { horaFim: '19:30' }, horarios: hs });
  const oE = ok({ horarios: [{ horaInicio: '08:40', horaFim: '09:30', tipo: 1 }, { horaInicio: '11:20', horaFim: '19:30', tipo: 2 }] });
  const rE = g.bvGPasso(eE.st, [fx(40, ['08:00', '10:00']), fx(30, ['08:00', '12:00']), oE], cfg).final;
  assert.deepEqual(rE.resultado.opcoes.map((o) => o.hora), ['09:30', '10:00']);
  assert.deepEqual(rE.efeitos.opcoes.itens[0].valor.itens.map((x) => x.hora), ['09:30', '10:10']);
  // barbeiros diferentes: o 2o servico tambem pode cair fora da grade
  const dE = g.bvGPasso(dp.st, [profs(['b1']), profs(['b2'])], cfg);
  const rD = g.bvGPasso(dE.st, [fx(40, ['08:00', '10:00']), fx(30, ['08:00', '12:00']), oE, oE], cfg).final;
  assert.deepEqual(rD.resultado.opcoes.map((o) => o.hora), ['09:30', '10:00']);
  assert.equal(dr.efeitos.opcoes.itens[0].valor.itens[1].idProfissional, 'b2');
  const dsem = g.bvGPasso(dg.st, [ok({ minutos: 40, horarios: ['10:00'] }), ok({ minutos: 30, horarios: ['12:00'] })], cfg).final;
  assert.equal(dsem.resultado.total, 0);
  const dd = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxOp(dr.efeitos.opcoes, { idCliente: 'c1' }), cfg)).final;
  assert.match(dd.resultado.resumo, /corte adulto às 10:00 com B1.*\+ barba às 10:40 com B2/);
  // no TESTE toda escrita do conjunto vai ao barbeiro de teste, mesmo com barbeiros diferentes na proposta
  const pP = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: PID }), prop('agendar_conjunto', dd.efeitos.proposta_nova.dados), cfg);
  assert.deepEqual(pP.reqs.map((q) => q.qs.idProfissional), [TESTE, TESTE, TESTE, TESTE]); // grades + ocupacoes
  // u16: conjunto: 1o POST 200, 2o 409 -> parcial, sem 3a chamada
  const ctxC = ctxOp(e2.efeitos.opcoes, { idCliente: 'c1' });
  const fase1 = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxC, cfg)).final;
  assert.equal(fase1.efeitos.proposta_nova.acao, 'agendar_conjunto');
  assert.match(fase1.resultado.resumo, /corte adulto às 10:00.*\+ barba às 10:40/);
  const dC = fase1.efeitos.proposta_nova.dados;
  const pl2 = f2({ operacao: 'agendar' }, prop('agendar_conjunto', dC));
  assert.equal(pl2.reqs.length, 4);
  assert.ok(pl2.reqs.every((q) => q.qs.idProfissional === TESTE));
  const w1 = g.bvGPasso(pl2.st, [ok({ horarios: ['10:00'] }), ok({ horarios: ['10:40'] })], cfg);
  assert.equal(w1.reqs[0].body.idServico, 's1');
  const w2 = g.bvGPasso(w1.st, [ok({ sucesso: true, idAgenda: 'a1' })], cfg);
  assert.equal(w2.reqs[0].body.idServico, 's2');
  assert.equal(w2.reqs[0].body.horaInicio, '10:40');
  r = g.bvGPasso(w2.st, [resp(409, { code: 'CONFLITO', traceId: 'tc' })], cfg).final;
  assert.equal(r.efeitos.proposta_upd.estado, 'parcial');
  assert.deepEqual(r.resultado.criados, [{ servico: 'corte adulto', hora: '10:00' }]);
  assert.deepEqual(r.resultado.faltaram, [{ servico: 'barba' }]);
  assert.deepEqual(r.efeitos.pedido.faltantes, [{ idServico: 's2', nome: 'barba', preco: 40 }]);
  assert.match(r.resultado.orientacao, /não recrie/);
  r = g.bvGPasso(w2.st, [ok({ sucesso: true, idAgenda: 'a2' })], cfg).final;
  assert.equal(r.efeitos.proposta_upd.estado, 'executada');
  assert.equal(r.efeitos.proposta_upd.resultado.itens.length, 2);
  assert.equal(r.efeitos.pedido.pediu_numero, null); // C2 (07/12): tambem na escrita do conjunto
  assert.equal(r.efeitos.pedido.servico_consultado, null); // P2 (08/12): a mesma lista (BVG_PEDIDO_FEITO) da escrita simples
  assert.equal(r.efeitos.pedido.faltantes, null); // a do conjunto zera tambem os faltantes
  assert.equal(r.efeitos.pedido.pacote_abatido, null); // 296 (16/12): conjunto sem pacote nao marca
  // reval: item tomado -> falhou antes de qualquer POST
  assert.equal(g.bvGPasso(pl2.st, [ok({ horarios: ['10:00'] }), ok({ horarios: [] })], cfg).final.resultado.code, 'horario_indisponivel');
  { // Item 12: conjunto com um servico no pacote e o outro avulso
    const SA = 'bbbbbbbb-1111-4111-8111-111111111111';
    const comP = (ids, sv = 's1') => ok([{ secoes: ids.map((id) => ({ idClienteItemPacote: id, idProdutoServico: sv })) }]);
    const pc = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxC, cfg);
    assert.deepEqual(pc.reqs.map((q) => [q.m, q.path, q.qs.idCliente, q.qs.idServico]), [['GET', '/agenda/pacotes', 'c1', 's1'], ['GET', '/agenda/pacotes', 'c1', 's2']]);
    const fc = g.bvGPasso(pc.st, [comP([SA]), ok([])], cfg).final;
    assert.match(fc.resultado.resumo, /corte adulto às 10:00 \(abatido do seu pacote\) \+ barba às 10:40 \(R\$ 40,00\)/);
    const dcp = fc.efeitos.proposta_nova.dados;
    assert.deepEqual(dcp.itens.map((x) => !!x.pacote), [true, false]);
    assert.equal(g.bvGPasso(pc.st, [ok([]), ok([])], cfg).final.resultado.resumo, fase1.resultado.resumo); // sem pacote: o resumo de sempre
    const pg = f2({ operacao: 'agendar' }, prop('agendar_conjunto', dcp));
    assert.deepEqual(pg.reqs.slice(4).map((q) => [q.path, q.qs.idServico]), [['/agenda/pacotes', 's1']]); // so o servico marcado
    assert.ok(pg.reqs.every((q) => q.m === 'GET' && !q.body));
    const gr = [ok({ horarios: ['10:00'] }), ok({ horarios: ['10:40'] }), ok({ horarios: [] }), ok({ horarios: [] })];
    const g1 = g.bvGPasso(pg.st, [...gr, comP([SA])], cfg);
    assert.ok(g1.reqs[0].body.idClienteItemPacote === SA && !('idServico' in g1.reqs[0].body));
    const g2 = g.bvGPasso(g1.st, [ok({ sucesso: true, idAgenda: 'a1' })], cfg);
    assert.ok(g2.reqs[0].body.idServico === 's2' && !('idClienteItemPacote' in g2.reqs[0].body));
    const gf = g.bvGPasso(g2.st, [ok({ sucesso: true, idAgenda: 'a2' })], cfg).final;
    assert.deepEqual([gf.efeitos.proposta_upd.estado, gf.efeitos.pedido.pacote_abatido], ['executada', true]); // 296 (16/12): o corte abatido e a barba avulsa
    const semS = g.bvGPasso(pg.st, [...gr, ok([])], cfg).final; // pacote sem secao na hora de gravar: nenhum POST
    assert.ok(semS.resultado.code === 'pacote_indisponivel' && semS.efeitos.proposta_upd.estado === 'falhou');
    const naoLeu = g.bvGPasso(pg.st, [...gr, resp(500, {})], cfg).final; // leitura do pacote falhou: nenhum POST e nada "incerto"
    assert.deepEqual([naoLeu.resultado.code, naoLeu.efeitos.proposta_upd.estado, naoLeu.efeitos.falha.operacao], ['pacote_nao_conferido', 'falhou', 'pacotes']);
    // o mesmo servico duas vezes com uma secao so: o primeiro item sai do pacote e o segundo pelo valor (estagio da fase 1 direto)
    const it = (ordem, hora) => ({ ordem, idServico: 's1', servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'B1', data: dcp.itens[0].data, hora, minutos: 40, valor: 85 });
    const st2 = { in: pc.st.in, ctx: pc.st.ctx, meta: { op: 'agendar', etapa: 'pacote', prop: { acao: 'agendar_conjunto', dados: { idCliente: 'c1', itens: [it(1, '10:00'), it(2, '10:40')] }, jaTem: {}, svs: ['s1'] } } };
    const dois = g.bvGPasso(JSON.parse(JSON.stringify(st2)), [comP([SA])], cfg).final;
    assert.match(dois.resultado.resumo, /10:00 \(abatido do seu pacote\) \+ corte adulto às 10:40 \(R\$ 85,00\) com B1/);
    assert.match(dois.resultado.pacote, /sem acrescentar valor ao que sai do pacote/); // o item avulso mantem o valor
    // na hora de gravar, dois itens marcados e uma secao so: nenhum POST
    const marcados = { ...dois.efeitos.proposta_nova.dados, itens: dois.efeitos.proposta_nova.dados.itens.map((x) => ({ ...x, pacote: true })) };
    const pm = f2({ operacao: 'agendar' }, prop('agendar_conjunto', marcados));
    assert.equal(pm.reqs.filter((q) => q.path === '/agenda/pacotes').length, 1); // um GET por servico distinto
    assert.equal(g.bvGPasso(pm.st, [ok({ horarios: ['10:00'] }), ok({ horarios: ['10:40'] }), ok({ horarios: [] }), ok({ horarios: [] }), comP([SA])], cfg).final.resultado.code, 'pacote_indisponivel');
    // com duas secoes, cada item leva a sua, e o estado sobrevive a ida e volta por JSON entre os estagios (como no n8n)
    const SB = 'bbbbbbbb-2222-4222-8222-222222222222';
    const m1 = g.bvGPasso(pm.st, [ok({ horarios: ['10:00'] }), ok({ horarios: ['10:40'] }), ok({ horarios: [] }), ok({ horarios: [] }), comP([SA, SA, SB])], cfg); // id repetido conta uma vez
    assert.equal(m1.reqs[0].body.idClienteItemPacote, SA);
    assert.equal(g.bvGPasso(JSON.parse(JSON.stringify(m1.st)), [ok({ sucesso: true, idAgenda: 'a1' })], cfg).reqs[0].body.idClienteItemPacote, SB);
  }
  // cancelar conjunto: um DELETE por item, resultado por item
  const ofA = { tipo: 'agendamento', itens: ['1', '2'].map((id) => ({ id, rotulo: 'x', valor: { idAgenda: `a${id}`, horaInicio: `2026-10-20T1${id}:00:00`, idServico: 's1', servico: 'corte', idProfissional: TESTE, profissional: 'ZZ' } })) };
  const c1 = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcoes_agendamentos: ['1', '2'] }), ctxOp(ofA, { idCliente: 'c1' }), cfg).final;
  assert.equal(c1.efeitos.proposta_nova.acao, 'cancelar_conjunto');
  const pc = conferido(f2({ operacao: 'cancelar' }, prop('cancelar_conjunto', c1.efeitos.proposta_nova.dados)));
  assert.equal(pc.reqs[0].path, '/agenda/a1');
  const pc2 = g.bvGPasso(pc.st, [ok({ sucesso: true })], cfg);
  assert.equal(pc2.reqs[0].path, '/agenda/a2');
  assert.equal(g.bvGPasso(pc2.st, [ok({ sucesso: true })], cfg).final.efeitos.proposta_upd.estado, 'executada');
}

// Cadastro do cliente: homonimo com outro celular (as ferramentas de outra pessoa sairam na revisao de 17/11).
{
  let rp;
  // u23: primeiro contato, mesmo nome completo com outro celular -> encaminha, sem POST
  const pcad = g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Paulo  SOUZA' }), ctxOp({}, { cliente_sem_cadastro: true }), prodCad);
  assert.equal(pcad.reqs[0].m, 'GET');
  rp = g.bvGPasso(pcad.st, [ok([{ idCliente: 'p9', nomeCliente: 'paulo', sobrenomeCliente: 'Souza', celular: '11955554444' }])], prodCad).final;
  assert.equal(rp.resultado.motivo, 'nome_outro_celular');
  assert.equal(rp.efeitos.falha.motivo, 'encaminhar_equipe|nome_outro_celular');
  // u24: sem homonimo exato -> POST com o celular do WhatsApp; nome de uma palavra e recusado (sobrenome obrigatorio)
  const po = g.bvGPasso(pcad.st, [ok([{ idCliente: 'p9', nomeCliente: 'Paulo', sobrenomeCliente: 'Souzinha', celular: '11955554444' }])], prodCad);
  assert.equal(po.reqs[0].m, 'POST');
  assert.equal(po.reqs[0].body.celular, '11999998888');
  assert.equal(g.bvGPasso(po.st, [ok({ sucesso: true, idCliente: 'n2' })], prodCad).final.efeitos.pedido.idCliente, 'n2');
  assert.equal(g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Novo' }), ctxOp({}, { cliente_sem_cadastro: true }), prodCad).final.resultado.code, 'nome_incompleto');
}
// Nono digito (caso 174158, 07/12): o canal entregou o numero com 12 digitos (55 + DDD + 8) e GET /agenda/clientes?celular= so acha o
// cadastro com o 9 (11 digitos). Respostas no formato gravado da Graces em 07/12; numeros e nomes ficticios.
{
  const doze = { telefone: '+551188887777' };
  const cad = { idCliente: '9503b3d1-6768-4b49-97a3-5320e86e916a', nomeCliente: 'Zz Teste', sobrenomeCliente: 'Integracao Nao Agendar', ddiCelular: '55', celular: '11988887777', numeroCadastro: 3759, dataNascimento: '2000-01-01' };
  const busca = (c) => ({ m: 'GET', path: '/agenda/clientes', qs: { celular: c } });
  // identificar_cliente: a 1a busca ja vai com o 9 e acha; nenhuma chamada a mais
  let pn = g.bvGPlano(entrada({ ...doze, operacao: 'identificar_cliente' }), null, cfg);
  assert.deepEqual(pn.reqs, [busca('11988887777')]);
  let sn = g.bvGPasso(pn.st, [ok([cad])], cfg);
  assert.equal(sn.reqs[0].path, '/agenda/historico'); // identificado: segue para o historico
  assert.equal(sn.st.meta.ped.idCliente, cad.idCliente);
  // vazio com o 9: uma 2a busca com o numero como veio (cadastro antigo gravado sem o 9); vazia de novo, sem cadastro e sem 3a busca
  sn = g.bvGPasso(pn.st, [ok([])], cfg);
  assert.deepEqual(sn.reqs, [busca('1188887777')]);
  let fn = g.bvGPasso(sn.st, [ok([])], cfg).final;
  assert.equal(fn.resultado.encontrado, false);
  assert.equal(fn.efeitos.pedido.cliente_sem_cadastro, true);
  assert.equal(g.bvGPasso(sn.st, [ok([{ ...cad, celular: '1188887777' }])], cfg).reqs[0].path, '/agenda/historico'); // achou o antigo
  assert.equal(g.bvGPasso(sn.st, [resp(500, { code: 'ERRO_INTERNO' })], cfg).final.resultado.ok, false); // 2a busca falhou: nao conclui "sem cadastro"
  // numero com o 9 (13 digitos): vazio e vazio, sem 2a busca (a Graces acha igual com ou sem DDI)
  assert.equal(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, cfg).st, [ok([])], cfg).final.resultado.encontrado, false);
  // fixo com WhatsApp (2 a 5 depois do DDD): nao ganha o 9 nem 2a busca
  pn = g.bvGPlano(entrada({ telefone: '+551133334444', operacao: 'identificar_cliente' }), null, cfg);
  assert.deepEqual(pn.reqs, [busca('1133334444')]);
  assert.equal(g.bvGPasso(pn.st, [ok([])], cfg).final.resultado.encontrado, false);
  // contato simulado da suite (DDD 00): busca com o DDI, como no develop (sem ele a Graces responde 400), e sem 2a busca
  for (const operacao of ['identificar_cliente', 'meus_agendamentos']) {
    pn = g.bvGPlano(entrada({ telefone: '+5500000000500', operacao }), ctxOp({}, {}), cfg);
    assert.deepEqual(pn.reqs, [busca('5500000000500')], operacao);
    assert.equal(g.bvGPasso(pn.st, [ok([])], cfg).final.resultado.encontrado, false, operacao);
  }
  // meus_agendamentos sem cliente na sessao: a mesma busca e a mesma 2a busca, e depois os agendamentos
  pn = g.bvGPlano(entrada({ ...doze, operacao: 'meus_agendamentos' }), ctxOp({}, {}), cfg);
  assert.deepEqual(pn.reqs, [busca('11988887777')]);
  sn = g.bvGPasso(pn.st, [ok([])], cfg);
  assert.deepEqual(sn.reqs, [busca('1188887777')]);
  assert.equal(g.bvGPasso(sn.st, [ok([])], cfg).final.resultado.encontrado, false);
  const sa = g.bvGPasso(sn.st, [ok([cad])], cfg);
  assert.deepEqual(sa.reqs, [{ m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: cad.idCliente, proximos: true } }]);
  fn = g.bvGPasso(sa.st, [ok([])], cfg).final;
  assert.equal(fn.efeitos.pedido.idCliente, cad.idCliente);
  assert.equal(g.bvGPasso(pn.st, [ok([cad])], cfg).reqs[0].path, '/agenda/agendamentos'); // achou na 1a: sem 2a busca
  // homonimos (F2) achados so na 2a busca: o estagio deles e depois a lista do escolhido
  const sh = g.bvGPasso(sn.st, [ok([cad, { ...cad, idCliente: 'h2', celular: '1188887777' }])], cfg);
  assert.deepEqual(sh.reqs.map((q) => [q.path, q.qs.idCliente]), [['/agenda/historico', cad.idCliente], ['/agenda/agendamentos', cad.idCliente], ['/agenda/historico', 'h2'], ['/agenda/agendamentos', 'h2']]);
  fn = g.bvGPasso(sh.st, [ok([]), ok([]), ok([]), ok([{ idAgenda: 'ag-h2', idServico: 's1', horaInicio: '2026-12-09T18:00:00', descricaoServico: 'corte adulto', idProfissional: 'b1' }])], cfg).final;
  assert.deepEqual([fn.efeitos.pedido.idCliente, fn.resultado.agendamentos.length, fn.efeitos.falha.motivo], ['h2', 1, 'cliente|homonimo']);
  // cadastrar_cliente: o cadastro novo vai com 11 digitos; o mesmo nome no mesmo celular (com ou sem o 9) nao e homonimo de outro numero
  const pc = g.bvGPlano(entrada({ ...doze, operacao: 'cadastrar_cliente', nome: 'Zz Teste' }), ctxOp({}, { cliente_sem_cadastro: true }), prodCad);
  assert.equal(pc.st.meta.post.body.celular, '11988887777');
  for (const celular of ['11988887777', '1188887777']) assert.equal(g.bvGPasso(pc.st, [ok([{ ...cad, nomeCliente: 'Zz', sobrenomeCliente: 'Teste', celular }])], prodCad).reqs[0].m, 'POST', celular);
  assert.equal(g.bvGPasso(pc.st, [ok([{ ...cad, nomeCliente: 'Zz', sobrenomeCliente: 'Teste', celular: '11977776666' }])], prodCad).final.resultado.motivo, 'nome_outro_celular');
  // P2 (08/12): numero sem o 55 nao ganha o 9 (DDD 45, 47 e 65 como vieram); 55 + DDD + 8 ganha, na busca e no cadastro
  for (const t of ['4561230000', '4791230000', '6591230000']) assert.deepEqual(g.bvGPlano(entrada({ operacao: 'identificar_cliente', telefone: t }), ctxOp({}, {}), prodCad).reqs.map((q) => q.qs), [{ celular: t }], t);
  // sem 55 e sem 9: uma busca so (a 2a, com o numero como veio, era a mesma)
  const sp = g.bvGPlano(entrada({ operacao: 'identificar_cliente', telefone: '4561230000' }), ctxOp({}, {}), prodCad);
  assert.equal(g.bvGPasso(sp.st, [ok([])], prodCad).final.resultado.cadastro_necessario, true);
  assert.equal(g.bvGPlano(entrada({ operacao: 'identificar_cliente', telefone: '+551188887777' }), ctxOp({}, {}), prodCad).reqs[0].qs.celular, '11988887777');
  // D11: sem o 55 (estrangeiro) o cadastro nao sai e vai para a equipe; com o 55 cadastra; no TESTE (redirecionar) segue como hoje
  const cadP = (telefone, c = prodCad) => g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Zz Teste', telefone }), ctxOp({}, { cliente_sem_cadastro: true }), c);
  const est = cadP('+14155550100');
  assert.deepEqual([est.final.resultado.code, est.final.resultado.motivo, est.final.efeitos.pedido.handoff], ['encaminhar_equipe', 'ddi_fora_do_brasil', true]);
  assert.equal(cadP('11999998888').final.resultado.code, 'encaminhar_equipe');
  assert.equal(cadP('+551188887777').reqs[0].m, 'GET');
  assert.equal(cadP('+5500000000001').reqs[0].m, 'GET'); // simulado da suite (55 + DDD 00): cadastra como hoje
  assert.equal(cadP('123456789012345').final.resultado.motivo, 'ddi_fora_do_brasil'); // id do @lid sem numero real (so digitos, sem 55): mesma barreira; a D11 decide o alcance depois da contagem
  assert.equal(cadP('551234567890123').final.resultado.motivo, 'ddi_fora_do_brasil'); // id de @lid de 15 digitos que comeca com 55 tambem vai para a equipe
  assert.equal(cadP('555512345678901').final.resultado.motivo, 'ddi_fora_do_brasil');
  assert.equal(cadP('+14155550100', testeCad).final.efeitos.pedido.idCliente, testeCad.clienteTesteId); // redirecionar retorna antes da barreira
}
console.log('graces.test.js ok');

// u20: laco de estagios com teto (FR-015).
{
  const p20 = g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, cfg);
  assert.equal(p20.st.estagio, undefined);
  const esg = g.bvGPasso({ ...p20.st, estagio: 16 }, [ok([])], { ...cfg, graces: { max_estagios: 16 } }).final;
  assert.equal(esg.resultado.code, 'estagios_esgotados');
  assert.equal(esg.efeitos.falha.motivo, 'graces|estagios_esgotados');
  assert.equal(g.bvGPasso({ ...p20.st, estagio: 15 }, [ok([])], { ...cfg, graces: { max_estagios: 16 } }).final.resultado.encontrado, false);
}

// Normalizar tolera lista do modelo como texto ("1,2" ou JSON) e lista vazia (campo ausente).
assert.deepEqual(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: '2026-10-20', id_opcoes_servicos: '1, 2' }, cfg).in.id_opcoes_servicos, ['1', '2']);
assert.deepEqual(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: '2026-10-20', id_opcoes_servicos: '["1","2"]' }, cfg).in.id_opcoes_servicos, ['1', '2']);
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: '2026-10-20', qualquer: true, id_opcoes_servicos: [] }, cfg).in.id_opcoes_servicos, undefined);
assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: '2026-10-20', id_opcoes_servicos: '1' }, cfg).resultado.code, 'entrada_invalida');

// ---- mensagens-agendadas: efeito `mensagens` e parametros $15..$17 ----
{
  const msgCfg = { confirmacao_hora: '18:00', lembrete_antes_min: 120, pos_depois_min: 60 };
  const agora = '2026-10-20T12:00:00Z';
  const dA = { idCliente: 'c1', idServico: 's1', servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'R', data: '2026-10-22', hora: '14:00', valor: 85, minutos: 45 };
  const wr = () => { const pl = f2({ operacao: 'agendar' }, prop('agendar', dA)); return g.bvGPasso(pl.st, [ok({ horarios: ['14:00'] }), ok([])], cfg); };
  // agendar: efeito com idAgenda do POST, fim = inicio + minutos, profissional realmente reservado (o de teste, redirecionado)
  let r = g.bvGPasso(wr().st, [ok({ sucesso: true, idAgenda: 'n1' })], cfg).final;
  assert.deepEqual(r.efeitos.mensagens, { criar: [{ idAgenda: 'n1', idCliente: 'c1', idProfissional: TESTE, inicio: '2026-10-22T14:00:00', fim: '2026-10-22T14:45:00', servico: 'corte adulto', barbeiro: 'R', recorrente: false }], cancelar: [] });
  let pr = g.bvGParams({ contato_id: 1, turno_id: 't' }, r.efeitos, { ativo: true, agora, cfg: msgCfg, escrita: ['5511999998888'] });
  assert.equal(pr.length, 18);
  assert.deepEqual(JSON.parse(pr[14]).map((x) => x.tipo), ['confirmacao', 'lembrete', 'pos_atendimento']);
  assert.deepEqual(JSON.parse(pr[14])[1].dados, { servico: 'corte adulto', barbeiro: 'R', fim: '2026-10-22T14:45:00' });
  assert.equal(pr[16], '["5511999998888"]');
  // item 8: fora do TESTE (escrita null) nao ha trava fora_da_lista ($17 null); item 7: recorrente vai para dados (POST confirmacao com data)
  assert.equal(g.bvGParams({ contato_id: 1, turno_id: 't' }, r.efeitos, { ativo: true, agora, cfg: msgCfg, escrita: null })[16], null);
  const rr = { mensagens: { criar: [{ ...r.efeitos.mensagens.criar[0], recorrente: true }], cancelar: [] } };
  assert.equal(JSON.parse(g.bvGParams({ contato_id: 1, turno_id: 't' }, rr, { ativo: true, agora, cfg: msgCfg, escrita: [] })[14])[0].dados.recorrente, true);
  // inativo (PROD): nada programado
  pr = g.bvGParams({ contato_id: 1, turno_id: 't' }, r.efeitos, { ativo: false, agora, cfg: msgCfg });
  assert.deepEqual(pr.slice(14, 17), [null, null, null]);
  // horario que ja passou vira linha com motivo, nunca pendente
  const hoje = { ...dA, data: '2026-10-20', hora: '09:00' };
  const m0 = g.bvGParams({ contato_id: 1, turno_id: 't' }, { mensagens: { criar: [{ idAgenda: 'n', idCliente: 'c', idProfissional: 'p', inicio: '2026-10-20T09:00:00', fim: '2026-10-20T09:45:00', servico: 's', barbeiro: 'b' }], cancelar: [] } }, { ativo: true, agora, cfg: msgCfg });
  assert.deepEqual(JSON.parse(m0[14]).map((x) => [x.tipo, x.motivo]), [['pos_atendimento', null], ['confirmacao', 'ja_passou'], ['lembrete', 'ja_passou']]);
  // 5xx incerto verificado: idAgenda vem da releitura
  const v = g.bvGPasso(wr().st, [resp(0)], cfg);
  r = g.bvGPasso(v.st, [ok([{ idAgenda: 'n9', idServico: 's1', idProfissional: TESTE, horaInicio: '2026-10-22T14:00:00' }])], cfg).final;
  assert.equal(r.efeitos.mensagens.criar[0].idAgenda, 'n9');
  // cancelar: so cancela as pendentes
  const pc = conferido(f2({ operacao: 'cancelar' }, prop('cancelar', dadosCanc)));
  r = g.bvGPasso(pc.st, [ok({ sucesso: true })], cfg).final;
  assert.deepEqual(r.efeitos.mensagens, { criar: [], cancelar: [{ idAgenda: dadosCanc.idAgenda, motivo: 'cancelada_agente', inicio: dadosCanc.horaInicio }] });
  // falha na Graces: nenhum efeito em mensagens
  r = g.bvGPasso(wr().st, [resp(409, { code: 'CONFLITO' })], cfg).final;
  assert.equal(r.efeitos.mensagens, undefined);
}

// Ultimo atendimento (owner, 2026-11-14): "qualquer barbeiro" e "outro barbeiro" com o servico do historico
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const pedU = { identificado: true, idCliente: 'c1', ultimo: { servico: { idServico: S, nome: 'corte adulto', preco: 85, minutos: 40, opcao_id: 'ult' }, barbeiro: { idProfissional: 'b1', apelido: 'Pedro' } } };
  let pq = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20', hora: '14:00' }), { opcoes: {}, pedido: pedU }, cfg);
  assert.deepEqual(pq.reqs, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: S } }]);
  pq = g.bvGPasso(pq.st, [ok([{ idProfissional: 'b1', apelido: 'Pedro' }, { idProfissional: 'b2', apelido: 'Kiel' }, { idProfissional: TESTE, apelido: 'ZZ' }])], cfg);
  assert.deepEqual(pq.reqs.map((q) => q.qs.idProfissional), ['b1', 'b2', 'b1', 'b2']);
  // com a lista de barbeiros deste servico ja no pedido, nao busca de novo
  const comLista = { ...pedU, servico: pedU.ultimo.servico, barbeiros: [{ opcao_id: '1', idProfissional: 'b1', apelido: 'Pedro' }] };
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20' }), { opcoes: {}, pedido: comLista }, cfg).reqs[0].path, '/agenda/horarios-livres');
  // outro barbeiro: listar_barbeiros aceita o id 'ult'
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'ult' }), { opcoes: {}, pedido: pedU }, cfg).reqs[0].qs, { idServico: S });
  // remarcacao com a hora pedida livre: orienta reagendar, nunca agendar
  const agd = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro' };
  let pr = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-26', hora: '15:00' }), { opcoes: {}, pedido: { ...pedU, agendamentos: [agd] } }, cfg);
  assert.deepEqual(pr.reqs.map((q) => [q.path, q.qs.idProfissional]), [['/agenda/horarios-livres', 'b1'], ['/agenda/horarios', 'b1']]); // direto no barbeiro do agendamento
  const rr = g.bvGPasso(pr.st, [ok({ minutos: 40, horarios: ['15:00'] }), resp(500, {})], cfg).final.resultado;
  assert.match(rr.orientacao, /chame reagendar com id_opcao_agendamento 1 e id_opcao_horario 1/);
}
console.log('graces.test.js ultimo atendimento ok');

// Clausula petrea (owner, 2026-11-14): o Jayme nunca e listado nem agendado pelo agente; quem quer o Jayme vai para a equipe.
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const cj = { ...cfg, humanos: [{ id: JAY, nome: 'Jayme' }] };
  const lib = { ...cj, testeLiberado: true }; // nem contato de teste ve o Jayme
  const barbs = [{ idProfissional: 'b1', apelido: 'Pedro' }, { idProfissional: JAY, apelido: 'jayme' }, { idProfissional: 'bx', apelido: 'X', nomeCompleto: 'jayme do espirito santo' }];
  let pj = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: '1' }), { opcoes: { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: { idServico: S, nome: 'corte adulto' } }] }, pedido: {} }, lib);
  let rj = g.bvGPasso(pj.st, [ok(barbs)], lib).final;
  assert.deepEqual(rj.resultado.barbeiros.map((b) => b.nome), ['Pedro']);
  // qualquer barbeiro: busca os barbeiros e nunca consulta a agenda do Jayme
  const pedU = { identificado: true, idCliente: 'c1', ultimo: { servico: { idServico: S, nome: 'corte adulto', opcao_id: 'ult' }, barbeiro: null } };
  pj = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-20' }), { opcoes: {}, pedido: pedU }, cj);
  pj = g.bvGPasso(pj.st, [ok(barbs)], cj);
  assert.ok(pj.reqs.every((q) => q.qs.idProfissional !== JAY && q.qs.idProfissional !== 'bx'));
  // cliente do Jayme: sem sugestao de servico, o contexto manda transferir
  const ped = { idCliente: 'c1', cliente_sem_cadastro: false, cliente_nome: 'Ana', identificado: true };
  rj = g.bvGPasso({ in: entrada({ operacao: 'identificar_cliente' }), ctx: { pedido: {}, opcoes: {} }, meta: { op: 'identificar_cliente', etapa: 'hist', ped } }, [ok([{ idServico: S, idProfissional: JAY, profissional: 'jayme ' }])], cj).final;
  assert.deepEqual(rj.efeitos.pedido.ultimo, { humano: 'Jayme' });
  assert.deepEqual(rj.resultado.ultimo, { humano: 'Jayme' });
  { // 23/11 (ponto 14): ultima visita com varios servicos -> nao ha "o de sempre" para repetir sozinho; so os nomes vao adiante
    const S2 = '22222222-2222-4222-8222-222222222222', S3 = '33333333-3333-4333-8333-333333333333';
    const hist = (linhas) => g.bvGPasso({ in: entrada({ operacao: 'identificar_cliente' }), ctx: { pedido: {}, opcoes: {} }, meta: { op: 'identificar_cliente', etapa: 'hist', ped } }, [ok(linhas), ok([])], cfg);
    const l = (idServico, descricaoServico, extra) => ({ idServico, descricaoServico, idProfissional: 'b1', profissional: 'Pedro ', idComanda: 'k1', dataAbertura: '2026-11-10T14:00:00', ...extra });
    // 17/12 (defeito 1): a visita do ultimo corte segue com os nomes, e agora com o barbeiro de costume (estagio ult, como o servico unico)
    const CATS = ok([{ idServico: S, descricaoAgenda: 'corte adulto', valorPadrao: 85, tempoPadrao: 40, ativo: true }]), PED = ok([{ idProfissional: 'b1', apelido: 'Pedro' }]);
    const hist2 = (linhas) => { const x = hist(linhas); return x.reqs ? g.bvGPasso(x.st, [CATS, PED], cfg) : x; };
    const v = hist2([l(S3, 'DEPILAÇÃO DE ORELHA '), l(S2, 'DEPILAÇÃO DE NARIZ'), l(S, 'corte adulto'), l(S, 'corte adulto', { idComanda: 'k0', dataAbertura: '2026-10-01T10:00:00' })]).final;
    assert.deepEqual(v.efeitos.pedido.ultimo, { rank: ['b1'], servicos: ['DEPILAÇÃO DE ORELHA', 'DEPILAÇÃO DE NARIZ', 'corte adulto'], barbeiro: { idProfissional: 'b1', apelido: 'Pedro' } });
    assert.deepEqual(v.resultado.ultimo, { servicos: ['DEPILAÇÃO DE ORELHA', 'DEPILAÇÃO DE NARIZ', 'corte adulto'], barbeiro: 'Pedro' });
    // comandas diferentes no mesmo dia tambem sao a mesma visita; o mesmo servico duas vezes conta uma
    assert.deepEqual(hist2([l(S3, 'orelha', { idComanda: 'ka' }), l(S, 'corte adulto', { idComanda: 'kb' })]).final.resultado.ultimo, { servicos: ['orelha', 'corte adulto'], barbeiro: 'Pedro' });
    assert.ok(hist([l(S, 'corte adulto'), l(S, 'corte adulto')]).reqs); // um servico so: segue para o estagio ult, como sempre
    assert.ok(hist([l(S, 'corte adulto'), l(S3, 'orelha', { idComanda: 'k0', dataAbertura: '2026-10-01T10:00:00' })]).reqs); // o outro servico e de visita anterior
    assert.ok(hist([{ idServico: S, descricaoServico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro' }, { idServico: S3, idProfissional: 'b1', profissional: 'Pedro' }]).reqs); // sem comanda nem data: so a primeira linha conta
    // barbeiro que so a equipe agenda em QUALQUER linha da ultima visita -> equipe (clausula petrea)
    assert.deepEqual(g.bvGPasso({ in: entrada({ operacao: 'identificar_cliente' }), ctx: { pedido: {}, opcoes: {} }, meta: { op: 'identificar_cliente', etapa: 'hist', ped } }, [ok([l(S3, 'orelha'), l(S, 'corte adulto', { idProfissional: JAY, profissional: 'jayme ' })])], cj).final.resultado.ultimo, { humano: 'Jayme' });
    // o atalho do servico unico nao e usado com a forma nova (e com a antiga, salva antes do deploy): horarios_livres sem servico pede o servico
    assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-12-01' }), { opcoes: {}, pedido: { idCliente: 'c1', identificado: true, ultimo: { servicos: ['a', 'b'] } } }, cfg).final.resultado.code, 'servico_nao_escolhido');
    // 17/12 (defeito 2): "2a vez" na visita sai como o nome regular (o agente nunca fala em segunda vez); o barbeiro segue
    const v2 = hist2([l(S, 'CORTE ADULTO 2ª VEZ'), l(S3, 'barba')]).final;
    assert.deepEqual(v2.resultado.ultimo, { servicos: ['CORTE ADULTO', 'barba'], barbeiro: 'Pedro' });
    const v3 = hist2([l(S3, ''), l(S, 'corte adulto')]).final; // servico sem nome nao entra nos nomes: sobra o corte
    assert.deepEqual(v3.resultado.ultimo, { servico: 'corte adulto', barbeiro: 'Pedro' });
    assert.equal(hist2([l(S3, 'x'.repeat(90)), l(S, 'corte adulto')]).final.resultado.ultimo.servicos[0].length, 60);
  }
  // fase 1: horario, sequencia ou remarcacao com o Jayme -> encaminha; cancelar o agendamento dele segue
  const hJ = { tipo: 'horario', itens: [{ id: '1', rotulo: '10:00', valor: { data: '2026-10-20', hora: '10:00', idProfissional: JAY, apelido: 'jayme', idServico: S, servico: 'corte adulto' } }] };
  assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: hJ, pedido: { idCliente: 'c1' } }, cj)).final.resultado.code, 'encaminhar_equipe');
  const sqJ = { tipo: 'sequencia', itens: [{ id: '1', rotulo: 's', valor: { data: '2026-10-20', itens: [{ idProfissional: 'b1', apelido: 'Pedro', hora: '10:00' }, { idProfissional: JAY, apelido: 'jayme', hora: '10:40' }] } }] };
  assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: sqJ, pedido: { idCliente: 'c1' } }, cj)).final.resultado.code, 'encaminhar_equipe');
  const agJ = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: JAY, profissional: 'jayme ' };
  assert.equal(g.bvGPlano(entrada({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1' }), { opcoes: { tipo: 'horario', itens: [] }, pedido: { idCliente: 'c1', agendamentos: [agJ] } }, cj).final.resultado.code, 'encaminhar_equipe');
  assert.notEqual(g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), { opcoes: {}, pedido: { idCliente: 'c1', agendamentos: [agJ] } }, cj).final.resultado.code, 'encaminhar_equipe');
  // fase 2: proposta com o Jayme falha antes de qualquer chamada
  const PJ = '33333333-3333-4333-8333-333333333333';
  rj = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: PJ }), { pedido: { idCliente: 'c1' }, proposta: { id: PJ, acao: 'agendar', dados: { idCliente: 'c1', idServico: S, idProfissional: JAY, barbeiro: 'jayme', data: '2026-10-20', hora: '10:00', servico: 'corte adulto' } } }, cj).final;
  assert.equal(rj.resultado.code, 'barbeiro_humano');
  assert.equal(rj.efeitos.proposta_upd.estado, 'falhou');
  // transferir_atendimento: handoff para a equipe
  rj = g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: { idCliente: 'c1' } }, cj).final;
  assert.equal(rj.resultado.code, 'encaminhar_equipe');
  assert.equal(rj.efeitos.pedido.handoff, true);
  assert.equal(rj.efeitos.falha.motivo, 'encaminhar_equipe|barbeiro_equipe'); // so a palavra do modelo: sem prova, nao e barbeiro_humano (M14)
  { // Cliente do barbeiro so da equipe (owner, 03/12; pedido.ultimo.humano): horario NOVO e com a equipe, por barreira em codigo, na
    // busca (nenhuma chamada a agenda), na fase 1 e na fase 2. Remarcar e cancelar o que existe e as consultas seguem. Sem
    // ultimo.humano, nada muda: cada caso roda tambem com o cliente comum, e o que ele recebe esta na ultima coluna.
    const S2 = '23f2faf7-e848-45e3-b822-ef16af69a2df', D = '2026-10-20', HUM = { humano: 'Jayme' };
    const pc = { ...cj, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, textos: { encaminhar_equipe: 'TXT' } };
    const ent = (o) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', ...o }, pc); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
    const corte = { idServico: S, nome: 'corte adulto', opcao_id: '1' }, barba = { idServico: S2, nome: 'barba', opcao_id: '2' };
    const svs = { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: { idServico: S, nome: 'corte adulto' } }, { id: '2', rotulo: 'barba', valor: { idServico: S2, nome: 'barba' } }] };
    const hora = { tipo: 'horario', itens: [{ id: '1', rotulo: '10:00', valor: { data: D, hora: '10:00', idProfissional: 'b1', apelido: 'Pedro', idServico: S2, servico: 'barba', preco: 50, minutos: 30 } }] };
    const horaCorte = { ...hora, itens: [{ ...hora.itens[0], valor: { ...hora.itens[0].valor, idServico: S, servico: 'corte adulto' } }] };
    const seq = { tipo: 'sequencia', itens: [{ id: '1', rotulo: '10:00 Pedro', valor: { data: D, itens: [{ idServico: S, servico: 'corte adulto', idProfissional: 'b1', apelido: 'Pedro', hora: '10:00', minutos: 40, valor: 90 }, { idServico: S2, servico: 'barba', idProfissional: 'b1', apelido: 'Pedro', hora: '10:40', minutos: 30, valor: 50 }] } }] };
    const modos = { tipo: 'modo_encadeamento', itens: [{ id: '1', rotulo: 'Outro dia', valor: 'outro_dia' }, { id: '2', rotulo: 'Barbeiros diferentes', valor: 'barbeiros_diferentes' }] };
    const agP = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro' };
    const ags = { agendamentos: [agP] };
    // um agendar aguardando o sim (nascido antes da marca) e o pedido de cancelar o agendamento que ele ja tem: viraria remarcacao (mesmo
    // servico) ou troca (outro servico) para o horario pendente, que e horario novo
    const pend = (idServico, servico) => ({ pendente: { acao: 'agendar', dados: { idCliente: 'c1', idServico, servico, idProfissional: 'b1', barbeiro: 'Pedro', data: D, hora: '09:20', valor: 90, minutos: 40, resumo: 'r' } } });
    const PROF = ['/servicos/profissionais'], PROF2 = [...PROF, ...PROF], LIVRE = ['/agenda/horarios-livres', '/agenda/horarios'], PAC = ['/agenda/pacotes'];
    const casos = [ // [chamada, oferta guardada, pedido a mais, encaminha quando o cliente e da equipe, o que o cliente comum recebe, contexto a mais]
      [{ operacao: 'horarios_livres', id_opcao_servico: '1', qualquer: true, data: D }, svs, {}, true, PROF],
      [{ operacao: 'horarios_livres', data: D }, {}, {}, true, ['servico_nao_escolhido', false]], // sem servico: antes de servico_nao_escolhido
      [{ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: D }, svs, {}, true, PROF2], // sequencia
      [{ operacao: 'horarios_livres', id_opcao: '2', data: D }, modos, { servicos: [corte, barba] }, true, PROF2], // resposta a "barbeiros diferentes"
      [{ operacao: 'horarios_livres', id_opcao_servico: '1', data: D }, hora, { servico: corte, busca: { turno: T2, n: 1, chave: 'outra' } }, true, ['lista_ja_definida', false]], // antes da trava da lista do turno
      [{ operacao: 'horarios_livres', id_opcao_servico: '1', id_opcao_barbeiro: '3', data: D }, svs, { barbeiros: [{ opcao_id: '3', idProfissional: 'b1', apelido: 'Pedro' }] }, true, LIVRE], // outro barbeiro, informado
      [{ operacao: 'horarios_livres', id_opcao_servico: '1', data: D }, svs, { barbeiro: { idProfissional: 'b1', apelido: 'Pedro' } }, true, LIVRE], // outro barbeiro, ja escolhido na conversa
      [{ operacao: 'horarios_livres', id_opcao_servico: '1', qualquer: true, data: D, periodo: 'manha' }, svs, {}, true, PROF],
      [{ operacao: 'horarios_livres', id_opcao_servico: '1', qualquer: true, data: D, hora: '10:00' }, svs, {}, true, PROF],
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '1', id_opcao_servico: '2', data: '2026-10-23' }, svs, ags, true, LIVRE], // servico a mais no dia do agendamento
      // id_opcao_agendamento preenchido nao abre a busca de horario novo: o que nao resolve, e o que vem junto de sequencia ou de modo
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '9', id_opcao_servico: '1', qualquer: true, data: D }, svs, ags, true, PROF],
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '9', qualquer: true, data: D }, {}, { ...ags, servico: corte }, true, PROF],
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '1', id_opcoes_servicos: ['1', '2'], data: D }, svs, ags, true, PROF2],
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '1', id_opcao: '2', data: D }, modos, { ...ags, servicos: [corte, barba] }, true, PROF2],
      [{ operacao: 'agendar', id_opcao_horario: '1' }, hora, {}, true, PAC], // horario ofertado antes de ultimo.humano existir
      [{ operacao: 'agendar', id_opcao_horario: '1' }, seq, {}, true, [...PAC, ...PAC]], // sequencia ofertada antes
      [{ operacao: 'agendar', id_opcao_horario: '1', substitui_id_opcao_agendamento: '1' }, hora, ags, true, PAC], // trocar o servico tambem e com a equipe
      [{ operacao: 'cancelar', id_opcao_agendamento: '1' }, {}, ags, true, [true, false], pend(S, 'corte adulto')], // cliente comum: vira a remarcacao
      [{ operacao: 'cancelar', id_opcao_agendamento: '1' }, {}, ags, true, [true, false], pend(S2, 'barba')], // cliente comum: vira a troca
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-26' }, {}, ags, false, LIVRE], // remarcar o que ja existe, com outro barbeiro
      [{ operacao: 'horarios_livres', id_opcao_agendamento: '1', id_opcao_servico: '1', data: '2026-10-26' }, svs, ags, false, LIVRE], // idem, com o servico do agendamento informado
      [{ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1' }, horaCorte, ags, false, [true, false]],
      [{ operacao: 'cancelar', id_opcao_agendamento: '1' }, {}, ags, false, [true, false]], // sem agendar pendente: o cancelar de sempre
      [{ operacao: 'listar_servicos' }, {}, {}, false, ['/agenda/servicos']],
      [{ operacao: 'meus_agendamentos' }, {}, {}, false, ['/agenda/agendamentos']],
    ];
    const rodar = (o, opcoes, mais, ultimo, extra = {}) => g.bvGPlano(ent(o), { opcoes, pedido: { identificado: true, idCliente: 'c1', cliente_nome: 'Ana', cliente_sem_cadastro: false, ultimo, ...mais }, ...extra }, pc);
    const visto = (r) => (r.reqs ? r.reqs.map((q) => q.path) : [r.final.resultado.code || r.final.resultado.ok, !!r.final.efeitos.handoff]);
    for (const [o, opcoes, mais, encaminha, comum, extra] of casos) {
      const r = rodar(o, opcoes, mais, HUM, extra), t = JSON.stringify([o, Object.keys(mais), Object.keys(extra || {})]);
      assert.deepEqual(visto(rodar(o, opcoes, mais, null, extra)), comum, t); // controle: o cliente comum segue o fluxo de sempre
      if (!encaminha) { assert.deepEqual(visto(r), comum, t); continue; }
      assert.equal(r.reqs, undefined, t); // nada e consultado na agenda
      assert.equal(r.final.resultado.code, 'encaminhar_equipe', t);
      assert.deepEqual([r.final.resultado.code, r.final.resultado.motivo, r.final.resultado.texto, r.final.efeitos.pedido.handoff, !!r.final.efeitos.handoff.queueId, r.final.efeitos.falha.motivo, r.final.efeitos.proposta_nova],
        ['encaminhar_equipe', 'barbeiro_humano', 'TXT', true, true, 'encaminhar_equipe|barbeiro_humano', undefined], t);
      // turno de retorno do atendimento humano: nada devolve a conversa a equipe (bvgSemRetransferir), e a orientacao e a deste cliente
      const v = rodar(o, opcoes, { ...mais, retorno: T2 }, HUM, extra).final;
      assert.deepEqual([v.resultado.code, v.efeitos.handoff, v.efeitos.pedido.handoff, v.efeitos.falha.motivo], ['equipe_neste_turno', undefined, undefined, 'retorno_sem_transferir|barbeiro_humano'], t);
      assert.match(v.resultado.orientacao, /O agendamento novo deste cliente é feito pela equipe.*não consegue marcar um horário novo para ele, sem dizer nome de barbeiro.*\(ver, remarcar ou cancelar um horário que ele já tem, ou tirar dúvidas\)\. Não ofereça marcar nem buscar horário, não prometa que a equipe ou alguém vai responder e não diga que o pedido ficou ou está com a equipe$/, t);
      assert.doesNotMatch(v.resultado.orientacao, /ver, marcar|Jayme/, t);
    }
    // fase 2: a proposta de agendamento novo nascida antes da marca nao e escrita (falha como a de barbeiro so da equipe, sem chamada);
    // a de remarcar o que ja existe segue. Para o cliente comum, todas seguem.
    const dAg = { idCliente: 'c1', idServico: S, servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'Pedro', data: D, hora: '10:00' };
    const props = [['agendar', dAg, true], ['agendar_conjunto', { idCliente: 'c1', itens: [{ ...dAg, ordem: 1 }, { ...dAg, ordem: 2, idServico: S2, servico: 'barba', hora: '10:40' }] }, true],
      ['trocar_servico', { ...dAg, idServico: S2, servico: 'barba', antigo: { idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00' } }, true],
      ['reagendar', { ...dAg, idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00' }, false]];
    for (const [acao, dados, barra] of props) {
      const fase2 = (ultimo) => g.bvGPlano(ent({ operacao: acao === 'reagendar' ? 'reagendar' : 'agendar', proposta_id: PJ }), { pedido: { idCliente: 'c1', ultimo }, proposta: { id: PJ, acao, dados } }, pc);
      assert.ok(fase2(null).reqs, acao);
      const r = fase2(HUM);
      if (!barra) { assert.ok(r.reqs, acao); continue; }
      assert.equal(r.reqs, undefined, acao);
      assert.deepEqual([r.reqs, r.final.resultado.code, r.final.efeitos.proposta_upd, /chame transferir_atendimento$/.test(r.final.resultado.orientacao)],
        [undefined, 'barbeiro_humano', { id: PJ, estado: 'falhou', resultado: { ok: false, code: 'barbeiro_humano' } }, true], acao);
    }
  }
}
console.log('graces.test.js jayme ok');

// Apelidos do config (PROD 07/12, 175694): as barreiras que ja existem pegam o barbeiro da equipe escrito pelo apelido, sem o id dele
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const ca = { ...cfg, humanos: require('../config/ambientes/integracao.json').graces.barbeiros_humanos, testeLiberado: true };
  const pj = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: '1' }), { opcoes: { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: { idServico: S, nome: 'corte adulto' } }] }, pedido: {} }, ca);
  const rj = g.bvGPasso(pj.st, [ok([{ idProfissional: 'b1', apelido: 'Pedro' }, { idProfissional: 'bn', apelido: 'Jaimão ' }, { idProfissional: 'bm', apelido: 'Jaimeson' }])], ca).final;
  assert.deepEqual(rj.resultado.barbeiros.map((b) => b.nome), ['Pedro', 'Jaimeson', 'Qualquer barbeiro']); // palavra inteira: Jaimeson segue
  const agN = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: 'bn', profissional: 'Jaime ' };
  assert.equal(g.bvGPlano(entrada({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1' }), { opcoes: { tipo: 'horario', itens: [] }, pedido: { idCliente: 'c1', agendamentos: [agN] } }, ca).final.resultado.code, 'encaminhar_equipe');
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-24' }), { opcoes: {}, pedido: { idCliente: 'c1', agendamentos: [agN] } }, ca).final.resultado.code, 'encaminhar_equipe');
}
console.log('graces.test.js apelidos do barbeiro da equipe ok');

// Agenda real em PROD (owner, 2026-11-15): todos os barbeiros, nunca o de teste nem os so da equipe; TESTE segue redirecionado.
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f', JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
  const prodReal = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }] };
  const ent = (o) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', ...o }, prodReal); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const of = (id, apelido) => ({ tipo: 'horario', itens: [{ id: '1', rotulo: '10:00', valor: { data: '2026-10-20', hora: '10:00', idProfissional: id, apelido, idServico: S, servico: 'corte adulto', preco: 90, minutos: 40 } }] });
  // qualquer contato agenda com barbeiro real; a proposta guarda o barbeiro real
  let r = semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: of('b1', 'Pedro'), pedido: { idCliente: 'c1' } }, prodReal)).final;
  assert.equal(r.resultado.aguardando_confirmacao, true);
  assert.equal(r.efeitos.proposta_nova.dados.idProfissional, 'b1');
  // barbeiro de teste nunca, Jayme vai para a equipe
  assert.equal(semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: of(TESTE, 'ZZ'), pedido: { idCliente: 'c1' } }, prodReal)).final.resultado.code, 'opcao_desconhecida');
  assert.equal(semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: of(JAY, 'jayme'), pedido: { idCliente: 'c1' } }, prodReal)).final.resultado.code, 'encaminhar_equipe');
  // fase 2: grava no barbeiro da proposta (nao redireciona); proposta com o de teste falha
  const PR = '44444444-4444-4444-8444-444444444444';
  const dados = { idCliente: 'c1', idServico: S, servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'Pedro', data: '2026-10-20', hora: '10:00', minutos: 40 };
  let p2 = g.bvGPlano(ent({ operacao: 'agendar', proposta_id: PR }), { pedido: { idCliente: 'c1' }, proposta: { id: PR, acao: 'agendar', dados } }, prodReal);
  assert.ok(p2.reqs.every((q) => !q.qs || !q.qs.idProfissional || q.qs.idProfissional === 'b1'));
  assert.equal(p2.st.meta.redir, false);
  r = g.bvGPlano(ent({ operacao: 'agendar', proposta_id: PR }), { pedido: { idCliente: 'c1' }, proposta: { id: PR, acao: 'agendar', dados: { ...dados, idProfissional: TESTE } } }, prodReal).final;
  assert.equal(r.resultado.code, 'barbeiro_de_teste');
  // remarcar e cancelar agendamento real passam a valer
  const ag = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro' };
  assert.equal(g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1' }), { opcoes: {}, pedido: { idCliente: 'c1', agendamentos: [ag] } }, prodReal).final.resultado.aguardando_confirmacao, true);
  // chave desligada: volta o teste fechado (sem contato de teste, nada grava)
  assert.equal(semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: of('b1', 'Pedro'), pedido: { idCliente: 'c1' } }, { ...prodReal, escritaLiberada: false })).final.resultado.code, 'escrita_desabilitada');
  // TESTE segue redirecionado ao barbeiro de teste
  p2 = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: PR }), { pedido: { idCliente: 'c1' }, proposta: { id: PR, acao: 'agendar', dados } }, { ...cfg, escritaLiberada: false });
  assert.equal(p2.st.meta.prof, TESTE);
}
console.log('graces.test.js agenda real ok');

// Lembretes do agente no Chat Master (owner, 2026-11-15): ao agendar, programa 24 h e 1 h antes, com o nome do cliente
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f', PR = '55555555-5555-4555-8555-555555555555';
  const p = { id: PR, acao: 'agendar', dados: { idCliente: 'c1', idServico: S, servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'Pedro', data: '2030-01-10', hora: '14:00', minutos: 40 } };
  const msgs = { criar: [{ idAgenda: 'ag1', idCliente: 'c1', idProfissional: 'b1', inicio: '2030-01-10T14:00:00', fim: '2030-01-10T14:40:00', servico: 'corte adulto', barbeiro: 'Pedro', recorrente: false, nome: 'Paulo' }], cancelar: [] };
  const msgCfg = { lembretes: [{ tipo: 'lembrete_dia', antes_min: 1440 }, { tipo: 'lembrete_hora', antes_min: 60 }], confirmacao_hora: '18:00', lembrete_antes_min: 120, pos_depois_min: 60 };
  const pr = g.bvGParams({ contato_id: 1, turno_id: 't' }, { mensagens: msgs }, { ativo: true, agora: '2030-01-01T12:00:00Z', cfg: msgCfg, escrita: null });
  const linhas = JSON.parse(pr[14]);
  assert.deepEqual(linhas.map((l) => [l.tipo, l.previsto_para, l.dados.nome]), [['lembrete_dia', '2030-01-09T17:00:00.000Z', 'Paulo'], ['lembrete_hora', '2030-01-10T16:00:00.000Z', 'Paulo']]);
  assert.ok(p); // a proposta acima e o formato que a fase 2 transforma em mensagens (bvgMsgs)
}
console.log('graces.test.js lembretes do agente ok');

// Cliente cadastrado em maiusculas (owner, 2026-11-15): cumprimenta como "Gabriel"
{
  const pi = g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, cfg);
  const st = g.bvGPasso(pi.st, [ok([{ idCliente: 'c9', nomeCliente: 'GABRIEL', sobrenomeCliente: 'SANTOS' }])], cfg);
  assert.equal(st.st.meta.ped.cliente_nome, 'Gabriel');
  const vs = g.bvGPasso(pi.st, [ok([{ idCliente: 'a', nomeCliente: 'ANA' }, { idCliente: 'b', nomeCliente: 'ana maria' }])], cfg).final;
  assert.deepEqual(vs.resultado.opcoes.map((o) => o.nome), ['Ana', 'Ana Maria']);
}
console.log('graces.test.js nome normal ok');

// Melhorias dos atendimentos de 2026-11-15 (owner, 2026-11-16): busca de servico, barbeiro da remarcacao e "lotado" de um barbeiro so
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  // 1. "cabelo" e "cortar" buscam cortes e combos; com barba, os combos; outros termos seguem iguais
  const termos = (texto) => g.bvGPlano(entrada({ operacao: 'listar_servicos', texto }), null, cfg).reqs.map((q) => q.qs.texto);
  assert.deepEqual(termos('cabelo'), ['corte']);
  assert.deepEqual(termos('cortar o cabelo'), ['corte']);
  assert.deepEqual(termos('cabelo e barba'), ['cabelo']);
  assert.deepEqual(termos('corte e barba'), ['cabelo']);
  assert.deepEqual(termos('corte'), ['corte']);
  assert.deepEqual(termos('barba'), ['barba']);
  // qualificador generico (PROD, 15/12, 3817 e 8426: "corte masculino" nao achava nada, "masculino" achava MAO e PE MASCULINO): busca os cortes
  for (const t of ['corte masculino', 'Corte Masculino.', 'masculino', 'um corte social', 'corte normal', 'corte simples', 'corte tradicional masculino']) assert.deepEqual(termos(t), ['corte'], t);
  for (const t of ['corte infantil', 'corte juvenil', 'corte degradê', 'corte adulto', 'corte maquina simples', 'mão e pé masculino']) assert.deepEqual(termos(t), [t], t); // nome de servico: igual
  assert.deepEqual(termos('corte masculino e barba'), ['cabelo']); // com barba: os combos, como antes
  // com a conferencia da F6 (bvgConferirServicos): "Corte de unha" sai antes (soCabelo) e MAO/PE MASCULINO nem sao buscados
  const pm = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'corte masculino' }), null, cfg);
  const rm = conferidos(g.bvGPasso(pm.st, [ok([{ idServico: 'c1', descricaoAgenda: 'corte adulto' }, { idServico: 'c3', descricaoAgenda: 'corte com maquina' }, { idServico: 'u1', descricaoAgenda: 'Corte de unha' }])], cfg)).final;
  assert.deepEqual(rm.resultado.servicos.map((x) => x.nome), ['corte adulto', 'corte com maquina']);
  const ps =g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'cabelo' }), null, cfg);
  const rs = conferidos(g.bvGPasso(ps.st, [ok([{ idServico: 'c1', descricaoAgenda: 'corte adulto', valorPadrao: 90 }, { idServico: 'c2', descricaoAgenda: 'corte adulto 2º vez' }, { idServico: 'u1', descricaoAgenda: 'Corte de unha' }, { idServico: 'c1', descricaoAgenda: 'corte adulto' }])], cfg)).final;
  assert.deepEqual(rs.resultado.servicos.map((x) => x.nome), ['corte adulto']); // so cortes de cabelo, sem repetir, sem "2a vez" e sem unha
  const pc = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'corte' }), null, cfg); // quem pede "corte" ve tudo o que tem corte no nome
  assert.deepEqual(conferidos(g.bvGPasso(pc.st, [ok([{ idServico: 'c1', descricaoAgenda: 'corte adulto' }, { idServico: 'u1', descricaoAgenda: 'Corte de unha' }])], cfg)).final.resultado.servicos.map((x) => x.nome), ['corte adulto', 'Corte de unha']);
  // servico vindo da oferta guarda o id da opcao: a consulta seguinte com o mesmo id resolve (suite R18)
  const ofS = { tipo: 'servico', itens: [{ id: '1', rotulo: 'Corte Infantil', valor: { idServico: S, nome: 'Corte Infantil ate 11 anos', preco: 70, minutos: 40 } }] };
  let pq = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_servico: '1', qualquer: true, data: '2026-10-27', sinais: IDADE }), { opcoes: ofS, pedido: {} }, cfg);
  pq = g.bvGPasso(pq.st, [ok([{ idProfissional: 'b1', apelido: 'Pedro' }])], cfg);
  const fq = g.bvGPasso(pq.st, [ok({ minutos: 40, horarios: ['10:00'] }), resp(500, {})], cfg).final;
  assert.equal(fq.efeitos.pedido.servico.opcao_id, '1');
  const depois = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: '1' }), { opcoes: fq.efeitos.opcoes, pedido: fq.efeitos.pedido }, cfg);
  assert.deepEqual(depois.reqs[0].qs, { idServico: S });

  // 2. remarcar mantem o barbeiro do agendamento; sem horario, fala dele e nao troca sozinho
  const agd = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: 'b1', profissional: 'Rodrigo ' };
  const ctxR = (extra = {}) => ({ opcoes: {}, pedido: { idCliente: 'c1', agendamentos: [agd], ...extra } });
  let p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-27', periodo: 'tarde' }), ctxR(), cfg);
  assert.ok(p.reqs.every((q) => q.qs.idProfissional === 'b1'));
  let r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['14:00', '15:20'] }), resp(500, {})], cfg).final;
  assert.deepEqual(r.resultado.opcoes.map((o) => [o.hora, o.barbeiro]), [['14:00', 'Rodrigo'], ['15:20', 'Rodrigo']]);
  assert.deepEqual(r.efeitos.pedido.barbeiro, { idProfissional: 'b1', apelido: 'Rodrigo' });
  assert.equal(r.efeitos.pedido.barbeiro_ag, 'a1');
  r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: [] }), resp(500, {})], cfg).final; // sem horario: nao consulta os outros sozinho
  assert.match(r.resultado.orientacao, /^Rodrigo não tem horário nesse dia \(você só consultou ele: não diga que o dia está lotado\)\. Diga isso e pergunte o que ele prefere; as opções vão em lista junto$/);
  // as alternativas vao em lista (principio X), e a de outros barbeiros leva o dia e o agendamento da remarcacao
  assert.deepEqual(r.resultado.opcoes, [{ id: '1', rotulo: 'Outro dia com ele' }, { id: '2', rotulo: 'Ver outros barbeiros' }]);
  assert.equal(r.efeitos.opcoes.tipo, 'decisao_sem_horario');
  assert.deepEqual(r.efeitos.opcoes.itens[1].valor, { acao: 'outros_barbeiros', data: '2026-10-27', ag: '1', periodo: 'tarde', a_partir: null, hora: null });
  // o toque nele (id do item) e resolvido em codigo (14/12, contato 1050): a remarcacao com qualquer barbeiro, no mesmo dia, nunca opcao_desconhecida
  const vo = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: '2', data: '2026-10-27' }), { opcoes: r.efeitos.opcoes, pedido: { ...ctxR().pedido, ...r.efeitos.pedido } }, cfg);
  assert.deepEqual([vo.final, vo.reqs, vo.st.meta.agQualquer, vo.st.meta.periodo], [undefined, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: S } }], true, 'tarde']);
  assert.equal(r.efeitos.pedido.busca.n, 0); // busca sem horario nao trava a proxima do turno
  { // servico que so um barbeiro faz: sem "Ver outros barbeiros"; sobrando uma alternativa so, a pergunta e aberta, sem lista
    const um = { ...p.st, ctx: { ...p.st.ctx, pedido: { ...p.st.ctx.pedido, servico: { idServico: S }, barbeiros: [{ opcao_id: '1', idProfissional: 'b1', apelido: 'Rodrigo' }] } } };
    const ru = g.bvGPasso(um, [ok({ minutos: 40, horarios: [] }), resp(500, {})], cfg).final;
    assert.deepEqual([ru.resultado.opcoes.length, ru.efeitos.opcoes.tipo], [0, 'horario']);
    assert.match(ru.resultado.orientacao, /Diga isso e pergunte qual outro dia ele prefere$/);
    const ru2 = g.bvGPasso(um, [ok({ minutos: 40, horarios: ['09:00'] }), resp(500, {})], cfg).final;
    assert.deepEqual(ru2.resultado.opcoes.map((o) => o.rotulo), ['Outro horário no dia', 'Outro dia com ele']);
  }
  r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['09:00'] }), resp(500, {})], cfg).final; // tem horario no dia, nao no periodo pedido
  assert.deepEqual(r.resultado.opcoes.map((o) => o.rotulo), ['Outro horário no dia', 'Outro dia com ele', 'Ver outros barbeiros']);
  assert.match(r.resultado.orientacao, /^Rodrigo não tem horário de tarde nesse dia/);
  // o cliente aceitou outro barbeiro: qualquer=true consulta todos
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-27', qualquer: true }), ctxR(), cfg).reqs, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: S } }]);
  // escolheu outro barbeiro para ESTA remarcacao: a proxima consulta sem barbeiro segue com ele; escolha de outra conversa nao vale
  const kiel = { idProfissional: 'b2', apelido: 'Kiel' };
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-28' }), ctxR({ barbeiro: kiel, barbeiro_ag: 'a1' }), cfg).reqs[0].qs.idProfissional, 'b2');
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-28' }), ctxR({ barbeiro: kiel, barbeiro_ag: 'outro' }), cfg).reqs[0].qs.idProfissional, 'b1');
  // agendamento com barbeiro so da equipe: encaminha; com o de teste (TESTE): segue pela uniao dos barbeiros
  const cj = { ...cfg, humanos: [{ id: 'bj', nome: 'Jayme' }] };
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-27' }), { opcoes: {}, pedido: { agendamentos: [{ ...agd, idProfissional: 'bj', profissional: 'jayme' }] } }, cj).final.resultado.code, 'encaminhar_equipe');
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-27' }), { opcoes: {}, pedido: { agendamentos: [{ ...agd, idProfissional: TESTE, profissional: 'ZZ TESTE' }] } }, cfg).reqs[0].path, '/servicos/profissionais');

  // 3. barbeiro habitual (ultimo atendimento) sem horario no periodo: consulta os outros no mesmo passo e avisa
  const pedU = { identificado: true, idCliente: 'c1', ultimo: { servico: { idServico: S, nome: 'barba design', preco: 70, minutos: 40, opcao_id: 'ult' }, barbeiro: { idProfissional: 'bk', apelido: 'Black' } } };
  p = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-27', periodo: 'manha' }), { opcoes: {}, pedido: pedU }, cfg);
  let st2 = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['14:00'] }), resp(500, {})], cfg); // Black so tem a tarde
  assert.deepEqual(st2.reqs, [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: S } }]);
  st2 = g.bvGPasso(st2.st, [ok([{ idProfissional: 'bk', apelido: 'Black' }, { idProfissional: 'b2', apelido: 'Kiel' }])], cfg);
  assert.deepEqual(st2.reqs.map((q) => q.qs.idProfissional), ['b2', 'b2']); // nao consulta o Black de novo
  r = g.bvGPasso(st2.st, [ok({ minutos: 40, horarios: ['09:20', '10:00'] }), resp(500, {})], cfg).final;
  assert.deepEqual(r.resultado.opcoes.map((o) => [o.hora, o.barbeiro]), [['09:20', 'Kiel'], ['10:00', 'Kiel']]);
  assert.match(r.resultado.orientacao, /^Black, o barbeiro de costume do cliente, não tem horário de manha nesse dia: diga isso ao cliente e que os horários da lista são de outros barbeiros/);
  assert.equal(r.efeitos.pedido.barbeiro, undefined); // nao vira escolha do cliente
  // D5 (owner, 17/12): com os proximos dias ligados, a lista dos outros leva por ultimo "Outro dia com Black", com o dia e o periodo da busca
  const rd = g.bvGPasso(st2.st, [ok({ minutos: 40, horarios: ['09:20', '10:00'] }), resp(500, {})], { ...cfg, graces: { outro_dia_dias: 3 } }).final;
  assert.deepEqual(rd.resultado.opcoes, [{ id: '1', hora: '09:20', barbeiro: 'Kiel' }, { id: '2', hora: '10:00', barbeiro: 'Kiel' }, { id: '3', rotulo: 'Outro dia com Black' }]);
  assert.deepEqual(rd.efeitos.opcoes.itens[2].valor, { acao: 'outro_dia', data: '2026-10-27', ag: null, periodo: 'manha', a_partir: null });
  assert.match(rd.resultado.orientacao, /outros barbeiros; o item "Outro dia com Black" da lista busca os próximos dias dele/);
  // 17/11: pediu o barbeiro de sempre as 9h; ele nao tem e outro barbeiro tem as 9h. O horario pedido NAO vai direto ao resumo:
  // a lista e de outro barbeiro, e o cliente tem de aceitar (antes saia "corte com outro barbeiro, posso confirmar?")
  {
    const T9 = '99999999-9999-4999-8999-999999999999';
    const p9 = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-27', hora: '09:00', turno_id: T9 }), { opcoes: {}, pedido: pedU }, cfg);
    let s9 = g.bvGPasso(p9.st, [ok({ minutos: 40, horarios: [] }), resp(500, {})], cfg); // o barbeiro de sempre nao tem nada no dia
    s9 = g.bvGPasso(s9.st, [ok([{ idProfissional: 'bk', apelido: 'Black' }, { idProfissional: 'b2', apelido: 'Kiel' }])], cfg);
    const r9 = g.bvGPasso(s9.st, [ok({ minutos: 40, horarios: ['09:00'] }), resp(500, {})], cfg).final;
    assert.deepEqual(r9.resultado.opcoes.map((o) => [o.hora, o.barbeiro]), [['09:00', 'Kiel']]);
    assert.equal(r9.resultado.horario_pedido_livre, undefined);
    assert.deepEqual({ ...r9.efeitos.pedido.busca, chave: undefined }, { turno: T9, n: 1, livre: null, hora: true, outros: true, chave: undefined });
    const ag9 = (turno) => semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', turno_id: turno }), { opcoes: r9.efeitos.opcoes, pedido: { ...pedU, ...r9.efeitos.pedido } }, cfg)).final.resultado;
    assert.equal(ag9(T9).code, 'cliente_nao_escolheu');
    assert.equal(ag9('88888888-8888-4888-8888-888888888888').aguardando_confirmacao, true); // turno seguinte: ele aceitou
  }
  // habitual com horario: lista dele e segue como sugestao (nao grava como escolha)
  r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['09:20'] }), resp(500, {})], cfg).final;
  assert.deepEqual([r.resultado.opcoes[0].barbeiro, r.efeitos.pedido.barbeiro], ['Black', undefined]);
  // barbeiro escolhido pelo cliente sem horario: fala dele, sem trocar
  p = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-10-27' }), { opcoes: {}, pedido: { ...pedU, barbeiro: { idProfissional: 'bk', apelido: 'Black' } } }, cfg);
  r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: [] }), resp(500, {})], cfg).final;
  assert.match(r.resultado.orientacao, /^Black não tem horário nesse dia/);
}
console.log('graces.test.js melhorias dos atendimentos ok');

// Suite R18 e R21 (2026-11-16): servico pelo nome ou ja escolhido; sem cadastro, quem pede o barbeiro da equipe e transferido na hora
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const inf = { idServico: S, nome: 'Corte Infantil ate 11 anos', preco: 70, minutos: 40, opcao_id: '1' };
  const ofH = { tipo: 'horario', itens: [] }; // depois de ver horarios a oferta nao e mais de servicos
  // o modelo manda o NOME no lugar do id: casa com o servico escolhido
  let n = g.bvGNormalizar({ ...base, operacao: 'listar_barbeiros', id_opcao_servico: 'Corte Infantil ate 11 anos' }, cfg);
  assert.deepEqual([n.ok, n.in.id_opcao_servico, n.in.servico_nome], [true, undefined, 'Corte Infantil ate 11 anos']);
  assert.deepEqual(g.bvGPlano(n.in, { opcoes: ofH, pedido: { servico: inf } }, cfg).reqs[0].qs, { idServico: S });
  // sem id nem nome: usa o servico ja escolhido; sem servico nenhum: pede para escolher
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros' }), { opcoes: ofH, pedido: { servico: inf } }, cfg).reqs[0].qs, { idServico: S });
  assert.equal(g.bvGPlano(entrada({ operacao: 'listar_barbeiros' }), { opcoes: ofH, pedido: {} }, cfg).final.resultado.code, 'servico_nao_escolhido');
  // nome de um servico que nao foi ofertado nem escolhido: nunca troca em silencio
  n = g.bvGNormalizar({ ...base, operacao: 'listar_barbeiros', id_opcao_servico: 'Coloração completa' }, cfg);
  assert.equal(g.bvGPlano(n.in, { opcoes: ofH, pedido: { servico: inf } }, cfg).final.resultado.code, 'opcao_desconhecida');
  // nome casando com um item da oferta de servicos em curso
  const ofS = { tipo: 'servico', itens: [{ id: '2', rotulo: 'corte adulto', valor: { idServico: 'sa', nome: 'corte adulto', preco: 90, minutos: 40 } }] };
  n = g.bvGNormalizar({ ...base, operacao: 'horarios_livres', id_opcao_servico: 'Corte Adulto', qualquer: true, data: '2026-10-27' }, cfg);
  assert.deepEqual(g.bvGPlano(n.in, { opcoes: ofS, pedido: { servico: inf } }, cfg).reqs[0].qs, { idServico: 'sa' });
  // transferir: sem cadastro tambem transfere direto (owner 10/12)
  const aberto2 = { ...cfg, cadastroLiberado: true };
  assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: { cliente_sem_cadastro: true } }, aberto2).final.resultado.code, 'encaminhar_equipe');
  assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: { cliente_sem_cadastro: true } }, cfg).final.resultado.code, 'encaminhar_equipe');
  assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: { idCliente: 'c1', cliente_sem_cadastro: false } }, aberto2).final.resultado.code, 'encaminhar_equipe');
}
console.log('graces.test.js servico pelo nome ok');

// Quem tem horario, em frase pronta (suite R18, 2026-11-16)
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const bs = [{ opcao_id: '1', idProfissional: 'bk', apelido: 'Kiel' }, { opcao_id: '2', idProfissional: 'br', apelido: 'Rodrigo' }, { opcao_id: '3', idProfissional: 'bp', apelido: 'Pedro' }, { opcao_id: '4', idProfissional: 'bb', apelido: 'Black' }];
  const ped = { servico: { idServico: S, nome: 'Corte Infantil', opcao_id: '1' }, barbeiros: bs };
  const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-10-27', sinais: IDADE }), { opcoes: {}, pedido: ped }, cfg);
  const grade = (hs) => ok({ minutos: 40, horarios: hs });
  const r = g.bvGPasso(p.st, [grade(['09:20', '12:00']), grade(['11:20', '12:00', '12:40']), grade(['16:00']), grade([]), resp(500, {}), resp(500, {}), resp(500, {}), resp(500, {})], cfg).final.resultado;
  assert.equal(r.quem_tem_horario, 'Kiel a partir de 09:20; Rodrigo a partir de 11:20; Pedro a partir de 16:00 (só esse horário); Black sem horário');
  assert.deepEqual(r.opcoes.filter((o) => o.barbeiro === 'Rodrigo').map((o) => o.hora), ['11:20', '12:40']); // a lista mostra um barbeiro por horario
  assert.match(r.orientacao, /use quem_tem_horario como está/);
}
console.log('graces.test.js quem tem horario ok');

// Remarcacao com a lista de qualquer barbeiro (suite R8, 2026-11-16): a ferramenta diz que a lista nao e do barbeiro do agendamento
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const agT = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-23T10:00:00', idServico: S, servico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE' };
  let p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '1', data: '2026-10-27' }), { opcoes: {}, pedido: { agendamentos: [agT] } }, cfg);
  p = g.bvGPasso(p.st, [ok([{ idProfissional: 'b1', apelido: 'Kiel' }])], cfg);
  const r = g.bvGPasso(p.st, [ok({ minutos: 40, horarios: ['10:00'] }), resp(500, {})], cfg).final.resultado;
  assert.match(r.orientacao, /^os horários da lista são de qualquer barbeiro, não do barbeiro do agendamento: não diga que a remarcação mantém o barbeiro/);
}
console.log('graces.test.js remarcacao com qualquer barbeiro ok');

// Motivos de transferir_atendimento (itens 7 e 9, 2026-11-16)
{
  const aberto = { ...cfg, cadastroLiberado: true, textos: { encaminhar_equipe: 'Vou passar para a equipe.' } };
  const novo = { pedido: { cliente_sem_cadastro: true } };
  const t = (motivo, ctx, extra = {}) => g.bvGPlano(entrada({ operacao: 'transferir_atendimento', ...(motivo ? { motivo } : {}), ...extra }), ctx || novo, aberto).final;
  // owner 10/12: sem cadastro transfere na hora (equipe cadastra), no primeiro turno e sem marca de cadastro
  for (const mot of [undefined, 'barbeiro_equipe']) {
    const r = t(mot);
    assert.equal(r.resultado.code, 'encaminhar_equipe');
    assert.equal(r.efeitos.pedido.handoff, true);
    assert.equal(r.efeitos.falha.motivo, 'encaminhar_equipe|barbeiro_equipe'); // sem prova do codigo: nao grava barbeiro_humano (M14)
  }
  const pi = g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), { pedido: {} }, aberto);
  assert.equal('sem_cadastro_desde' in g.bvGPasso(pi.st, [ok([])], aberto).final.efeitos.pedido, false);
  // pediu o numero num turno anterior, e a resposta do cliente chegou depois do pedido (07/12: a marca guarda o motivo e a hora)
  const jaPediu = { pedido: { cliente_sem_cadastro: true, pediu_numero: { turno: '99999999-9999-4999-8999-999999999999', motivo: 'ja_cliente', em: '2026-12-07T16:20:00.000Z' } } };
  const depois = { sinais: JSON.stringify({ recebida_min: '2026-12-07T16:21:00.000Z', corrida: false, pediu_equipe: true }) };
  for (const m of ['ja_cliente', 'pediu_pessoa', 'atraso', 'nao_resolvi']) { // esses vao direto, mesmo sem cadastro (nao_resolvi: com o pedido da equipe)
    const r = t(m, m === 'ja_cliente' ? jaPediu : undefined, depois);
    assert.equal(r.resultado.code, 'encaminhar_equipe');
    assert.equal(r.efeitos.pedido.handoff, true);
    assert.equal(r.efeitos.falha.motivo, 'encaminhar_equipe|' + m);
  }
  const base = t('pediu_pessoa').resultado.texto; // texto de encaminhamento do config, sem frase de abertura
  assert.equal(base, 'Vou passar para a equipe.');
  assert.equal(t('ja_cliente', jaPediu, depois).resultado.texto, 'Como você já é cliente, seu cadastro deve estar com outro número. ' + base);
  // primeira chamada: pede o contato pelo numero do cadastro; no mesmo turno continua recusando; no turno seguinte transfere
  const p1 = t('ja_cliente');
  assert.equal(p1.resultado.code, 'peca_o_numero_do_cadastro');
  assert.ok(p1.efeitos.pedido.pediu_numero);
  assert.match(p1.resultado.texto, /^Como você já é cliente, seu cadastro deve estar com outro número\. Você consegue me chamar pelo número que está no cadastro\?/);
  assert.equal(p1.efeitos.pedido.handoff, undefined); // ainda nao transferiu
  assert.equal(t('outra_pessoa', { pedido: { idCliente: 'c1', pediu_numero: p1.efeitos.pedido.pediu_numero } }).resultado.code, 'peca_o_numero_do_cadastro');
  assert.equal(t('outra_pessoa', { pedido: { idCliente: 'c1', pediu_numero: { ...jaPediu.pedido.pediu_numero, motivo: 'outra_pessoa' } } }, depois).resultado.code, 'encaminhar_equipe');
  assert.equal(t('atraso').resultado.texto, 'Entendi! Quem confirma isso é a equipe. ' + base);
  assert.equal(t('nao_resolvi', undefined, depois).resultado.texto, base);
  assert.equal(t('qualquer coisa', undefined, depois).efeitos.falha.motivo, 'encaminhar_equipe|nao_resolvi'); // valor desconhecido
  assert.equal(t('qualquer coisa').efeitos.falha.motivo, 'transferir_sem_sinal|nao_resolvi'); // e sem sinal nao transfere
  assert.equal(t(null, { pedido: {} }).efeitos.falha.motivo, 'encaminhar_equipe|barbeiro_equipe'); // sem motivo e sem prova: transfere, mas o motivo e o da palavra do modelo
  // M14 (10/12): barbeiro_humano (o vigia deixa a conversa na fila humana) so com prova do codigo: cliente do barbeiro da equipe ou fala que o cita
  const ch = { ...aberto, humanos: [{ id: 'jay', nome: 'Jayme', apelidos: ['Jaime'] }] };
  const mh = (ctx, extra) => g.bvGPlano(g.bvGNormalizar({ contato_id: '7', telefone: '+5511999998888', turno_id: T2, ambiente: 'integracao', operacao: 'transferir_atendimento', motivo: 'barbeiro_equipe', ...extra }, ch).in, ctx, ch).final.efeitos.falha.motivo;
  assert.equal(mh({ pedido: { idCliente: 'c1', ultimo: { humano: 'Jayme' } } }), 'encaminhar_equipe|barbeiro_humano');
  assert.equal(mh({ pedido: { idCliente: 'c1' } }, { texto_cliente: 'quero cortar com o Jaime' }), 'encaminhar_equipe|barbeiro_humano');
  assert.equal(mh({ pedido: { idCliente: 'c1' } }, { texto_cliente: 'quero falar com alguem' }), 'encaminhar_equipe|barbeiro_equipe');
  assert.equal(mh({ pedido: { idCliente: 'c1' } }), 'encaminhar_equipe|barbeiro_equipe');
  // G-d (16/12): o fluxo (ramo Limite?) so manda barbeiro_equipe com a prova dele, o "Remarcar" de agendamento do barbeiro (bvRemarcarDaEquipe)
  assert.equal(mh({ pedido: { idCliente: 'c1' } }, { sinais: JSON.stringify({ origem: 'fluxo' }) }), 'encaminhar_equipe|barbeiro_humano');
  assert.equal(mh({ pedido: { idCliente: 'c1' } }, { sinais: JSON.stringify({ origem: 'modelo' }) }), 'encaminhar_equipe|barbeiro_equipe');
}
console.log('graces.test.js motivos de transferencia ok');

// Transferencia com sinal (plano de 07/12, frente F1; casos reais de PROD, sem nome nem telefone). Os sinais saem da funcao real do
// Preparar (bvSinaisTurno) e chegam como o fluxo os manda (JSON no campo sinais).
{
  const ag = require('../workflows/shared/agente.js');
  const pc = { ...cfg, textos: { encaminhar_equipe: 'A equipe continua por aqui.' } };
  const tr = (o, ctx) => g.bvGPlano(entrada({ operacao: 'transferir_atendimento', ...o }), { pedido: { idCliente: 'c1' }, agora_ms: Date.parse('2026-12-07T16:20:00.000Z'), ...ctx }, pc).final;
  const passou = (f) => [f.resultado.code, !!f.efeitos.handoff, !!(f.efeitos.pedido || {}).handoff];
  const it = (conteudo, em) => ({ tipo: 'texto', conteudo, recebida_em: em });
  // C1, 175724 (pai e filho): a pergunta do horario saiu com a lista de um servico e o cliente tocou no item duas vezes; o laco em codigo
  // estava desligado pelo toque e quem transferiu foi o modelo (nao_resolvi), pela regra "Sem laço" do prompt
  const of = { tipo: 'servico', em: '2026-12-07T18:10:00.000Z', itens: [{ id: '1', rotulo: 'Corte adulto', valor: {} }] };
  const hist = [
    { direcao: 'saida', tipo: 'lista', conteudo: 'Qual horário fica melhor para vocês hoje?', criado_em: '2026-12-07T18:10:05.000Z' },
    { direcao: 'entrada', tipo: 'texto', conteudo: 'Corte adulto', criado_em: '2026-12-07T18:11:00.000Z' },
    { direcao: 'saida', tipo: 'texto', conteudo: 'Qual horário fica melhor para vocês hoje?', criado_em: '2026-12-07T18:11:20.000Z' },
  ];
  const sToque = ag.bvSinaisTurno({ itens: [it('Corte adulto', '2026-12-07T18:12:00.000Z')], hist, opcoes: of, fala: 'Corte adulto', retorno: false });
  assert.deepEqual([sToque.toque_com_id, sToque.laco_ativo, sToque.oferta_equipe_aceita, sToque.pediu_equipe], [true, false, false, false]);
  const semSinal = tr({ motivo: 'nao_resolvi', sinais: JSON.stringify(sToque) });
  assert.deepEqual(passou(semSinal), ['ofereca_a_equipe', false, false]);
  assert.match(semSinal.resultado.orientacao, /^não transferiu: .*pergunte se ele quer que você passe para a equipe e só transfira se ele aceitar\. Se o motivo é outro da ferramenta \(barbeiro que só a equipe agenda: barbeiro_equipe\), chame de novo com ele$/);
  assert.deepEqual(semSinal.efeitos.falha, { motivo: 'transferir_sem_sinal|nao_resolvi', operacao: 'transferir_atendimento', code: 'ofereca_a_equipe', status: 0, trace: null }); // so codigos
  assert.deepEqual(passou(tr({ motivo: 'nao_resolvi' })), ['ofereca_a_equipe', false, false]); // sem sinais (campo ausente) tambem nao
  // cada sinal libera, e o ramo do laco e do limite (origem fluxo) sempre
  for (const k of ['laco_ativo', 'oferta_equipe_aceita', 'pediu_equipe']) assert.deepEqual(passou(tr({ motivo: 'nao_resolvi', sinais: JSON.stringify({ ...sToque, [k]: true }) })), ['encaminhar_equipe', true, true], k);
  assert.deepEqual(passou(tr({ motivo: 'nao_resolvi', sinais: JSON.stringify({ ...sToque, origem: 'fluxo' }) })), ['encaminhar_equipe', true, true]);
  // 175690: "Poderia me contatar com a equipe?" nao passa no bvPediuPessoa (vai ao modelo), mas o sinal acende e a transferencia sai
  const fEq = 'Poderia me contatar com a equipe?';
  assert.equal(ag.bvPediuPessoa(fEq), false);
  const sEq = ag.bvSinaisTurno({ itens: [it(fEq, '2026-12-07T13:31:00.000Z')], hist: [], opcoes: null, fala: fEq, retorno: false });
  for (const m of ['nao_resolvi', 'pediu_pessoa']) assert.deepEqual(passou(tr({ motivo: m, sinais: JSON.stringify(sEq) })), ['encaminhar_equipe', true, true], m);
  // irritacao (R30): a equipe oferecida em pergunta e aceita com outras palavras
  const hOf = [{ direcao: 'saida', tipo: 'texto', conteudo: 'Desculpa pela confusão! Quer que eu passe para a equipe?', criado_em: '2026-12-07T13:30:00.000Z' }];
  assert.deepEqual(passou(tr({ motivo: 'nao_resolvi', sinais: JSON.stringify(ag.bvSinaisTurno({ itens: [it('pode passar', '2026-12-07T13:31:00.000Z')], hist: hOf, opcoes: null, fala: 'pode passar', retorno: false })) })), ['encaminhar_equipe', true, true]);
  // os outros motivos seguem como estavam, sem sinal: o barbeiro da equipe (tambem com o motivo vazio), pedido de pessoa, atraso e pacote
  for (const m of ['barbeiro_equipe', 'pediu_pessoa', 'atraso', 'pacote', undefined]) assert.deepEqual(passou(tr(m ? { motivo: m } : {})), ['encaminhar_equipe', true, true], String(m));

  // C2, pedido do numero do cadastro: a marca guarda turno, motivo e hora
  const p1 = tr({ motivo: 'outra_pessoa', turno_id: T1 });
  assert.equal(p1.resultado.code, 'peca_o_numero_do_cadastro');
  assert.deepEqual(p1.efeitos.pedido.pediu_numero, { turno: T1, motivo: 'outra_pessoa', em: '2026-12-07T16:20:00.000Z' });
  const marca = { pedido: { idCliente: 'c1', pediu_numero: p1.efeitos.pedido.pediu_numero } };
  const sinais = (o) => JSON.stringify({ recebida_min: '2026-12-07T16:21:00.000Z', corrida: false, ...o });
  assert.equal(tr({ motivo: 'outra_pessoa', turno_id: T1, sinais: sinais() }, marca).resultado.code, 'peca_o_numero_do_cadastro'); // mesmo turno: ainda pede
  assert.deepEqual(passou(tr({ motivo: 'outra_pessoa', sinais: sinais() }, marca)), ['encaminhar_equipe', true, true]); // respondeu depois do pedido
  // 175681: a segunda mensagem chegou antes de a resposta com o pedido ser gravada (corrida) e contou como resposta
  assert.equal(tr({ motivo: 'outra_pessoa', sinais: sinais({ corrida: true }) }, marca).resultado.code, 'peca_o_numero_do_cadastro');
  assert.equal(tr({ motivo: 'outra_pessoa', sinais: sinais({ recebida_min: '2026-12-07T16:19:50.000Z' }) }, marca).resultado.code, 'peca_o_numero_do_cadastro'); // chegou antes do pedido
  assert.equal(tr({ motivo: 'outra_pessoa' }, marca).resultado.code, 'peca_o_numero_do_cadastro'); // sem sinais: nada prova a resposta
  // 174158, 13:27: a marca da manha (outra_pessoa) fez o ja_cliente da tarde transferir na primeira chamada; agora pede o numero
  const tarde = tr({ motivo: 'ja_cliente', sinais: sinais({ recebida_min: '2026-12-07T16:27:00.000Z' }) }, marca);
  assert.equal(tarde.resultado.code, 'peca_o_numero_do_cadastro');
  assert.equal(tarde.efeitos.pedido.pediu_numero.motivo, 'ja_cliente');
  // marca em texto (anterior a esta versao): pedido sem resposta, entao pede de novo e grava a marca nova
  const velha = tr({ motivo: 'ja_cliente', sinais: sinais() }, { pedido: { idCliente: 'c1', pediu_numero: T1 } });
  assert.deepEqual([velha.resultado.code, velha.efeitos.pedido.pediu_numero.turno], ['peca_o_numero_do_cadastro', T2]);
  assert.equal(tr({ motivo: 'ja_cliente', sinais: sinais() }, { pedido: { idCliente: 'c1', pediu_numero: null } }).resultado.code, 'peca_o_numero_do_cadastro'); // apagada pela escrita
  // revisao da F1: a transferencia apaga a marca. A equipe atende e devolve (o Sessao tira so o handoff) e, na mesma sessao, as 19:30, o
  // cliente pede horario para outro familiar com cadastro em outro numero: pede o numero de novo em vez de transferir na primeira chamada
  const foi = tr({ motivo: 'outra_pessoa', sinais: sinais() }, marca);
  assert.deepEqual([...passou(foi), foi.efeitos.pedido.pediu_numero], ['encaminhar_equipe', true, true, null]);
  const { handoff: _h, ...devolvido } = { ...marca.pedido, ...foi.efeitos.pedido }; // conversas.pedido || efeitos, menos o handoff
  const T3 = '33333333-3333-4333-8333-333333333333';
  const noite = tr({ motivo: 'outra_pessoa', turno_id: T3, sinais: sinais({ recebida_min: '2026-12-07T19:30:00.000Z' }) }, { pedido: devolvido });
  assert.deepEqual([noite.resultado.code, noite.efeitos.pedido.pediu_numero.turno], ['peca_o_numero_do_cadastro', T3]);

  // C6, 173886: "sim" ao resumo pendente + "altera o de 22/12 para 29/12" (agendamento com o barbeiro da equipe); o modelo chamou a
  // transferencia sem motivo e sem executar o sim. Agora ela espera a proposta, uma vez por turno.
  const pend = { pendente: { acao: 'agendar', dados: {}, mesmo_turno: false } };
  const fSim = 'sim altera o de 22/12 para 29/12';
  const r1 = tr({ texto_cliente: fSim }, pend);
  assert.deepEqual(passou(r1), ['confira_a_proposta', false, false]);
  // a recusa nao afirma a confirmacao (o sim da fase 2 e condicao necessaria, nao suficiente): o modelo julga, e o nao vira a 2a chamada
  assert.match(r1.resultado.orientacao, /^ainda não transferiu: há uma confirmação pendente \(linha "Confirmação pendente" do contexto\) e a mensagem do cliente pode ser o sim a ela\. Se a mensagem aceita o resumo, chame primeiro agendar só com o proposta_id dessa linha e depois esta ferramenta de novo, com o mesmo motivo; .*Se ela não aceita o resumo \(.*\), não chame agendar: chame esta ferramenta de novo agora, com o mesmo motivo, que ela transfere/);
  assert.doesNotMatch(r1.resultado.orientacao, /acabou de confirmar/);
  assert.equal(r1.efeitos.pedido.transferir_depois, T2);
  assert.deepEqual(r1.efeitos.falha, { motivo: 'transferir_depois_da_proposta|barbeiro_equipe', operacao: 'transferir_atendimento', code: 'confira_a_proposta', status: 0, trace: null }); // so codigos
  // segunda chamada do turno (a proposta foi executada e saiu da pendencia, ou a execucao nao andou): transfere
  assert.deepEqual(passou(tr({ texto_cliente: fSim }, { ...pend, pedido: { idCliente: 'c1', transferir_depois: T2 } })), ['encaminhar_equipe', true, true]);
  assert.deepEqual(passou(tr({ texto_cliente: fSim }, { pedido: { idCliente: 'c1' }, pendente: null })), ['encaminhar_equipe', true, true]);
  // r56: "sim" junto com o pedido da equipe sobre pagamento
  assert.equal(tr({ motivo: 'pediu_pessoa', texto_cliente: 'Sim, e queria falar com o atendente sobre pagamento' }, pend).resultado.code, 'confira_a_proposta');
  // sem confirmacao, proposta do proprio turno, do fluxo, sim que cruzou com a resposta, ou a fala que so cita cancelar: transfere como antes
  for (const [o, ctx] of [[{ texto_cliente: 'altera o de 22/12 para 29/12' }, pend], [{ texto_cliente: fSim }, { pendente: { ...pend.pendente, mesmo_turno: true } }],
    [{ texto_cliente: fSim, sinais: '{"origem":"fluxo"}' }, pend], [{ texto_cliente: fSim, sinais: '{"corrida":true}' }, pend], [{ texto_cliente: 'pode cancelar o de quinta' }, pend], [{ texto_cliente: 'sim, mas espera' }, pend]]) {
    assert.deepEqual(passou(tr(o, ctx)), ['encaminhar_equipe', true, true], JSON.stringify(o));
  }
  // Revisao independente da F1 (07/12): falas que passam no sim da fase 2 sem aceitar o resumo, com os sinais da funcao real. A primeira
  // chamada nao afirma a confirmacao (o modelo julga) e a segunda do turno transfere; nenhuma cai no ramo Limite? (bvPediuPessoa)
  const hRes = [{ direcao: 'saida', tipo: 'texto', conteudo: 'Corte adulto, terça, 08/12, às 10:00, R$ 85. Posso confirmar?', criado_em: '2026-12-07T16:19:00.000Z' }];
  const comSinais = (fala, hist, motivo) => ({ motivo, texto_cliente: fala, sinais: JSON.stringify(ag.bvSinaisTurno({ itens: [it(fala, '2026-12-07T16:21:00.000Z')], hist, opcoes: null, fala, retorno: false })) });
  for (const fala of ['antes de confirmar, quero falar com um atendente', 'tá caro, pode chamar o gerente?', 'pode me passar pra alguém? tenho dúvida no preço',
    'quero falar com alguém sobre o valor antes', 'beleza, mas quero falar com a equipe sobre o preço antes de fechar']) {
    assert.equal(ag.bvPediuPessoa(fala), false, fala);
    const o = comSinais(fala, hRes, 'pediu_pessoa'), r = tr(o, pend);
    assert.equal(r.resultado.code, 'confira_a_proposta', fala);
    assert.doesNotMatch(r.resultado.orientacao, /acabou de confirmar/, fala);
    assert.deepEqual(passou(tr(o, { ...pend, pedido: { idCliente: 'c1', transferir_depois: T2 } })), ['encaminhar_equipe', true, true], fala);
  }
  // resumo, "não, tá errado, você não entende", a oferta da equipe em pergunta e o "sim": o sim responde a oferta e transfere direto
  const hOfRes = [...hRes, { direcao: 'entrada', tipo: 'texto', conteudo: 'não, tá errado, você não entende', criado_em: '2026-12-07T16:19:30.000Z' },
    { direcao: 'saida', tipo: 'texto', conteudo: 'Desculpa! Quer que eu passe para a equipe?', criado_em: '2026-12-07T16:20:00.000Z' }];
  for (const m of ['nao_resolvi', 'pediu_pessoa']) assert.deepEqual(passou(tr(comSinais('sim', hOfRes, m), pend)), ['encaminhar_equipe', true, true], m);
  // proposta de cancelar: a regra da fase 2 (o cancelamento dito; o sim so na proposta da pergunta direta, sim_basta), e a ferramenta
  // indicada e o cancelar. O sim a lista "Remarcar / Cancelar mesmo" nao cancela, entao a transferencia sai e a proposta fica pendente
  const pc2 = { pendente: { acao: 'cancelar', dados: {}, mesmo_turno: false } };
  assert.match(tr({ texto_cliente: 'cancela sim, e quero falar com a equipe' }, pc2).resultado.orientacao, /chame primeiro cancelar só com o proposta_id/);
  assert.equal(tr({ texto_cliente: 'sim, e quero falar com a equipe' }, pc2).resultado.code, 'encaminhar_equipe');
  assert.equal(tr({ texto_cliente: 'sim, e quero falar com a equipe' }, { pendente: { ...pc2.pendente, dados: { sim_basta: true } } }).resultado.code, 'confira_a_proposta');
  assert.match(tr({ texto_cliente: 'sim' }, { pendente: { acao: 'reagendar', dados: {}, mesmo_turno: false } }).resultado.orientacao, /chame primeiro reagendar só com o proposta_id/);
  // o que a fala confirma e derivado (nao entra de fora) e a fala nao segue para o plano
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'transferir_atendimento', confirma: { outra: true } }, cfg).resultado.code, 'campo_desconhecido');
  const n = entrada({ operacao: 'transferir_atendimento', texto_cliente: fSim });
  assert.deepEqual([n.texto_cliente, n.confirma], [undefined, { cancelar_dito: false, cancelar: true, outra: true }]);
  assert.equal(entrada({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: fSim }).confirma, undefined);
  // P8a (regra do sim num lugar so, 08/12): a trava confira_a_proposta segura a transferencia exatamente quando a fase 2 aceitaria a fala
  // pela ferramenta que a trava manda chamar (cancelar na proposta de cancelar; reagendar na de reagendar; agendar nas demais). Aqui a
  // fase 2 e a real: bvGNormalizar da ferramenta, a reivindicacao pelas acoes (como o no Contexto) e o plano com a proposta. Aceitou =
  // chegou a pedir a agenda (reqs). Fala vazia fica de fora: sem texto_cliente a chamada e direta (toque), outro caminho.
  const PPX = '55555555-5555-4555-8555-555555555555', dX = { idCliente: 'c1', idServico: 'S1', servico: 'corte adulto', idProfissional: 'b1', barbeiro: 'Pedro', data: '2026-12-20', hora: '10:00' };
  const cX = { idAgenda: 'a1', horaInicio: '2026-12-18T10:00:00', servico: 'corte adulto', idCliente: 'c1' };
  const TIPOS_SIM = [['agendar', dX], ['agendar_conjunto', { idCliente: 'c1', itens: [{ ...dX, ordem: 1 }, { ...dX, ordem: 2, hora: '10:40' }] }], ['trocar_servico', { ...dX, antigo: cX }],
    ['reagendar', { ...dX, idAgenda: 'a1', horaInicio: '2026-12-18T10:00:00' }], ['cancelar', cX], ['cancelar', { ...cX, sim_basta: true }], ['cancelar_conjunto', { itens: [cX, { ...cX, idAgenda: 'a2' }] }],
    ['cancelar_conjunto', { itens: [cX], sim_basta: true }]];
  const aceitaNaFase2 = (acao, dados, fala) => {
    const ferr = /^cancelar/.test(acao) ? 'cancelar' : acao === 'reagendar' ? 'reagendar' : 'agendar';
    const n = g.bvGNormalizar({ ...base, operacao: ferr, proposta_id: PPX, texto_cliente: fala }, pc);
    if (!n.ok || !n.in.acoes.split(',').includes(acao)) return false; // recusada pela fala, ou proposta nao reivindicada (fica pendente)
    return !!g.bvGPlano(n.in, { pedido: { idCliente: 'c1' }, proposta: { id: PPX, acao, dados } }, pc).reqs;
  };
  const NUCLEOS = ['sim', 'pode', 'ok', 'isso', '👍', 'confirma', 'pode confirmar', 'pode ser', 'cancela', 'pode cancelar', 'desmarca', 'Cancelar mesmo', 'não quero cancelar', 'não', 'remarcar', 'quero remarcar',
    'marca', 'pode marcar', 'agenda outro', 'ok, segunda então', 'pode ser às 20', '20:00', 'tá caro', 'espera', 'como faço pra cancelar?', 'cancelou?', 'cancela o de quinta', 'o outro já foi cancelado', 'quero falar com a equipe', 'obrigado', '(sem texto)'];
  const FALAS = [...NUCLEOS];
  for (const a of NUCLEOS) for (const b of NUCLEOS) for (const j of [' ', ', ', ' e ', ', mas ']) FALAS.push(a + j + b);
  let segura = 0, divergencias = [];
  for (const [acao, dados] of TIPOS_SIM) {
    for (const fala of FALAS) {
      const trava = tr({ texto_cliente: fala }, { pendente: { acao, dados, mesmo_turno: false } }).resultado.code === 'confira_a_proposta';
      if (trava) segura++;
      if (trava !== aceitaNaFase2(acao, dados, fala)) divergencias.push(`${acao}${dados.sim_basta ? '+sim_basta' : ''}: ${fala}`);
    }
  }
  assert.deepEqual(divergencias, []);
  assert.ok(segura > 500, 'o conjunto tem de exercer a trava dos dois lados'); // nao vale uma paridade vazia
  // Diferencial (P8a): as expressoes de antes da extracao, copiadas como estavam, contra a regra unica, nas mesmas falas e propostas
  const antes = {
    confirma: (t) => ({ cancelar_dito: g.bvgConfirmou(t, 'cancelar', true), cancelar: g.bvgConfirmou(t, 'cancelar'), outra: g.bvgConfirmou(t, 'agendar') && !g.bvgCancelarSemSimAntes(t) }),
    soSim: (t) => !g.bvgConfirmou(t, 'cancelar', true),
    chave: (pend, canc) => (canc ? ((pend.dados || {}).sim_basta ? 'cancelar' : 'cancelar_dito') : 'outra'),
  };
  for (const fala of FALAS) {
    const n = g.bvGNormalizar({ ...base, operacao: 'transferir_atendimento', texto_cliente: fala }, pc), c = g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PPX, texto_cliente: fala }, pc);
    assert.deepEqual(n.in.confirma, antes.confirma(fala), fala);
    for (const t of ['cancelar_dito', 'cancelar', 'outra']) assert.equal(g.bvgFalaConfirma(fala, t), n.in.confirma[t], `${t}: ${fala}`);
    if (c.ok) assert.equal(c.in.confirma.cancelar_dito === false, antes.soSim(fala), fala); // so_sim de antes
  }
  for (const [acao, dados] of [...TIPOS_SIM, ['cancelar', undefined], ['agendar', undefined], ['reagendar', {}], ['cancelar_conjunto', {}]]) {
    assert.equal(g.bvgChaveConfirma({ acao, dados }), antes.chave({ acao, dados }, /^cancelar/.test(acao)), acao);
  }
  assert.equal(g.bvgChaveConfirma(null), 'outra');
  console.log('graces.test.js transferencia com sinal ok');

  // Duas pessoas ou mais (D1 e D2, owner 08/12: o agente marca todas no cadastro de quem escreve; nao transfere). A prova da fala
  // (cita_duas_pessoas, do fluxo, em duas camadas de parentes) nao autoriza transferir: so o sinal do fluxo (pediu_equipe, laco, oferta aceita)
  const fPai = 'Oi! Quero marcar pra mim e pro meu filho amanhã à tarde: cabelo e barba pra mim e corte juvenil pra ele, pode ser com qualquer barbeiro';
  const sinaisDe = (fala) => JSON.stringify(ag.bvSinaisTurno({ itens: [it(fala, '2026-12-08T18:05:00.000Z')], hist: [], opcoes: null, fala, retorno: false }));
  const recusaDuas = (r) => assert.deepEqual([passou(r), r.efeitos.falha], [['marque_por_este_numero', false, false], { motivo: 'transferir_sem_sinal|duas_pessoas', operacao: 'transferir_atendimento', code: 'marque_por_este_numero', status: 0, trace: null }]); // so codigos
  const devem = [fPai, 'Cabelo + barba do pai e corte do filho, hoje', 'eu e minha filha, corte pros dois', 'corte pro meu filho e pra mim, sábado',
    'meu filho e eu, amanhã de manhã', 'pro meu sobrinho, pra mim também', 'pai e filho, hoje à tarde', 'corte pro filho e pro pai',
    // camada estendida (D2): parentes novos, plurais, "N cadeiras", "N pessoas", "para os N", par ligado
    'os meus filhos 2 cadeiras', 'para meu marido e meu filho', 'para os 3, vc tem horário?', 'meus dois filhos', 'pro meu filho e pro meu sobrinho',
    'horário para 3 pessoas', 'pros 3', 'corte pra minha esposa + meu filho', 'eu e meu marido amanhã', 'pro meu enteado e meu filho', 'meu filho de 8 e o de 12',
    'queria horário pros meus netos', 'meu marido e meu filho, sexta à tarde', 'preciso de duas cadeiras amanhã', 'tem horário para os dois?',
    // D9 (10/12): "nos dois" sem acento e colega com "dele/dela"
    'nós dois, amanhã à tarde', 'meu filho e o amigo dele, sábado', 'pra nós dois', 'nós 2', 'nós dois amanhã à tarde', 'pra nós dois às 15h', 'meu filho e um amigo',
    'nós dois queremos cortar amanhã', 'nós dois às 15h', 'nós dois podemos ir amanhã?', 'nós dois vamos cortar', 'nós dois mais tarde', 'nós dois juntos', 'Nós 3 queremos horário', 'nos dois queremos cortar amanhã', 'nos dois às 15h', 'meu filho e o amiguinho dele', 'meu filho e o colega dele', 'meu filho e o priminho', 'meu filho e o irmãozinho dele',
    'minha filha e a amiga dela', 'meu filho e o primo dele', 'meu filho e o irmão dele',
    // G-a (16/12): com numero antes, criancas e pedido (PROD 15/12: "2 crianças" virou um agendamento so)
    '2 crianças', 'tem horário pra duas crianças hoje?', '3 meninos amanhã',
    'Oi! Queria marcar corte juvenil pro meu filho e o amigo dele amanhã à tarde, um corte pra cada, pode ser com qualquer barbeiro'];
  for (const fala of devem) {
    assert.equal(entrada({ operacao: 'transferir_atendimento', texto_cliente: fala }).cita_duas_pessoas, true, fala);
    recusaDuas(tr({ motivo: 'duas_pessoas', texto_cliente: fala, sinais: sinaisDe(fala) })); // com a prova e sem sinal: orienta a marcar, nao transfere
  }
  // nao podem disparar: uma pessoa so, dependente com acompanhante, cumprimento no plural, contagem que nao e de gente
  const nao = ['pro meu filho', 'meu filho tem 3 anos', 'corte do meu filho e barba', 'pro meu filho, a mãe dele leva', 'meu filho e o pai dele vão aí',
    'pro meu filho e minha esposa leva ele', 'é pro meu neto, filho da minha filha', 'bom dia meninas, queria um horário pro meu filho', 'boa tarde meninos, tem horário hoje?',
    'quero remarcar os 3 agendamentos', 'pode cancelar os 3', 'nos 3 próximos sábados', 'quais os 3 primeiros dígitos?', 'os 3 serviços', 'pode ser às 3',
    'Queria marcar pro meu filho de 10 anos', 'Eu queria marcar pro meu filho', 'queria marcar pra mim um horário pro meu filho', 'meu filho e eu levo ele',
    'pro meu filho às duas', 'quero cabelo pra mim e barba', 'pro meu filho, sou a mãe dele', 'Fui indicado pelo Marcos, pedi pra ele marcar pra mim', 'o marido da minha amiga me indicou',
    'nos dois últimos horários', 'nos dois mesmos horários', 'pro meu filho e o irmão dele leva ele', 'meu filho e o irmão dele vai levar', 'pro meu sobrinho e o primo dele traz ele', 'meu filho e o amigo dele vai levar ele', 'eu e você', 'meu filho', 'pode ser nos dois dias', 'nos dois horários', 'nos dois primeiros horários',
    'tenho duas crianças', 'nos 20 de dezembro', 'meu filho e a mãe dele', 'meu filho e o tio dele', 'meu filho e o avô dele', 'meu filho e o amigo vai levar', 'tenho um filho e uma filha', 'o amigo do meu filho'];
  // lacunas conhecidas (D9, 10/12), fixadas como estao: a prova nao dispara; quem decide e o modelo e a barreira so orienta.
  // Se a prova passar a cobrir, mover para `devem`
  const lacunas = ['eu e um amigo, sábado', 'meu filho e os amigos dele', 'meu filho e o coleguinha dele'];
  for (const fala of [...nao, ...lacunas]) assert.equal(entrada({ operacao: 'transferir_atendimento', texto_cliente: fala }).cita_duas_pessoas, undefined, fala);
  assert.equal(entrada({ operacao: 'horarios_livres', data: '2026-12-08', qualquer: true, texto_cliente: fPai }).cita_duas_pessoas, undefined); // so a transferencia le a prova
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'transferir_atendimento', motivo: 'duas_pessoas', cita_duas_pessoas: true }, cfg).resultado.code, 'campo_desconhecido'); // derivado, nao entra de fora
  // sem a prova e sem sinal, o motivo sozinho tambem nao transfere; com sinal (pediu a equipe, laco, oferta aceita), transfere como os outros motivos
  recusaDuas(tr({ motivo: 'duas_pessoas', texto_cliente: 'Corte adulto', sinais: JSON.stringify(sToque) }));
  recusaDuas(tr({ motivo: 'duas_pessoas' }));
  const dSin = tr({ motivo: 'duas_pessoas', texto_cliente: 'Corte adulto', sinais: JSON.stringify({ ...sToque, pediu_equipe: true }) });
  assert.deepEqual(passou(dSin), ['encaminhar_equipe', true, true]);
  assert.equal(dSin.resultado.texto, 'A equipe marca os horários juntos por aqui. A equipe continua por aqui.');
  assert.match(dSin.resultado.orientacao, /^a conversa foi transferida para a equipe, que continua por aqui: responda com uma frase que resume o pedido \(o serviço de cada pessoa e o dia e o horário que o cliente disse, sem nome de barbeiro/);
  assert.deepEqual(dSin.efeitos.falha, { motivo: 'encaminhar_equipe|duas_pessoas', operacao: 'transferir_atendimento', code: 'encaminhar_equipe', status: 0, trace: null });
  for (const sin of [{ laco_ativo: true }, { oferta_equipe_aceita: true }, { origem: 'fluxo' }]) assert.equal(tr({ motivo: 'duas_pessoas', texto_cliente: fPai, sinais: JSON.stringify(sin) }).resultado.code, 'encaminhar_equipe', JSON.stringify(sin));
  // recusa: nao afirma cadastro que nao conferiu e nao convida a trocar de motivo; nao_resolvi segue como era
  const rIdent = tr({ motivo: 'duas_pessoas', texto_cliente: fPai, sinais: sinaisDe(fPai) }).resultado.orientacao;
  assert.match(rIdent, /todas no cadastro do titular deste número, sem pedir o número de ninguém/);
  assert.match(rIdent, /horarios_livres com id_opcoes_servicos/);
  assert.match(rIdent, /Não chame esta ferramenta de novo com este motivo antes de uma resposta nova do cliente/);
  assert.doesNotMatch(rIdent, /chame de novo com ele|Se o motivo é outro/);
  const rSem = tr({ motivo: 'duas_pessoas', texto_cliente: fPai, sinais: sinaisDe(fPai) }, { pedido: { idCliente: null, cliente_sem_cadastro: true } }).resultado.orientacao;
  assert.match(rSem, /este número ainda não tem cadastro: o cadastro é o de quem escreve, feito na hora de marcar/);
  assert.doesNotMatch(rSem, /do titular/);
  assert.doesNotMatch(tr({ motivo: 'duas_pessoas', texto_cliente: fPai, sinais: sinaisDe(fPai) }, { pedido: {} }).resultado.orientacao, /do titular/); // nao identificado: nao afirma nenhum cadastro
  const rNr = tr({ motivo: 'nao_resolvi', texto_cliente: fPai, sinais: sinaisDe(fPai) });
  assert.deepEqual([rNr.resultado.code, rNr.efeitos.falha.code], ['ofereca_a_equipe', 'ofereca_a_equipe']);
  assert.match(rNr.resultado.orientacao, /Se o motivo é outro da ferramenta \(barbeiro que só a equipe agenda: barbeiro_equipe\), chame de novo com ele$/);
  assert.doesNotMatch(rNr.resultado.orientacao, /marcadas por aqui|dependente/);
  // barreira da D2: outra_pessoa com a prova de duas pessoas e duas_pessoas (nao pede o numero); sem a prova, segue como hoje (pede o numero)
  const dO = tr({ motivo: 'outra_pessoa', texto_cliente: 'para meu marido e meu filho', sinais: sinaisDe('para meu marido e meu filho') });
  recusaDuas(dO);
  assert.equal(dO.efeitos.pedido, undefined); // nenhuma marca de pediu_numero
  const dO3 = tr({ motivo: 'outra_pessoa', texto_cliente: 'meu filho e o amigo dele, sábado', sinais: sinaisDe('meu filho e o amigo dele, sábado') });
  recusaDuas(dO3);
  assert.equal(dO3.efeitos.pedido, undefined);
  const dO2 = tr({ motivo: 'outra_pessoa', texto_cliente: 'quero marcar pro meu marido', sinais: sinaisDe('quero marcar pro meu marido') });
  assert.equal(dO2.resultado.code, 'peca_o_numero_do_cadastro');
  assert.deepEqual(passou(tr({ motivo: 'outra_pessoa', texto_cliente: 'para meu marido e meu filho', sinais: JSON.stringify({ pediu_equipe: true }) })), ['encaminhar_equipe', true, true]); // com o pedido da equipe, transfere
  // dois servicos de duas pessoas na mesma sequencia (agendar_conjunto): o mesmo servico duas vezes (dois filhos, "juvenil") vale
  {
    const ofJ = { tipo: 'servico', itens: [{ id: '1', rotulo: 'juvenil', valor: { idServico: 's1', nome: 'corte juvenil', preco: 60, minutos: 30 } }, { id: '2', rotulo: 'adulto', valor: { idServico: 's2', nome: 'corte adulto', preco: 85, minutos: 40 } }] };
    for (const ids of [['1', '1'], ['1', '2']]) {
      const pl = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ids, data: '2026-12-09', sinais: IDADE }), { opcoes: ofJ, pedido: { idCliente: 'c1' } }, cfg);
      assert.equal(pl.reqs && pl.reqs.length, 2, ids.join());
    }
  }
  // verificacao adversarial (08/12): vocabulario unico, "pras N" e hora, "os dois" dos servicos, plural solto, esposo e parentes novos
  for (const fala of ['para meu esposo e meu filho', 'eu e meu esposo', 'eu e meu amigo', 'pra mim e meu amigo', 'eu e meu primo', 'eu e meu cunhado', 'eu e meu tio', 'marido e filho, sábado',
    'corte pros meus pais', 'pros meus irmãos amanhã', 'somos 3, tem horário?', 'corte dos meus filhos amanhã', 'pros filhos e pra mim'])
    assert.equal(entrada({ operacao: 'transferir_atendimento', texto_cliente: fala }).cita_duas_pessoas, true, fala);
  for (const fala of ['pode ser pras 3?', 'lá pras 5', 'fica pras 9', 'pras 4.', 'marca pro meu marido pras 3', 'meu marido quer cabelo e barba, os dois, amanhã', 'corte e barba pro meu marido, os dois',
    'meu marido quer os dois serviços', 'minha esposa pediu pra eu marcar os dois', 'tem corte para crianças?', 'os filhos do meu amigo vão', 'meus filhos já cortam aí',
    'vocês cortam cabelo de crianças?', 'obrigada, meus filhos adoraram', 'tenho dois filhos mas hoje é só pro mais velho'])
    assert.equal(entrada({ operacao: 'transferir_atendimento', texto_cliente: fala }).cita_duas_pessoas, undefined, fala);
  // paridade: o que BVG_OUTRA_PESSOA cita (singular) e o que o plural cita esta na lista unica de parentes
  for (const w of ['filho', 'filha', 'sobrinho', 'neta', 'pai', 'irmao', 'amiga', 'amigo', 'prima']) assert.equal(new RegExp(`^${g.BVG_PAR_BASE}$`).test(w), true, w);
  for (const w of ['filhos', 'sobrinhas', 'netos', 'amigos']) assert.equal(new RegExp(`^${g.BVG_PAR_PLURAL}$`).test(w), true, w);
  // ja pediu o numero (turno anterior): a prova no turno seguinte nao desfaz a transferencia prometida
  {
    const pn = { turno: 't0', motivo: 'outra_pessoa', em: '2026-12-08T18:00:00.000Z' };
    const f2 = 'não dá, ele tá viajando com meus filhos e volta sexta';
    const sn = JSON.stringify({ ...sToque, recebida_min: '2026-12-08T18:10:00.000Z' });
    assert.equal(tr({ motivo: 'outra_pessoa', texto_cliente: f2, sinais: sn }, { pedido: { pediu_numero: pn } }).resultado.code, 'encaminhar_equipe');
  }
  // a orientacao da recusa e a regra do prompt dizem os mesmos limites (uma fonte, dois textos)
  {
    const fs = require('fs');
    const LIM = 'Limites: até 3 serviços numa sequência e 3 agendamentos por dia no contato; a partir da quarta pessoa, marque até o limite e diga que a equipe continua o resto.';
    for (const f of ['workflows/shared/graces.js', 'workflows/shared/agente.js']) assert.ok(fs.readFileSync(f, 'utf8').includes(LIM), f);
  }
  // recusa de quem pediu so para o dependente nao diz "duas pessoas ou mais" nem "de cada um"
  assert.doesNotMatch(tr({ motivo: 'duas_pessoas', texto_cliente: 'Queria marcar pro meu filho de 10 anos', sinais: JSON.stringify(sToque) }).resultado.orientacao, /serviço de cada um|duas pessoas ou mais no mesmo pedido/);
  // equivalencia: com frases certas do cabelo e barba (a geracao aleatoria quase so da falso)
  for (const [f, v] of [['quero cabelo e barba', true], ['corte + barba amanhã', true], ['barba e cabelo', true], ['cabelo e barba pro meu filho', false], ['cabelo sem barba', false], ['só o corte', false]]) assert.equal(g.bvgCabeloEBarba(f), v, f);
  // equivalencia versionada: a base do cabelo e barba nao mudou (BVG_OUTRA_PESSOA e BVG_NAO_E_OS_DOIS de antes, copiados aqui, dao o mesmo
  // resultado que bvgCabeloEBarba em 3000 frases de semente fixa, com os parentes e plurais novos no sorteio)
  {
    const OUTRA0 = /\b(?:filh[oa]s?|sobrinh[oa]s?|net[oa]s?|criancas?|menin[oa]s?)\b|\b(?:pr[oa]|para|do|da)\s+(?:[oa]\s+)?(?:meu\s+|minha\s+)?(?:pai|irma[os]?|amig[oa]s?)\b/;
    const NAO0 = new RegExp(`\\b(?:sem|nao|nem)\\s+(?:(?:a|fazer|quero|precisa|vou)\\s+){0,2}barbas?\\b|\\bbarbas?\\s+nao\\b(?=\\s*(?:[,.!?;]|$))|\\bso\\s+(?:o\\s+)?(?:cabelo|corte)\\b(?!\\s*(?:de\\s+cabelo\\s*)?(?:(?:e|mais|com)\\b|[+,/&]))|\\b(?:infantil|juvenil|bigode|cavanhaque|express|design|lisa)\\b|${OUTRA0.source}`);
    const CAB = '(?:cabelos?|cortes?|cortar|raspar|maquina|degrade)';
    const E_BARBA = [new RegExp(`\\b${CAB}\\b[^.!?;]{0,40}?(?:\\b(?:e|mais|com)\\b|[+,/&])\\s*(?:(?:fazer|tambem|a|as|da|minha|uma)\\s+){0,3}barbas?\\b`),
      new RegExp(`\\bbarbas?\\s*(?:\\b(?:e|mais)\\b|[+,/&])\\s*(?:(?:fazer|cortar|tambem|o|a|os|um|uma|meu|no|na)\\s+){0,3}${CAB}\\b`)];
    const ref = (t) => { const n = String(t).slice(0, 600).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); return !NAO0.test(n) && E_BARBA.some((re) => re.test(n)); };
    let x = 20261208; const rnd = (n) => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x % n; };
    const pecas = ['quero', 'cabelo', 'corte', 'barba', 'e', 'mais', 'com', '+', ',', 'sem', 'só', 'do meu filho', 'pro meu pai', 'meus filhos', 'meu marido', 'minha esposa',
      'meu enteado', 'infantil', 'amanhã', 'para os 3', '2 cadeiras', 'meninas', 'pra mim', 'express', 'máquina', 'o', 'a', 'nao', 'não'];
    for (let k = 0; k < 3000; k++) {
      const f = Array.from({ length: 2 + rnd(7) }, () => pecas[rnd(pecas.length)]).join(' ');
      assert.equal(g.bvgCabeloEBarba(f), ref(f), f);
    }
  }
  // o vocabulario da outra pessoa e o mesmo do cabelo e barba: o servico do filho nao vira o combinado de quem escreve
  assert.equal(g.bvgCabeloEBarba('corte do meu filho e barba'), false);
  assert.equal(g.bvgCabeloEBarba('cabelo e barba pro meu pai'), false);
  assert.equal(g.bvgCabeloEBarba('cabelo e barba juvenil'), false);
  assert.equal(g.bvgCabeloEBarba('quero cabelo e barba amanhã'), true);
  console.log('graces.test.js duas pessoas ok');
}

// Mais pedidos primeiro (item 10, owner 2026-11-16): a lista de 10 nao pode esconder o corte adulto
{
  const nomes = ['APLICAÇÃO', 'barba design', 'BARBA EXPRESS', 'Barba lisa', 'Barboterapia', 'Cabelo adulto + barba', 'Cabelo máquina + barba', 'Camuflagem', 'Camuflagem Barba', 'Coloração', 'corte adulto', 'corte adulto 2º vez', 'corte com maquina', 'Corte Infantil ate 11 anos'];
  const corpo = nomes.map((n, k) => ({ idServico: 's' + k, descricaoAgenda: n, tempoPadrao: 40, valorPadrao: 50, ativo: true }));
  const lista = (c) => conferidos(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'listar_servicos' }), null, c).st, [ok(corpo)], c), c).final.resultado;
  const dest = { ...cfg, destaque: ['corte adulto', 'corte com maquina', 'barba design', 'Corte Infantil ate 11 anos', 'Cabelo adulto + barba', 'Serviço que saiu do catálogo'] };
  const r = lista(dest);
  // destaque na ordem do config (maiusculas e espacos nao importam); o resto depois, na ordem da API; "2a vez" segue fora
  assert.deepEqual(r.servicos.map((s) => s.nome), ['corte adulto', 'corte com maquina', 'barba design', 'Corte Infantil ate 11 anos', 'Cabelo adulto + barba', 'APLICAÇÃO', 'BARBA EXPRESS', 'Barba lisa', 'Barboterapia', 'Cabelo máquina + barba']);
  assert.equal(r.total, 13);
  assert.match(r.orientacao, /mais pedidos e há outros/);
  assert.deepEqual(lista(cfg).servicos.map((s) => s.nome).slice(0, 2), ['APLICAÇÃO', 'barba design']); // sem destaque no config: ordem da API, como antes
}
console.log('graces.test.js mais pedidos ok');

// Segunda analise (2026-11-16): quem escolhe o horario e o cliente; sem cadastro a fase 1 pede o cadastro; motivos novos
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const T = '11111111-1111-4111-8111-111111111111', T2 = '22222222-2222-4222-8222-222222222222';
  const b = { opcao_id: '1', idProfissional: 'bk', apelido: 'Kiel' };
  const ped = { idCliente: 'c1', servico: { idServico: S, nome: 'corte adulto', opcao_id: '1', preco: 90 }, barbeiro: b, barbeiros: [b] };
  const busca = (hora, hs, turno) => {
    const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '1', data: '2026-10-27', ...(hora ? { hora } : {}), turno_id: turno }), { opcoes: { tipo: 'barbeiro', itens: [{ id: '1', valor: b }] }, pedido: ped }, cfg);
    return g.bvGPasso(p.st, [ok({ minutos: 40, horarios: hs }), resp(500, {})], cfg).final;
  };
  const agendar = (f, turno, id) => semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: id, turno_id: turno }), { opcoes: f.efeitos.opcoes, pedido: { ...ped, ...f.efeitos.pedido } }, cfg)).final.resultado;
  // pediu 09:30, so ha 13:20 e 14:00: no turno da busca o agente nao pode propor 13:20
  let f = busca('09:30', ['13:20', '14:00'], T);
  assert.deepEqual({ ...f.efeitos.pedido.busca, chave: undefined }, { turno: T, n: 2, livre: null, hora: true, outros: false, chave: undefined });
  assert.equal(agendar(f, T, '1').code, 'cliente_nao_escolheu');
  assert.equal(agendar(f, T2, '1').aguardando_confirmacao, true); // turno seguinte: o cliente escolheu
  // pediu 14:00 e esta livre: vai direto ao resumo; so ele
  f = busca('14:00', ['13:20', '14:00'], T);
  const livre = f.resultado.horario_pedido_livre;
  assert.equal(agendar(f, T, livre).aguardando_confirmacao, true);
  assert.equal(agendar(f, T, livre === '1' ? '2' : '1').code, 'cliente_nao_escolheu');
  // um unico horario na lista, sem hora pedida: pode propor (e exatamente o que o cliente pediu)
  f = busca(null, ['16:00'], T);
  assert.equal(agendar(f, T, '1').aguardando_confirmacao, true);
  // unico horario que NAO e a hora pedida: espera a escolha (17/11: pediu 9h, recebeu "as 8h com outro barbeiro, posso confirmar?")
  f = busca('09:00', ['08:00'], T);
  assert.equal(f.resultado.horario_pedido_livre, undefined);
  assert.equal(agendar(f, T, '1').code, 'cliente_nao_escolheu');
  assert.equal(agendar(f, T2, '1').aguardando_confirmacao, true);
  // "depois das 18h" (a_partir): so os inicios dessa hora em diante, sem o aviso de "perto"; sem nenhum, diz que nao ha a partir dela
  const aPartir = (hora, hs) => {
    const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '1', data: '2026-10-27', a_partir: hora, turno_id: T }), { opcoes: { tipo: 'barbeiro', itens: [{ id: '1', valor: b }] }, pedido: ped }, cfg);
    return g.bvGPasso(p.st, [ok({ minutos: 40, horarios: hs }), resp(500, {})], cfg).final;
  };
  f = aPartir('18:00', ['14:40', '16:00', '20:00', '20:40']);
  assert.deepEqual(f.resultado.opcoes.map((o) => o.hora), ['20:00', '20:40']);
  assert.equal(f.resultado.orientacao, undefined);
  assert.equal(f.efeitos.pedido.busca.hora, true);
  f = aPartir('18:00', ['14:40', '16:00']);
  assert.equal(f.resultado.total, 0);
  assert.match(f.resultado.orientacao, /Kiel não tem horário a partir das 18:00 nesse dia/);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: '2026-10-27', a_partir: '18h' }, cfg).resultado.code, 'entrada_invalida');
  // a hora minima vem do texto do cliente no turno (o modelo so manda hora): "depois das", "a partir das", "apos as" a mesma hora
  const norm = (hora, texto, op = 'horarios_livres') => g.bvGNormalizar({ ...base, operacao: op, data: '2026-10-27', hora, texto_cliente: texto }, cfg);
  for (const t of ['Tem horário amanhã depois das 18h?', 'a partir das 18', 'após as 18:00 pode ser', 'DEPOIS DAS 6 da tarde', '[áudio transcrito] só consigo depois das 18 horas']) {
    const n = norm('18:00', t);
    assert.equal(n.ok, true, t);
    assert.deepEqual([n.in.a_partir, n.in.hora, n.in.texto_cliente], ['18:00', undefined, undefined], t);
  }
  for (const t of ['umas 18h', 'depois das 16h não posso, tem às 18h?', '', undefined, 'depois do almoço']) {
    const n = norm('18:00', t);
    assert.deepEqual([n.in.a_partir, n.in.hora, n.in.texto_cliente], [undefined, '18:00', undefined], String(t));
  }
  assert.equal(norm(undefined, 'depois das 18h').in.a_partir, undefined); // sem hora do modelo, nada muda
  // "Obrigado" nao e confirmacao (17/11): a fase 2 so segue com um sim na fala do cliente; sem o texto do turno, nada muda
  {
    const sim = ['Sim', 'pode', 'Pode confirmar', 'isso', 'fechou', 'ok', 'valeu, pode marcar', '👍', '👍🏽', '[áudio transcrito] Sim, pode marcar.', 'confirmo', 'tá bom', 'quero', 's', 'com certeza', 'exato', 'pode sim, obrigado'];
    const nao = ['Obrigado', 'obrigada', 'valeu', 'Oi', 'Boa tarde', '10:00 Kiel', '🙏', 'não', 'Não, obrigado', 'quanto custa?', '.', 'muito obrigado!', 'vlw'];
    for (const t of sim) assert.equal(g.bvgConfirmou(t, 'agendar'), true, t);
    for (const t of nao) assert.equal(g.bvgConfirmou(t, 'agendar'), false, t);
    assert.deepEqual(['Cancelar mesmo', 'cancela', 'sim', 'Remarcar', 'prefiro remarcar', 'Obrigado'].map((t) => g.bvgConfirmou(t, 'cancelar')), [true, true, true, false, false, false]);
    assert.equal(g.bvgConfirmou('cancela', 'agendar'), false);
    // negacao ou espera ao lado do sim nao confirma (revisao de seguranca, 19/11); turno sem fala tambem nao
    for (const t of ['Não quero mais', 'não pode ser nesse horário', 'Não confirma ainda', 'espera, não marca ainda', 'tá caro, deixa', 'deixa quieto, depois eu agendo', 'por favor não', 'n', '(sem texto)']) assert.equal(g.bvgConfirmou(t, 'agendar'), false, t);
    for (const t of ['não quero cancelar', 'não cancela não, deixa como está', 'desisti de cancelar']) assert.equal(g.bvgConfirmou(t, 'cancelar'), false, t);
    assert.equal(g.bvgConfirmou('não quero remarcar', 'reagendar'), false);
    // revisao de correcao (19/11): cancelamento digitado vale mesmo ao lado de "remarcar"; negado nao vale; mais formas de sim
    for (const t of ['Não quero remarcar, pode cancelar', 'cancela, depois eu remarco', 'Sim, cancela. Remarco depois', 'desmarca', 'Desmarcar mesmo', 'pode desmarcar']) assert.equal(g.bvgConfirmou(t, 'cancelar'), true, t);
    for (const t of ['cancela não', 'não cancela', 'por favor não cancela', 'espera, não cancela ainda']) assert.equal(g.bvgConfirmou(t, 'cancelar'), false, t);
    for (const t of ['está bom', 'tudo bem', 'esse mesmo', 'de acordo', 'é mais um mesmo', 'isso mesmo']) assert.equal(g.bvgConfirmou(t, 'agendar'), true, t);
    for (const t of ['Boa tarde', 'bom dia', 'tudo bem? queria saber o preço não']) assert.equal(g.bvgConfirmou(t, 'agendar'), false, t);
    assert.equal(g.bvgConfirmou('['.repeat(40000) + ' sim', 'agendar'), false); // teto de 600: o que vem depois nao conta, e a regex nao estoura
    const f2n = (op, texto) => g.bvGNormalizar({ ...base, operacao: op, proposta_id: T, texto_cliente: texto }, cfg);
    for (const op of ['agendar', 'reagendar', 'cancelar']) {
      const r = f2n(op, 'Obrigado');
      assert.deepEqual([r.ok, r.resultado.code], [false, 'cliente_nao_confirmou'], op);
      assert.match(r.resultado.orientacao, /nada foi feito na agenda/);
      assert.equal(f2n(op, 'Sim').ok, true, op);
      assert.equal(f2n(op, 'Sim').in.texto_cliente, undefined);
      assert.equal(f2n(op, undefined).ok, true, op); // sem o texto do turno a barreira nao age
    }
    assert.equal(g.bvGNormalizar({ ...base, operacao: 'agendar', id_opcao_horario: '1', texto_cliente: 'Obrigado' }, cfg).ok, true); // fase 1: sem barreira
  }
  // Uma lista de horarios por turno (R37, 19/11): outra busca no turno, depois de uma que achou horario, nao roda
  {
    const ctxB = { opcoes: { tipo: 'barbeiro', itens: [{ id: '1', valor: b }] }, pedido: ped };
    const busca = (o, ctx) => g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '1', turno_id: T, ...o }), ctx, cfg);
    const p1 = busca({ data: '2026-10-27' }, ctxB);
    const f1 = g.bvGPasso(p1.st, [ok({ minutos: 40, horarios: ['10:00', '10:40'] }), resp(500, {})], cfg).final;
    const bu = f1.efeitos.pedido.busca;
    assert.deepEqual([bu.turno, bu.n, typeof bu.chave], [T, 2, 'string']);
    const depois = { opcoes: f1.efeitos.opcoes, pedido: { ...ped, ...f1.efeitos.pedido } };
    const p2 = busca({ data: '2026-10-28' }, depois); // outro dia, mesmo turno
    assert.equal(p2.reqs, undefined); // nao chama a agenda
    assert.equal(p2.final.resultado.code, 'lista_ja_definida');
    assert.match(p2.final.resultado.orientacao, /já está montada \(terça-feira, 27\/10\) e é a que o cliente vai receber/);
    assert.equal(p2.final.efeitos.opcoes, undefined); // a oferta guardada fica
    assert.equal(p2.final.efeitos.falha.motivo, 'graces|busca_repetida');
    assert.equal(busca({ data: '2026-10-27', periodo: 'tarde' }, depois).final.resultado.code, 'lista_ja_definida'); // mesma data, outro filtro
    assert.ok(Array.isArray(busca({ data: '2026-10-27' }, depois).reqs)); // a mesma busca (retentativa do agente) roda de novo
    // a oferta guardada ja nao e a lista de horarios (listar_barbeiros ou meus_agendamentos no meio do turno): a busca nova roda
    assert.ok(Array.isArray(busca({ data: '2026-10-28' }, { ...depois, opcoes: ctxB.opcoes }).reqs));
    assert.ok(Array.isArray(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_barbeiro: '1', data: '2026-10-28', turno_id: T2 }), depois, cfg).reqs)); // outro turno
    const vazia = g.bvGPasso(p1.st, [ok({ minutos: 40, horarios: [] }), resp(500, {})], cfg).final; // busca sem horario nao trava a seguinte
    assert.equal(vazia.efeitos.pedido.busca.n, 0);
    assert.ok(Array.isArray(busca({ data: '2026-10-28' }, { opcoes: vazia.efeitos.opcoes, pedido: { ...ped, ...vazia.efeitos.pedido } }).reqs));
  }
  // aviso de hora sem resultado: sem o texto de maquina
  f = busca('18:00', ['14:40', '20:00'], T);
  assert.match(f.resultado.orientacao, /^não há horário perto das 18:00; a lista traz os mais próximos/);
  assert.doesNotMatch(f.resultado.orientacao, /60 min/);
  // sem cadastro: a fase 1 manda cadastrar e chamar de novo com a mesma opcao
  const sem = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', turno_id: T2 }), { opcoes: f.efeitos.opcoes, pedido: { ...ped, idCliente: null, cliente_sem_cadastro: true } }, cfg)).final.resultado;
  assert.equal(sem.code, 'cadastre_primeiro');
  assert.match(sem.orientacao, /chame esta ferramenta de novo com a mesma opção/);
  // confirmacao escrita antes da pergunta
  const antes = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: '33333333-3333-4333-8333-333333333333', turno_id: T2 }), { opcoes: {}, pedido: ped, proposta: null, info: { estado: 'pendente', mesmo_turno: false, antes_da_pergunta: true } }, cfg).final.resultado;
  assert.equal(antes.code, 'confirmacao_antes_da_pergunta');
  // motivos novos de transferencia
  const tr = (m) => g.bvGPlano(entrada({ operacao: 'transferir_atendimento', motivo: m }), { pedido: ped }, { ...cfg, textos: { encaminhar_equipe: 'Vou passar.' } }).final;
  assert.equal(tr('pacote').resultado.texto, 'A equipe confere o seu pacote por aqui. Vou passar.');
  assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento', motivo: 'outra_pessoa', sinais: '{"recebida_min":"2026-12-07T16:21:00.000Z"}' }), { pedido: { ...ped, pediu_numero: { turno: '99999999-9999-4999-8999-999999999999', motivo: 'outra_pessoa', em: '2026-12-07T16:20:00.000Z' } } }, cfg).final.efeitos.falha.motivo, 'encaminhar_equipe|outra_pessoa');
}
console.log('graces.test.js segunda analise ok');

{ // Teto de agendamentos por contato e dia (owner, 17/11): acima dele quem agenda e a equipe
  const teto = { ...cfg, agendamentosMaxDia: 3, textos: { encaminhar_equipe: 'A equipe continua por aqui.' }, handoff: { setor_id: 78 } };
  const ag = (agendados, extra = {}, c = teto) => semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', ...extra }), { ...ctxE(opcoesHora), dia: { agendados } }, c)).final;
  assert.equal(ag(2).resultado.aguardando_confirmacao, true);
  const r3 = ag(3);
  assert.equal(r3.resultado.code, 'encaminhar_equipe');
  assert.equal(r3.resultado.motivo, 'limite_agendamentos');
  assert.equal(r3.resultado.texto, 'A equipe continua por aqui.');
  assert.equal(r3.efeitos.pedido.handoff, true);
  assert.equal(r3.efeitos.handoff.queueId, 78);
  assert.equal(r3.efeitos.proposta_nova, undefined); // nenhuma proposta: nada a confirmar
  assert.equal(ag(7).resultado.code, 'encaminhar_equipe');
  // sem o teto no config (ou zero) nada muda; a contagem ausente vale zero
  assert.equal(ag(9, {}, cfg).resultado.aguardando_confirmacao, true);
  assert.equal(ag(9, {}, { ...teto, agendamentosMaxDia: 0 }).resultado.aguardando_confirmacao, true);
  assert.equal(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora), teto)).final.resultado.aguardando_confirmacao, true);
  // cancelar e remarcar seguem liberados acima do teto: o cliente consegue desfazer o que marcou
  const canc = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), { ...ctxE(opcoesAg), dia: { agendados: 5 } }, teto).final;
  assert.equal(canc.resultado.aguardando_confirmacao, true);
  console.log('graces.test.js teto de agendamentos ok');
}

{ // Revisao de 17/11, etapa 4: as ferramentas de outra pessoa nao existem mais, nem no codigo
  for (const operacao of ['buscar_pessoa', 'escolher_pessoa', 'cadastrar_terceiro']) {
    assert.equal(g.bvGNormalizar({ ...base, operacao, nome: 'Paulo Souza', id_opcao: '1' }, cfg).resultado.code, 'entrada_invalida');
  }
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cadastrar_cliente', nome: 'Paulo Souza', celular: '11999998888' }, cfg).resultado.code, 'campo_desconhecido'); // o celular e sempre o do contato
  assert.equal(g.BVG_ACOES.cadastrar_terceiro, undefined);
  console.log('graces.test.js sem ferramentas de outra pessoa ok');
}

{ // Etapa 4: cancelar depois da recusa de presenca nao volta a pergunta "remarcar ou cancelar?" (ja feita no texto da recusa)
  const ag = { opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-20T14:00:00', idServico: 's1', servico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE', recorrente: false };
  const canc = (pedido) => g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), { opcoes: {}, pedido: { idCliente: 'c1', agendamentos: [ag], ...pedido } }, cfg).final;
  const comum = canc({});
  assert.deepEqual(comum.efeitos.opcoes.itens.map((x) => x.valor), ['remarcar', 'cancelar']); // fluxo normal: sugere remarcar em lista
  assert.match(comum.resultado.orientacao, /Remarcar: pergunte o dia e o horário que ele prefere e só então horarios_livres/);
  const recusou = canc({ confirmacao_recusada: { idAgenda: 'a1', em: '2026-10-19T12:00:00Z' } });
  assert.equal(recusou.resultado.aguardando_confirmacao, true);
  assert.equal(recusou.resultado.opcoes, undefined);
  assert.deepEqual(recusou.efeitos.opcoes, {}); // sem lista de decisao
  assert.equal(recusou.efeitos.proposta_nova.acao, 'cancelar');
  assert.match(recusou.resultado.orientacao, /peça só a confirmação do cancelamento/);
  // recusa de OUTRO agendamento: segue o fluxo normal
  assert.deepEqual(canc({ confirmacao_recusada: { idAgenda: 'outro', em: '2026-10-19T12:00:00Z' } }).efeitos.opcoes.itens.map((x) => x.valor), ['remarcar', 'cancelar']);
  assert.match(semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '9' }), { opcoes: {}, pedido: { idCliente: 'c1' } }, cfg)).final.resultado.orientacao, /mande a lista de novo \(no máximo duas vezes/);
  console.log('graces.test.js cancelar depois da recusa ok');
}

{ // Etapa 4 (suite R34/R35): resumo do cancelamento sem o nome de barbeiro que o agente nunca mostra, e oferta de outro horario
  const ag = (prof, id) => ({ opcao_id: '1', idAgenda: 'a1', horaInicio: '2026-10-20T14:00:00', idServico: 's1', servico: 'corte adulto', idProfissional: id, profissional: prof, recorrente: false });
  const c = { ...cfg, ambiente: 'producao', escritaLiberada: true, redirecionar: false, humanos: [{ id: 'jay', nome: 'Jayme' }] };
  const res = (a1) => g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: '1' }), { opcoes: {}, pedido: { idCliente: 'c1', agendamentos: [a1] } }, c).final;
  assert.match(res(ag('Pedro', 'b1')).resultado.resumo, /às 14:00 com Pedro$/);
  assert.match(res(ag('ZZ TESTE INTEGRACAO - NAO AGENDAR', TESTE)).resultado.resumo, /às 14:00$/);
  assert.match(res(ag('Jayme', 'jay')).resultado.resumo, /às 14:00$/); // clausula petrea: o nome nao aparece
  const dados = res(ag('Pedro', 'b1')).efeitos.proposta_nova.dados;
  const f2 = g.bvGPlano(entrada({ operacao: 'cancelar', proposta_id: '33333333-3333-4333-8333-333333333333' }), { pedido: { idCliente: 'c1' }, proposta: { id: '33333333-3333-4333-8333-333333333333', acao: 'cancelar', dados } }, c);
  const fim = g.bvGPasso(conferido(f2, c).st, [ok({ sucesso: true })], c).final.resultado;
  assert.match(fim.feito, /^Cancelado: corte adulto em terça-feira, 20\/10 às 14:00 com Pedro$/);
  // 25/11 (PROD): depois do cancelamento o agente ofereceu "confirmo o horário de sábado?" sem ter o que confirmar
  assert.match(fim.orientacao, /depois, numa pergunta só, ofereça marcar outro horário\. Nenhum horário ficou reservado nem aguardando confirmação nesta conversa: não pergunte se confirma um horário visto antes e não diga que algum está confirmado; se ele quiser marcar, chame horarios_livres de novo$/);
  console.log('graces.test.js resumo do cancelamento ok');
}

{ // Etapa 4: meus_agendamentos nao leva ao modelo o nome de barbeiro que o agente nunca mostra
  const c = { ...cfg, ambiente: 'producao', escritaLiberada: true, redirecionar: false, testeLiberado: true, humanos: [{ id: 'jay', nome: 'Jayme' }] };
  const p = g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), { opcoes: {}, pedido: { idCliente: 'c1' } }, c);
  const ag = (id, prof, idProf) => ({ idAgenda: id, horaInicio: '2026-10-20T14:00:00', idServico: 's1', descricaoServico: 'corte adulto', idProfissional: idProf, profissional: prof });
  const r = g.bvGPasso(p.st, [ok([ag('a1', 'Pedro', 'b1'), ag('a2', 'Jayme', 'jay'), ag('a3', 'ZZ TESTE INTEGRACAO - NAO AGENDAR', TESTE)])], c).final.resultado;
  assert.deepEqual(r.agendamentos.map((x) => [x.barbeiro, x.so_equipe]), [['Pedro', undefined], [undefined, true], [undefined, undefined]]);
  assert.ok(!JSON.stringify(r).includes('Jayme') && !JSON.stringify(r).includes('ZZ TESTE'));
  assert.match(r.orientacao, /para remarcar esse, chame transferir_atendimento; cancelar segue o fluxo normal/);
  const so = g.bvGPasso(p.st, [ok([ag('a1', 'Pedro', 'b1')])], c).final.resultado;
  assert.equal(so.orientacao, undefined);
  console.log('graces.test.js meus_agendamentos sem nome oculto ok');
}

{ // Ids de servico valem para a conversa inteira (PROD, 23/11: com duas listas, corte + duas depilacoes virou tres depilacoes, agendadas)
  const sv = (id, nome, preco) => ({ idServico: id, descricaoAgenda: nome, tempoPadrao: 40, valorPadrao: preco, ativo: true });
  const lista = (texto, ped, itens) => { const p0 = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto }), { opcoes: {}, pedido: ped }, cfg); return conferidos(g.bvGPasso(p0.st, p0.reqs.map(() => ok(itens)), cfg)).final; };
  const l1 = lista('corte', {}, [sv('c1', 'corte adulto', 90), sv('c2', 'corte com maquina', 70)]);
  assert.deepEqual(l1.efeitos.opcoes.itens.map((x) => x.id), ['s1', 's2']); // "s" na frente: o id nao e a posicao
  const ped1 = { idCliente: 'c1', ...l1.efeitos.pedido };
  const l2 = lista('depila', ped1, [sv('d0', 'Depilação', 25), sv('d1', 'DEPILAÇÃO DE NARIZ', 25), sv('c1', 'corte adulto', 95)]);
  assert.deepEqual(l2.efeitos.opcoes.itens.map((x) => [x.id, x.valor.nome]), [['s3', 'Depilação'], ['s4', 'DEPILAÇÃO DE NARIZ'], ['s1', 'corte adulto']]); // novo ganha o seguinte; o ja visto guarda o id
  assert.deepEqual(l2.resultado.servicos.map((x) => x.id), ['s3', 's4', 's1']); // o modelo ve os mesmos ids da lista enviada
  const ped2 = { ...ped1, ...l2.efeitos.pedido };
  assert.equal(ped2.servicos_vistos.find((x) => x.id === 's1').preco, 95); // o registro acompanha a ultima leitura
  assert.equal(ped2.servicos_vistos.length, 4);
  // a lista corrente e a de depilacoes; o corte com maquina ("s2") so esta na anterior e continua resolvendo, pelo servico certo
  const pe = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['s2', 's4'], data: '2026-12-01' }), { opcoes: l2.efeitos.opcoes, pedido: ped2 }, cfg);
  assert.deepEqual(pe.reqs.map((q) => q.qs.idServico), ['c2', 'd1']);
  assert.deepEqual(pe.st.meta.servicos.map((x) => x.nome), ['corte com maquina', 'DEPILAÇÃO DE NARIZ']);
  assert.ok(pe.st.meta.servicos.every((x) => x.id === undefined)); // o id da opcao nao vai para dentro do servico
  // id nunca ofertado continua recusado; servico de lista anterior tambem vale sozinho
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['s2', 's9'], data: '2026-12-01' }), { opcoes: l2.efeitos.opcoes, pedido: ped2 }, cfg).final.resultado.code, 'opcao_desconhecida');
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 's2' }), { opcoes: l2.efeitos.opcoes, pedido: ped2 }, cfg).reqs[0].qs, { idServico: 'c2' });
  // "2" digitado pelo cliente (o segundo da lista) nunca resolve como servico: o modelo tem de usar o id da lista
  for (const id of ['1', '2', '3']) assert.equal(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: id }), { opcoes: l2.efeitos.opcoes, pedido: ped2 }, cfg).final.resultado.code, 'opcao_desconhecida');
  // pedido de conversa antiga com ids numericos guardados: sao ignorados na numeracao nova, sem colidir
  assert.deepEqual(lista('corte', { servicos_vistos: [{ id: '1', idServico: 'zz', nome: 'x' }, { id: 's7', idServico: 'c2', nome: 'corte com maquina' }] }, [sv('c1', 'corte adulto', 90), sv('c2', 'corte com maquina', 70)]).efeitos.opcoes.itens.map((x) => x.id), ['s8', 's7']);
  // conversa que comecou antes desta versao (sem servicos_vistos): a lista corrente resolve como sempre
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 's2' }), { opcoes: l1.efeitos.opcoes, pedido: { idCliente: 'c1' } }, cfg).reqs[0].qs, { idServico: 'c2' });
  // o titulo cortado do item ("CORTE MAQUINA SIMPLES (1"), que e o que volta quando o cliente toca, vale como o nome do servico
  const l3 = lista('maquina', {}, [sv('m1', 'CORTE MAQUINA SIMPLES (1 PENTE)', 55), sv('c2', 'corte com maquina', 70)]);
  assert.equal(l3.efeitos.opcoes.itens[0].rotulo, 'CORTE MAQUINA SIMPLES (1');
  const pm = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'CORTE MAQUINA SIMPLES (1' }), { opcoes: l3.efeitos.opcoes, pedido: { idCliente: 'c1', ...l3.efeitos.pedido } }, cfg);
  assert.deepEqual(pm.reqs[0].qs, { idServico: 'm1' });
  assert.equal(pm.st.meta.servico.rotulo, undefined); // o rotulo nao entra no servico guardado
  assert.equal(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'corte que nao existe' }), { opcoes: l3.efeitos.opcoes, pedido: { idCliente: 'c1' } }, cfg).final.resultado.code, 'opcao_desconhecida');
  // dois servicos com o mesmo titulo cortado: o texto nao escolhe um deles em silencio (a lista volta); o nome completo continua valendo
  const l4 = lista('infantil', {}, [sv('i1', 'Corte Infantil ate 11 anos + barba', 120), sv('i2', 'Corte Infantil ate 11 anos', 70)]);
  assert.deepEqual(l4.efeitos.opcoes.itens.map((x) => x.rotulo), ['Corte Infantil ate 11 an', 'Corte Infantil ate 11 an']);
  const ctx4 = { opcoes: l4.efeitos.opcoes, pedido: { idCliente: 'c1', ...l4.efeitos.pedido } };
  assert.equal(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'Corte Infantil ate 11 an' }), ctx4, cfg).final.resultado.code, 'opcao_desconhecida');
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'Corte Infantil ate 11 anos' }), ctx4, cfg).reqs[0].qs, { idServico: 'i2' });
  // "agendar separado" devolve ao modelo os ids da sequencia: tem de ser o id pelo qual cada servico foi pedido, e todos resolvem depois
  const profsDe = (ids) => ok(ids.map((id) => ({ idProfissional: id, apelido: id.toUpperCase() })));
  const plS = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['s2', 's4'], data: '2026-12-01' }), { opcoes: l2.efeitos.opcoes, pedido: ped2 }, cfg);
  const semUnico = g.bvGPasso(plS.st, [profsDe(['b1']), profsDe(['b2'])], cfg).final; // nenhum barbeiro faz os dois
  assert.equal(semUnico.resultado.sem_barbeiro_unico, true);
  assert.deepEqual(semUnico.efeitos.pedido.servicos.map((x) => [x.opcao_id, x.nome]), [['s2', 'corte com maquina'], ['s4', 'DEPILAÇÃO DE NARIZ']]);
  const ctxS = { opcoes: semUnico.efeitos.opcoes, pedido: { ...ped2, ...semUnico.efeitos.pedido } };
  const sepS = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: semUnico.efeitos.opcoes.itens.find((x) => x.valor === 'separados').id, data: '2026-12-01' }), ctxS, cfg).final;
  assert.deepEqual(sepS.resultado.servicos, [{ id: 's2', nome: 'corte com maquina' }, { id: 's4', nome: 'DEPILAÇÃO DE NARIZ' }]);
  const ctxSep = { opcoes: {}, pedido: { ...ctxS.pedido, ...sepS.efeitos.pedido } }; // a oferta foi limpa: o segundo servico resolve pela lista da conversa
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 's4' }), ctxSep, cfg).reqs[0].qs, { idServico: 'd1' });
  // titulo de uma palavra ("Pezinho") tem cara de id: nao resolvendo como id, vale como nome; se tambem nao e nome, e recusado (nunca vira o servico ja escolhido)
  const l5 = lista('pez', {}, [sv('p1', 'Pezinho', 30), sv('c1', 'corte adulto', 90)]);
  const ctx5 = { opcoes: l5.efeitos.opcoes, pedido: { idCliente: 'c1', servico: { idServico: 'c1', nome: 'corte adulto', opcao_id: 's2' }, ...l5.efeitos.pedido } };
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'Pezinho' }), ctx5, cfg).reqs[0].qs, { idServico: 'p1' });
  assert.equal(g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 'Selagem' }), ctx5, cfg).final.resultado.code, 'opcao_desconhecida');
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_barbeiros' }), ctx5, cfg).reqs[0].qs, { idServico: 'c1' }); // sem id nem nome: o servico ja escolhido, como antes
  console.log('graces.test.js ids de servico da conversa ok');
}

{ // Agendamento feito por pacote (formato real medido em 23/11): o servico vem dentro de servicoPacote, sem idServico nem
  // descricaoServico em cima. Antes: lista sem o nome do servico, "Cancelar undefined" e remarcacao impossivel.
  const SP = '046519b1-e111-44b4-8779-3e64366f9d8f';
  const doPacote = { idAgenda: 'a7', horaInicio: '2026-12-01T10:00:00', horaFim: '2026-12-01T10:40:00', idProfissional: TESTE, profissional: 'ZZ TESTE ', idStatusAgenda: 2, status: 'A Confirmar', recorrente: false, excluido: false, servicoPacote: { idServico: SP, descricaoServico: 'corte adulto' } };
  const avulso = { idAgenda: 'a8', horaInicio: '2026-12-02T11:00:00', idServico: 's2', descricaoServico: 'barba design', idProfissional: TESTE, profissional: 'ZZ TESTE', recorrente: false };
  const pm = g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), { opcoes: {}, pedido: { idCliente: 'c1' } }, cfg);
  const rm = g.bvGPasso(pm.st, [ok([doPacote, avulso])], cfg).final;
  assert.deepEqual(rm.efeitos.opcoes.itens.map((x) => x.rotulo), ['01/12 10:00 corte adulto', '02/12 11:00 barba design']); // o do pacote aparece com o servico
  assert.deepEqual([rm.efeitos.opcoes.itens[0].valor.idServico, rm.efeitos.opcoes.itens[0].valor.servico], [SP, 'corte adulto']);
  assert.deepEqual(rm.efeitos.pedido.futuros.map((f) => [f.idServico, f.servico]), [[SP, 'corte adulto'], ['s2', 'barba design']]);
  // cancelar: o resumo traz o nome do servico (nunca "undefined")
  const ctxA = { opcoes: rm.efeitos.opcoes, pedido: { idCliente: 'c1', ...rm.efeitos.pedido } };
  const pc = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: rm.efeitos.opcoes.itens[0].id }), ctxA, cfg).final;
  assert.match(pc.resultado.resumo, /^Cancelar corte adulto em terça-feira, 01\/12 às 10:00$/);
  assert.ok(!/undefined/.test(JSON.stringify(pc)));
  // remarcar: a busca de horarios usa o servico do pacote
  const ph = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: rm.efeitos.opcoes.itens[0].id, data: '2026-12-03' }), ctxA, cfg);
  assert.ok(JSON.stringify(ph.reqs || ph.final).includes(SP));
  // a identificacao tambem le os futuros com o servico do pacote
  const pid = g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), { pedido: {} }, cfg);
  const ph1 = g.bvGPasso(pid.st, [ok([{ idCliente: 'c1', nomeCliente: 'Ana' }])], cfg);
  const fut = g.bvGPasso(ph1.st, [ok([]), ok([doPacote])], cfg).final;
  assert.deepEqual(fut.efeitos.pedido.futuros.map((f) => [f.idServico, f.servico]), [[SP, 'corte adulto']]);
  // agendamento que chega sem servico nenhum (formato inesperado): o resumo diz "agendamento", nunca "undefined"
  const semServ = g.bvGPasso(pm.st, [ok([{ idAgenda: 'a9', horaInicio: '2026-12-04T09:00:00', idProfissional: TESTE, profissional: 'ZZ TESTE', recorrente: false, servicoPacote: {} }])], cfg).final;
  const pcs = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: semServ.efeitos.opcoes.itens[0].id }), { opcoes: semServ.efeitos.opcoes, pedido: { idCliente: 'c1', ...semServ.efeitos.pedido } }, cfg).final;
  assert.match(pcs.resultado.resumo, /^Cancelar agendamento em /);
  console.log('graces.test.js agendamento por pacote com servico ok');
}

{ // Cancelar agendamento de pacote (24/11): pela API a sessao nao volta ao pacote (medido e conferido pelo owner no sistema). O agente
  // nunca manda o DELETE: confere a agenda na hora, antes de apagar, e passa para a equipe. Na duvida, nao apaga.
  const SP = '046519b1-e111-44b4-8779-3e64366f9d8f', PIDP = '44444444-4444-4444-8444-444444444444';
  const cfgT = { ...cfg, textos: { encaminhar_equipe: 'Vou passar para a equipe.' }, handoff: { setor_id: 106 } };
  const doPacote = { idAgenda: 'a7', horaInicio: '2026-12-01T10:00:00', idProfissional: TESTE, profissional: 'ZZ TESTE ', recorrente: false, servicoPacote: { idServico: SP, descricaoServico: 'corte adulto' } };
  const avulso = { idAgenda: 'a8', horaInicio: '2026-12-02T11:00:00', idServico: 's2', descricaoServico: 'barba design', idProfissional: TESTE, profissional: 'ZZ TESTE', recorrente: false };
  const pm = g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), { opcoes: {}, pedido: { idCliente: 'c1' } }, cfgT);
  const rm = g.bvGPasso(pm.st, [ok([doPacote, avulso])], cfgT).final;
  assert.deepEqual(rm.efeitos.opcoes.itens.map((x) => !!x.valor.pacote), [true, false]); // a marca acompanha o agendamento (so para avisar o modelo)
  assert.deepEqual(rm.efeitos.pedido.futuros.map((f) => !!f.pacote), [true, false]);
  const ctxA = { opcoes: rm.efeitos.opcoes, pedido: { idCliente: 'c1', ...rm.efeitos.pedido } };
  const [idP, idA] = rm.efeitos.opcoes.itens.map((x) => x.id);
  // fase 1: a decisao "remarcar ou cancelar" continua igual; o modelo e avisado de que e do pacote
  const f1 = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: idP }), ctxA, cfgT).final;
  assert.deepEqual([f1.resultado.sugerir_remarcar, f1.efeitos.proposta_nova.acao], [true, 'cancelar']);
  assert.match(f1.resultado.pacote, /remarcar mantém a sessão/);
  // fase 2: sempre le a agenda do cliente antes de apagar
  const fase2 = (acao, dados, ped) => g.bvGPlano(entrada({ operacao: acao.startsWith('cancelar') ? 'cancelar' : 'agendar', proposta_id: PIDP }), { pedido: ped === undefined ? { idCliente: 'c1' } : ped, proposta: { id: PIDP, acao, dados } }, cfgT);
  const f2 = fase2('cancelar', f1.efeitos.proposta_nova.dados);
  assert.deepEqual(f2.reqs, [{ m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: 'c1', proximos: true, pageSize: 200 } }]);
  const t2 = g.bvGPasso(f2.st, [ok([doPacote, avulso])], cfgT).final; // a agenda diz que e de pacote: nenhum DELETE, vai para a equipe
  assert.deepEqual([t2.resultado.code, t2.resultado.motivo], ['encaminhar_equipe', 'pacote']);
  assert.equal(t2.resultado.texto, 'Como esse horário é do seu pacote, quem cancela é a equipe, para a sessão voltar para o seu pacote. Vou passar para a equipe.');
  assert.deepEqual([t2.efeitos.pedido.handoff, t2.efeitos.handoff.queueId, t2.efeitos.falha.motivo, t2.efeitos.falha.operacao], [true, 106, 'encaminhar_equipe|pacote', 'cancelar']);
  assert.deepEqual(t2.efeitos.proposta_upd, { id: PIDP, estado: 'falhou', resultado: { ok: false, code: 'pacote_equipe' } });
  // proposta SEM marca nenhuma (nasceu do "Nao vou poder" do lembrete, ou antes desta versao) e pedido sem agendamentos lidos: a
  // decisao e pela agenda lida agora, entao transfere do mesmo jeito
  const doLembrete = { idAgenda: 'a7', horaInicio: '2026-12-01T10:00:00', recorrente: false, servico: 'horário', idCliente: 'c9' };
  const fl = fase2('cancelar', doLembrete, {});
  assert.deepEqual(fl.reqs[0].qs, { idCliente: 'c9', proximos: true, pageSize: 200 }); // o cliente vem da proposta do lembrete
  assert.equal(g.bvGPasso(fl.st, [ok([doPacote])], cfgT).final.resultado.motivo, 'pacote');
  // na duvida, nada e apagado: leitura que falha, agendamento que nao esta mais na agenda, cliente desconhecido
  const naoLeu = g.bvGPasso(f2.st, [resp(500, {})], cfgT).final;
  assert.deepEqual([naoLeu.resultado.code, naoLeu.efeitos.proposta_upd.estado, !!naoLeu.efeitos.handoff], ['nao_conferido', 'falhou', false]);
  assert.equal(g.bvGPasso(f2.st, [resp(0, null)], cfgT).final.resultado.code, 'nao_conferido');
  assert.equal(g.bvGPasso(f2.st, [ok({ nao: 'lista' })], cfgT).final.resultado.code, 'nao_conferido');
  assert.equal(g.bvGPasso(f2.st, [ok([avulso])], cfgT).final.resultado.code, 'agendamento_nao_encontrado');
  const semCliente = fase2('cancelar', { idAgenda: 'a7', horaInicio: '2026-12-01T10:00:00', servico: 'horário' }, {});
  assert.ok(!semCliente.reqs && semCliente.final.resultado.code === 'encaminhar_equipe' && semCliente.final.resultado.motivo === 'nao_resolvi');
  assert.equal(semCliente.final.resultado.texto, 'Vou passar para a equipe.'); // sem o texto do pacote: nao se sabe se e
  assert.equal(semCliente.final.efeitos.proposta_upd.estado, 'falhou');
  // avulso: conferido na agenda, cancela como sempre (DELETE)
  const fa = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: idA }), ctxA, cfgT).final;
  assert.ok(!fa.resultado.pacote);
  const fa2 = g.bvGPasso(fase2('cancelar', fa.efeitos.proposta_nova.dados).st, [ok([doPacote, avulso])], cfgT);
  assert.deepEqual([fa2.reqs[0].m, fa2.reqs[0].path], ['DELETE', '/agenda/a8']);
  assert.equal(g.bvGPasso(fa2.st, [ok({ sucesso: true })], cfgT).final.efeitos.proposta_upd.estado, 'executada');
  // revisao de 24/11: servicoPacote em formato nao medido (sem idServico, texto) tambem conta como pacote; serie recorrente vem em varias
  // linhas com o mesmo idAgenda e basta uma delas ser de pacote; leitura que falha fica registrada
  for (const sp of [{ descricaoServico: 'corte adulto' }, { id: 'x' }, 'p1']) assert.equal(g.bvGPasso(f2.st, [ok([{ idAgenda: 'a7', idServico: 's1', descricaoServico: 'corte adulto', servicoPacote: sp }])], cfgT).final.resultado.motivo, 'pacote', JSON.stringify(sp));
  assert.equal(g.bvGPasso(f2.st, [ok([{ idAgenda: 'a7', idServico: 's1', descricaoServico: 'corte adulto', horaInicio: '2026-11-24T10:00:00' }, doPacote])], cfgT).final.resultado.motivo, 'pacote');
  assert.match(naoLeu.efeitos.falha.motivo, /^graces\|/);
  // DELETE sem resposta: a verificacao le a agenda DO CLIENTE e, se o agendamento continua la, repete o mesmo DELETE (antes saia uma chamada vazia)
  const semResp = g.bvGPasso(fa2.st, [resp(500, {})], cfgT);
  assert.deepEqual(semResp.reqs[0].qs, { idCliente: 'c1', proximos: true, pageSize: 200 }); // a mesma leitura da conferencia: com a pagina padrao (50) o que ficava fora dela contava como cancelado
  assert.deepEqual(g.bvGPasso(semResp.st, [ok([avulso])], cfgT).reqs, [{ m: 'DELETE', path: '/agenda/a8', qs: { data: '2026-12-02' } }]);
  assert.equal(g.bvGPasso(semResp.st, [ok([doPacote])], cfgT).final.efeitos.proposta_upd.estado, 'executada'); // sumiu da agenda: cancelado, verificado
  // id numerico na agenda e texto na proposta (ou o contrario) e o mesmo agendamento
  assert.equal(g.bvGPasso(fase2('cancelar', { idAgenda: '77', horaInicio: '2026-12-01T10:00:00', servico: 'x' }).st, [ok([{ ...doPacote, idAgenda: 77 }])], cfgT).final.resultado.motivo, 'pacote');
  // cancelar os dois de uma vez: basta um ser de pacote para nenhum DELETE sair, e o texto fala no plural
  const fc = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcoes_agendamentos: [idP, idA] }), ctxA, cfgT).final;
  assert.match(fc.resultado.pacote, /remarcar mantém a sessão/);
  const fc2 = fase2('cancelar_conjunto', fc.efeitos.proposta_nova.dados);
  assert.equal(fc2.reqs[0].path, '/agenda/agendamentos');
  const tc = g.bvGPasso(fc2.st, [ok([doPacote, avulso])], cfgT).final;
  assert.equal(tc.resultado.texto, 'Tem horário do seu pacote aí, então quem cancela é a equipe, para a sessão voltar para o seu pacote. Vou passar para a equipe.');
  assert.equal(g.bvGPasso(fc2.st, [ok([avulso])], cfgT).final.resultado.code, 'agendamento_nao_encontrado'); // um dos dois sumiu: nenhum e apagado
  const doisAvulsos = fase2('cancelar_conjunto', { itens: [{ ordem: 1, idAgenda: 'a8', horaInicio: '2026-12-02T11:00:00', servico: 'barba design' }, { ordem: 2, idAgenda: 'a9', horaInicio: '2026-12-03T11:00:00', servico: 'corte' }] });
  assert.deepEqual(g.bvGPasso(doisAvulsos.st, [ok([avulso, { ...avulso, idAgenda: 'a9', horaInicio: '2026-12-03T11:00:00' }])], cfgT).reqs.map((q) => [q.m, q.path]), [['DELETE', '/agenda/a8']]); // conjunto sem pacote segue item a item
  // remarcar o agendamento de pacote segue com o agente (a sessao e mantida, medido) e a marca nao se perde nos futuros
  const hora = { tipo: 'horario', itens: [{ id: '1', rotulo: '15:00', valor: { idServico: SP, servico: 'corte adulto', idProfissional: 'b1', apelido: 'Kiel', data: '2026-12-03', hora: '15:00', preco: 90, minutos: 40 } }] }; // o horario e de barbeiro real (o de teste nunca e escolhido)
  const fr = g.bvGPlano(entrada({ operacao: 'reagendar', id_opcao_agendamento: idP, id_opcao_horario: '1' }), { opcoes: hora, pedido: ctxA.pedido }, cfgT).final;
  assert.equal(fr.efeitos.proposta_nova.acao, 'reagendar');
  const pr = g.bvGPlano(entrada({ operacao: 'reagendar', proposta_id: PIDP }), { pedido: ctxA.pedido, proposta: { id: PIDP, acao: 'reagendar', dados: fr.efeitos.proposta_nova.dados } }, cfgT);
  const pr2 = g.bvGPasso(pr.st, [ok({ horarios: ['15:00'] }), ok([doPacote, avulso]), ok({ horarios: [] })], cfgT);
  assert.equal(pr2.reqs[0].m, 'PUT');
  assert.deepEqual(pr.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios']); // remarcar nao le nem exige secao em aberto: o PUT mantem a que ja esta reservada
  assert.deepEqual(g.bvGPasso(pr2.st, [ok({ sucesso: true })], cfgT).final.efeitos.pedido.futuros.find((f) => f.idAgenda === 'a7').pacote, true);
  // trocar o servico de um agendamento de pacote apagaria o antigo: recusado na fase 1 (pela marca) e conferido na fase 2 (pela agenda)
  const ft = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', substitui_id_opcao_agendamento: idP }), { opcoes: hora, pedido: ctxA.pedido }, cfgT).final;
  assert.equal(ft.resultado.code, 'pacote_equipe');
  assert.ok(!ft.efeitos.proposta_nova);
  const troca = fase2('trocar_servico', { idCliente: 'c1', idServico: 's2', servico: 'barba design', idProfissional: 'b1', barbeiro: 'Kiel', data: '2026-12-03', hora: '15:00', antigo: { idAgenda: 'a7', horaInicio: '2026-12-01T10:00:00' } }); // proposta antiga, sem marca
  const tt = g.bvGPasso(troca.st, [ok({ horarios: ['15:00'] }), ok([doPacote, avulso]), ok({ horarios: [] })], cfgT).final;
  assert.deepEqual([tt.resultado.motivo, tt.efeitos.falha.operacao], ['pacote', 'agendar']);
  assert.match(tt.resultado.texto, /^Como esse horário é do seu pacote, quem troca o serviço é a equipe, para você não perder a sessão do pacote\. /);
  // trocar o servico de um avulso segue como sempre: POST do novo e so depois o DELETE do antigo
  const plA = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', substitui_id_opcao_agendamento: idA }), { opcoes: hora, pedido: ctxA.pedido }, cfgT);
  const ftA = g.bvGPasso(plA.st, [ok([])], cfgT).final; // item 12: a proposta de agendar le antes o pacote do cliente (aqui, nenhum)
  assert.equal(ftA.efeitos.proposta_nova.acao, 'trocar_servico');
  const trocaA = fase2('trocar_servico', ftA.efeitos.proposta_nova.dados);
  assert.equal(g.bvGPasso(trocaA.st, [ok({ horarios: ['15:00'] }), ok([doPacote, avulso]), ok({ horarios: [] })], cfgT).reqs[0].m, 'POST');
  console.log('graces.test.js cancelar agendamento de pacote ok');
}
{ // Item 12 (owner, 2026-11-23): agendar abatendo do pacote do cliente. A secao vem so da leitura da Graces e e relida na hora de gravar.
  const S1 = 'aaaaaaaa-1111-4111-8111-111111111111', S2 = 'aaaaaaaa-2222-4222-8222-222222222222';
  const pac = (...ids) => ok([{ idClientePacote: 'p1', descricao: 'Pacote 4 cortes', dataValidade: null, secoes: ids.map((id) => ({ idClienteItemPacote: id, idProdutoServico: dadosAg.idServico })) }]);
  const pl = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), ctxE(opcoesHora), cfg);
  assert.deepEqual(pl.reqs, [{ m: 'GET', path: '/agenda/pacotes', qs: { idCliente: 'c1', idServico: dadosAg.idServico } }]); // so leitura, com o cliente do pedido
  const f1 = g.bvGPasso(pl.st, [pac(S1, S2)], cfg).final;
  const dp = f1.efeitos.proposta_nova.dados;
  assert.equal(dp.pacote, true);
  assert.match(f1.resultado.resumo, / às 14:00 \(abatido do seu pacote\)$/);
  assert.ok(!/R\$/.test(f1.resultado.resumo) && /não transfira/.test(f1.resultado.pacote) && f1.resultado.aguardando_confirmacao);
  assert.ok(!JSON.stringify(f1).includes(S1) && !JSON.stringify(f1).includes(S2)); // a secao nao vai ao modelo nem fica na proposta
  assert.deepEqual({ ...dp, pacote: 0, resumo: 0 }, { ...dadosAg, pacote: 0, resumo: 0 }); // o resto da proposta nao muda
  // sem pacote, o resumo e o de sempre, com o valor
  assert.equal(g.bvGPasso(pl.st, [ok([])], cfg).final.resultado.resumo, dadosAg.resumo);
  // so conta secao do proprio servico, de pacote que nao vence antes do dia, com id no formato; repetida conta uma vez
  const de = (o) => g.bvGPasso(pl.st, [ok([{ secoes: [{ idClienteItemPacote: S1, idProdutoServico: dadosAg.idServico }], ...o }])], cfg).final.efeitos.proposta_nova.dados.pacote;
  assert.deepEqual([de({}), de({ dataValidade: null }), de({ dataValidade: `${dadosAg.data}T00:00:00` }), de({ dataValidade: '2020-01-01T00:00:00' })], [true, true, true, undefined]);
  assert.equal(de({ secoes: [{ idClienteItemPacote: S1, idProdutoServico: 'outro-servico' }] }), undefined); // o filtro da consulta nao e tomado como garantia
  assert.equal(de({ secoes: [{ idClienteItemPacote: S1 }] }), undefined);
  assert.equal(de({ secoes: 'x' }), undefined);
  assert.equal(g.bvGPasso(pl.st, [ok([null, 7, { secoes: [null, {}] }])], cfg).final.resultado.resumo, dadosAg.resumo); // lixo na resposta nao derruba
  // 200 fora do formato (envelope, texto) e resposta ausente: valor avulso e falha registrada, como no 5xx
  for (const ruim of [[ok({ data: [] })], [ok('<html>')], []]) assert.equal(g.bvGPasso(pl.st, ruim, cfg).final.efeitos.falha.operacao, 'pacotes');
  // secao com id fora do formato nao conta
  assert.equal(g.bvGPasso(pl.st, [pac("x'; --")], cfg).final.efeitos.proposta_nova.dados.pacote, undefined);
  // leitura do pacote falhou: a proposta sai pelo valor avulso e a falha fica registrada
  const fr = g.bvGPasso(pl.st, [resp(500, {})], cfg).final;
  assert.ok(fr.resultado.resumo === dadosAg.resumo && !fr.resultado.pacote && fr.efeitos.proposta_nova.acao === 'agendar');
  assert.deepEqual([fr.efeitos.falha.operacao, fr.efeitos.falha.status], ['pacotes', 500]);
  assert.equal(g.bvGParams(pl.st.in, fr.efeitos, null)[10], 'pacotes'); // a falha vai para o Persistir junto da proposta
  // fase 2: a secao e relida no mesmo estagio da revalidacao, que continua so de leitura
  const p2 = f2({ operacao: 'agendar' }, prop('agendar', dp));
  assert.deepEqual(p2.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios', '/agenda/pacotes']);
  assert.ok(p2.reqs.every((q) => q.m === 'GET' && !q.body));
  const livre = [ok({ horarios: ['14:00'] }), ok([]), ok({ horarios: [] })];
  const w = g.bvGPasso(p2.st, [...livre, pac(S2, S1)], cfg);
  assert.deepEqual([w.reqs.length, w.reqs[0].m, w.reqs[0].path], [1, 'POST', '/agenda']);
  assert.equal(w.reqs[0].body.idClienteItemPacote, S2); // a primeira secao, na ordem que a Graces devolveu agora
  assert.ok(!('idServico' in w.reqs[0].body)); // exatamente um dos dois
  assert.deepEqual([w.reqs[0].body.idCliente, w.reqs[0].body.idProfissional, w.reqs[0].body.horaInicio], ['c1', TESTE, '14:00']);
  const fim = g.bvGPasso(w.st, [ok({ sucesso: true, idAgenda: 'n9' })], cfg).final;
  assert.equal(fim.efeitos.proposta_upd.estado, 'executada');
  assert.match(fim.resultado.feito, /^Agendado: .*\(abatido do seu pacote\)$/);
  assert.equal(fim.efeitos.pedido.pacote_abatido, true); // 296 (16/12): a escrita simples tambem marca
  // escrita incerta: a repeticao reusa o mesmo corpo, com a mesma secao
  const v1 = g.bvGPasso(w.st, [resp(0, null)], cfg);
  assert.equal(v1.reqs[0].path, '/agenda/agendamentos');
  assert.equal(g.bvGPasso(v1.st, [ok([])], cfg).reqs[0].body.idClienteItemPacote, S2);
  assert.equal(g.bvGPasso(g.bvGPasso(v1.st, [ok([])], cfg).st, [resp(0, null)], cfg).reqs[0].path, '/agenda/agendamentos'); // 2a incerta: verifica de novo, sem 3a escrita
  // pacote sem secao na hora de gravar: nada e escrito e a oferta de horario fica para o novo resumo, pelo valor avulso
  const sem = g.bvGPasso(p2.st, [...livre, ok([])], cfg).final;
  assert.deepEqual([sem.resultado.code, sem.efeitos.proposta_upd.estado, sem.efeitos.opcoes], ['pacote_indisponivel', 'falhou', undefined]);
  assert.match(sem.resultado.orientacao, /valor avulso/);
  // leitura do pacote falhou na hora de gravar: nada e escrito
  for (const ruim of [resp(503, {}), resp(404, {}), resp(0, null), ok({ data: [] }), undefined]) { // 5xx, 4xx, sem resposta, 200 fora do formato, ausente
    const inc = g.bvGPasso(p2.st, [...livre, ruim].filter(Boolean), cfg).final;
    assert.deepEqual([inc.resultado.code, inc.efeitos.falha.operacao, inc.efeitos.proposta_upd.estado, inc.efeitos.opcoes], ['pacote_nao_conferido', 'pacotes', 'falhou', undefined]);
    assert.match(inc.resultado.orientacao, /nada foi marcado/);
  }
  // POST pela secao recusado pela agenda: falhou, sem repetir
  const rec = g.bvGPasso(w.st, [resp(400, { code: 'PARAMETRO_INVALIDO' })], cfg).final;
  assert.ok(!rec.reqs && rec.efeitos.proposta_upd.estado === 'falhou');
  // escrita incerta que foi aplicada: reconhecida pelo barbeiro e pelo inicio, mesmo que a agenda devolva outro servico no agendamento do pacote
  const achou = g.bvGPasso(v1.st, [ok([{ idAgenda: 'n11', idServico: 'outro-id', idProfissional: TESTE, horaInicio: `${dp.data}T14:00:00` }])], cfg).final;
  assert.deepEqual([achou.efeitos.proposta_upd.estado, achou.resultado.verificada, achou.efeitos.mensagens.criar[0].idAgenda], ['executada', true, 'n11']);
  // horario tomado continua vindo antes: sem POST e sem olhar o pacote
  assert.equal(g.bvGPasso(p2.st, [ok({ horarios: ['15:20'] }), ok([]), ok({ horarios: [] }), pac(S1)], cfg).final.resultado.code, 'horario_indisponivel');
  // avulso continua com idServico e sem a leitura do pacote
  const pa = f2({ operacao: 'agendar' }, prop('agendar', dadosAg));
  assert.ok(!pa.reqs.some((q) => q.path === '/agenda/pacotes'));
  const wa = g.bvGPasso(pa.st, livre, cfg).reqs[0].body;
  assert.ok(wa.idServico === dadosAg.idServico && !('idClienteItemPacote' in wa));
  // no avulso o servico continua na comparacao (outro servico no mesmo horario nao e o nosso)
  const va = g.bvGPasso(g.bvGPasso(pa.st, livre, cfg).st, [resp(0, null)], cfg);
  assert.equal(g.bvGPasso(va.st, [ok([{ idAgenda: 'n12', idServico: 'outro-id', idProfissional: TESTE, horaInicio: `${dp.data}T14:00:00` }])], cfg).reqs[0].m, 'POST');
  // trocar de servico pelo pacote: POST pela secao e, depois, o DELETE do antigo
  const pt = f2({ operacao: 'agendar' }, prop('trocar_servico', { ...dp, antigo: { idAgenda: 'ant1', horaInicio: '2027-01-04T09:00:00', recorrente: false } }));
  const wt = g.bvGPasso(pt.st, [livre[0], ok([{ idAgenda: 'ant1', horaInicio: '2027-01-04T09:00:00', idServico: 's9', descricaoServico: 'barba' }]), livre[2], pac(S1)], cfg); // o antigo (avulso) e conferido na agenda antes do POST (24/11)
  assert.equal(wt.reqs[0].body.idClienteItemPacote, S1);
  assert.deepEqual(g.bvGPasso(wt.st, [ok({ sucesso: true, idAgenda: 'n10' })], cfg).reqs.map((q) => [q.m, q.path]), [['DELETE', '/agenda/ant1']]);
  console.log('graces.test.js pacote ok');
}

// Incluir um servico num agendamento que ja existe (PROD, 23/11: "barba e cabelo, ne?" terminou em "Trocar servico: BARBA EXPRESS"
// com outro barbeiro, e o cabelo sumiu). A busca e do servico novo, o horario colado sai marcado e nada do que existe e apagado.
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', D = '2026-11-26';
  const cfgI = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3 };
  const T = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
  const ent = (o, c = cfgI) => { const n = g.bvGNormalizar({ ...base, ambiente: c.ambiente, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const grade = (hs, min = 40) => ok({ minutos: min, funcionamento: { horaInicio: '08:00', horaFim: '20:00' }, horarios: hs });
  const ocup = (...os) => ok({ horarios: os.map(([horaInicio, horaFim]) => ({ horaInicio, horaFim, tipo: 1 })) });
  const BARBA = ['11:20', '12:00'];
  const agBarba = { opcao_id: '1', idAgenda: 'a1', horaInicio: `${D}T11:20:00`, idServico: 'sBarba', servico: 'BARBA EXPRESS', idProfissional: 'bB', profissional: 'Beto', recorrente: false };
  const fut = (x = {}) => ({ idAgenda: 'a1', idServico: 'sBarba', horaInicio: `${D}T11:20:00`, servico: 'BARBA EXPRESS', fim: '12:00', idProfissional: 'bB', ...x });
  const vistos = [{ id: 's1', idServico: 'sCorte', nome: 'CORTE MAQUINA SIMPLES (1 PENTE)', preco: 55, minutos: 40 }, { id: 's2', idServico: 'sBarba', nome: 'BARBA EXPRESS', preco: 40, minutos: 40 }];
  const ped = (fs = [fut()], extra = {}) => ({ idCliente: 'c1', barbeiro: { idProfissional: 'bB', apelido: 'Beto' }, futuros: fs, agendamentos: [agBarba], servicos_vistos: vistos, ...extra });
  const plano = (o, pd, opcoes = {}, c = cfgI) => g.bvGPlano(ent({ operacao: 'horarios_livres', turno_id: T(2), data: D, ...o }, c), { pedido: pd, opcoes }, c);
  const busca = (o, pd, resps) => g.bvGPasso(plano(o, pd).st, resps, cfgI).final;
  const horas = (r) => r.resultado.opcoes.map((x) => `${x.hora}${x.junto ? '*' : ''}`);
  const agendar = (o, pd, opcoes, turno = T(3)) => { const pl = g.bvGPlano(ent({ operacao: 'agendar', turno_id: turno, ...o }), { pedido: pd, opcoes }, cfgI); return pl.reqs ? g.bvGPasso(pl.st, pl.reqs.map(() => ok([])), cfgI).final : pl.final; };
  const ofH = (idServico, servico, hora, data = D) => ({ tipo: 'horario', itens: [{ id: '1', rotulo: `${hora} Outro`, valor: { data, hora, idProfissional: 'bO', apelido: 'Outro', idServico, servico, preco: 40, minutos: 40 } }] });

  // 1. meus_agendamentos guarda o fim (HH:MM) e o barbeiro so pelo id
  const lidos = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), ctxOp({}, { idCliente: 'c1' }), cfg).st, [ok([{ ...agBruto[0], horaFim: '2026-10-20T14:40:00' }])], cfg).final.efeitos.pedido.futuros;
  assert.deepEqual(lidos, [{ idAgenda: 'a1', idServico: 's1', horaInicio: '2026-10-20T14:00:00', servico: 'corte adulto', fim: '14:40', idProfissional: TESTE }]);

  // 2. as escritas da conversa guardam o mesmo formato (fim = inicio + minutos); proposta sem minutos fica sem `fim`
  const escrita = (acao, dados, agenda) => {
    const pl = f2({ operacao: acao === 'reagendar' ? 'reagendar' : 'agendar' }, { pedido: { idCliente: 'c1', futuros: [fut()] }, proposta: { id: PID, acao, dados } });
    let s = g.bvGPasso(pl.st, [ok({ horarios: [dados.hora] }), ok(agenda), ok({ horarios: [] })], cfg);
    s = g.bvGPasso(s.st, [ok({ sucesso: true, idAgenda: 'n5' })], cfg);
    return (s.reqs ? g.bvGPasso(s.st, [ok({ sucesso: true })], cfg) : s).final; // trocar_servico: o DELETE do antigo vem depois do POST
  };
  const novoD = { idCliente: 'c1', idServico: 'sCorte', servico: 'CORTE', idProfissional: 'bB', barbeiro: 'Beto', data: D, hora: '15:00', minutos: 40 };
  const antigoD = { idAgenda: 'a1', horaInicio: `${D}T11:20:00`, recorrente: false };
  assert.deepEqual(escrita('reagendar', { ...antigoD, ...novoD, idServico: 'sBarba', servico: 'BARBA EXPRESS' }, [{ idAgenda: 'a1', horaInicio: `${D}T11:20:00` }]).efeitos.pedido.futuros,
    [{ idAgenda: 'a1', idServico: 'sBarba', horaInicio: `${D}T15:00:00`, servico: 'BARBA EXPRESS', fim: '15:40', idProfissional: 'bB' }]);
  const trocado = escrita('trocar_servico', { ...novoD, antigo: { ...antigoD, servico: 'BARBA EXPRESS' }, resumo: 'Trocar serviço: CORTE com Beto em quinta-feira, 26/11 às 15:00, no lugar de BARBA EXPRESS das 11:20' }, [{ idAgenda: 'a1', horaInicio: `${D}T11:20:00`, idServico: 'sBarba', descricaoServico: 'BARBA EXPRESS' }]);
  assert.deepEqual(trocado.efeitos.pedido.futuros, [{ idAgenda: 'n5', idServico: 'sCorte', horaInicio: `${D}T15:00:00`, servico: 'CORTE', fim: '15:40', idProfissional: 'bB' }]);
  assert.equal(trocado.resultado.feito, 'Serviço trocado: CORTE com Beto em quinta-feira, 26/11 às 15:00, no lugar de BARBA EXPRESS das 11:20'); // o texto final diz o que saiu
  const { minutos: _m, ...semMin } = novoD;
  assert.ok(!('fim' in escrita('agendar', semMin, []).efeitos.pedido.futuros[1]));

  // 3. colado antes e depois: marcados, e o "logo depois" (12:00) entra mesmo com o cliente pedindo manha
  let ri = busca({ periodo: 'manha', id_opcao_servico: 's1' }, ped(), [grade(['08:00', '10:40', '12:00', '14:00']), ocup(BARBA)]);
  assert.deepEqual(horas(ri), ['08:00', '10:40*', '12:00*']);
  assert.equal(ri.resultado.orientacao, 'para ficar junto do que ele já tem, sem intervalo: 10:40 (logo antes de BARBA EXPRESS) ou 12:00 (logo depois de BARBA EXPRESS). Diga isso em uma frase e pergunte qual horário ele prefere; os outros horários do dia seguem na lista');
  assert.equal(ri.efeitos.pedido.busca.outros, true); // o 12:00 entrou de fora do periodo pedido
  assert.match(ri.resultado.ja_tem_no_dia, /^BARBA EXPRESS às 11:20\. Estes horários são de CORTE MAQUINA SIMPLES \(1 PENTE\), um serviço a mais: .*sem substitui_id_opcao_agendamento/);
  assert.deepEqual(Object.keys(ri.efeitos.opcoes.itens[1].valor), ['data', 'hora', 'idProfissional', 'apelido', 'idServico', 'servico', 'preco', 'minutos']); // a oferta guardada nao ganha campo
  assert.equal(ri.efeitos.pedido.servico.idServico, 'sCorte');
  assert.ok(!JSON.stringify(ri.resultado).includes('bB')); // o id do barbeiro do agendamento nao vai ao modelo

  // 4. fim de ocupacao fora da grade (agendamento de 30 min): o inicio 11:50 e o colado
  ri = busca({ id_opcao_servico: 's1' }, ped([fut({ fim: '11:50' })]), [grade(['10:40', '12:40'], 30), ocup(['11:20', '11:50'])]);
  assert.deepEqual(horas(ri), ['10:40', '11:50*', '12:40']);

  // 5. nenhum colado: a lista segue inteira e a orientacao diz isso (a marca nunca cria horario)
  ri = busca({ id_opcao_servico: 's1' }, ped(), [grade(['08:00', '14:00']), ocup(['10:40', '11:20'], BARBA, ['12:00', '12:40'])]);
  assert.deepEqual(horas(ri), ['08:00', '12:40', '14:00']);
  assert.match(ri.resultado.orientacao, /^nenhum horário da lista fica junto do que ele já tem: /);

  // 6. sem horario no periodo: a decisao em lista segue como era, sem amarrar "Ver outros barbeiros" ao agendamento
  // (os dois lados do agendamento estao ocupados: nao ha colado, e nao e o piso da grade que tira o 12:00)
  const cheio = ocup(['10:40', '11:20'], BARBA, ['12:00', '12:40']);
  ri = busca({ periodo: 'noite', id_opcao_agendamento: '1', id_opcao_servico: 's1' }, ped(), [grade(['08:00', '14:00']), cheio]);
  assert.equal(ri.efeitos.opcoes.tipo, 'decisao_sem_horario');
  assert.deepEqual(ri.efeitos.opcoes.itens.map((x) => x.rotulo), ['Outro horário no dia', 'Outro dia com ele', 'Ver outros barbeiros']);
  assert.equal(ri.efeitos.opcoes.itens.find((x) => x.valor.acao === 'outros_barbeiros').valor.ag, null);
  assert.match(ri.resultado.orientacao, /^Beto não tem horário de noite nesse dia/);
  assert.match(ri.resultado.ja_tem_no_dia, /^BARBA EXPRESS às 11:20\./);
  assert.equal(ri.efeitos.pedido.busca.outros, false);
  // com o colado existindo (12:00 livre) e nada no periodo pedido: a lista e so o colado, o texto diz que no periodo nao ha, e o
  // horario nao vai ao resumo no mesmo turno (nao e o que o cliente pediu: ele escolhe)
  ri = busca({ periodo: 'noite', id_opcao_servico: 's1' }, ped(), [grade(['08:00', '14:00']), ocup(['10:40', '11:20'], BARBA)]);
  assert.deepEqual([ri.efeitos.opcoes.tipo, horas(ri)], ['horario', ['12:00*']]);
  assert.equal(ri.resultado.orientacao, 'para ficar junto do que ele já tem, sem intervalo: 12:00 (logo depois de BARBA EXPRESS). No período ou na hora que ele pediu não há horário: diga isso, ofereça o horário junto e pergunte se esse horário serve');
  assert.deepEqual([ri.efeitos.pedido.busca.n, ri.efeitos.pedido.busca.outros], [1, true]);
  assert.equal(agendar({ id_opcao_horario: '1' }, { ...ped(), ...ri.efeitos.pedido }, ri.efeitos.opcoes, T(2)).resultado.code, 'cliente_nao_escolheu');
  assert.equal(agendar({ id_opcao_horario: '1' }, { ...ped(), ...ri.efeitos.pedido }, ri.efeitos.opcoes, T(3)).efeitos.proposta_nova.acao, 'agendar'); // no turno seguinte, com a escolha dele
  // colado dentro do pedido e sozinho na lista: segue valendo a regra do horario unico (nada veio de fora do que ele pediu)
  ri = busca({ periodo: 'tarde', id_opcao_servico: 's1' }, ped(), [grade(['08:00']), ocup(BARBA)]);
  assert.deepEqual([horas(ri), ri.efeitos.pedido.busca.outros], [['12:00*'], false]);
  assert.match(ri.resultado.orientacao, /^para ficar junto do que ele já tem, sem intervalo: 12:00 \(logo depois de BARBA EXPRESS\)\. Diga isso em uma frase e pergunte se esse horário serve$/);

  // 7. qualquer barbeiro: no horario colado vale o barbeiro do agendamento; futuro antigo (sem idProfissional) fica com o primeiro
  const comLista = (fs) => ped(fs, { servico: { idServico: 'sCorte', nome: 'CORTE MAQUINA SIMPLES (1 PENTE)' }, barbeiros: [{ opcao_id: '1', idProfissional: 'bO', apelido: 'Outro' }, { opcao_id: '2', idProfissional: 'bB', apelido: 'Beto' }] });
  const doisB = [grade(['10:40', '14:00']), grade(['10:40']), ocup(), ocup(BARBA)];
  ri = busca({ qualquer: true, id_opcao_servico: 's1' }, comLista([fut()]), doisB);
  assert.deepEqual(ri.resultado.opcoes.map((x) => `${x.hora} ${x.barbeiro}${x.junto ? '*' : ''}`), ['10:40 Beto*', '12:00 Beto*', '14:00 Outro']);
  assert.match(ri.resultado.orientacao, /10:40 com Beto \(logo antes de BARBA EXPRESS\) ou 12:00 com Beto \(logo depois de BARBA EXPRESS\)/);
  const { idProfissional: _p, fim: _f, ...futAntigo } = fut();
  ri = busca({ qualquer: true, id_opcao_servico: 's1' }, comLista([futAntigo]), doisB);
  assert.deepEqual(ri.resultado.opcoes.map((x) => `${x.hora} ${x.barbeiro}${x.junto ? '*' : ''}`), ['10:40 Outro*', '12:00 Beto', '14:00 Outro']); // sem `fim` so da para marcar o "antes"

  // 8. agendamento + servico diferente: a busca e do servico novo, com o barbeiro do agendamento, e deixa de ser remarcacao
  const semBarb = ped([fut()], { barbeiro: undefined });
  let pi8 = plano({ periodo: 'manha', id_opcao_agendamento: '1', id_opcao_servico: 's1' }, semBarb);
  assert.deepEqual([pi8.reqs[0].qs.idServico, pi8.reqs[0].qs.idProfissional, pi8.st.in.id_opcao_agendamento, pi8.st.meta.agId], ['sCorte', 'bB', undefined, null]);
  ri = g.bvGPasso(pi8.st, [grade(['08:00', '10:40']), ocup(BARBA)], cfgI).final;
  assert.deepEqual(horas(ri), ['08:00', '10:40*', '12:00*']); // 12:00 = fim da ocupacao do proprio agendamento
  // a mesma chamada repetida no turno roda de novo (a chave da busca e calculada depois de tirar o agendamento)
  assert.ok(plano({ periodo: 'manha', id_opcao_agendamento: '1', id_opcao_servico: 's1' }, { ...semBarb, ...ri.efeitos.pedido }, ri.efeitos.opcoes).reqs);
  // o titulo cortado do item da lista tambem vale como o servico novo
  const ofServ = { tipo: 'servico', itens: [{ id: 's1', rotulo: 'CORTE MAQUINA SIMPLES (1', valor: { idServico: 'sCorte', nome: 'CORTE MAQUINA SIMPLES (1 PENTE)', preco: 55, minutos: 40 } }] };
  assert.equal(plano({ id_opcao_agendamento: '1', id_opcao_servico: 'CORTE MAQUINA SIMPLES (1' }, ped(), ofServ).reqs[0].qs.idServico, 'sCorte');

  // 9. agendamento + o mesmo servico, ou um nome que nao resolve: remarcacao, como sempre
  for (const sv of ['s2', 'servico que nao existe']) {
    const pr = plano({ id_opcao_agendamento: '1', id_opcao_servico: sv }, ped());
    assert.deepEqual([pr.reqs[0].qs.idServico, pr.reqs[0].qs.idProfissional, pr.st.in.id_opcao_agendamento, pr.st.meta.agId], ['sBarba', 'bB', '1', 'a1']);
  }

  // 10. remarcacao com outro servico no mesmo dia: sem marca (o horario e do proprio agendamento)
  const corteCedo = { idAgenda: 'a0', idServico: 'sCorte', horaInicio: `${D}T09:20:00`, servico: 'CORTE', fim: '10:00', idProfissional: 'bB' };
  ri = busca({ id_opcao_agendamento: '1' }, ped([corteCedo, fut()]), [grade(['10:00', '14:00']), ocup(['09:20', '10:00'], BARBA)]);
  assert.deepEqual([horas(ri), ri.resultado.ja_tem_no_dia], [['10:00', '12:00', '14:00'], undefined]); // 10:00 encosta no corte e 12:00 e fim de ocupacao: nenhum sai marcado

  // 11. o mesmo servico no dia, sem agendamento informado: sem marca (duplicidade e do bvgJaTem, na proposta)
  ri = busca({ id_opcao_servico: 's1' }, ped([fut({ idServico: 'sCorte', servico: 'CORTE' })]), [grade(['10:40', '12:00']), ocup(BARBA)]);
  assert.deepEqual([horas(ri), ri.resultado.ja_tem_no_dia], [['10:40', '12:00'], undefined]);

  // 12. clausula petrea: o agendamento do dia e com barbeiro so da equipe -> equipe, sem consultar a agenda; futuro antigo segue como era
  const pj = plano({ id_opcao_servico: 's1' }, ped([fut({ idProfissional: JAY })]));
  assert.deepEqual([pj.reqs, pj.final.resultado.code, pj.final.efeitos.pedido.handoff, pj.final.efeitos.falha.motivo], [undefined, 'encaminhar_equipe', true, 'encaminhar_equipe|barbeiro_humano']);
  assert.ok(plano({ id_opcao_servico: 's1' }, ped([futAntigo])).reqs);
  assert.ok(plano({ id_opcao_servico: 's1' }, ped([fut({ idProfissional: JAY, horaInicio: '2026-11-27T11:20:00' })])).reqs); // outro dia: nao e servico a mais

  // 13. agendamento do pacote no dia: incluir nao apaga nada, entao segue como agendar normal, com o aviso de que ele ja tem
  ri = busca({ id_opcao_servico: 's1' }, ped([fut({ pacote: true })]), [grade(['10:40']), ocup(BARBA)]);
  assert.deepEqual(horas(ri), ['10:40*', '12:00*']);
  let fi = agendar({ id_opcao_horario: '1' }, { ...ped([fut({ pacote: true })]), ...ri.efeitos.pedido }, ri.efeitos.opcoes);
  assert.deepEqual([fi.efeitos.proposta_nova.acao, fi.efeitos.proposta_nova.dados.antigo, fi.resultado.ja_tem], ['agendar', undefined, 'BARBA EXPRESS em quinta-feira, 26/11 às 11:20']);

  // 14. substituir pelo MESMO servico e recusado (era o "Trocar servico: BARBA EXPRESS" do incidente); a troca de verdade diz o que sai
  fi = agendar({ id_opcao_horario: '1', substitui_id_opcao_agendamento: '1' }, ped(), ofH('sBarba', 'BARBA EXPRESS', '09:20'));
  assert.deepEqual([fi.resultado.code, fi.efeitos.proposta_nova, fi.efeitos.falha.motivo], ['mesmo_servico', undefined, 'graces|troca_mesmo_servico']);
  assert.match(fi.resultado.orientacao, /chame horarios_livres com o id_opcao_servico do serviço novo; se ele só quer mudar o horário, chame reagendar/);
  fi = agendar({ id_opcao_horario: '1', substitui_id_opcao_agendamento: '1' }, ped(), ofH('sCorte', 'CORTE', '12:00'));
  assert.equal(fi.efeitos.proposta_nova.acao, 'trocar_servico');
  assert.equal(fi.resultado.resumo, 'Trocar serviço: CORTE com Outro em quinta-feira, 26/11 às 12:00 (R$ 40,00), no lugar de BARBA EXPRESS das 11:20');
  assert.equal(fi.efeitos.proposta_nova.dados.antigo.servico, 'BARBA EXPRESS');
  assert.match(agendar({ id_opcao_horario: '1', substitui_id_opcao_agendamento: '1' }, ped(), ofH('sCorte', 'CORTE', '12:00', '2026-11-27')).resultado.resumo, /em sexta-feira, 27\/11 às 12:00 \(R\$ 40,00\), no lugar de BARBA EXPRESS de 26\/11 às 11:20$/); // troca para outro dia: diz o dia do que sai
  // reagendar com horario de outro servico: a recusa manda refazer a busca so com o agendamento
  const rd = g.bvGPlano(ent({ operacao: 'reagendar', turno_id: T(3), id_opcao_agendamento: '1', id_opcao_horario: '1' }), { pedido: ped(), opcoes: ofH('sCorte', 'CORTE', '12:00') }, cfgI).final.resultado;
  assert.deepEqual([rd.code, /só com id_opcao_agendamento \(sem id_opcao_servico\)/.test(rd.orientacao)], ['servico_diferente', true]);

  // 15. dois agendamentos no dia: colado a qualquer um deles, e os dois aparecem em ja_tem_no_dia
  const sobr = { idAgenda: 'a0', idServico: 'sSobr', horaInicio: `${D}T09:20:00`, servico: 'SOBRANCELHA', fim: '10:00', idProfissional: 'bB' };
  ri = busca({ id_opcao_servico: 's1' }, ped([sobr, fut()]), [grade(['08:00', '10:00', '10:40', '14:00']), ocup(['09:20', '10:00'], BARBA)]);
  assert.deepEqual(horas(ri), ['08:00', '10:00*', '10:40*', '12:00*', '14:00']);
  assert.match(ri.resultado.ja_tem_no_dia, /^SOBRANCELHA às 09:20 e BARBA EXPRESS às 11:20\. /);
  assert.match(ri.resultado.orientacao, /10:00 \(logo depois de SOBRANCELHA\) ou 10:40 \(logo antes de BARBA EXPRESS\) ou 12:00 \(logo depois de BARBA EXPRESS\)/);

  // 16. a hora pedida e o proprio horario colado e esta livre: vai direto ao resumo, no mesmo turno, e o aviso de servico a mais fica
  ri = busca({ hora: '12:00', id_opcao_servico: 's1' }, ped(), [grade(['08:00', '10:40']), ocup(BARBA)]);
  const id12 = ri.resultado.opcoes.find((x) => x.hora === '12:00').id;
  assert.equal(ri.resultado.horario_pedido_livre, id12);
  assert.match(ri.resultado.orientacao, /^o horário pedido está livre: chame agendar com id_opcao_horario /);
  assert.match(ri.resultado.ja_tem_no_dia, /sem substitui_id_opcao_agendamento/);
  assert.equal(agendar({ id_opcao_horario: id12 }, { ...ped(), ...ri.efeitos.pedido }, ri.efeitos.opcoes, T(2)).efeitos.proposta_nova.acao, 'agendar');

  // 17. o incidente, de ponta a ponta. A manha do barbeiro dele esta cheia (08:00-11:20) e a barba vai ate 12:00.
  // (a) 12:00 livre: a lista e o colado com o mesmo barbeiro, dito como fora do periodo pedido; o fim e um agendar novo de CORTE
  const manhaCheia = ['08:00', '11:20'];
  let pedC = ped();
  ri = busca({ periodo: 'manha', id_opcao_agendamento: '1', id_opcao_servico: 's1' }, pedC, [grade(['12:00', '14:00']), ocup(manhaCheia, BARBA)]);
  assert.deepEqual([ri.efeitos.opcoes.tipo, horas(ri), ri.efeitos.pedido.busca.outros], ['horario', ['12:00*'], true]);
  assert.match(ri.resultado.orientacao, /^para ficar junto do que ele já tem, sem intervalo: 12:00 \(logo depois de BARBA EXPRESS\)\. No período ou na hora que ele pediu não há horário: /);
  fi = agendar({ id_opcao_horario: '1' }, { ...pedC, ...ri.efeitos.pedido }, ri.efeitos.opcoes);
  assert.deepEqual([fi.efeitos.proposta_nova.acao, fi.resultado.resumo, fi.resultado.ja_tem],
    ['agendar', 'CORTE MAQUINA SIMPLES (1 PENTE) com Beto em quinta-feira, 26/11 às 12:00 (R$ 55,00)', 'BARBA EXPRESS em quinta-feira, 26/11 às 11:20']);
  // (b) 12:00 tambem ocupado (nao ha colado com ele: e a ocupacao, nao o piso da grade, que tira o horario): a decisao sai sem
  // amarrar ao agendamento, "Ver outros barbeiros" segue com o CORTE e o fim e um agendar novo, colado, com outro barbeiro
  const betoCheio = [grade(['13:20', '14:00']), ocup(manhaCheia, BARBA, ['12:00', '13:20'])];
  ri = busca({ periodo: 'manha', id_opcao_agendamento: '1', id_opcao_servico: 's1' }, pedC, betoCheio);
  assert.deepEqual(ri.efeitos.opcoes.itens.map((x) => [x.rotulo, x.valor.ag || null]), [['Outro horário no dia', null], ['Outro dia com ele', null], ['Ver outros barbeiros', null]]);
  pedC = { ...pedC, ...ri.efeitos.pedido };
  let pv = g.bvGPlano(ent({ operacao: 'horarios_livres', turno_id: T(3), data: D, periodo: 'manha', qualquer: true }), { pedido: pedC, opcoes: ri.efeitos.opcoes }, cfgI);
  assert.deepEqual(pv.reqs.map((q) => [q.path, q.qs.idServico]), [['/servicos/profissionais', 'sCorte']]);
  pv = g.bvGPasso(pv.st, [ok([{ idProfissional: 'bB', apelido: 'Beto' }, { idProfissional: 'bO', apelido: 'Outro' }])], cfgI);
  ri = g.bvGPasso(pv.st, [betoCheio[0], grade(['09:20', '10:40']), betoCheio[1], ocup()], cfgI).final;
  assert.deepEqual(ri.resultado.opcoes.map((x) => `${x.hora} ${x.barbeiro}${x.junto ? '*' : ''}`), ['09:20 Outro', '10:40 Outro*']);
  assert.match(ri.resultado.orientacao, /^para ficar junto do que ele já tem, sem intervalo: 10:40 com Outro \(logo antes de BARBA EXPRESS\)\. Diga isso em uma frase e pergunte qual horário ele prefere; os outros horários do dia seguem na lista; /);
  pedC = { ...pedC, ...ri.efeitos.pedido };
  fi = agendar({ id_opcao_horario: '2' }, pedC, ri.efeitos.opcoes, T(4));
  assert.deepEqual([fi.efeitos.proposta_nova.acao, fi.resultado.resumo, fi.resultado.ja_tem],
    ['agendar', 'CORTE MAQUINA SIMPLES (1 PENTE) com Outro em quinta-feira, 26/11 às 10:40 (R$ 55,00)', 'BARBA EXPRESS em quinta-feira, 26/11 às 11:20']);

  // Revisao (A1): agendamento com barbeiro so da equipe + servico novo -> equipe, mesmo sem os futuros, com futuros antigos (sem o id
  // do barbeiro), em outro dia e quando so o nome identifica o barbeiro (na develop a remarcacao ja encaminhava; soltar o agendamento nao pode pular isso)
  const pedJ = (fs, a = {}) => ({ idCliente: 'c1', futuros: fs, agendamentos: [{ ...agBarba, idProfissional: JAY, profissional: 'Jayme', ...a }], servicos_vistos: vistos });
  for (const [fs, data, a] of [[[], D], [[futAntigo], D], [[], '2026-11-27'], [[fut({ idProfissional: JAY })], '2026-11-27'], [[], D, { idProfissional: 'outro-id', profissional: 'Jayme ' }]]) {
    const pj1 = plano({ id_opcao_agendamento: '1', id_opcao_servico: 's1', data }, pedJ(fs, a));
    assert.deepEqual([pj1.reqs, pj1.final.resultado.code, pj1.final.efeitos.pedido.handoff, pj1.final.efeitos.falha.motivo], [undefined, 'encaminhar_equipe', true, 'encaminhar_equipe|barbeiro_humano']);
    assert.ok(!JSON.stringify(pj1.final.resultado).includes('Jayme'));
  }

  // Revisao (A2): agendamento + servico diferente em OUTRO dia nao e servico a mais (remarcacao com id de servico velho virava um
  // agendamento novo do outro servico): recusa sem consultar a agenda; no dia do agendamento segue sendo a busca do servico novo
  const outroDia = plano({ id_opcao_agendamento: '1', id_opcao_servico: 's1', data: '2026-11-27' }, ped());
  assert.deepEqual([outroDia.reqs, outroDia.final.resultado.code, outroDia.final.efeitos], [undefined, 'servico_diferente', {}]);
  assert.match(outroDia.final.resultado.orientacao, /para remarcar o agendamento, chame de novo só com id_opcao_agendamento \(sem id_opcao_servico\); para um agendamento novo desse serviço, chame sem id_opcao_agendamento$/);
  assert.equal(plano({ id_opcao_agendamento: '1', id_opcao_servico: 's1' }, ped()).reqs[0].qs.idServico, 'sCorte');
  assert.equal(plano({ id_opcao_agendamento: '1', data: '2026-11-27' }, ped()).reqs[0].qs.idServico, 'sBarba'); // so o agendamento: remarcacao para outro dia, como sempre

  // Revisao (A5): o horario colado e com um barbeiro que nao e o do agendamento (escolhido antes na conversa): a orientacao diz com quem
  ri = busca({ id_opcao_servico: 's1' }, ped([fut()], { barbeiro: { idProfissional: 'bO', apelido: 'Outro' } }), [grade(['10:40', '14:00']), ocup()]);
  assert.deepEqual(horas(ri), ['10:40*', '14:00']);
  assert.match(ri.resultado.orientacao, /^para ficar junto do que ele já tem, sem intervalo: 10:40 com Outro \(logo antes de BARBA EXPRESS\)\. /);

  // Revisao (A6): o barbeiro padrao veio do agendamento e nao tem horario: o texto fala do "barbeiro do agendamento", nao do ultimo atendimento
  let pa6 = plano({ periodo: 'manha', id_opcao_agendamento: '1', id_opcao_servico: 's1' }, semBarb);
  assert.equal(pa6.st.meta.doAg, true);
  pa6 = g.bvGPasso(pa6.st, betoCheio, cfgI);
  assert.deepEqual(pa6.reqs.map((q) => q.path), ['/servicos/profissionais']);
  pa6 = g.bvGPasso(pa6.st, [ok([{ idProfissional: 'bB', apelido: 'Beto' }, { idProfissional: 'bO', apelido: 'Outro' }])], cfgI);
  ri = g.bvGPasso(pa6.st, [grade(['09:20']), ocup()], cfgI).final;
  assert.match(ri.resultado.orientacao, /Beto, o barbeiro do agendamento, não tem horário de manha nesse dia: diga isso ao cliente e que os horários da lista são de outros barbeiros/);
  assert.doesNotMatch(ri.resultado.orientacao, /último atendimento/);

  // TESTE: o agendamento esta no barbeiro de teste, que nao e ofertado; sem barbeiro escolhido o agente pergunta (nunca "opcao desconhecida")
  const agT = { ...agBarba, idProfissional: TESTE, profissional: 'ZZ TESTE' };
  const rt = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', id_opcao_servico: 's1' }), { pedido: { idCliente: 'c1', futuros: [fut({ idProfissional: TESTE })], agendamentos: [agT], servicos_vistos: vistos }, opcoes: {} }, cfg);
  assert.equal(rt.final.resultado.code, 'barbeiro_nao_escolhido');
  console.log('graces.test.js incluir servico ok');
}

// Cabelo e barba (owner, 2026-11-24): os dois juntos ocupam dois horarios seguidos; a fala do cliente no turno decide em codigo
{
  const sim = ['Gostaria de agendar cabelo e barba amanhã', 'corte e barba pra quinta', 'Barba e cabelo né?', 'Raspar na navalha e barba', 'quero cortar o cabelo e fazer a barba',
    'máquina e barba amanhã', 'corte + barba', 'cabelo, barba', 'cabelo com barba', 'barba e corte na máquina', 'quanto custa cabelo e barba?', 'barba mais o cabelo',
    'só cabelo e barba', 'é só cabelo e barba mesmo', 'Fala amigo, quero cabelo e barba amanhã', 'Bom dia irmão, cabelo e barba amanhã às 10?', 'cabelo e barba não tem horário amanhã?',
    'cabelo/barba', 'cabelo & barba', 'um corte e uma barba', 'degradê e barba', 'Cabelo adulto + barba', 'Cabelo máquina + barba']; // os dois ultimos: o toque no item da lista
  const nao = ['quero cortar a barba amanhã', 'corte de barba', 'só o corte de cabelo, sem barba', 'cabelo, barba não', 'quero fazer a barba', 'raspar a barba', 'passar a máquina na barba',
    'fazer a barba com máquina', 'cabelo pro meu filho e barba pra mim', 'cabelo e sobrancelha', 'não quero barba, só cabelo', '', null, undefined,
    'cortei o cabelo semana passada, hoje é barba', 'cortar o bigode e a barba', 'corte infantil pro pequeno e barba pra mim', 'corte do menino e barba pra mim',
    'corte adulto e barba express', 'corte pro meu pai e barba pra mim', 'corte adulto', 'barba design'];
  for (const t of sim) assert.equal(g.bvgCabeloEBarba(t), true, t);
  for (const t of nao) assert.equal(g.bvgCabeloEBarba(t), false, String(t));
  const t0 = Date.now();
  for (const t of ['cabelo ' + 'e '.repeat(296), 'corte'.repeat(120), 'barba e '.repeat(75), 'so cabelo '.repeat(60)]) g.bvgCabeloEBarba(t);
  assert.ok(Date.now() - t0 < 50); // regex limitadas: 600 caracteres hostis nao seguram o turno
  // a marca nasce da fala (nunca de fora) e a fala nao segue adiante
  const dois = (o) => entrada({ texto_cliente: 'quero cabelo e barba amanhã de manhã', ...o });
  assert.deepEqual([dois({ operacao: 'listar_servicos' }).cabelo_barba, dois({ operacao: 'listar_servicos' }).texto_cliente], [true, undefined]);
  assert.equal(entrada({ operacao: 'listar_servicos', texto_cliente: 'quero cortar a barba' }).cabelo_barba, undefined);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'listar_servicos', cabelo_barba: true }, cfg).resultado.code, 'campo_desconhecido');
  // listar_servicos: o modelo pediu a lista geral (ou so "barba") e saem so os combinados, com a orientacao
  const cat = [{ idServico: 'c1', descricaoAgenda: 'corte adulto', valorPadrao: 90 }, { idServico: 'b1', descricaoAgenda: 'barba design', valorPadrao: 70 },
    { idServico: 'k1', descricaoAgenda: 'Cabelo adulto + barba', valorPadrao: 150 }, { idServico: 'k2', descricaoAgenda: 'Cabelo máquina + barba', valorPadrao: 130 }];
  for (const texto of [undefined, 'barba', 'cabelo e barba', 'corte']) {
    const p = g.bvGPlano(dois({ operacao: 'listar_servicos', texto }), null, cfg);
    assert.equal(p.reqs.length, texto === 'barba' || texto === 'corte' ? 2 : 1, String(texto)); // lista geral ja traz os combinados: nenhuma chamada a mais
    const f = conferidos(g.bvGPasso(p.st, p.reqs.map(() => ok(cat)), cfg)).final;
    assert.deepEqual(f.resultado.servicos.map((x) => x.nome), ['Cabelo adulto + barba', 'Cabelo máquina + barba'], String(texto));
    assert.match(f.resultado.orientacao, /dois horários seguidos/);
    assert.deepEqual(f.efeitos.opcoes.itens.map((x) => x.valor.idServico), ['k1', 'k2']);
  }
  const lista = (o, ctx) => { const p = g.bvGPlano(entrada({ operacao: 'listar_servicos', ...o }), ctx || null, cfg); return conferidos(g.bvGPasso(p.st, p.reqs.map(() => ok(cat)), cfg)).final.resultado; };
  const nomes = (r) => r.servicos.map((x) => x.nome);
  assert.deepEqual(nomes(lista({ texto: 'maquina', texto_cliente: 'máquina e barba amanhã' })), ['Cabelo adulto + barba', 'Cabelo máquina + barba']); // busca pela palavra do cabelo (TESTE, 24/11)
  // loja sem servico combinado: vale a lista que o modelo pediu, sem a orientacao
  let p = g.bvGPlano(dois({ operacao: 'listar_servicos', texto: 'barba' }), null, cfg);
  let f = conferidos(g.bvGPasso(p.st, p.reqs.map(() => ok(cat.slice(0, 2))), cfg)).final;
  assert.deepEqual([f.resultado.servicos.map((x) => x.nome), f.resultado.orientacao], [['corte adulto', 'barba design'], undefined]);
  // busca de outro servico no mesmo turno ("cabelo, barba e sobrancelha") segue como o modelo pediu
  assert.equal(nomes(lista({ texto: 'sobrancelha', texto_cliente: 'cabelo, barba e sobrancelha' })).length, 4);
  // so uma vez: se a oferta atual ja e a dos combinados, o cliente viu e quer outra coisa (avulsos, pacote)
  const ofComb = { tipo: 'servico', itens: [{ id: '1', rotulo: 'Cabelo adulto + barba', valor: { idServico: 'k1', nome: 'Cabelo adulto + barba' } }, { id: '2', rotulo: 'Cabelo máquina + barba', valor: { idServico: 'k2', nome: 'Cabelo máquina + barba' } }] };
  assert.equal(nomes(lista({ texto: 'corte', texto_cliente: 'tenho pacote de corte, quero corte e barba separados' }, { opcoes: ofComb, pedido: {} })).length, 4);
  // quem ja tem agendamento futuro pode estar incluindo o que falta (servico a mais): a lista do modelo fica como e
  const fut = (dia) => [{ idAgenda: 'a1', idServico: 'b1', servico: 'barba design', horaInicio: `${dia}T11:20:00`, hora: '11:20', fim: '12:00', idProfissional: 'p1' }];
  p = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'corte', texto_cliente: 'Barba e cabelo né?' }), { pedido: { futuros: fut('2026-11-26') }, opcoes: {} }, cfg);
  assert.deepEqual(p.reqs.map((q) => q.qs.texto), ['corte']);
  // sem a fala dos dois nada muda
  p = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'barba', texto_cliente: 'quero fazer a barba' }), null, cfg);
  assert.deepEqual(p.reqs.map((q) => q.qs.texto), ['barba']);
  // horarios_livres: servico avulso para quem pediu os dois e recusado antes de qualquer chamada; o combinado e a sequencia passam
  const ofS = { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte adulto', valor: { idServico: 'c1', nome: 'corte adulto', preco: 90, minutos: 40 } },
    { id: '2', rotulo: 'Cabelo adulto + barba', valor: { idServico: 'k1', nome: 'Cabelo adulto + barba', preco: 150, minutos: 80 } }, { id: '3', rotulo: 'barba design', valor: { idServico: 'b1', nome: 'barba design', preco: 70, minutos: 40 } }] };
  const hl = (o, ctx = { opcoes: ofS, pedido: {} }) => g.bvGPlano(dois({ operacao: 'horarios_livres', qualquer: true, data: '2026-11-25', ...o }), ctx, cfg);
  f = hl({ id_opcao_servico: '1' }).final;
  assert.equal(f.resultado.code, 'pediu_dois_servicos');
  assert.match(f.resultado.orientacao, /listar_servicos/);
  assert.deepEqual(f.efeitos, { pedido: { dois_avisado: T2 } }); // so a marca do aviso: a oferta e o resto do pedido ficam como estavam
  assert.equal(hl({}, { opcoes: {}, pedido: { servico: { idServico: 'c1', nome: 'corte adulto' } } }).final.resultado.code, 'pediu_dois_servicos'); // servico ja escolhido antes
  // uma vez por turno: se o modelo insiste, o cliente quer mesmo um so (marca errada custa uma chamada, nunca um laco); turno novo avisa de novo
  assert.ok(hl({ id_opcao_servico: '1' }, { opcoes: ofS, pedido: { dois_avisado: T2 } }).reqs.length > 0);
  assert.equal(hl({ id_opcao_servico: '1' }, { opcoes: ofS, pedido: { dois_avisado: T1 } }).final.resultado.code, 'pediu_dois_servicos');
  assert.ok(hl({ id_opcao_servico: '2' }).reqs.length > 0);
  assert.ok(hl({ id_opcoes_servicos: '1,3', qualquer: undefined }).reqs.length > 0);
  assert.ok(g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-11-25', id_opcao_servico: '1', texto_cliente: 'quero cortar o cabelo amanhã' }), { opcoes: ofS, pedido: {} }, cfg).reqs.length > 0);
  // servico a mais: com agendamento de outro servico NO DIA da busca segue (horario colado); agendamento em outro dia nao isenta
  assert.ok(hl({ id_opcao_servico: '1' }, { opcoes: ofS, pedido: { futuros: fut('2026-11-25') } }).reqs.length > 0);
  assert.equal(hl({ id_opcao_servico: '1' }, { opcoes: ofS, pedido: { futuros: fut('2026-12-20') } }).final.resultado.code, 'pediu_dois_servicos');
  // agendar (fase 1): horario de servico avulso no turno em que ele pede os dois nao vira proposta
  const ofH = (servico, idServico) => ({ tipo: 'horario', itens: [{ id: '1', rotulo: '10:00', valor: { data: '2026-11-25', hora: '10:00', idProfissional: 'p1', apelido: 'Pedro', idServico, servico, preco: 90, minutos: 40 } }] });
  const ag = (of, pedido = {}) => g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: 'esse das 10h, é cabelo e barba tá' }), { opcoes: of, pedido: { idCliente: 'cli-1', ...pedido } }, cfg);
  assert.equal(ag(ofH('corte adulto', 'c1')).final.resultado.code, 'pediu_dois_servicos');
  assert.ok(ag(ofH('corte adulto', 'c1'), { dois_avisado: T2 }).reqs.length > 0);
  assert.ok(ag(ofH('Cabelo adulto + barba', 'k1')).reqs.length > 0);
  // Cliente com pacote (24/11: 65 de 288 clientes ativos; todos de servico avulso): cabelo e barba vao pelo servico do pacote e o
  // outro em sequencia, nunca pelo combinado (outro servico: nao abate a sessao)
  const catP = [...cat, { idServico: 'b2', descricaoAgenda: 'BARBA EXPRESS', valorPadrao: 45 }, { idServico: 'b3', descricaoAgenda: 'Camuflagem Barba', valorPadrao: 50 }, { idServico: 'm1', descricaoAgenda: 'corte com maquina', valorPadrao: 70 },
    { idServico: 'j1', descricaoAgenda: 'corte juvenil 12 a 17 anos', valorPadrao: 75 }, { idServico: 'u1', descricaoAgenda: 'Corte de unha', valorPadrao: 20 }, { idServico: 'c9', descricaoAgenda: 'corte adulto 2º vez', valorPadrao: 45 }];
  const sec = (k) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(k).padStart(12, '0')}`;
  const pacote = (...ids) => ok(ids.length ? [{ idClientePacote: 'p1', descricao: 'Pacote', dataValidade: null, secoes: ids.map((x, k) => ({ idClienteItemPacote: sec(k), idProdutoServico: x, descricaoAgendaOnline: x })) }] : []);
  const ctxP = (pedido = {}, opcoes = {}) => ({ pedido: { idCliente: 'cli-1', ...pedido }, opcoes });
  const listaP = (respPac, texto, respCat = ok(catP)) => {
    const pp = g.bvGPlano(dois({ operacao: 'listar_servicos', texto }), ctxP(), cfg);
    assert.deepEqual(pp.reqs.map((q) => [q.path, q.qs.texto, q.qs.idCliente, Object.keys(q.qs).length]), [['/agenda/servicos', undefined, undefined, 0], ['/agenda/pacotes', undefined, 'cli-1', 1]], String(texto)); // catalogo todo + pacotes, juntos
    return conferidos(g.bvGPasso(pp.st, [respCat, respPac], cfg)).final;
  };
  const marcados = (r) => r.servicos.map((x) => [x.nome, !!x.pacote]);
  const naLista = (fim) => fim.efeitos.opcoes.itens.map((x) => x.valor.nome);
  // pacote so de corte: o corte do pacote vai ao modelo marcado; a lista do WhatsApp leva so as barbas (camuflagem nao e barba)
  f = listaP(pacote('c1', 'c1'), 'barba');
  assert.deepEqual(marcados(f.resultado), [['corte adulto', true], ['barba design', false], ['BARBA EXPRESS', false]]);
  assert.deepEqual(naLista(f), ['barba design', 'BARBA EXPRESS']);
  assert.match(f.resultado.orientacao, /tem pacote de corte adulto \(dado.*Não ofereça o serviço combinado.*pergunte qual serviço de barba ele quer.*exatamente dois ids, um de cabelo e um de barba/);
  assert.doesNotMatch(JSON.stringify(f.resultado), /aaaaaaaa|Pacote/); // nada do pacote alem do nome do servico vai ao modelo
  const idC1 = f.resultado.servicos[0].id, idB1 = f.resultado.servicos[1].id;
  assert.deepEqual(f.efeitos.pedido.dois_pacote, { cabelo: idC1, barba: null });
  const vistosP = f.efeitos.pedido.servicos_vistos, ofP = f.efeitos.opcoes;
  // a sequencia pedida pelo modelo resolve os dois ids (o do pacote nao esta na lista do WhatsApp)
  const hlP = (o, pedido = { dois_pacote: f.efeitos.pedido.dois_pacote }, opcoes = ofP, texto = 'barba design') => g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-11-25', texto_cliente: texto, ...o }), ctxP({ servicos_vistos: vistosP, ...pedido }, opcoes), cfg);
  assert.deepEqual(hlP({ id_opcoes_servicos: `${idC1},${idB1}` }).reqs.map((q) => q.qs.idServico), ['c1', 'b1']);
  // turno da escolha: o modelo busca SO a barba (a fala e "barba design", sem a marca) e o codigo monta o par, cabelo primeiro
  let par = hlP({ id_opcao_servico: idB1, qualquer: true });
  assert.deepEqual([par.reqs.map((q) => [q.path, q.qs.idServico]), par.st.meta.enc], [[['/servicos/profissionais', 'c1'], ['/servicos/profissionais', 'b1']], true]);
  // depois da lista de servicos (oferta de horario, de sequencia...) quem busca um so e atendido; sem a marca do pacote, tambem
  assert.deepEqual(hlP({ id_opcao_servico: idB1, qualquer: true }, undefined, { tipo: 'sequencia', itens: [] }).reqs.map((q) => q.qs.idServico), ['b1']);
  assert.deepEqual(hlP({ id_opcao_servico: idB1, qualquer: true }, {}).reqs.map((q) => q.qs.idServico), ['b1']);
  // pacote so de barba: falta o cabelo (unha, infantil, juvenil e 2a vez nao entram); a busca so do corte vira o par
  f = listaP(pacote('b1'));
  assert.deepEqual([marcados(f.resultado), naLista(f)], [[['barba design', true], ['corte adulto', false], ['corte com maquina', false]], ['corte adulto', 'corte com maquina']]);
  assert.match(f.resultado.orientacao, /pergunte qual serviço de cabelo ele quer/);
  par = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-11-25', id_opcao_servico: f.resultado.servicos[1].id, qualquer: true, texto_cliente: 'corte adulto' }), ctxP({ servicos_vistos: f.efeitos.pedido.servicos_vistos, dois_pacote: f.efeitos.pedido.dois_pacote }, f.efeitos.opcoes), cfg);
  assert.deepEqual(par.reqs.map((q) => q.qs.idServico), ['c1', 'b1']);
  // pacotes de corte e de barba: nada a perguntar e nenhuma lista de avulsos pendurada (a oferta fica como estava)
  f = listaP(pacote('c1', 'b1'));
  assert.deepEqual(marcados(f.resultado), [['corte adulto', true], ['barba design', true]]);
  assert.match(f.resultado.orientacao, /Sem perguntar o serviço, chame horarios_livres com id_opcoes_servicos com exatamente dois ids/);
  assert.equal(f.efeitos.opcoes, undefined);
  assert.deepEqual(Object.values(f.efeitos.pedido.dois_pacote).every(Boolean), true);
  // dois servicos de cabelo no pacote: o cliente escolhe entre eles (a lista leva so esses) e depois a barba
  f = listaP(pacote('c1', 'm1'));
  assert.deepEqual([naLista(f), f.efeitos.pedido.dois_pacote], [['corte adulto', 'corte com maquina'], { cabelo: null, barba: null }]);
  assert.match(f.resultado.orientacao, /pergunte qual serviço de cabelo ele quer.*depois pergunte qual de barba.*exatamente dois ids/);
  f = listaP(pacote('c1', 'm1', 'b1'));
  assert.deepEqual([naLista(f), f.efeitos.pedido.dois_pacote.cabelo, !!f.efeitos.pedido.dois_pacote.barba], [['corte adulto', 'corte com maquina'], null, true]);
  // sem pacote, pacote so do filho (juvenil), de camuflagem, de unha, de servico fora do catalogo ou "2a vez", secao sem id valido,
  // pacote vencido ou leitura com falha: seguem os combinados, e a marca do pacote de uma listagem anterior cai
  const vencido = ok([{ idClientePacote: 'p1', dataValidade: '2020-01-01T00:00:00', secoes: [{ idClienteItemPacote: sec(1), idProdutoServico: 'c1' }] }]);
  const semId = ok([{ idClientePacote: 'p1', secoes: [{ idClienteItemPacote: 'sec0', idProdutoServico: 'c1' }] }]);
  for (const rp of [pacote(), pacote('j1'), pacote('b3'), pacote('u1'), pacote('zz'), pacote('c9'), semId, resp(500, {}), resp(200, { erro: 1 }), undefined]) {
    f = listaP(rp);
    assert.deepEqual(f.resultado.servicos.map((x) => x.nome), ['Cabelo adulto + barba', 'Cabelo máquina + barba']);
    assert.match(f.resultado.orientacao, /dois horários seguidos/);
    assert.equal(f.efeitos.pedido.dois_pacote, null);
  }
  void vencido; // validade: a listagem nao tem dia; quem decide e a proposta (bvgSecoes com a data)
  // id da secao em maiusculas: os dois leitores concordam (o pacote vale)
  assert.deepEqual(marcados(listaP(ok([{ idClientePacote: 'p1', secoes: [{ idClienteItemPacote: sec(2), idProdutoServico: 'C1' }] }])).resultado)[0], ['corte adulto', true]);
  // catalogo com falha e pacotes ok: erro de infraestrutura, nunca "ok, zero servicos"
  f = listaP(pacote('c1'), undefined, resp(500, {}));
  assert.equal(f.resultado.ok, false);
  assert.equal(f.efeitos.opcoes, undefined);
  // turno seguinte sem a fala ("barba design") em que o modelo lista "cabelo e barba" de novo: quem tem pacote continua no caminho
  // do pacote (pedido.dois_pacote), nao cai nos combinados (TESTE, 24/11)
  const de2 = (texto, pedido) => g.bvGPlano(entrada({ operacao: 'listar_servicos', texto, texto_cliente: 'barba design' }), ctxP(pedido, ofP), cfg);
  const p2 = de2('cabelo e barba', { dois_pacote: { cabelo: idC1, barba: null } });
  assert.deepEqual(p2.reqs.map((q) => q.path), ['/agenda/servicos', '/agenda/pacotes']);
  assert.deepEqual(marcados(conferidos(g.bvGPasso(p2.st, [ok(catP), pacote('c1')], cfg)).final.resultado), [['corte adulto', true], ['barba design', false], ['BARBA EXPRESS', false]]);
  assert.deepEqual(de2('cabelo e barba', {}).reqs.map((q) => [q.path, q.qs.texto]), [['/agenda/servicos', 'cabelo']]); // sem pacote: a busca de sempre (combinados)
  assert.deepEqual(de2('barba', { dois_pacote: { cabelo: idC1, barba: null } }).reqs.map((q) => [q.path, q.qs.texto]), [['/agenda/servicos', 'barba']]); // outra busca segue como pedida
  // sem a fala dos dois e sem a marca do pacote ninguem le pacote na listagem
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'barba', texto_cliente: 'quero fazer a barba' }), ctxP(), cfg).reqs.map((q) => q.path), ['/agenda/servicos']);
  // duas buscas de servico no MESMO turno ("raspar na navalha" e depois "barba", TESTE 24/11): a segunda nao desfaz a lista dos
  // combinados; "vale uma vez" e por turno. No turno seguinte, com a lista dos combinados na tela, a busca do modelo segue como pedida.
  {
    const fala = 'Raspar na navalha e barba';
    const p1 = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'raspar na navalha', texto_cliente: fala }), null, cfg);
    const f1 = conferidos(g.bvGPasso(p1.st, p1.reqs.map(() => ok(cat)), cfg)).final;
    assert.deepEqual([nomes(f1.resultado), f1.efeitos.pedido.dois_turno], [['Cabelo adulto + barba', 'Cabelo máquina + barba'], T2]);
    const ctx2 = { pedido: { ...f1.efeitos.pedido }, opcoes: f1.efeitos.opcoes };
    const p2b = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'barba', texto_cliente: fala }), ctx2, cfg);
    assert.deepEqual(nomes(conferidos(g.bvGPasso(p2b.st, p2b.reqs.map(() => ok(cat)), cfg)).final.resultado), ['Cabelo adulto + barba', 'Cabelo máquina + barba']);
    const p3b = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'barba', texto_cliente: 'prefiro corte e barba separados', turno_id: T1 }), ctx2, cfg);
    assert.equal(nomes(conferidos(g.bvGPasso(p3b.st, p3b.reqs.map(() => ok(cat)), cfg)).final.resultado).length, 4);
  }
  // busca de servico sem resultado (PROD, 23/11): o resultado manda dizer qual nao achou, e a oferta anterior (a lista do outro
  // servico pedido) fica como estava
  {
    const pz = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'sobrancelha' }), { pedido: {}, opcoes: ofS }, cfg);
    const fz = g.bvGPasso(pz.st, [ok([])], cfg).final;
    assert.deepEqual([fz.resultado.ok, fz.resultado.total, fz.resultado.servicos], [true, 0, []]);
    assert.match(fz.resultado.orientacao, /nenhum serviço da loja com esse termo: diga ao cliente qual serviço você não achou.*sem trocar por outro/);
    assert.equal(fz.efeitos.opcoes, undefined);
    // com um resultado so a oferta tambem fica (PROD, 07/12); com dois ou mais, vira a lista
    const fa = conferidos(g.bvGPasso(pz.st, [ok([{ idServico: 'b1', descricaoAgenda: 'barba design', valorPadrao: 70 }])], cfg)).final;
    assert.deepEqual([fa.resultado.servicos.length, fa.efeitos.opcoes], [1, undefined]);
    assert.match(fa.resultado.orientacao, /^um serviço só com esse termo, e ele não vai em lista/);
    const f2 = conferidos(g.bvGPasso(pz.st, [ok([{ idServico: 'b1', descricaoAgenda: 'barba design', valorPadrao: 70 }, { idServico: 'b2', descricaoAgenda: 'barba simples', valorPadrao: 50 }])], cfg)).final;
    assert.equal(f2.efeitos.opcoes.itens.length, 2);
  }
  console.log('graces.test.js cabelo e barba ok');
}

// ---- Sequencia respeita barbeiro e periodo (owner, 24/11: "cabelo e barba de manha com o Pedro" trazia o dia inteiro de todos) ----
{
  const D = '2026-11-26';
  const ofS = { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: { idServico: 's1', nome: 'corte adulto', preco: 85, minutos: 40 } }, { id: '2', rotulo: 'barba', valor: { idServico: 's2', nome: 'barba', preco: 40, minutos: 30 } }] };
  const NOMES = { p1: 'Pedro', p2: 'Rui', p3: 'Beto', bj: 'Jayme', [TESTE]: 'ZZ TESTE' };
  const PEDRO = { idProfissional: 'p1', apelido: 'Pedro' };
  // a lista de barbeiros ja mostrada ao cliente (listar_barbeiros): '1' Pedro, '2' Rui, '3' Qualquer barbeiro
  const listados = { barbeiros: [{ opcao_id: '1', ...PEDRO }, { opcao_id: '2', idProfissional: 'p2', apelido: 'Rui' }], qualquer_opcao: '3' };
  const mais40 = (h) => { const m = Number(h.slice(0, 2)) * 60 + Number(h.slice(3)) + 40; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  // agenda = inicios de sequencia de cada barbeiro (corte 40 min + barba em seguida); fazem = quem faz cada servico
  const rodar = (pl, agenda, fazem, c = cfg, falhaEm = 0) => { // falhaEm: estagio (1 = barbeiros) cuja 1a resposta e um 500
    if (pl.final) return { fim: pl.final, reqs: 0, consultados: [] };
    const profs = (ids) => ok(ids.map((id) => ({ idProfissional: id, apelido: `${NOMES[id]} ` })));
    const grade = (q) => (q.path === '/agenda/horarios' ? ok({ horarios: [] }) : q.qs.idServico === 's1' ? ok({ minutos: 40, horarios: agenda[q.qs.idProfissional] || [] }) : ok({ minutos: 30, horarios: (agenda[q.qs.idProfissional] || []).map(mais40) }));
    let reqs = pl.reqs.length, estagios = 1;
    const consultados = [];
    let x = g.bvGPasso(pl.st, [profs(fazem[0]), profs(fazem[1])], c);
    while (x.reqs) {
      reqs += x.reqs.length; estagios += 1;
      assert.ok(x.reqs.length <= 20); // teto de consultas por estagio
      consultados.push(...new Set(x.reqs.map((q) => q.qs.idProfissional)));
      x = g.bvGPasso(x.st, x.reqs.map((q, k) => (estagios === falhaEm && k === 0 ? resp(500, { code: 'ERRO_INTERNO' }) : grade(q))), c);
    }
    return { fim: x.final, reqs, estagios, consultados };
  };
  const TODOS = [['p1', 'p2'], ['p1', 'p2']];
  const seq = (o, pedido, agenda, fazem = TODOS, c = cfg, falhaEm = 0, of = ofS) => rodar(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: D, ...o }), ctxOp(of, { idCliente: 'c1', ...pedido }), c), agenda, fazem, c, falhaEm);
  const lista = (x) => x.fim.resultado.opcoes.map((o) => `${o.hora} ${o.barbeiro}`);
  const AG = { p1: ['09:00', '14:00'], p2: ['10:00', '15:00'] };
  // agendar no turno da busca (T2) e no turno seguinte (T1), com a 1a opcao da lista
  const agendar = (x, turno) => semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: x.fim.resultado.opcoes[0].id, turno_id: turno }), ctxOp(x.fim.efeitos.opcoes, { idCliente: 'c1', ...x.fim.efeitos.pedido }), cfg)).final.resultado;

  // sem barbeiro e sem periodo: como antes (todos os barbeiros que fazem os dois, o dia inteiro); a contagem de chamadas e a base
  let x = seq({}, {}, AG);
  assert.deepEqual([lista(x), x.fim.resultado.orientacao, x.reqs, x.estagios], [['09:00 Pedro', '10:00 Rui', '14:00 Pedro', '15:00 Rui'], undefined, 8, 2]); // 2 + 2 barbeiros x (2 grades + 1 ocupacao)
  assert.deepEqual([x.fim.efeitos.pedido.busca.outros, x.fim.efeitos.pedido.barbeiro], [false, undefined]);
  assert.equal(agendar(x, T2).aguardando_confirmacao, true); // lista do pedido: segue como antes
  const BASE = x.reqs;

  // periodo: ha no periodo => so as do periodo (pelo inicio da sequencia)
  x = seq({ periodo: 'manha' }, {}, AG);
  assert.deepEqual([lista(x), x.fim.resultado.orientacao, x.reqs], [['09:00 Pedro', '10:00 Rui'], undefined, BASE]);
  x = seq({ periodo: 'tarde' }, {}, AG);
  assert.deepEqual(lista(x), ['14:00 Pedro', '15:00 Rui']);
  // nao ha no periodo, ha no dia => diz isso e entrega as do dia; quem escolhe e o cliente (nao vira proposta no turno da busca)
  x = seq({ periodo: 'noite' }, {}, AG);
  assert.deepEqual([lista(x), x.reqs], [['09:00 Pedro', '10:00 Rui', '14:00 Pedro', '15:00 Rui'], BASE]);
  assert.match(x.fim.resultado.orientacao, /^sem horário para os serviços em sequência de noite nesse dia: diga isso ao cliente; a lista traz os horários do dia\. Pergunte qual horário ele prefere, sem escolher por ele$/);
  assert.equal(x.fim.efeitos.pedido.busca.outros, true);
  assert.equal(agendar(x, T2).code, 'cliente_nao_escolheu');
  assert.equal(agendar(x, T1).aguardando_confirmacao, true);
  // "depois das 18h" segue a mesma regra do periodo (antes a lista saia vazia e sem orientacao)
  x = seq({ a_partir: '18:00' }, {}, AG);
  assert.equal(lista(x).length, 4);
  assert.match(x.fim.resultado.orientacao, /^sem horário para os serviços em sequência a partir das 18:00 nesse dia: diga isso/);
  assert.deepEqual(lista(seq({ a_partir: '14:00' }, {}, AG)), ['14:00 Pedro', '15:00 Rui']);
  // nao ha no dia: a decisao de sempre (barbeiros diferentes | agendar separado), com ou sem periodo
  for (const o of [{}, { periodo: 'manha' }]) {
    x = seq(o, {}, {});
    assert.deepEqual([x.fim.resultado.sem_barbeiro_unico, x.fim.efeitos.opcoes.tipo, x.reqs], [true, 'modo_encadeamento', BASE]);
  }

  // barbeiro escolhido (pela opcao ou o que ja vale na conversa) e ele tem: so ele e consultado e so as dele saem
  for (const [o, pedido] of [[{ id_opcao_barbeiro: '1' }, listados], [{}, { barbeiro: PEDRO }]]) {
    x = seq(o, pedido, AG);
    assert.deepEqual([lista(x), x.fim.resultado.orientacao, x.consultados, x.reqs, x.estagios], [['09:00 Pedro', '14:00 Pedro'], undefined, ['p1'], 5, 2]); // 2 + (2 grades + 1 ocupacao)
    assert.deepEqual([x.fim.efeitos.pedido.barbeiro, x.fim.efeitos.pedido.busca.outros], [PEDRO, false]); // segue valendo na conversa
  }
  x = seq({ id_opcao_barbeiro: '1', periodo: 'manha' }, listados, AG);
  assert.deepEqual([lista(x), x.fim.resultado.orientacao, x.reqs], [['09:00 Pedro'], undefined, 5]);
  // ele nao tem no dia e outros tem: diz isso pelo apelido e entrega as dos outros; as chamadas nao passam das de antes
  x = seq({ id_opcao_barbeiro: '1' }, listados, { p2: AG.p2 });
  assert.deepEqual([lista(x), x.consultados, x.reqs, x.estagios], [['10:00 Rui', '15:00 Rui'], ['p1', 'p2'], BASE, 3]);
  assert.match(x.fim.resultado.orientacao, /^Pedro não tem horário para os serviços em sequência nesse dia: diga isso ao cliente; os horários da lista são de outros barbeiros\. Pergunte qual horário ele prefere, sem escolher por ele$/);
  assert.equal(x.fim.efeitos.pedido.busca.outros, true);
  assert.equal(agendar(x, T2).code, 'cliente_nao_escolheu'); // pediu o Pedro: a sequencia de outro barbeiro espera a resposta dele
  assert.equal(agendar(x, T1).aguardando_confirmacao, true);
  // ele nao tem no periodo: as dele em outro horario e as de outros barbeiros no periodo (a das 15:00 do Rui nao atende nem um nem outro)
  x = seq({ periodo: 'manha' }, { barbeiro: PEDRO }, { p1: ['14:00'], p2: AG.p2 });
  assert.deepEqual([lista(x), x.reqs], [['10:00 Rui', '14:00 Pedro'], BASE]);
  assert.match(x.fim.resultado.orientacao, /^Pedro não tem horário para os serviços em sequência de manha nesse dia: diga isso ao cliente; a lista traz os horários dele em outro horário do dia e os de outros barbeiros de manha nesse dia\. Pergunte/);
  x = seq({ periodo: 'manha' }, { barbeiro: PEDRO }, { p1: ['14:00'] }); // so ele tem, e fora do periodo
  assert.deepEqual(lista(x), ['14:00 Pedro']);
  assert.match(x.fim.resultado.orientacao, /a lista traz os horários dele em outro horário do dia\. Pergunte/);
  assert.equal(agendar(x, T2).code, 'cliente_nao_escolheu'); // unica opcao, mas fora do que ele pediu
  x = seq({ periodo: 'manha' }, { barbeiro: PEDRO }, { p2: ['15:00'] }); // nem ele no dia, nem ninguem no periodo
  assert.deepEqual(lista(x), ['15:00 Rui']);
  assert.match(x.fim.resultado.orientacao, /^Pedro não tem horário para os serviços em sequência nesse dia: diga isso ao cliente; os horários da lista são de outros barbeiros, em outro horário do dia \(de manha nesse dia não há com ninguém\)\. Pergunte/);
  x = seq({ periodo: 'manha' }, { barbeiro: PEDRO }, {}); // ninguem no dia: a decisao de sempre
  assert.deepEqual([x.fim.resultado.sem_barbeiro_unico, x.reqs], [true, BASE]);
  // ele nao faz um dos servicos: diz isso e entrega as de quem faz os dois, sem consultar a agenda dele
  x = seq({ id_opcao_barbeiro: '1' }, listados, AG, [['p1', 'p2'], ['p2']]);
  assert.deepEqual([lista(x), x.consultados, x.reqs], [['10:00 Rui', '15:00 Rui'], ['p2'], 5]);
  assert.match(x.fim.resultado.orientacao, /^Pedro não faz todos os serviços pedidos: diga isso ao cliente; os horários da lista são de outros barbeiros\. Pergunte/);
  assert.equal(seq({ id_opcao_barbeiro: '1' }, listados, AG, [['p1'], ['p2']]).fim.resultado.sem_barbeiro_unico, true); // ninguem faz os dois
  // hora aproximada: vale entre as sequencias dele
  x = seq({ id_opcao_barbeiro: '1', hora: '14:30' }, listados, AG);
  assert.deepEqual([lista(x), x.reqs], [['14:00 Pedro'], 5]);
  // teto de barbeiros por estagio: o escolhido e sempre consultado, mesmo sendo o ultimo da lista da Graces
  const c2 = { ...cfg, graces: { max_consultas_estagio: 6 } }; // 2 barbeiros
  x = seq({}, { barbeiro: PEDRO }, { p3: ['11:00'] }, [['p2', 'p3', 'p1'], ['p2', 'p3', 'p1']], c2);
  assert.deepEqual([x.consultados, x.fim.resultado.sem_barbeiro_unico], [['p1', 'p2'], true]);

  // qualquer=true (campo ou o item "Qualquer barbeiro"): todos, mesmo com barbeiro ja escolhido na conversa
  for (const o of [{ qualquer: true }, { id_opcao_barbeiro: '3' }]) {
    x = seq(o, { ...listados, barbeiro: PEDRO }, AG);
    assert.deepEqual([lista(x), x.fim.resultado.orientacao, x.reqs, x.fim.efeitos.pedido.barbeiro], [['09:00 Pedro', '10:00 Rui', '14:00 Pedro', '15:00 Rui'], undefined, BASE, undefined]);
  }

  // clausula petrea: barbeiro so da equipe escolhido => encaminha, sem consultar; na resposta da Graces ele nunca entra na lista
  const cj = { ...cfg, humanos: [{ id: 'bj', nome: 'Jayme' }] };
  x = seq({}, { barbeiro: { idProfissional: 'bj', apelido: 'Jayme' } }, AG, TODOS, cj);
  assert.deepEqual([x.fim.resultado.code, x.fim.resultado.motivo, x.fim.efeitos.pedido.handoff, x.reqs], ['encaminhar_equipe', 'barbeiro_humano', true, 0]);
  x = seq({ periodo: 'manha' }, {}, { ...AG, bj: ['08:00'], [TESTE]: ['08:00'] }, [['bj', TESTE, 'p1', 'p2'], ['bj', TESTE, 'p1', 'p2']], cj);
  assert.deepEqual([lista(x), x.consultados], [['09:00 Pedro', '10:00 Rui'], ['p1', 'p2']]);
  x = seq({ id_opcao_barbeiro: '1' }, listados, { bj: ['08:00'], [TESTE]: ['08:00'] }, [['bj', TESTE, 'p1'], ['bj', TESTE, 'p1']], cj); // sem alternativa que possa ser ofertada
  assert.deepEqual([x.fim.resultado.sem_barbeiro_unico, x.consultados], [true, ['p1']]);
  assert.doesNotMatch(JSON.stringify(x.fim), /Jayme|TESTE/);
  // opcao de barbeiro que nao veio de uma lista (id inventado, o nome no lugar do id) ou o barbeiro de teste: nunca troca de barbeiro em
  // silencio, e a recusa diz o que fazer (a oferta guardada e a de servicos: "mande a lista de novo" nao dizia qual)
  for (const [o, pedido] of [[{ id_opcao_barbeiro: '9' }, listados], [{ id_opcao_barbeiro: 'Pedro' }, {}], [{}, { barbeiro: { idProfissional: TESTE, apelido: 'ZZ TESTE' } }]]) {
    x = seq(o, pedido, AG);
    assert.deepEqual([x.fim.resultado.code, x.reqs, x.fim.efeitos], ['barbeiro_nao_listado', 0, {}]);
    assert.match(x.fim.resultado.orientacao, /nada foi consultado: chame listar_barbeiros com id_opcao_servico de um dos serviços e repita esta busca com o id_opcao_barbeiro da lista; se o cliente não pediu barbeiro, busque sem barbeiro$/);
  }

  // conversao do pacote (busca de UM servico vira o par): barbeiro, qualquer e periodo que o modelo mandou seguem valendo
  const pac = (o, pedido = {}) => g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, id_opcao_servico: '2', ...o }), ctxOp(ofS, { idCliente: 'c1', dois_pacote: { cabelo: '1', barba: null }, ...listados, ...pedido }), cfg);
  let pp = pac({ id_opcao_barbeiro: '1', periodo: 'manha' });
  assert.deepEqual([pp.st.in.id_opcoes_servicos, pp.st.in.id_opcao_barbeiro, pp.st.meta.enc, pp.st.meta.esc, pp.st.meta.periodo], [['1', '2'], '1', true, PEDRO, 'manha']);
  x = rodar(pp, AG, TODOS);
  assert.deepEqual([lista(x), x.reqs], [['09:00 Pedro'], 5]);
  assert.deepEqual(x.fim.efeitos.opcoes.itens[0].valor.itens.map((it) => [it.servico, it.hora, it.apelido]), [['corte adulto', '09:00', 'Pedro'], ['barba', '09:40', 'Pedro']]);
  assert.deepEqual(pac({ periodo: 'tarde' }, { barbeiro: PEDRO }).st.meta.esc, PEDRO); // sem a opcao, o barbeiro ja escolhido na conversa
  pp = pac({ qualquer: true, periodo: 'tarde' }, { barbeiro: PEDRO });
  assert.deepEqual([pp.st.in.qualquer, pp.st.meta.esc, pp.st.meta.periodo], [true, null, 'tarde']);
  assert.deepEqual(lista(rodar(pp, AG, TODOS)), ['14:00 Pedro', '15:00 Rui']);
  assert.deepEqual([pac({}).st.meta.esc, pac({}).st.meta.periodo], [null, undefined]); // sem barbeiro e sem periodo: como antes

  // "Outro dia" (mesma sequencia em outra data) leva periodo e barbeiro; "Barbeiros diferentes" leva so o periodo
  const modos = { tipo: 'modo_encadeamento', itens: [{ id: '1', rotulo: 'Outro dia', valor: 'outro_dia' }, { id: '2', rotulo: 'Barbeiros diferentes', valor: 'barbeiros_diferentes' }] };
  const pedM = { idCliente: 'c1', barbeiro: PEDRO, seq_dia: '2026-11-25', servicos: ofS.itens.map((it) => ({ opcao_id: it.id, ...it.valor })) };
  const modo = (id, o) => g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao: id, data: D, ...o }), ctxOp(modos, pedM), cfg);
  pp = modo('1', { periodo: 'tarde' });
  assert.deepEqual([pp.st.meta.etapa, pp.st.meta.esc, pp.st.meta.periodo], ['enc_prof', PEDRO, 'tarde']);
  assert.deepEqual(lista(rodar(pp, AG, TODOS)), ['14:00 Pedro']);
  pp = modo('2', { periodo: 'tarde' });
  assert.deepEqual([pp.st.meta.etapa, pp.st.meta.esc, pp.st.meta.periodo], ['dif_prof', null, 'tarde']);
  const dif = (o, agenda) => rodar(modo('2', o), agenda, [['p1'], ['p2']]).fim; // corte so com o Pedro, barba so com o Rui
  let fd = dif({ periodo: 'tarde' }, { p1: ['09:00', '14:00'], p2: ['09:00', '14:00'] });
  assert.deepEqual([fd.resultado.opcoes.map((o) => `${o.hora} ${o.barbeiros.join('+')}`), fd.resultado.orientacao, fd.efeitos.pedido.busca.outros, fd.efeitos.pedido.barbeiro], [['14:00 Pedro+Rui'], undefined, false, undefined]);
  fd = dif({ periodo: 'noite' }, { p1: ['09:00', '14:00'], p2: ['09:00', '14:00'] });
  assert.deepEqual([fd.resultado.opcoes.map((o) => o.hora), fd.efeitos.pedido.busca.outros], [['09:00', '14:00'], true]);
  assert.match(fd.resultado.orientacao, /^sem horário para os serviços em sequência de noite nesse dia: diga isso ao cliente; a lista traz os horários do dia\. Pergunte/);

  // ---- revisao de 24/11 ----
  const vistos = ofS.itens.map((it) => ({ id: it.id, ...it.valor }));
  const depois = (x, pedido = {}) => ctxOp(x.fim.efeitos.opcoes, { idCliente: 'c1', servicos_vistos: vistos, ...pedido, ...x.fim.efeitos.pedido }); // o contexto da chamada seguinte
  // A. pacote + barbeiro: quem pede um barbeiro passa por listar_barbeiros, que troca a oferta para barbeiros e guarda UM servico no
  // pedido; a busca desse servico (pelo id, pelo nome ou sem servico nenhum) continua virando o par, com o barbeiro e o periodo
  const ofB = { tipo: 'barbeiro', itens: [{ id: '1', rotulo: 'Pedro', valor: PEDRO }, { id: '2', rotulo: 'Rui', valor: { idProfissional: 'p2', apelido: 'Rui' } }, { id: '3', rotulo: 'Qualquer barbeiro', valor: { qualquer: true } }] };
  const pedB = { idCliente: 'c1', dois_pacote: { cabelo: '1', barba: null }, servicos_vistos: vistos, servico: { ...ofS.itens[1].valor, opcao_id: '2' }, ...listados };
  const pacB = (o, pedido = pedB, of = ofB) => g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, id_opcao_barbeiro: '1', periodo: 'manha', ...o }), ctxOp(of, pedido), cfg);
  for (const o of [{ id_opcao_servico: '2' }, {}, { id_opcao_servico: 'barba' }]) {
    pp = pacB(o);
    assert.deepEqual([pp.st.in.id_opcoes_servicos, pp.st.in.id_opcao_servico, pp.st.in.servico_nome, pp.st.meta.esc, pp.st.meta.periodo, pp.reqs.map((q) => q.qs.idServico)], [['1', '2'], undefined, undefined, PEDRO, 'manha', ['s1', 's2']], JSON.stringify(o));
    x = rodar(pp, AG, TODOS);
    assert.deepEqual([lista(x), x.reqs], [['09:00 Pedro'], 5]);
    assert.deepEqual(x.fim.efeitos.opcoes.itens[0].valor.itens.map((it) => [it.servico, it.hora]), [['corte adulto', '09:00'], ['barba', '09:40']]);
  }
  assert.deepEqual(pacB({ id_opcao_barbeiro: '3' }).st.meta.esc, null); // "Qualquer barbeiro" da lista: o par, com todos
  // pacote de barba e a busca do corte: o par sai na mesma ordem (cabelo primeiro)
  assert.deepEqual(pacB({}, { ...pedB, dois_pacote: { cabelo: null, barba: '2' }, servico: { ...ofS.itens[0].valor, opcao_id: '1' } }).st.in.id_opcoes_servicos, ['1', '2']);
  // segue sendo busca de um servico so: sem a marca do pacote, depois que a oferta ja e de horarios, e o proprio servico do pacote
  for (const um of [pacB({ id_opcao_servico: '2' }, { ...pedB, dois_pacote: null }), pacB({}, pedB, { tipo: 'horario', itens: [] }), pacB({ id_opcao_servico: '1' })]) {
    assert.deepEqual([um.st.meta.enc, um.reqs.map((q) => q.path)], [undefined, ['/agenda/horarios-livres', '/agenda/horarios']]);
  }
  // B. hora pedida sem horario perto: a lista traz os mais proximos e espera a escolha do cliente, como na busca de um servico
  x = seq({ id_opcao_barbeiro: '1', hora: '17:00' }, listados, AG);
  assert.deepEqual([lista(x), x.fim.efeitos.pedido.busca.outros], [['09:00 Pedro', '14:00 Pedro'], true]);
  assert.match(x.fim.resultado.orientacao, /^não há horário perto das 17:00/);
  assert.equal(agendar(x, T2).code, 'cliente_nao_escolheu');
  assert.equal(agendar(x, T1).aguardando_confirmacao, true);
  assert.deepEqual([x.fim.efeitos.pedido.busca.outros, x.fim.efeitos.pedido.busca.fora], [true, false]); // "mais proximos" nao e lista fora do pedido: segue travando o turno
  // C. busca dia a dia no mesmo turno ("de manha, qualquer dia" | "depois das 18"): o dia que so tem sequencia fora do pedido nao
  // trava a busca do dia seguinte; a lista que atendeu o pedido continua sendo a unica do turno
  const outroDia = (x, o) => g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: '2026-11-27', ...o }), depois(x), cfg);
  for (const o of [{ periodo: 'manha' }, { a_partir: '18:00' }]) {
    x = seq(o, { servicos_vistos: vistos }, { p1: ['14:00'], p2: ['15:00'] });
    assert.deepEqual([x.fim.efeitos.pedido.busca.n, x.fim.efeitos.pedido.busca.outros, x.fim.efeitos.pedido.busca.fora, x.fim.efeitos.opcoes.tipo], [2, true, true, 'sequencia']);
    assert.deepEqual(outroDia(x, o).reqs.map((q) => q.path), ['/servicos/profissionais', '/servicos/profissionais']);
  }
  x = seq({ periodo: 'manha' }, { servicos_vistos: vistos }, AG);
  assert.equal(outroDia(x, { periodo: 'manha' }).final.resultado.code, 'lista_ja_definida');
  // D. o cliente toca num item da lista mista e o modelo repete a MESMA busca antes de agendar: a busca guarda o turno da primeira e a
  // escolha passa; no turno da primeira busca a barreira segue valendo, e uma busca diferente volta a contar do turno dela
  const mista = (turno, ctx) => rodar(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: D, periodo: 'manha', turno_id: turno }), ctx, cfg), { p1: ['14:00'], p2: AG.p2 }, TODOS);
  const m1 = mista(T1, ctxOp(ofS, { idCliente: 'c1', servicos_vistos: vistos, barbeiro: PEDRO }));
  assert.deepEqual([lista(m1), m1.fim.efeitos.pedido.busca.turno, m1.fim.efeitos.pedido.busca.outros], [['10:00 Rui', '14:00 Pedro'], T1, true]);
  assert.equal(agendar(m1, T1).code, 'cliente_nao_escolheu');
  const m2 = mista(T2, depois(m1));
  assert.deepEqual([lista(m2), m2.fim.efeitos.pedido.busca.turno, m2.fim.efeitos.pedido.busca.outros], [['10:00 Rui', '14:00 Pedro'], T1, true]);
  assert.equal(agendar(m2, T2).aguardando_confirmacao, true);
  assert.equal(agendar(mista(T1, depois(m1)), T1).code, 'cliente_nao_escolheu'); // a repeticao no turno da primeira busca nao libera
  x = rodar(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: D, periodo: 'noite' }), depois(m1), cfg), AG, TODOS); // outra busca, no T2
  assert.deepEqual([x.fim.efeitos.pedido.busca.turno, agendar(x, T2).code], [T2, 'cliente_nao_escolheu']);
  // E. com hora pedida a lista e so um trecho: a orientacao fala dos itens entregues
  x = seq({ periodo: 'manha', hora: '10:00' }, { barbeiro: PEDRO }, { p1: ['14:00'], p2: ['10:00', '15:00'] });
  assert.deepEqual(lista(x), ['10:00 Rui']);
  assert.match(x.fim.resultado.orientacao, /^Pedro não tem horário para os serviços em sequência de manha nesse dia: diga isso ao cliente; os horários da lista são de outros barbeiros\. Pergunte qual horário ele prefere, sem escolher por ele$/);
  x = seq({ periodo: 'noite', hora: '19:00' }, {}, AG);
  assert.deepEqual(lista(x), ['14:00 Pedro', '15:00 Rui']);
  assert.match(x.fim.resultado.orientacao, /^não há horário perto das 19:00; a lista traz os mais próximos.*; sem horário para os serviços em sequência de noite nesse dia: diga isso ao cliente; a lista traz outros horários do dia\. Pergunte/);
  x = seq({ periodo: 'manha', hora: '15:00' }, { barbeiro: PEDRO }, { p1: ['14:00'], p2: ['10:00', '15:00'] }); // perto das 15h so ha o dele
  assert.deepEqual(lista(x), ['14:00 Pedro']);
  assert.match(x.fim.resultado.orientacao, /a lista traz os horários dele em outro horário do dia\. Pergunte/);
  // G. a consulta dos outros barbeiros (estagio a mais) falha: as do barbeiro escolhido, ja calculadas, seguem; sem nenhuma dele, e falha
  x = seq({ periodo: 'manha' }, { barbeiro: PEDRO }, { p1: ['14:00'], p2: AG.p2 }, TODOS, cfg, 3);
  assert.deepEqual([x.fim.resultado.ok, lista(x), x.estagios, x.fim.efeitos.falha.operacao], [true, ['14:00 Pedro'], 3, 'horarios_livres']);
  assert.match(x.fim.resultado.orientacao, /^Pedro não tem horário para os serviços em sequência de manha nesse dia: diga isso ao cliente; a lista traz os horários dele em outro horário do dia\. Pergunte/);
  x = seq({ periodo: 'manha' }, { barbeiro: PEDRO }, { p2: AG.p2 }, TODOS, cfg, 3);
  assert.deepEqual([x.fim.resultado.ok, x.fim.efeitos.opcoes, !!x.fim.efeitos.falha], [false, undefined, true]);
  assert.equal(seq({}, {}, AG, TODOS, cfg, 2).fim.resultado.ok, false); // sem barbeiro escolhido: como antes
  console.log('graces.test.js sequencia com barbeiro e periodo ok');
}

// Turno de retorno do atendimento humano (owner, 2026-11-25): a conversa acabou de voltar da equipe e nada a devolve neste turno
{
  const assert = require('assert');
  const ent = entrada({ operacao: 'transferir_atendimento', motivo: 'pediu_pessoa' });
  const comum = g.bvGPlano(ent, { pedido: { idCliente: 'c1' } }, cfg).final;
  assert.deepEqual([comum.resultado.code, !!comum.efeitos.handoff, comum.efeitos.pedido.handoff], ['encaminhar_equipe', true, true]);
  const outro = g.bvGPlano(ent, { pedido: { idCliente: 'c1', retorno: '99999999-9999-4999-8999-999999999999' } }, cfg).final;
  assert.equal(outro.resultado.code, 'encaminhar_equipe'); // marca de outro turno: vale a regra normal
  const r = g.bvGPlano(ent, { pedido: { idCliente: 'c1', retorno: ent.turno_id } }, cfg).final;
  assert.deepEqual([r.resultado.ok, r.resultado.code, r.efeitos.handoff, r.efeitos.pedido.handoff, r.resultado.texto], [false, 'equipe_neste_turno', undefined, undefined, undefined]);
  assert.match(r.resultado.orientacao, /sem dizer nome de barbeiro e sem prometer retorno da equipe/);
  assert.match(r.resultado.orientacao, /ofereça o que você faz \(ver, marcar, remarcar ou cancelar horário\)$/); // cliente comum: como era
  // cliente que so a equipe agenda (03/12): a orientacao sem "marcar" so sai quando o motivo e o agendamento dele (bloco "jayme");
  // atraso, pedido de pessoa e os demais motivos levam a orientacao de todo mundo
  const rE = g.bvGPlano(ent, { pedido: { idCliente: 'c1', retorno: ent.turno_id, ultimo: { humano: 'Jayme' } } }, cfg).final;
  assert.equal(rE.resultado.code, 'equipe_neste_turno');
  assert.equal(rE.resultado.orientacao, r.resultado.orientacao);
  assert.deepEqual([r.efeitos.falha.motivo, r.efeitos.falha.code], ['retorno_sem_transferir|pediu_pessoa', 'equipe_neste_turno']);
  // fim de estagio (bvGPasso) que passaria para a equipe: sai a transferencia, fica o resto dos efeitos (proposta fechada)
  const fimEquipe = { final: { resultado: { ok: false, code: 'encaminhar_equipe', motivo: 'pacote', texto: 'x' }, efeitos: { pedido: { handoff: true }, handoff: { queueId: 78 }, falha: { operacao: 'cancelar' }, proposta_upd: { id: 'p1', estado: 'falhou' } } } };
  const s = g.bvgSemRetransferir(fimEquipe, { retorno: 't1' }, 't1').final;
  assert.deepEqual([s.resultado.code, s.efeitos.handoff, s.efeitos.pedido, s.efeitos.proposta_upd, s.efeitos.falha.operacao], ['equipe_neste_turno', undefined, {}, { id: 'p1', estado: 'falhou' }, 'cancelar']);
  assert.equal(g.bvgSemRetransferir(fimEquipe, { retorno: 't1' }, 't2'), fimEquipe);
  assert.equal(g.bvgSemRetransferir(fimEquipe, {}, undefined), fimEquipe); // sem turno nao ha marca que valha
  const semEfeito = { final: { resultado: { ok: true }, efeitos: {} } };
  assert.equal(g.bvgSemRetransferir(semEfeito, { retorno: 't1' }, 't1'), semEfeito);
  console.log('graces.test.js retorno sem nova transferencia ok');
}

// ---- Fila da vez (26/11/2026): quando o sistema indica o barbeiro, vem primeiro quem ha mais tempo nao recebe um agendamento indicado ----
{
  const D = '2026-12-01', SV = { idServico: 's1', nome: 'corte adulto', preco: 85, minutos: 40, opcao_id: '1' };
  const cfgR = { ...cfg, rodizio: { ligado: true, janela_dias: 30 } }, cfgOff = { ...cfg, rodizio: { ligado: false, janela_dias: 30 } };
  const BS = ['K', 'B', 'P', 'R'].map((n) => ({ idProfissional: `id-${n}`, apelido: n }));
  const ped = (extra = {}) => ({ idCliente: 'c1', servico: SV, barbeiros: BS.map((b, k) => ({ opcao_id: String(k + 1), ...b })), qualquer_opcao: '5', ...extra });
  const HS = ['09:00', '09:40', '10:20', '11:00', '11:40'];
  const t = (n) => `2026-11-${String(n).padStart(2, '0')}T12:00:00.000Z`;
  // roda a busca de horarios; livres = { apelido: [horas] } (sem a chave, o barbeiro tem todas); devolve o resultado, os efeitos e a ordem consultada
  const busca = (o, ctx0, c = cfgR, livres = {}) => {
    const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, ...o }), { opcoes: {}, pedido: ped(), ...ctx0 }, c);
    const ordem = p.reqs.filter((q) => q.path === '/agenda/horarios-livres').map((q) => q.qs.idProfissional.slice(3));
    const grade = (q) => (q.path === '/agenda/horarios' ? resp(500, {}) : ok({ minutos: 40, horarios: livres[q.qs.idProfissional.slice(3)] || HS }));
    const f = g.bvGPasso(p.st, p.reqs.map(grade), c).final;
    return { f, ordem, lista: f.efeitos.opcoes.itens.map((x) => `${x.valor.hora} ${x.valor.apelido}`), marcas: f.efeitos.opcoes.itens.map((x) => x.valor.indicado) };
  };

  // funcao da fila: sem historico, com historico, empate, desligado
  const ids = (bs) => bs.map((b) => b.apelido).join('');
  assert.equal(ids(g.bvgFila(BS, {})), 'KBPR'); // ninguem tem registro: a ordem recebida
  assert.equal(ids(g.bvgFila(BS, { 'id-K': t(20), 'id-P': t(18) })), 'BRPK'); // sem registro primeiro (B, R); depois o mais antigo (P) e o mais novo (K)
  assert.equal(ids(g.bvgFila(BS, { 'id-K': t(20), 'id-B': t(20), 'id-P': t(20), 'id-R': t(20) })), 'KBPR'); // empate: a ordem recebida
  assert.equal(ids(g.bvgFila(BS, { 'id-B': t(20), 'id-X': t(1) })), 'KPRB'); // registro de quem nao esta na lista nao muda nada
  assert.equal(ids(g.bvgFila(BS, { 'id-K': 'lixo', 'id-B': t(2) })), 'KPRB'); // data ilegivel vale como sem registro
  assert.equal(g.bvgFila(BS, null), BS); // desligado: a mesma lista, a ordem da Graces
  assert.equal(ids(BS), 'KBPR'); // a funcao nao muda a lista recebida

  // funcao da reparticao: em roda; quem nao tem o horario e pulado; o fixo (colado) ganha sem mexer na fila
  const cand = (livres) => (hh) => BS.filter((b) => (livres[b.apelido] || HS).includes(hh)).map((b) => ({ b }));
  const rep = (horas, livres, fila, fixo) => [...g.bvgRepartir(horas, cand(livres), fila, fixo).entries()].map(([hh, c]) => `${hh}${c.b.apelido}`).join(' ');
  assert.equal(rep(HS, {}, BS), '09:00K 09:40B 10:20P 11:00R 11:40K');
  assert.equal(rep(HS, { B: ['09:00', '11:00'] }, BS), '09:00K 09:40P 10:20R 11:00B 11:40K'); // B nao tem 09:40 nem 10:20: nao e sorteado nelas
  assert.equal(rep(HS, {}, [BS[1], BS[3], BS[0], BS[2]]), '09:00B 09:40R 10:20K 11:00P 11:40B');
  assert.equal(rep(HS, {}, null), '09:00K 09:40K 10:20K 11:00K 11:40K'); // desligado: o primeiro vence, como antes
  assert.equal(rep(HS, {}, BS, (hh) => (hh === '09:40' ? { b: BS[3] } : null)), '09:00K 09:40R 10:20B 11:00P 11:40R'); // o fixo (R as 09:40) nao gasta a vez dele: o R ainda e o proximo da fila no fim
  assert.equal(ids(BS), 'KBPR');

  // listar_barbeiros: a ordem da lista e a da fila; "Qualquer barbeiro" continua por ultimo; Jayme e o de teste nunca entram
  const lb = (rodizio, c = cfgR) => {
    const p = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: '1' }), { opcoes: { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: SV }] }, pedido: {}, rodizio }, c);
    return g.bvGPasso(p.st, [ok([...BS, { idProfissional: TESTE, apelido: 'ZZ TESTE' }, { idProfissional: 'id-J', apelido: 'Jayme' }])], { ...c, humanos: [{ id: 'id-J', nome: 'Jayme' }] }).final;
  };
  assert.deepEqual(lb({}).resultado.barbeiros.map((b) => b.nome), ['K', 'B', 'P', 'R', 'Qualquer barbeiro']);
  assert.deepEqual(lb({ 'id-K': t(20), 'id-B': t(19) }).resultado.barbeiros.map((b) => b.nome), ['P', 'R', 'B', 'K', 'Qualquer barbeiro']);
  assert.deepEqual(lb({ 'id-K': t(20) }, cfgOff).resultado.barbeiros.map((b) => b.nome), ['K', 'B', 'P', 'R', 'Qualquer barbeiro']); // desligado: ordem da Graces
  assert.doesNotMatch(JSON.stringify(lb({ 'id-K': t(20) })), /Jayme|TESTE|indicado/);

  // horarios_livres com qualquer barbeiro: repartidos em roda, na ordem da fila; a ordem da consulta (e do corte de 10) tambem
  let x = busca({ qualquer: true }, { rodizio: {} });
  assert.deepEqual([x.ordem.join(''), x.lista], ['KBPR', ['09:00 K', '09:40 B', '10:20 P', '11:00 R', '11:40 K']]);
  assert.equal(x.f.resultado.quem_tem_horario, 'K a partir de 09:00; B a partir de 09:00; P a partir de 09:00; R a partir de 09:00');
  x = busca({ qualquer: true }, { rodizio: { 'id-K': t(20), 'id-P': t(18) } }); // fila: B, R, P, K
  assert.deepEqual([x.ordem.join(''), x.lista], ['BRPK', ['09:00 B', '09:40 R', '10:20 P', '11:00 K', '11:40 B']]);
  assert.deepEqual(x.f.resultado.por_barbeiro.map((b) => b.barbeiro), ['B', 'R', 'P', 'K']);
  assert.match(x.f.resultado.quem_tem_horario, /^B a partir de 09:00; R a partir/);
  x = busca({ qualquer: true }, { rodizio: { 'id-K': t(20) } }, cfgR, { B: ['09:00', '11:00'] }); // B so tem duas horas
  assert.deepEqual(x.lista, ['09:00 B', '09:40 P', '10:20 R', '11:00 K', '11:40 P']);
  // com a chave desligada: como antes (a ordem da Graces e o primeiro vence), mesmo com historico
  x = busca({ qualquer: true }, { rodizio: { 'id-K': t(20) } }, cfgOff);
  assert.deepEqual([x.ordem.join(''), x.lista.every((l) => l.endsWith(' K'))], ['KBPR', true]);
  x = busca({ qualquer: true }, {}, { ...cfg }); // config sem o bloco: tambem desligado
  assert.deepEqual([x.ordem.join(''), x.lista.every((l) => l.endsWith(' K'))], ['KBPR', true]);
  // valor que nao e objeto vale vazio
  for (const lixo of ['x', 7, [1], null]) assert.equal(busca({ qualquer: true }, { rodizio: lixo }).lista[1], '09:40 B');
  // horario colado: o barbeiro do agendamento que o cliente ja tem ganha o horario, sem gastar a vez de ninguem e sem marca
  const colado = { idAgenda: 'a1', idServico: 's9', horaInicio: `${D}T09:40:00`, servico: 'barba', fim: '10:20', idProfissional: 'id-R' };
  x = busca({ qualquer: true }, { rodizio: {}, pedido: ped({ futuros: [colado] }) });
  assert.deepEqual(x.lista, ['09:00 R', '09:40 K', '10:20 R', '11:00 B', '11:40 P']); // 09:00 (termina onde a barba comeca) e 10:20 (comeca onde ela termina) sao do R; o resto segue a roda, sem o R ter gasto a vez
  assert.deepEqual(x.marcas, [undefined, true, undefined, true, true]);

  // marca `indicado`: so quando o sistema escolheu o barbeiro
  x = busca({ qualquer: true }, { rodizio: {} });
  assert.deepEqual(x.marcas, [true, true, true, true, true]);
  x = busca({ qualquer: true }, { rodizio: {} }, cfgOff); // a marca nao depende da chave: o historico ja existe quando ela liga
  assert.ok(x.marcas.every((m) => m === true));
  x = busca({ id_opcao_barbeiro: '2' }, { rodizio: {} }); // o cliente pediu o B
  assert.deepEqual([x.ordem.join(''), x.marcas.every((m) => m === undefined), x.lista[0]], ['B', true, '09:00 B']);
  x = busca({}, { rodizio: {}, pedido: ped({ barbeiro: BS[2] }) }); // o da conversa
  assert.deepEqual([x.ordem.join(''), x.marcas.every((m) => m === undefined)], ['P', true]);
  const habitual = { ...ped({ barbeiros: undefined, servico: undefined }), ultimo: { servico: SV, barbeiro: BS[3] } }; // o habitual (ultimo atendimento)
  x = busca({ id_opcao_servico: '1' }, { rodizio: {}, pedido: habitual, opcoes: { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: SV }] } });
  assert.deepEqual([x.ordem.join(''), x.marcas.every((m) => m === undefined)], ['R', true]);
  // habitual sem horario: o passo mostra os outros por indicacao (a marca vale, a fila tambem)
  let ph = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, id_opcao_servico: '1' }), { opcoes: { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: SV }] }, pedido: habitual, rodizio: { 'id-K': t(20) } }, cfgR);
  let sh = g.bvGPasso(ph.st, [ok({ minutos: 40, horarios: [] }), resp(500, {})], cfgR);
  assert.equal(sh.reqs[0].path, '/servicos/profissionais');
  sh = g.bvGPasso(sh.st, [ok(BS)], cfgR);
  assert.equal(sh.reqs.filter((q) => q.path === '/agenda/horarios-livres').map((q) => q.qs.idProfissional.slice(3)).join(''), 'BPK'); // sem o habitual (R); K, o ultimo da fila, por ultimo
  // remarcacao: no mesmo barbeiro nao ha marca; com qualquer barbeiro ha
  const ag = { opcao_id: '1', idAgenda: 'ag1', horaInicio: `${D}T15:00:00`, idServico: 's1', servico: 'corte adulto', idProfissional: 'id-B', profissional: 'B' };
  let pr = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1' }), { opcoes: {}, pedido: ped({ agendamentos: [ag] }), rodizio: {} }, cfgR);
  let fr = g.bvGPasso(pr.st, [ok({ minutos: 40, horarios: HS }), resp(500, {})], cfgR).final;
  assert.ok(fr.efeitos.opcoes.itens.every((y) => y.valor.idProfissional === 'id-B' && y.valor.indicado === undefined));
  pr = g.bvGPlano(entrada({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', qualquer: true }), { opcoes: {}, pedido: ped({ agendamentos: [ag] }), rodizio: { 'id-K': t(20) } }, cfgR);
  assert.equal(pr.st.meta.etapa, 'ag_prof');
  let sr = g.bvGPasso(pr.st, [ok(BS)], cfgR);
  assert.equal(sr.reqs.filter((q) => q.path === '/agenda/horarios-livres').map((q) => q.qs.idProfissional.slice(3)).join(''), 'BPRK'); // a fila vale antes do corte de 10
  fr = g.bvGPasso(sr.st, sr.reqs.map((q) => (q.path === '/agenda/horarios' ? resp(500, {}) : ok({ minutos: 40, horarios: HS }))), cfgR).final;
  assert.ok(fr.efeitos.opcoes.itens.every((y) => y.valor.indicado === true));
  assert.equal(fr.efeitos.opcoes.itens[0].valor.apelido, 'B');

  // a marca chega a propostas.dados (agendar, remarcar) e nunca ao modelo nem ao cliente
  x = busca({ qualquer: true }, { rodizio: {} });
  const ctxF = (extra = {}) => ({ opcoes: x.f.efeitos.opcoes, pedido: { ...ped(), ...x.f.efeitos.pedido, ...extra } });
  const ag1 = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '2', turno_id: T1 }), ctxF(), cfgR);
  const prop = semPacote(ag1).final.efeitos.proposta_nova;
  assert.deepEqual([prop.acao, prop.dados.idProfissional, prop.dados.indicado], ['agendar', 'id-B', true]);
  assert.equal(JSON.parse(g.bvGParams(base, semPacote(ag1).final.efeitos)[5]).indicado, true); // o que o Persistir grava em propostas.dados
  const aoModelo = JSON.stringify([x.f.resultado, semPacote(ag1).final.resultado]);
  assert.doesNotMatch(aoModelo, /indicado/);
  assert.doesNotMatch(JSON.stringify(x.f.efeitos.opcoes.itens.map((y) => y.rotulo)), /indicado/); // o que o cliente le na lista
  assert.ok(g.bvGParams(base, { opcoes: x.f.efeitos.opcoes })[1].includes('indicado')); // so a oferta guardada, que ninguem le, a leva
  const re = g.bvGPlano(entrada({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '2', turno_id: T1 }), { opcoes: fr.efeitos.opcoes, pedido: { ...ped({ agendamentos: [ag] }), ...fr.efeitos.pedido } }, { ...cfgR, ambiente: 'producao', redirecionar: false, escritaLiberada: true }); // PROD liberada: a agenda real de todos (no TESTE a escrita so vai ao barbeiro de teste)
  assert.deepEqual([re.final.efeitos.proposta_nova.acao, re.final.efeitos.proposta_nova.dados.indicado], ['reagendar', true]);
  // pedido pelo cliente: o agendamento sai sem a marca
  const xp = busca({ id_opcao_barbeiro: '2' }, { rodizio: {} });
  const pp = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', turno_id: T1 }), { opcoes: xp.f.efeitos.opcoes, pedido: { ...ped(), ...xp.f.efeitos.pedido } }, cfgR)).final.efeitos.proposta_nova;
  assert.deepEqual(['indicado' in pp.dados, pp.dados.idProfissional], [false, 'id-B']);

  // de ponta a ponta: depois de uma proposta executada e indicada para o primeiro da fila, a lista seguinte comeca pelo segundo
  // (o Contexto devolve, por barbeiro, o instante da ultima proposta executada com item indicado: aqui, o que o agendamento gravou)
  const contexto = (propostas) => Object.fromEntries(propostas.filter((q) => q.dados.indicado).map((q) => [q.dados.idProfissional, q.em]));
  const gravadas = [];
  for (const rodada of [1, 2, 3, 4, 5]) {
    const lst = busca({ qualquer: true }, { rodizio: contexto(gravadas) });
    assert.equal(lst.ordem[0], 'KBPR'[(rodada - 1) % 4], `rodada ${rodada}`); // K, B, P, R, K
    assert.equal(lst.lista[0].split(' ')[1], 'KBPR'[(rodada - 1) % 4]);
    const a = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', turno_id: T1 }), { opcoes: lst.f.efeitos.opcoes, pedido: { ...ped(), ...lst.f.efeitos.pedido } }, cfgR)).final.efeitos.proposta_nova;
    gravadas.push({ dados: a.dados, em: t(10 + rodada) }); // executada em t(10 + rodada)
  }
  // um barbeiro pedido pelo cliente nao gasta a vez dele
  const pedidoB = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1', turno_id: T1 }), { opcoes: xp.f.efeitos.opcoes, pedido: { ...ped(), ...xp.f.efeitos.pedido } }, cfgR)).final.efeitos.proposta_nova;
  assert.equal(busca({ qualquer: true }, { rodizio: contexto([{ dados: pedidoB.dados, em: t(25) }]) }).ordem.join(''), 'KBPR');

  // sequencia (dois servicos, mesmo barbeiro): candidatos na ordem da fila; o escolhido segue primeiro; so os do sistema levam a marca
  const ofS = { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte', valor: { idServico: 's1', nome: 'corte adulto', preco: 85, minutos: 40 } }, { id: '2', rotulo: 'barba', valor: { idServico: 's2', nome: 'barba', preco: 40, minutos: 30 } }] };
  const seq = (o, rodizio, c = cfgR, ctxP = {}) => {
    const p = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: D, ...o }), { opcoes: ofS, pedido: { idCliente: 'c1', ...ctxP }, rodizio }, c);
    let y = g.bvGPasso(p.st, [ok(BS), ok(BS)], c);
    const consultados = [];
    while (y.reqs) {
      consultados.push(...new Set(y.reqs.map((q) => q.qs.idProfissional.slice(3))));
      y = g.bvGPasso(y.st, y.reqs.map((q) => (q.path === '/agenda/horarios' ? ok({ horarios: [] }) : q.qs.idServico === 's1' ? ok({ minutos: 40, horarios: ['09:00'] }) : ok({ minutos: 30, horarios: ['09:40'] }))), c);
    }
    return { f: y.final, consultados: consultados.join(''), lista: y.final.resultado.opcoes.map((q) => `${q.hora} ${q.barbeiro}`), itens: y.final.efeitos.opcoes.itens.map((q) => q.valor.itens) };
  };
  let sq = seq({}, { 'id-K': t(20) });
  assert.deepEqual([sq.consultados, sq.lista], ['BPRK', ['09:00 B', '09:00 P', '09:00 R', '09:00 K']]);
  assert.ok(sq.itens.every((its) => its.every((it) => it.indicado === true)));
  sq = seq({}, { 'id-K': t(20) }, { ...cfgR, graces: { max_consultas_estagio: 9 } }); // teto de 3 barbeiros por estagio: o corte cai depois da fila
  assert.equal(sq.consultados.slice(0, 3), 'BPR');
  assert.deepEqual(seq({}, {}, cfgOff).lista.map((l) => l.split(' ')[1]).join(''), 'KBPR');
  sq = seq({ id_opcao_barbeiro: '4' }, { 'id-R': t(20) }, cfgR, { barbeiros: ped().barbeiros }); // o cliente escolheu o R: segue primeiro, sem marca; os outros ficam na fila
  assert.equal(sq.consultados[0], 'R');
  assert.ok(sq.itens.filter((its) => its[0].idProfissional === 'id-R').every((its) => its.every((it) => it.indicado === undefined)));
  // barbeiros diferentes por servico: o primeiro da fila que cabe
  const dif = (rodizio, c = cfgR) => {
    const st0 = { in: entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['1', '2'], data: D }), ctx: { pedido: {}, opcoes: {}, dia: {}, rodizio: c.rodizio.ligado ? rodizio : null /* o que bvGPlano poe no ctx */ }, meta: { op: 'horarios_livres', enc: true, etapa: 'dif_prof', servicos: [{ idServico: 's1', nome: 'corte adulto', preco: 85, opcao_id: '1' }, { idServico: 's2', nome: 'barba', preco: 40, opcao_id: '2' }], data: D } };
    const a = g.bvGPasso(st0, [ok(BS), ok(BS)], c);
    return g.bvGPasso(a.st, a.reqs.map((q) => (q.path === '/agenda/horarios' ? ok({ horarios: [] }) : q.qs.idServico === 's1' ? ok({ minutos: 40, horarios: ['09:00'] }) : ok({ minutos: 30, horarios: ['09:40'] }))), c);
  };
  assert.equal(dif({ 'id-K': t(20) }).final.efeitos.opcoes.itens[0].valor.itens.map((q) => q.apelido).join(''), 'BB');
  assert.equal(dif({ 'id-K': t(20) }, cfgOff).final.efeitos.opcoes.itens[0].valor.itens.map((q) => q.apelido).join(''), 'KK');
  assert.ok(dif({}).final.efeitos.opcoes.itens[0].valor.itens.every((q) => q.indicado === true));

  // reoferta (horario tomado na revalidacao): a oferta refeita do mesmo barbeiro guarda a marca; a proposta nova sai com ela
  for (const indicado of [true, false]) {
    const dados = { idCliente: 'c1', idServico: 's1', servico: 'corte adulto', idProfissional: 'id-B', barbeiro: 'B', data: D, hora: '09:40', valor: 85, minutos: 40, ...(indicado ? { indicado } : {}) };
    const PID = '33333333-3333-4333-8333-333333333333';
    const f2 = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: PID, turno_id: T2 }), { opcoes: {}, pedido: { idCliente: 'c1' }, proposta: { id: PID, acao: 'agendar', dados } }, cfgR);
    const rv = g.bvGPasso(f2.st, [ok({ minutos: 40, horarios: ['10:20', '11:00'] }), ok([]), resp(500, {})], cfgR).final; // 09:40 foi tomado
    assert.equal(rv.resultado.code, 'horario_indisponivel');
    assert.deepEqual(rv.efeitos.opcoes.itens.map((y) => y.valor.indicado), [indicado || undefined, indicado || undefined]);
    const nova = semPacote(g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '2', turno_id: T1 }), { opcoes: rv.efeitos.opcoes, pedido: { ...ped() } }, cfgR)).final.efeitos.proposta_nova;
    assert.deepEqual([nova.dados.idProfissional, nova.dados.hora, nova.dados.indicado], ['id-B', '11:00', indicado || undefined]);
  }

  // clausula petrea: o Jayme e o barbeiro de teste nao entram na fila nem com historico (filtrados antes de ordenar)
  const hum = [{ id: 'id-J', nome: 'Jayme' }];
  const pj = g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: D }), { opcoes: {}, pedido: ped({ barbeiros: [...ped().barbeiros, { opcao_id: '9', idProfissional: 'id-J', apelido: 'Jayme' }, { opcao_id: '8', idProfissional: TESTE, apelido: 'ZZ TESTE' }] }), rodizio: { 'id-K': t(20) } }, { ...cfgR, humanos: hum });
  assert.deepEqual(pj.reqs.filter((q) => q.path === '/agenda/horarios-livres').map((q) => q.qs.idProfissional.slice(3)), ['B', 'P', 'R', 'K']);
  console.log('graces.test.js fila da vez ok');
}

// Barbeiro habitual pelos ultimos atendimentos (owner, 2026-11-26): vence quem mais atendeu nas ultimas N visitas; empate, o mais recente.
{
  const S = '046519b1-e111-44b4-8779-3e64366f9d8f', S2 = '22222222-2222-4222-8222-222222222222', JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
  const cj = { ...cfg, humanos: [{ id: JAY, nome: 'Jayme' }] };
  const ped = { idCliente: 'c1', cliente_sem_cadastro: false, cliente_nome: 'Ana', identificado: true };
  const NOMES = { P: 'Pedro', B: 'Black', K: 'Kiel', R: 'Rodrigo', J: 'jayme ', T: 'ZZ TESTE' }, IDS = { P: 'bp', B: 'bb', K: 'bk', R: 'br', J: JAY, T: TESTE };
  // visita: dia (idComanda propria) e uma letra de barbeiro por servico; as visitas vao da mais recente para a mais antiga
  const vis = (dia, ...bs) => bs.map((b) => ({ idServico: S, descricaoServico: 'corte adulto', idComanda: `k${dia}`, dataAbertura: `2026-11-${String(dia).padStart(2, '0')}T14:00:00`, idProfissional: IDS[b], profissional: NOMES[b] }));
  const catalogo = ok([{ idServico: S, descricaoAgenda: 'corte adulto', valorPadrao: 85, tempoPadrao: 40, ativo: true }]);
  const quem = (letras) => ok(letras.split('').map((b) => ({ idProfissional: IDS[b], apelido: NOMES[b].trim() })));
  // le o historico e, se houver, o catalogo (faz o servico: `faz`); devolve o `ultimo` do pedido
  const rodar = (linhas, faz = 'PBKR', c = cj) => {
    const h = g.bvGPasso({ in: entrada({ operacao: 'identificar_cliente' }), ctx: { pedido: {}, opcoes: {} }, meta: { op: 'identificar_cliente', etapa: 'hist', ped } }, [ok(linhas), ok([])], c);
    return (h.reqs ? g.bvGPasso(h.st, [catalogo, quem(faz)], c).final : h.final).efeitos.pedido.ultimo;
  };
  const barb = (u) => (u.barbeiro ? u.barbeiro.apelido : null);
  const hist = (...v) => v.flat();
  // o exemplo do dono: quatro com o Pedro e a mais recente com o Black -> Pedro
  assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'P'), vis(5, 'P'), vis(1, 'P')))), 'Pedro');
  // 2, 2, 1: empate entre Black e Pedro, vence quem atendeu mais recentemente
  assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'B'), vis(5, 'P'), vis(1, 'K')))), 'Black');
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(15, 'B'), vis(10, 'B'), vis(5, 'P'), vis(1, 'K')))), 'Pedro');
  // so as 5 mais recentes contam: a sexta (Kiel, 3 vezes antigas) nao entra
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(19, 'B'), vis(18, 'B'), vis(17, 'P'), vis(16, 'P'), vis(3, 'K'), vis(2, 'K'), vis(1, 'K')))), 'Pedro');
  // menos de 5 visitas: a maioria do que houver; uma so: o barbeiro dela, como antes
  assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'P')))), 'Pedro');
  assert.deepEqual(rodar(vis(20, 'K')), { rank: ['bk'], servico: { idServico: S, nome: 'corte adulto', preco: 85, minutos: 40, opcao_id: 'ult' }, barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } }); // formato de 17/12: o ranking junto
  // dois servicos do mesmo barbeiro na mesma visita contam uma vez (Pedro 1 visita com 2 linhas, Black 2 visitas)
  assert.equal(barb(rodar(hist(vis(20, 'P', 'P'), vis(15, 'B'), vis(10, 'B')), 'PB')), 'Black');
  // visita com dois barbeiros conta para os dois (e o empate vai para o primeiro da visita mais recente)
  assert.equal(barb(rodar(hist(vis(20, 'B', 'P'), vis(15, 'P'), vis(10, 'K')), 'PB')), 'Pedro');
  // o vencedor nao faz o servico (ou nao esta na lista dele) -> o seguinte do ranking
  assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'P')), 'BK')), 'Black');
  // o vencedor e o de teste -> o seguinte (cliente comum nunca recebe o de teste)
  assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'T'), vis(10, 'T')), 'TBP')), 'Black');
  // ninguem do ranking serve -> sem habitual, o servico segue (o agente pergunta o barbeiro)
  assert.deepEqual(rodar(hist(vis(20, 'B'), vis(15, 'P')), 'KR').barbeiro, null);
  assert.equal(rodar(hist(vis(20, 'B'), vis(15, 'P')), 'KR').servico.nome, 'corte adulto');
  // clausula petrea: a ultima visita com o Jayme -> equipe, mesmo com outro barbeiro nas demais (como hoje)
  assert.deepEqual(rodar(hist(vis(20, 'J'), vis(15, 'P'), vis(10, 'P'), vis(5, 'P'))), { humano: 'Jayme' });
  // o Jayme e o mais frequente e a ultima foi com outro -> nao transfere (owner, 16/12, decisao 2: so a ultima visita marca); o habitual
  // e o mais frequente que o agente pode propor
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(15, 'J'), vis(10, 'J'), vis(5, 'J'), vis(1, 'P')))), 'Pedro');
  // corte de faixa de idade nao marca (o filho do mesmo cadastro com o Jayme): vale a ultima visita sem ele, agrupada pela visita
  const idade = (v, nome = 'Corte Infantil ate 11 anos') => v.map((x) => ({ ...x, descricaoServico: nome }));
  const marca = (r) => (r && r.humano) || null;
  assert.equal(marca(rodar(hist(idade(vis(20, 'J')), vis(15, 'P')))), null); // a ultima e a do filho com o Jayme; a do titular foi com o Pedro
  assert.equal(barb(rodar(hist(idade(vis(20, 'J')), vis(15, 'P')))), 'Pedro'); // o habitual segue igual (nunca o Jayme)
  assert.equal(marca(rodar(hist([...vis(20, 'P'), ...idade(vis(20, 'J'), 'corte juvenil 12 a 17 anos')], vis(15, 'J')))), null); // mesma visita: o titular com o Pedro, o filho com o Jayme
  assert.equal(marca(rodar(hist([...idade(vis(20, 'P')), ...vis(20, 'J')], vis(15, 'P')))), 'Jayme'); // mesma visita: o titular com o Jayme
  assert.equal(marca(rodar(hist(idade(vis(20, 'P'), 'corte juvenil 12 a 17 anos'), vis(15, 'J'), vis(10, 'P')))), 'Jayme'); // a do filho depois nao apaga a do titular com o Jayme
  assert.equal(marca(rodar(hist(idade(vis(20, 'J')), idade(vis(15, 'J'))), 'PB')), 'Jayme'); // 17/12: cadastro so de crianca e o dela, e a ultima visita dela marca
  // o Jayme numa visita antiga, nem o mais frequente nem o ultimo -> nao transfere e nunca e proposto
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(15, 'P'), vis(10, 'J'), vis(5, 'B'), vis(1, 'K')), 'PJB')), 'Pedro');
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(15, 'P'), vis(10, 'B'), vis(5, 'J'), vis(1, 'K')), 'JBK')), 'Black'); // o Pedro nao faz: segue o ranking, sem o Jayme no meio
  // visitas: 1 (e valor invalido -> 5) reproduz o de hoje: so a ultima visita decide
  const c1 = { ...cj, habitual: { visitas: 1 } };
  assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'P'), vis(5, 'P')), 'PB', c1)), 'Black');
  assert.deepEqual(rodar(hist(vis(20, 'P'), vis(15, 'J'), vis(10, 'J')), 'PB', c1).barbeiro.apelido, 'Pedro'); // o Jayme frequente, mas a ultima foi com outro: com 1 visita nao transfere
  for (const lixo of [0, 21, 'x', null, -3]) assert.equal(barb(rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'P')), 'PB', { ...cj, habitual: { visitas: lixo } })), 'Pedro');
  // pageSize: 20 por visita (17/12: 5 cortes cabem em ate 94 linhas, frente B), ate 200
  const pg = (c) => g.bvGPasso(g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, c).st, [ok([{ idCliente: 'c1', nomeCliente: 'Ana' }])], c).reqs[0].qs.pageSize;
  assert.deepEqual([pg(cj), pg(c1), pg({ ...cj, habitual: { visitas: 20 } }), pg({ ...cj, habitual: { visitas: 99 } })], [100, 20, 200, 100]);
  // linhas sem idProfissional ou com servico invalido sao ignoradas, sem quebrar
  const lixo = [{ idServico: 'x', idProfissional: 'bb', profissional: 'Black', dataAbertura: '2026-11-25T10:00:00' }, { descricaoServico: 'sem id', dataAbertura: '2026-11-24T10:00:00' }, null, 7];
  assert.equal(barb(rodar(hist(lixo, vis(20, 'P'), [{ ...vis(15, 'B')[0], idProfissional: undefined }], vis(10, 'P')), 'PB')), 'Pedro');
  assert.equal(rodar(lixo), null);
  // o barbeiro habitual nao anda a fila: nenhuma marca no ultimo
  assert.ok(!('indicado' in rodar(hist(vis(20, 'B'), vis(15, 'P'), vis(10, 'P')), 'PB').barbeiro));
  // clausula petrea, lado conservador (na duvida, transfere)
  const semId = (v) => v.map((x) => ({ ...x, idProfissional: undefined }));
  const comDois = (dia, a, b) => [...vis(dia, a), ...vis(dia, b)]; // um servico de cada barbeiro, mesma visita
  assert.deepEqual(rodar(hist(comDois(20, 'P', 'J'), vis(15, 'P'))), { humano: 'Jayme' }); // ultima visita com dois servicos, um do Jayme
  assert.deepEqual(rodar(hist([...semId(vis(20, 'P')), ...vis(20, 'J')], vis(15, 'P'))), { humano: 'Jayme' }); // uma linha sem id e outra do Jayme
  assert.deepEqual(rodar(hist(semId(vis(20, 'P')), vis(15, 'J'))), { humano: 'Jayme' }); // visita mais recente sem barbeiro conhecido, a anterior do Jayme
  assert.deepEqual(rodar(hist(semId(vis(20, 'J')), vis(15, 'P'))), { humano: 'Jayme' }); // ultima visita com o Jayme so pelo nome
  assert.equal(barb(rodar(hist(vis(20, 'P'), semId(vis(15, 'J')), semId(vis(10, 'J')), semId(vis(5, 'J')), vis(1, 'B')))), 'Pedro'); // Jayme em 3 de 5, a ultima com o Pedro: nao marca (16/12)
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(15, 'J'), vis(10, 'P'), vis(5, 'J'), vis(1, 'K')))), 'Pedro'); // 2 a 2 no topo: o empate nao marca mais (16/12)
  assert.equal(barb(rodar(hist(vis(20, 'P'), vis(15, 'J'), vis(10, 'P'), vis(5, 'B'), vis(1, 'K')))), 'Pedro'); // Jayme com 1 contra 2: nao empata no topo
  for (const l of [rodar(hist(vis(20, 'P'), semId(vis(15, 'J'))), 'PB'), rodar(hist(vis(20, 'P'), vis(15, 'J'), vis(10, 'J')), 'PBJ')]) assert.ok(!l.barbeiro || l.barbeiro.apelido !== 'jayme'); // nunca sai em ultimo.barbeiro
  // data ausente ou estranha e linhas fora de ordem nao quebram
  const sd = (v) => v.map((x) => ({ ...x, dataAbertura: undefined })), est = (v) => v.map((x) => ({ ...x, dataAbertura: 'ontem?' }));
  assert.equal(barb(rodar(hist(sd(vis(20, 'P')), est(vis(15, 'P')), vis(10, 'B')), 'PB')), 'Pedro');
  assert.equal(barb(rodar(hist(vis(5, 'P'), vis(20, 'B'), vis(10, 'P')), 'PB')), 'Pedro');
  assert.ok(rodar(hist(sd(vis(20, 'P')).map((x) => ({ ...x, idComanda: undefined })), est(vis(15, 'B'))), 'PB').servico);
  console.log('graces.test.js habitual ok');
}

// Convite de volta (owner, 2026-11-27): cadastro pelo celular e decisao com o historico, os proximos e os pacotes
{
  const assert = require('assert');
  const U = (n) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const ok = (body) => ({ status: 200, body });
  assert.deepEqual(g.bvgConviteCliente(ok([{ idCliente: U(1), nomeCliente: 'x' }])), { idCliente: U(1) });
  assert.deepEqual(g.bvgConviteCliente(ok([{ idCliente: U(1) }, { idCliente: U(1) }])), { idCliente: U(1) }); // a mesma pessoa duas vezes
  assert.deepEqual(g.bvgConviteCliente(ok([{ idCliente: U(1) }, { idCliente: U(2) }])), { motivo: 'varios_cadastros' });
  assert.deepEqual(g.bvgConviteCliente(ok([])), { motivo: 'sem_cadastro' });
  for (const r of [null, { status: 500, body: [] }, { status: 200, body: 'x' }]) assert.deepEqual(g.bvgConviteCliente(r), { motivo: 'graces_falhou' });
  assert.deepEqual(g.bvgConviteReqs(U(1)).map((r) => [r.m, r.path, r.qs.idCliente, !!r.qs.proximos]), [['GET', '/agenda/historico', U(1), false], ['GET', '/agenda/agendamentos', U(1), true], ['GET', '/agenda/pacotes', U(1), false]]);
  const c = { dias_min: 25, dias_max: 28 }, hoje = '2026-12-10';
  const h = (...ds) => ok(ds.map((d) => ({ dataAbertura: `${d}T14:00:00`, idServico: 's' })));
  const pac = ok([{ dataValidade: null, secoes: [{ idClienteItemPacote: U(11), idProdutoServico: 'a' }, { idClienteItemPacote: U(12), idProdutoServico: 'b' }] },
    { dataValidade: '2027-01-01T00:00:00', secoes: [{ idClienteItemPacote: U(13), idProdutoServico: 'a' }, { idClienteItemPacote: U(13), idProdutoServico: 'a' }, { idClienteItemPacote: 'lixo' }] },
    { dataValidade: '2026-12-01T00:00:00', secoes: [{ idClienteItemPacote: U(14), idProdutoServico: 'a' }] }]);
  // a ultima visita e a MAIOR dataAbertura, em qualquer ordem; 25 a 30 dias envia; sessoes somam os pacotes validos, sem repetir
  assert.deepEqual(g.bvgConvite([h('2026-10-01', '2026-11-14', '2026-09-01'), ok([]), pac], c, hoje), { enviar: true, dias: 26, sessoes: 3 });
  assert.deepEqual(g.bvgConvite([h('2026-11-15'), ok([]), ok([])], c, hoje), { enviar: true, dias: 25, sessoes: 0 });
  assert.equal(g.bvgConvite([h('2026-11-10'), ok([]), ok([])], c, hoje).enviar, true); // 30 dias: ainda "quase um mes"
  // owner, 30/11: so quem completou 30 dias (convite.dias_min 30, dias_max 32: a folga cobre domingo e segunda, quando o convite nao
  // roda). Os limites vem da configuracao: menos de 30 dias e "voltou"; ate 2 dias alem do maximo ainda envia; depois, visita antiga
  const c30 = { dias_min: 30, dias_max: 32 };
  for (const [d, quer] of [['2026-11-11', 'voltou'], ['2026-11-10', 30], ['2026-11-08', 32], ['2026-11-06', 34], ['2026-11-05', 'visita_antiga']]) {
    const r = g.bvgConvite([h(d), ok([]), ok([])], c30, hoje);
    assert.deepEqual(r, typeof quer === 'number' ? { enviar: true, dias: quer, sessoes: 0 } : { enviar: false, motivo: quer }, d);
  }
  for (const amb of ['producao', 'integracao']) assert.deepEqual([require(`../config/ambientes/${amb}.json`).convite.dias_min, require(`../config/ambientes/${amb}.json`).convite.dias_max], [30, 60], amb);
  // fila atrasada (owner, 02/12): janela de 30 a 60 dias na configuracao; a visita de 48 dias envia e a tolerancia de 2 dias continua
  for (const [d, quer] of [['2026-10-23', 48], ['2026-10-09', 62], ['2026-10-08', 'visita_antiga']]) {
    const r = g.bvgConvite([h(d), ok([]), ok([])], require('../config/ambientes/producao.json').convite, hoje);
    assert.deepEqual(r, typeof quer === 'number' ? { enviar: true, dias: quer, sessoes: 0 } : { enviar: false, motivo: quer }, d);
  }
  // O titulo do botao "Agendar horário" passaria na barreira do sim (a palavra "agendar" esta na lista): por isso o Preparar do
  // entregar-rajada nao entrega a linha do toque as ferramentas, e o turno so do toque chega como "(sem texto)", que nao confirma nada
  for (const op of ['agendar', 'reagendar', 'cancelar']) assert.equal(g.bvgConfirmou('(sem texto)', op), false, op);
  assert.deepEqual([g.bvgConfirmou('Agendar horário', 'agendar'), g.bvgConfirmou('sim', 'agendar'), g.bvgConfirmou('pode confirmar', 'agendar')], [true, true, true]);
  // pacote que nao deu para ler: envia sem a frase do pacote
  assert.deepEqual(g.bvgConvite([h('2026-11-14'), ok([]), { status: 500, body: null }], c, hoje), { enviar: true, dias: 26, sessoes: 0 });
  // nao envia: tem horario marcado; voltou depois; visita antiga (o agendamento da base foi falta); nunca veio; leitura falhou
  assert.deepEqual(g.bvgConvite([h('2026-11-14'), ok([{ idAgenda: 'a1' }]), pac], c, hoje), { enviar: false, motivo: 'tem_horario' });
  assert.deepEqual(g.bvgConvite([h('2026-11-14', '2026-12-02'), ok([]), pac], c, hoje), { enviar: false, motivo: 'voltou' });
  assert.deepEqual(g.bvgConvite([h('2026-11-09'), ok([]), pac], c, hoje), { enviar: false, motivo: 'visita_antiga' });
  assert.deepEqual(g.bvgConvite([ok([{ dataAbertura: null }]), ok([]), pac], c, hoje), { enviar: false, motivo: 'sem_visita' });
  assert.deepEqual(g.bvgConvite([{ status: 0 }, ok([]), pac], c, hoje), { enviar: false, motivo: 'graces_falhou' });
  assert.deepEqual(g.bvgConvite([h('2026-11-14'), { status: 500 }, pac], c, hoje), { enviar: false, motivo: 'graces_falhou' });
  assert.deepEqual(g.bvgConvite(null, c, hoje), { enviar: false, motivo: 'graces_falhou' });
  // bvgSecoes com servico continua como era (so as secoes daquele servico)
  assert.deepEqual(g.bvgSecoes(pac, 'a', hoje), [U(11), U(13)]);
  assert.deepEqual(g.bvgSecoes(pac, undefined, hoje), []); // so null abre para qualquer servico: item sem idServico nao consome secao alheia
  assert.equal(g.bvgSecoes(pac, null, hoje).length, 3);
  console.log('graces.test.js convite de volta ok');
}

{ // Remarcar depois de recusar o lembrete (PROD, 27/11): o agendamento recusado sai do que a conversa ja leu, sem meus_agendamentos
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', PR = '44444444-4444-4444-8444-444444444444';
  const c = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], recusaJanelaMin: 120 };
  const AGORA = Date.parse('2026-11-27T14:30:00Z'); // o relogio vem do no Planejar (ctx.agora_ms)
  // serie de sabado (o mesmo idAgenda em toda ocorrencia) e um avulso em outro dia; os futuros nao levam o nome do barbeiro
  const fut = (id, ini, prof = 'b1', extra = {}) => ({ idAgenda: id, idServico: 's1', horaInicio: ini, servico: 'corte adulto', idProfissional: prof, ...extra });
  const futuros = [fut('serie', '2026-11-28T11:20:00', 'b1', { recorrente: true }), fut('serie', '2026-12-05T11:20:00', 'b1', { recorrente: true }), fut('outro', '2026-12-05T12:00:00')];
  // o que o Registrar do bv-confirmacao grava, da linha do lembrete
  const rec = { idAgenda: 'serie', inicio: '2026-11-28T11:20:00', servico: 'corte adulto', barbeiro: 'Pedro Henrique ', idProfissional: 'b1', idCliente: 'c1', em: '2026-11-27T14:22:00Z' };
  // cliente como a identificacao o deixa: com o servico e o barbeiro de costume (sem eles a busca so com a data nem rodava e escondia o desvio)
  const ped = (extra = {}) => ({ idCliente: 'c1', cliente_nome: 'Paulo', identificado: true, futuros, confirmacao_recusada: rec,
    ultimo: { servico: { idServico: 's1', nome: 'corte adulto', preco: 70, minutos: 40, opcao_id: 'ult' }, barbeiro: { idProfissional: 'b7', apelido: 'Black' } }, ...extra });
  const hora = (prof = 'b1', apelido = 'Pedro Henrique', sv = 's1') => ({ tipo: 'horario', itens: [{ id: '9', rotulo: '20:00', valor: { data: '2026-11-30', hora: '20:00', idProfissional: prof, apelido, idServico: sv, servico: 'corte adulto', minutos: 40 } }] });
  const plano = (o, pedido, opcoes = {}, agora = AGORA) => g.bvGPlano(entrada(o), { opcoes, pedido, agora_ms: agora }, c);
  const busca = (pedido, extra = {}, agora = AGORA) => plano({ operacao: 'horarios_livres', data: '2026-11-30', ...extra }, pedido, {}, agora);
  const reag = (pedido, opcoes = hora(), extra = {}, agora = AGORA) => plano({ operacao: 'reagendar', id_opcao_horario: '9', ...extra }, pedido, opcoes, agora).final;
  const canc = (pedido, id = 'rec') => plano({ operacao: 'cancelar', id_opcao_agendamento: id }, pedido).final;
  const grade = [ok({ minutos: 40, horarios: ['18:00', '20:00'] })];
  const doRecusado = (p) => assert.deepEqual(p.reqs.map((q) => [q.path, q.qs.idServico, q.qs.idProfissional]), [['/agenda/horarios-livres', 's1', 'b1'], ['/agenda/horarios', 's1', 'b1']]);
  const deCostume = (p) => assert.deepEqual([p.reqs[0].qs.idProfissional, /\|rec\|/.test(g.bvGPasso(p.st, grade, c).final.efeitos.pedido.busca.chave)], ['b7', false]);

  // busca so com a data: remarcacao do agendamento recusado, com o barbeiro DELE (nao o de costume), sem ler a agenda do cliente de novo
  let p = busca(ped());
  doRecusado(p);
  let f = g.bvGPasso(p.st, grade, c).final;
  assert.deepEqual(f.resultado.opcoes.map((o) => [o.hora, o.barbeiro]), [['18:00', 'Pedro Henrique'], ['20:00', 'Pedro Henrique']]);
  assert.equal(f.efeitos.pedido.barbeiro_ag, 'serie');
  assert.match(f.efeitos.pedido.busca.chave, /\|rec\|/);
  // hora pedida e livre: a orientacao ja manda o reagendar com o id `rec`
  f = g.bvGPasso(busca(ped(), { hora: '20:00' }).st, grade, c).final;
  assert.match(f.resultado.orientacao, /chame reagendar com id_opcao_agendamento rec e id_opcao_horario \d+/);

  // Agendamento NOVO na mesma conversa: recusou o corte e escolheu barba com outro barbeiro. A busca so com a data continua da barba
  // e nao grava o corte por cima da escolha; com o `rec` informado, ou com o servico escolhido igual ao do recusado, e remarcacao.
  const barba = { servico: { idServico: 's2', nome: 'barba', minutos: 20, opcao_id: 's5' }, barbeiro: { idProfissional: 'b2', apelido: 'Kiel' } };
  p = busca(ped(barba));
  assert.deepEqual([p.reqs[0].qs.idServico, p.reqs[0].qs.idProfissional], ['s2', 'b2']);
  f = g.bvGPasso(p.st, [ok({ minutos: 20, horarios: ['18:00'] })], c).final;
  assert.deepEqual([f.efeitos.pedido.servico.idServico, f.efeitos.pedido.barbeiro.idProfissional, f.efeitos.pedido.barbeiro_ag], ['s2', 'b2', null]);
  doRecusado(busca(ped(barba), { id_opcao_agendamento: 'rec' }));
  doRecusado(busca(ped({ servico: { idServico: 's1', nome: 'corte adulto', opcao_id: 'ult' } })));
  // servico ou agendamento informado: a busca nao vira remarcacao do recusado
  assert.equal(busca(ped(barba), { id_opcao_servico: 's5' }).reqs[0].qs.idServico, 's2');
  assert.equal(busca(ped({ agendamentos: [{ opcao_id: '3', ...fut('outro', '2026-12-05T12:00:00'), profissional: 'Kiel', idProfissional: 'b2' }] }), { id_opcao_agendamento: '3' }).reqs[0].qs.idProfissional, 'b2');

  // reagendar so com o horario: proposta do agendamento recusado (a ocorrencia de 28/11 da serie), sem chamada a agenda
  let r = reag(ped());
  assert.equal(r.resultado.resumo, 'Remarcar corte adulto de 28/11 11:20 para segunda-feira, 30/11 às 20:00 com Pedro Henrique');
  assert.deepEqual([r.efeitos.proposta_nova.acao, r.efeitos.proposta_nova.dados.idAgenda, r.efeitos.proposta_nova.dados.horaInicio, r.efeitos.proposta_nova.dados.recorrente], ['reagendar', 'serie', '2026-11-28T11:20:00', true]);
  assert.deepEqual(reag(ped(), hora(), { id_opcao_agendamento: 'rec' }).efeitos.proposta_nova.dados, r.efeitos.proposta_nova.dados); // o id `rec` e o mesmo agendamento
  // PROD, 17/11: a mesma ocorrencia aparece com outro id no dia; mesmo inicio e mesmo barbeiro do lembrete, vale
  const outroId = ped({ futuros: [fut('novo-id', '2026-11-28T11:20:00')] });
  assert.equal(reag(outroId).efeitos.proposta_nova.dados.idAgenda, 'novo-id');
  // ja listado por meus_agendamentos: vale o nome do barbeiro que a agenda devolveu
  assert.match(reag(ped({ futuros: [], agendamentos: [{ opcao_id: '1', ...futuros[0], profissional: 'Pedro H' }], confirmacao_recusada: { ...rec, barbeiro: null } })).resultado.resumo, /com Pedro Henrique$/);

  // Recusa em pauta que nao resolve: nada e proposto e as ferramentas mandam listar. A busca so com a data NAO cai calada no servico
  // de costume (a linha do contexto promete o `rec`). Casos: barbeiro do agendamento achado diferente do do lembrete (achado pelo
  // inicio era de outra pessoa do mesmo telefone, ou a equipe trocou o barbeiro: o resumo diria um nome e a escrita iria a outro);
  // lembrete de outro cadastro; recusa sem o barbeiro; agendamento que a conversa nao leu; sem nome para o resumo; outro agendamento
  // no mesmo dia (com ou sem id); futuros sem barbeiro.
  const naoResolve = {
    'achado so pelo inicio, com outro barbeiro': ped({ futuros: [fut('do-filho', '2026-11-28T11:20:00', 'b2')] }),
    'mesmo id, a equipe trocou o barbeiro': ped({ futuros: [fut('serie', '2026-11-28T11:20:00', 'b2')] }),
    'lembrete de outro cadastro do telefone': ped({ confirmacao_recusada: { ...rec, idCliente: 'c2' } }),
    'recusa sem idProfissional': ped({ confirmacao_recusada: { ...rec, idProfissional: undefined } }),
    'agendamento nao lido': ped({ futuros: [futuros[2]] }),
    'sem nome do barbeiro': ped({ confirmacao_recusada: { ...rec, barbeiro: '' } }),
    'outro agendamento no dia': ped({ futuros: [...futuros, fut('irmao', '2026-11-28T12:00:00')] }),
    'outro no dia, sem id': ped({ futuros: [...futuros, { idAgenda: null, horaInicio: '2026-11-28T15:00:00', servico: 'barba' }] }),
    'futuro sem barbeiro': ped({ futuros: [{ ...futuros[0], idProfissional: undefined }] }),
  };
  for (const [caso, pd] of Object.entries(naoResolve)) {
    const b = busca(pd).final;
    assert.deepEqual([b.resultado.code, Object.keys(b.efeitos)], ['agendamento_nao_informado', []], caso);
    assert.match(b.resultado.orientacao, /chame meus_agendamentos .*agendamento novo, e não remarcar, chame de novo com o id_opcao_servico/, caso);
    for (const x of [reag(pd), reag(pd, hora(), { id_opcao_agendamento: 'rec' }), canc(pd), busca(pd, { id_opcao_agendamento: 'rec' }).final]) {
      assert.deepEqual([x.resultado.code, x.efeitos.proposta_nova], ['agendamento_nao_informado', undefined], caso);
      assert.match(x.resultado.orientacao, /chame meus_agendamentos/, caso);
    }
    deCostume(busca(pd, { id_opcao_servico: 'ult' })); // servico informado: agendamento novo, com o barbeiro de costume
    // `rec` informado junto com o servico: recusa tambem (buscava calado como agendamento novo e ainda marcava a oferta como remarcacao)
    for (const extra of [{ id_opcao_servico: 'ult' }, { id_opcao_servico: 'corte adulto' }, { id_opcao_servico: 'ult', qualquer: true }]) {
      assert.equal(busca(pd, { id_opcao_agendamento: 'rec', ...extra }).final.resultado.code, 'agendamento_nao_informado', caso);
    }
    assert.equal(g.bvGPasso(busca(pd, { id_opcao_servico: 'ult' }).st, grade, c).final.efeitos.opcoes.itens[0].valor.rec, undefined, caso); // busca comum nao leva a marca
    assert.equal(busca({ ...pd, ...barba }).reqs[0].qs.idServico, 's2', caso); // servico ja escolhido na conversa: a busca dele segue
  }
  // Sem recusa em pauta, a busca so com a data e a de sempre (servico e barbeiro de costume) e o reagendar sem agendamento manda listar:
  // sem recusa, recusa antiga (sem inicio), recusa vencida (a regra dos 120 min e a do bvMRecusa) e chamada sem relogio
  const semRecusa = [[ped({ confirmacao_recusada: undefined }), AGORA], [ped({ confirmacao_recusada: null }), AGORA], [ped({ confirmacao_recusada: { idAgenda: 'serie', em: rec.em } }), AGORA],
    [ped(), AGORA + 3 * 86400000], [ped(), Date.parse(rec.em) + 121 * 60000], [ped(), NaN]];
  for (const [pd, agora] of semRecusa) {
    deCostume(busca(pd, {}, agora));
    assert.deepEqual([reag(pd, hora(), {}, agora).resultado.code, reag(pd, hora(), {}, agora).efeitos.proposta_nova], ['agendamento_nao_informado', undefined]);
  }
  doRecusado(busca(ped(), {}, Date.parse(rec.em) + 119 * 60000)); // dentro da janela
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'reagendar' }, cfg).resultado.code, 'faltam_dados'); // sem horario nem proposta continua faltando dado
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'reagendar', id_opcao_agendamento: '1' }, cfg).resultado.code, 'faltam_dados');
  // horario de outro servico continua recusado
  assert.equal(reag(ped(), hora('b1', 'Pedro Henrique', 's9')).resultado.code, 'servico_diferente');

  // Clausula petrea: agendamento recusado com o barbeiro que so a equipe agenda. A busca encaminha, tambem com qualquer=true ou com
  // outro barbeiro informado (antes ofertava horarios de outros barbeiros como remarcacao); e o reagendar so com o horario, mesmo com
  // horario de OUTRO barbeiro na oferta, encaminha sem proposta (o padrao entra antes da barreira).
  const pedJ = ped({ futuros: [fut('serie', '2026-11-28T11:20:00', JAY)], confirmacao_recusada: { ...rec, barbeiro: 'Jayme', idProfissional: JAY }, barbeiros: [{ opcao_id: '2', idProfissional: 'b2', apelido: 'Kiel' }] });
  for (const extra of [{}, { qualquer: true }, { id_opcao_barbeiro: '2' }, { id_opcao_agendamento: 'rec', qualquer: true }, { hora: '20:00' }, { periodo: 'tarde' }]) {
    const bj = busca(pedJ, extra).final;
    assert.deepEqual([bj.resultado.code, bj.efeitos.handoff.queueId > 0, bj.efeitos.proposta_nova, bj.efeitos.opcoes], ['encaminhar_equipe', true, undefined, {}], JSON.stringify(extra)); // nenhum horario ofertado: a transferencia zera a oferta
    assert.ok(!JSON.stringify(bj.resultado).includes('Jayme'));
  }
  // o mesmo para o agendamento dele informado pelo id da lista (sem recusa): qualquer=true nao oferta outros barbeiros
  const listadoJ = { idCliente: 'c1', agendamentos: [{ opcao_id: '1', ...fut('aj', '2026-12-01T10:00:00', JAY), profissional: 'Jayme' }], barbeiros: [{ opcao_id: '2', idProfissional: 'b2', apelido: 'Kiel' }] };
  for (const extra of [{ qualquer: true }, { id_opcao_barbeiro: '2' }]) assert.equal(busca(listadoJ, { id_opcao_agendamento: '1', ...extra }).final.resultado.code, 'encaminhar_equipe');
  for (const extra of [{}, { id_opcao_agendamento: 'rec' }]) {
    const rj = reag(pedJ, hora('b2', 'Kiel'), extra);
    assert.deepEqual([rj.resultado.code, rj.efeitos.proposta_nova, rj.efeitos.pedido.handoff], ['encaminhar_equipe', undefined, true]);
    assert.ok(!JSON.stringify(rj.resultado).includes('Jayme'));
  }
  // horario com o barbeiro da equipe na oferta e agendamento recusado de outro barbeiro: a barreira de sempre
  assert.equal(reag(ped(), hora(JAY, 'Jayme')).resultado.code, 'encaminhar_equipe');

  // TESTE, 27/11 (1 de 7 rodadas): depois da busca de remarcacao, o modelo chamou `agendar` no horario escolhido e saiu a proposta de
  // um agendamento NOVO, com o recusado de pe. O horario de uma busca de remarcacao do recusado leva a marca `rec` (nunca vai ao modelo)
  // e `agendar` com ele sai como a proposta de remarcar, igual a do `reagendar`, sem a leitura do pacote e sem contar no teto do dia
  f = g.bvGPasso(busca(ped()).st, grade, c).final;
  const marcaA = { idAgenda: 'serie', inicio: '2026-11-28T11:20' }; // a marca diz de qual agendamento foi a busca
  assert.deepEqual(f.efeitos.opcoes.itens.map((x) => x.valor.rec), [marcaA, marcaA]);
  assert.doesNotMatch(JSON.stringify(f.resultado), /"rec"/);
  const aposBusca = { ...ped(), ...f.efeitos.pedido }, idH = f.efeitos.opcoes.itens[1].id;
  const agendar = (pedido, opcoes, extra = {}, ctx = {}) => g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: idH, turno_id: T1, ...extra }), { opcoes, pedido, agora_ms: AGORA, ...ctx }, c);
  const conv = agendar(aposBusca, f.efeitos.opcoes).final;
  assert.deepEqual([conv.resultado.resumo, conv.efeitos.proposta_nova.acao, conv.efeitos.proposta_nova.dados.idAgenda, conv.efeitos.proposta_nova.dados.horaInicio],
    ['Remarcar corte adulto de 28/11 11:20 para segunda-feira, 30/11 às 20:00 com Pedro Henrique', 'reagendar', 'serie', '2026-11-28T11:20:00']);
  assert.deepEqual(conv.efeitos.proposta_nova.dados, plano({ operacao: 'reagendar', id_opcao_horario: idH, turno_id: T1 }, aposBusca, f.efeitos.opcoes).final.efeitos.proposta_nova.dados); // a mesma proposta do reagendar
  assert.equal(agendar(aposBusca, f.efeitos.opcoes, {}, { dia: { agendados: 3 } }).final.efeitos.proposta_nova.acao, 'reagendar'); // remarcar nao conta no teto de agendamentos do dia
  // o modelo chamou agendar: o resultado diz que saiu remarcacao, como confirmar e como pedir um agendamento a mais (o do reagendar nao muda)
  assert.match(conv.resultado.orientacao, /saiu como remarcação do agendamento cuja presença o cliente recusou.*chame reagendar \(ou agendar\) só com o proposta_id.*agendamento a mais.*id_opcao_servico/);
  assert.equal(plano({ operacao: 'reagendar', id_opcao_horario: idH, turno_id: T1 }, aposBusca, f.efeitos.opcoes).final.resultado.orientacao, undefined);
  // No sim, o modelo pode repetir `agendar` com o proposta_id: o mapa do no Contexto (espelhado em BVG_ACOES) deixa agendar reivindicar a
  // proposta de reagendar, e a fase 2 decide pela acao da proposta: revalida e manda o PUT. A conferencia do sim e a mesma nas duas.
  assert.deepEqual(g.BVG_ACOES, { agendar: 'agendar,trocar_servico,agendar_conjunto,reagendar', reagendar: 'reagendar,trocar_servico', cancelar: 'cancelar,cancelar_conjunto,reagendar,trocar_servico' });
  const sim2 = g.bvGPlano(entrada({ operacao: 'agendar', proposta_id: PR, texto_cliente: 'sim' }), { pedido: ped(), proposta: { id: PR, acao: 'reagendar', dados: conv.efeitos.proposta_nova.dados }, agora_ms: AGORA }, c);
  const put = g.bvGPasso(sim2.st, [ok({ minutos: 40, horarios: ['20:00'] }), ok(futuros), ok({ horarios: [] })], c);
  assert.deepEqual(put.reqs, [{ m: 'PUT', path: '/agenda/serie', body: { horaInicioOriginal: '2026-11-28T11:20:00', horaInicioNovo: '2026-11-30T20:00:00', idProfissional: 'b1' } }]);
  for (const fala of ['sim', 'pode confirmar', 'Obrigado', '28/11 11:20 corte adulto', 'não, deixa']) assert.equal(g.bvgConfirmou(fala, 'agendar'), g.bvgConfirmou(fala, 'reagendar'), fala);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'agendar', proposta_id: PR, texto_cliente: 'Obrigado' }, cfg).resultado.code, 'cliente_nao_confirmou');
  // a oferta guardada quando meus_agendamentos trocou a lista (pedido.horarios_oferta) vale igual
  assert.equal(agendar({ ...aposBusca, horarios_oferta: f.efeitos.opcoes }, { tipo: 'agendamento', itens: [] }).final.efeitos.proposta_nova.acao, 'reagendar');
  // barbeiro que so a equipe agenda: horario marcado e agendamento recusado dele, `agendar` encaminha sem proposta
  const ofJ = { tipo: 'horario', itens: [{ id: idH, rotulo: '20:00', valor: { ...f.efeitos.opcoes.itens[1].valor, idProfissional: 'b2', apelido: 'Kiel' } }] };
  const aj = agendar(pedJ, ofJ).final;
  assert.deepEqual([aj.resultado.code, aj.efeitos.proposta_nova, aj.efeitos.pedido.handoff], ['encaminhar_equipe', undefined, true]);
  // NAO converte: horario de busca de outro servico (quem recusou o corte e marca barba), recusa vencida, e a troca de servico informada
  const fb = g.bvGPasso(busca(ped(barba)).st, [ok({ minutos: 20, horarios: ['18:00', '20:00'] })], c).final;
  assert.deepEqual(fb.efeitos.opcoes.itens.map((x) => x.valor.rec), [undefined, undefined]);
  const novo = semPacote(agendar({ ...ped(barba), ...fb.efeitos.pedido }, fb.efeitos.opcoes)).final;
  assert.deepEqual([novo.efeitos.proposta_nova.acao, novo.efeitos.proposta_nova.dados.idServico, novo.efeitos.proposta_nova.dados.idAgenda], ['agendar', 's2', undefined]);
  const vencida = agendar(aposBusca, f.efeitos.opcoes, {}, { agora_ms: AGORA + 3 * 86400000 });
  assert.equal(semPacote(vencida).final.efeitos.proposta_nova.acao, 'agendar');
  assert.equal(agendar({ ...aposBusca, agendamentos: [{ opcao_id: '1', ...futuros[0], profissional: 'Pedro Henrique' }] }, f.efeitos.opcoes, { substitui_id_opcao_agendamento: '1' }).final.resultado.code, 'mesmo_servico');
  // horario tomado na fase 2 da remarcacao: a reoferta guarda a marca
  const tomado = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'reagendar', proposta_id: PR }), { pedido: ped(), proposta: { id: PR, acao: 'reagendar', dados: conv.efeitos.proposta_nova.dados }, agora_ms: AGORA }, c).st,
    [ok({ minutos: 40, horarios: ['18:00'] }), ok(futuros), ok({ horarios: [] })], c).final;
  assert.deepEqual([tomado.resultado.code, tomado.efeitos.opcoes.itens.map((x) => x.valor.rec)], ['horario_indisponivel', [marcaA]]);
  // Duas recusas em duas horas: a oferta aberta e da busca feita para o agendamento de 28/11 e a recusa em pauta agora e outra (12/12).
  // `agendar` nesse horario NAO vira a remarcacao do outro agendamento (segue agendamento novo, com o aviso) e o `reagendar` so com o
  // horario, ou com o `rec`, manda listar em vez de propor remarcar o agendamento errado
  const pedB = { ...aposBusca, futuros: [...futuros, fut('avulso', '2026-12-12T09:00:00')], confirmacao_recusada: { ...rec, idAgenda: 'avulso', inicio: '2026-12-12T09:00:00' } };
  assert.equal(plano({ operacao: 'reagendar', id_opcao_horario: '9', turno_id: T1 }, pedB, hora()).final.efeitos.proposta_nova.dados.idAgenda, 'avulso'); // horario sem marca (busca comum): o padrao segue valendo
  const outra = semPacote(agendar(pedB, f.efeitos.opcoes)).final;
  assert.deepEqual([outra.efeitos.proposta_nova.acao, outra.efeitos.proposta_nova.dados.idAgenda, /já tem/.test(outra.resultado.orientacao)], ['agendar', undefined, true]);
  for (const extra of [{}, { id_opcao_agendamento: 'rec' }]) {
    const x = plano({ operacao: 'reagendar', id_opcao_horario: idH, turno_id: T1, ...extra }, pedB, f.efeitos.opcoes).final;
    assert.deepEqual([x.resultado.code, x.efeitos.proposta_nova], ['agendamento_nao_informado', undefined]);
  }

  // Ocorrencia certa (27/11): com a recusa de 28/11 em pauta, o cliente pede pela lista para remarcar OUTRO horario (o sabado seguinte
  // da mesma serie, ou o avulso). A busca sai pelo id da lista; os horarios saiam sem marca e o `reagendar` so com o horario propunha
  // remarcar o de 28/11. Toda busca de remarcacao marca a oferta com o agendamento dela: so com o horario manda informar o id.
  const listados = futuros.map((x, k) => ({ opcao_id: String(k + 1), ...x, profissional: 'Pedro Henrique' }));
  const comLista = ped({ agendamentos: listados });
  const daLista = (id) => {
    const fl = g.bvGPasso(busca(comLista, { id_opcao_agendamento: id }).st, grade, c).final;
    return { of: fl.efeitos.opcoes, pd: { ...comLista, ...fl.efeitos.pedido }, id: fl.efeitos.opcoes.itens[1].id };
  };
  const nessa = (b, op, extra = {}) => plano({ operacao: op, id_opcao_horario: b.id, turno_id: T1, ...extra }, b.pd, b.of);
  for (const [id, inicio, idAg] of [['2', '2026-12-05T11:20', 'serie'], ['3', '2026-12-05T12:00', 'outro']]) {
    const b = daLista(id);
    assert.deepEqual(b.of.itens.map((x) => x.valor.rec), [{ idAgenda: idAg, inicio }, { idAgenda: idAg, inicio }], id);
    const so = nessa(b, 'reagendar').final;
    assert.deepEqual([so.resultado.code, so.efeitos.proposta_nova], ['agendamento_nao_informado', undefined], id);
    assert.match(so.resultado.orientacao, /chame esta ferramenta de novo com o id_opcao_agendamento e este id_opcao_horario/, id);
    const com = nessa(b, 'reagendar', { id_opcao_agendamento: id }).final.efeitos.proposta_nova; // com o id da lista sai o escolhido
    assert.deepEqual([com.acao, com.dados.idAgenda, com.dados.horaInicio.slice(0, 16)], ['reagendar', idAg, inicio], id);
    assert.equal(semPacote(nessa(b, 'agendar')).final.efeitos.proposta_nova.acao, 'agendar', id); // e o `agendar` nao vira remarcacao do recusado
  }
  // a marca sai tambem na busca de remarcacao com `qualquer` e com outro barbeiro informado (horarios de varios barbeiros, ou de outro)
  const grades = (q) => (q.path === '/servicos/profissionais' ? ok([{ idProfissional: 'b1', apelido: 'Pedro Henrique' }, { idProfissional: 'b2', apelido: 'Kiel' }]) : q.path === '/agenda/horarios' ? ok({ horarios: [] }) : grade[0]);
  for (const [extra, doCaminho] of [[{ qualquer: true }, (v) => v.indicado === true], [{ id_opcao_barbeiro: '2' }, (v) => v.idProfissional === 'b2']]) {
    let x = busca({ ...comLista, barbeiros: [{ opcao_id: '2', idProfissional: 'b2', apelido: 'Kiel' }] }, { id_opcao_agendamento: '2', ...extra });
    while (!x.final) x = g.bvGPasso(x.st, x.reqs.map(grades), c);
    const vs = x.final.efeitos.opcoes.itens.map((o) => o.valor);
    assert.deepEqual([vs.length, vs.every(doCaminho), vs.every((v) => v.rec.idAgenda === 'serie' && v.rec.inicio === '2026-12-05T11:20')], [2, true, true], JSON.stringify(extra));
  }
  // busca do PROPRIO recusado pelo id da lista: a mesma marca do `rec`; so com o horario, e pelo `agendar`, sai a remarcacao dele
  const b1 = daLista('1');
  assert.deepEqual(b1.of.itens.map((x) => x.valor.rec), [marcaA, marcaA]);
  for (const op of ['reagendar', 'agendar']) {
    const x = nessa(b1, op).final.efeitos.proposta_nova;
    assert.deepEqual([x.acao, x.dados.idAgenda, x.dados.horaInicio], ['reagendar', 'serie', '2026-11-28T11:20:00'], op);
  }
  // horario tomado na fase 2 da remarcacao do sabado seguinte: a reoferta leva a marca dele, e so com o horario nao remarca o recusado
  const d05 = nessa(daLista('2'), 'reagendar', { id_opcao_agendamento: '2' }).final.efeitos.proposta_nova.dados;
  const tomado05 = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'reagendar', proposta_id: PR }), { pedido: comLista, proposta: { id: PR, acao: 'reagendar', dados: d05 }, agora_ms: AGORA }, c).st,
    [ok({ minutos: 40, horarios: ['18:00'] }), ok(futuros), ok({ horarios: [] })], c).final;
  assert.deepEqual(tomado05.efeitos.opcoes.itens.map((x) => x.valor.rec), [{ idAgenda: 'serie', inicio: '2026-12-05T11:20' }]);
  assert.equal(plano({ operacao: 'reagendar', id_opcao_horario: tomado05.efeitos.opcoes.itens[0].id }, comLista, tomado05.efeitos.opcoes).final.resultado.code, 'agendamento_nao_informado');
  // sem recusa em pauta nada muda: a marca so e lida com ela
  const semRec = { ...b1.pd, confirmacao_recusada: null };
  assert.equal(semPacote(plano({ operacao: 'agendar', id_opcao_horario: b1.id, turno_id: T1 }, semRec, b1.of)).final.efeitos.proposta_nova.acao, 'agendar');
  assert.equal(plano({ operacao: 'reagendar', id_opcao_horario: b1.id, turno_id: T1 }, semRec, b1.of).final.resultado.code, 'agendamento_nao_informado');

  // cancelar: "e o agendamento recusado?" tem uma definicao so. Pelo id `rec`, pelo id da lista (mesmo id e mesmo inicio) e na ocorrencia
  // que apareceu com outro id, vale o ramo de quem ja ouviu a oferta de remarcar (sem lista de decisao); outra ocorrencia da mesma
  // serie e outro agendamento seguem com a lista "Remarcar / Cancelar mesmo"
  const curto = (x, id) => assert.deepEqual([x.efeitos.proposta_nova.acao, x.efeitos.proposta_nova.dados.idAgenda, x.efeitos.opcoes, /peça só a confirmação do cancelamento/.test(x.resultado.orientacao)], ['cancelar', id, {}, true]);
  const cn = canc(ped());
  curto(cn, 'serie');
  assert.equal(cn.efeitos.proposta_nova.dados.recorrente, true);
  curto(canc(outroId), 'novo-id');
  const lista = (fs) => fs.map((x, k) => ({ opcao_id: String(k + 1), ...x, profissional: 'Pedro Henrique' }));
  curto(canc(ped({ agendamentos: lista(futuros) }), '1'), 'serie');
  curto(canc({ ...outroId, agendamentos: lista(outroId.futuros) }, '1'), 'novo-id');
  for (const id of ['2', '3']) assert.deepEqual(canc(ped({ agendamentos: lista(futuros) }), id).efeitos.opcoes.itens.map((x) => x.valor), ['remarcar', 'cancelar']);
  assert.equal(canc(ped({ confirmacao_recusada: undefined })).resultado.code, 'agendamento_nao_informado'); // `rec` sem recusa: manda listar

  // fase 2: escrita no agendamento recusado tira a recusa do pedido; em outro agendamento (ou com a recusa antiga) nao mexe nela
  const dados = r.efeitos.proposta_nova.dados;
  const fase2 = (acao, d, pedido, op = acao) => g.bvGPlano(entrada({ operacao: op, proposta_id: PR }), { pedido, proposta: { id: PR, acao, dados: d }, agora_ms: AGORA }, c);
  const ate = (pl, resp) => { let x = pl; while (!x.final) x = g.bvGPasso(x.st, x.reqs.map(resp), c); return x.final; };
  const agenda = (q) => (q.path === '/agenda/horarios-livres' ? ok({ minutos: 40, horarios: ['20:00'] }) : q.path === '/agenda/agendamentos' ? ok([...futuros, fut(7, '2026-12-05T12:00:00', 'b1'), fut('novo-id', dados.horaInicio, 'b1')].map((x) => ({ ...x, descricaoServico: x.servico }))) // a ocorrencia que a proposta quer remarcar tem de estar na agenda (b1)
    : q.path === '/agenda/horarios' ? ok({ horarios: [] }) : q.path === '/agenda/pacotes' ? ok([]) : ok({ sucesso: true, idAgenda: 'novo' }));
  const fechou = (e) => e.efeitos.pedido.confirmacao_recusada === null;
  const e1 = ate(fase2('reagendar', dados, ped()), agenda);
  assert.deepEqual([e1.resultado.remarcado, fechou(e1)], [true, true]);
  // Ocorrencia certa (27/11): a escrita numa ocorrencia da serie tira dos futuros so ela; os outros sabados (o mesmo idAgenda) seguem
  // la. Pelo id so, sumiam da linha de agendamentos do contexto, do aviso de duplicidade e do `rec` de uma segunda recusa.
  const fs = (e) => e.efeitos.pedido.futuros.map((a) => `${a.idAgenda} ${a.horaInicio.slice(0, 16)}`);
  const resto = ['serie 2026-12-05T11:20', 'outro 2026-12-05T12:00'];
  assert.deepEqual(fs(e1), [...resto, 'serie 2026-11-30T20:00']);
  // o id e comparado como texto (numero nos futuros, texto na proposta): a ocorrencia antiga sai e o horario novo herda a marca de pacote
  const num = ate(fase2('reagendar', { ...dados, idAgenda: '7', horaInicio: '2026-12-05T12:00:00' }, ped({ futuros: [futuros[0], fut(7, '2026-12-05T12:00:00', 'b1', { pacote: true })] })), agenda);
  assert.deepEqual([fs(num), num.efeitos.pedido.futuros[1].pacote], [['serie 2026-11-28T11:20', '7 2026-11-30T20:00'], true]);
  assert.equal('confirmacao_recusada' in ate(fase2('reagendar', { ...dados, horaInicio: '2026-12-05T11:20:00' }, ped()), agenda).efeitos.pedido, false); // outra ocorrencia da mesma serie
  assert.equal('confirmacao_recusada' in ate(fase2('reagendar', dados, ped({ confirmacao_recusada: { idAgenda: 'serie', em: rec.em } })), agenda).efeitos.pedido, false); // recusa antiga: como antes
  assert.equal(fechou(ate(fase2('reagendar', { ...dados, idAgenda: 'novo-id' }, outroId), agenda)), true); // a ocorrencia com outro id
  const cf = ate(fase2('cancelar', cn.efeitos.proposta_nova.dados, ped()), agenda);
  assert.deepEqual([cf.resultado.cancelado, fechou(cf)], [true, true]);
  assert.deepEqual(fs(cf), resto);
  assert.deepEqual(fs(ate(fase2('cancelar', { ...cn.efeitos.proposta_nova.dados, idAgenda: 'outro', horaInicio: '2026-12-05T12:00:00' }, ped()), agenda)), ['serie 2026-11-28T11:20', 'serie 2026-12-05T11:20']); // o avulso: como antes
  // varios de uma vez e troca de servico: o recusado entre os cancelados, ou como o antigo da troca
  const cj = { itens: [{ ordem: 1, idAgenda: 'serie', horaInicio: '2026-11-28T11:20:00', recorrente: true, servico: 'corte adulto' }, { ordem: 2, idAgenda: 'outro', horaInicio: '2026-12-05T12:00:00', recorrente: false, servico: 'corte adulto' }], resumo: 'Cancelar os dois' };
  assert.equal(fechou(ate(fase2('cancelar_conjunto', cj, ped(), 'cancelar'), agenda)), true);
  assert.deepEqual(fs(ate(fase2('cancelar_conjunto', cj, ped(), 'cancelar'), agenda)), ['serie 2026-12-05T11:20']);
  assert.equal('confirmacao_recusada' in ate(fase2('cancelar_conjunto', { ...cj, itens: [cj.itens[1], { ...cj.itens[0], horaInicio: '2026-12-05T11:20:00' }] }, ped(), 'cancelar'), agenda).efeitos.pedido, false);
  const troca = { idCliente: 'c1', idServico: 's2', servico: 'barba', idProfissional: 'b1', barbeiro: 'Pedro Henrique', data: '2026-11-30', hora: '20:00', minutos: 40, antigo: { idAgenda: 'serie', horaInicio: '2026-11-28T11:20:00', recorrente: true, servico: 'corte adulto' }, resumo: 'Trocar serviço: barba' };
  const et = ate(fase2('trocar_servico', troca, ped(), 'agendar'), agenda);
  assert.deepEqual([et.resultado.serviço_trocado, fechou(et)], [true, true]);
  assert.deepEqual(fs(et), [...resto, 'novo 2026-11-30T20:00']);

  // futuros: `recorrente` entra quando a agenda marca; o nome do barbeiro continua fora
  const idf = g.bvGPasso(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, c).st, [ok([{ idCliente: 'c1', nomeCliente: 'Paulo' }])], c).st,
    [ok([]), ok([{ idAgenda: 'serie', idServico: 's1', horaInicio: '2026-11-28T11:20:00', descricaoServico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro Henrique', recorrente: true }])], c).final;
  assert.deepEqual(idf.efeitos.pedido.futuros, [{ idAgenda: 'serie', idServico: 's1', horaInicio: '2026-11-28T11:20:00', servico: 'corte adulto', idProfissional: 'b1', recorrente: true }]);
  // cliente do barbeiro que so a equipe agenda (03/12), com o agendamento recusado sendo de OUTRO barbeiro: remarcar o que existe segue
  // (so com a data e pelo `rec`); com a recusa vencida, a busca so com o servico e horario novo e vai para a equipe
  const daEquipe = (extra = {}) => ped({ ultimo: { humano: 'Jayme' }, ...extra });
  doRecusado(busca(daEquipe()));
  doRecusado(busca(daEquipe(), { id_opcao_agendamento: 'rec' }));
  assert.equal(busca(daEquipe({ servico: { idServico: 's1', nome: 'corte adulto', opcao_id: '1' } }), { qualquer: true }, AGORA + 3 * 3600000).final.resultado.code, 'encaminhar_equipe');
  // Remarcacao confere a ocorrencia (08/12): a serie repete o idAgenda, o PUT acha a ocorrencia pelo inicio original. Presente: o PUT
  // de sempre; ausente: nada e escrito; leitura que falhou: segue como antes. Nenhum id diferente do confirmado e escrito.
  const puts = [], conta = (alt) => (q) => { if (q.m === 'PUT') puts.push(q); return alt ? alt(q) || agenda(q) : agenda(q); };
  const presente = ate(fase2('reagendar', dados, ped()), conta());
  assert.deepEqual([presente.resultado.remarcado, puts.length, puts[0].path, puts[0].body.horaInicioOriginal], [true, 1, '/agenda/serie', '2026-11-28T11:20:00']);
  puts.length = 0;
  const ausente = ate(fase2('reagendar', dados, ped()), conta((q) => (q.path === '/agenda/agendamentos' ? ok(futuros.slice(1).map((x) => ({ ...x, descricaoServico: x.servico }))) : null))); // so as outras sabados da serie, com o mesmo id
  assert.deepEqual([ausente.resultado.code, ausente.resultado.ok, puts.length], ['agendamento_nao_encontrado', false, 0]);
  assert.match(ausente.resultado.orientacao, /não remarcou nada/);
  assert.equal(dados.idProfissionalAntigo, 'b1'); // a proposta guarda o barbeiro da ocorrencia confirmada
  // a equipe trocou o barbeiro (ex.: para o Jayme) ou o servico da ocorrencia entre o resumo e o sim: nada e escrito
  puts.length = 0;
  const trocada = (extra) => ate(fase2('reagendar', { ...dados, idProfissionalAntigo: 'b1' }, ped()), conta((q) => (q.path === '/agenda/agendamentos' ? ok(futuros.map((x) => ({ ...x, descricaoServico: x.servico, ...(x.idAgenda === 'serie' && x.horaInicio === dados.horaInicio ? extra : {}) }))) : null)));
  for (const extra of [{ idProfissional: 'jayme' }, { idServico: 's9' }]) assert.deepEqual([trocada(extra).resultado.code, puts.length], ['agendamento_nao_encontrado', 0]);
  assert.equal(trocada({}).resultado.remarcado, true); // o mesmo barbeiro e servico: segue
  // Ocorrencia destacada (08/12): sem a linha pelo id, a unica do mesmo inicio, barbeiro e servico leva o PUT, com o id dela
  const dest = { ...dados, idProfissionalAntigo: 'b1' };
  const lerCom = (fn) => conta((q) => (q.path === '/agenda/agendamentos' ? ok(fn(futuros.filter((x) => !(x.idAgenda === 'serie' && x.horaInicio === dados.horaInicio)).map((x) => ({ ...x, descricaoServico: x.servico })))) : null));
  const linha = (extra = {}) => ({ ...futuros.find((x) => x.idAgenda === 'serie' && x.horaInicio === dados.horaInicio), idAgenda: 'destacado', descricaoServico: 'corte adulto', ...extra });
  puts.length = 0;
  const d1 = ate(fase2('reagendar', dest, ped()), lerCom((l) => [...l, linha()]));
  assert.deepEqual([d1.resultado.remarcado, puts.length, puts[0].path, puts[0].body.horaInicioOriginal, d1.efeitos.falha.motivo], [true, 1, '/agenda/destacado', dados.horaInicio, 'reagendar|ocorrencia_destacada']);
  assert.ok(!JSON.stringify(d1.resultado).includes('destacado')); // o modelo nao recebe o id
  // o estado depois da escrita segue a marca ORIGINAL (id da serie e inicio confirmados): a recusa sai e so a ocorrencia antiga sai dos
  // futuros; o id destacado so entra na linha nova (e o PUT seguinte). A medicao do id trocado vai no resultado que a proposta grava.
  assert.deepEqual([fechou(d1), fs(d1), d1.efeitos.proposta_upd.resultado.ocorrencia], [true, [...resto, 'destacado 2026-11-30T20:00'], 'destacada']);
  assert.deepEqual(d1.efeitos.mensagens.cancelar.map((x) => x.idAgenda), ['serie']); // o lembrete antigo e o do id que o cliente confirmou
  // caso D (revisao de 09/12): lista de agendamentos velha (id da serie) com os futuros ja trazendo o id destacado no inicio antigo: sem linha fantasma
  const pD = ped({ futuros: [...resto.map((x) => futuros.find((f) => `${f.idAgenda} ${f.horaInicio.slice(0, 16)}` === x)), linha({ descricaoServico: undefined })] });
  const dD = ate(fase2('reagendar', dest, pD), lerCom((l) => [...l, linha()]));
  assert.deepEqual([dD.resultado.remarcado, fs(dD)], [true, [...resto, 'destacado 2026-11-30T20:00']]);
  assert.equal(ate(fase2('reagendar', dest, ped()), conta()).efeitos.proposta_upd.resultado.ocorrencia, undefined); // id da proposta achado: sem a marca
  puts.length = 0;
  // a marca tambem chega nos outros dois fins: PUT recusado e sucesso verificado depois de PUT incerto (e o segundo PUT)
  const rec200 = ate(fase2('reagendar', dest, ped()), conta((q) => (q.path === '/agenda/agendamentos' ? ok([...futuros.filter((x) => !(x.idAgenda === 'serie' && x.horaInicio === dados.horaInicio)), linha()].map((x) => ({ ...x, descricaoServico: x.servico }))) : q.m === 'PUT' ? ok({ sucesso: false, mensagem: 'x' }) : null)));
  assert.deepEqual([rec200.resultado.code, rec200.efeitos.proposta_upd.resultado.ocorrencia], ['agenda_recusou', 'destacada']);
  const semSerie = futuros.filter((x) => !(x.idAgenda === 'serie' && x.horaInicio === dados.horaInicio));
  let leituras = 0;
  const incerto = (movida) => ate(fase2('reagendar', dest, ped()), conta((q) => (q.m === 'PUT' ? resp(500, {}) : q.path === '/agenda/agendamentos' ? ok([...semSerie, linha(++leituras > 1 && movida ? { horaInicio: '2026-11-30T20:00:00' } : {})].map((x) => ({ ...x, descricaoServico: x.servico }))) : null)));
  puts.length = 0;
  const v1 = incerto(true);
  assert.deepEqual([v1.resultado.remarcado, v1.resultado.verificada, puts.length, v1.efeitos.proposta_upd.resultado.ocorrencia, fechou(v1)], [true, true, 1, 'destacada', true]);
  puts.length = 0; leituras = 0;
  const v2 = incerto(false);
  assert.deepEqual([v2.efeitos.proposta_upd.estado, v2.efeitos.proposta_upd.resultado.ocorrencia, puts.map((x) => x.path)], ['incerta', 'destacada', ['/agenda/destacado', '/agenda/destacado']]);
  // Jayme e barbeiro de teste barrados como antes: a linha destacada de outro barbeiro nao vira a ocorrencia confirmada (0 PUT) e a fase 1
  // nao chega a propor a remarcacao do agendamento deles
  for (const prof of [JAY, TESTE]) {
    puts.length = 0;
    assert.deepEqual([ate(fase2('reagendar', dest, ped()), lerCom((l) => [...l, linha({ idProfissional: prof })])).resultado.code, puts.length], ['agendamento_nao_encontrado', 0]);
  }
  const recJay = { ...rec, idProfissional: JAY }, futJay = futuros.map((x) => (x.idProfissional === 'b1' ? { ...x, idProfissional: JAY } : x));
  const fJ = reag(ped({ confirmacao_recusada: recJay, futuros: futJay }));
  assert.deepEqual([fJ.resultado.code, fJ.efeitos.proposta_nova], ['encaminhar_equipe', undefined]);
  puts.length = 0;
  for (const mais of [[linha(), linha({ idAgenda: 'outro-id' })], [linha({ idProfissional: 'b9' })], [linha({ idServico: 's9' })], [linha({ horaInicio: '2026-12-05T11:20:00' })]]) {
    puts.length = 0;
    assert.deepEqual([ate(fase2('reagendar', dest, ped()), lerCom((l) => [...l, ...mais])).resultado.code, puts.length], ['agendamento_nao_encontrado', 0]);
  }
  puts.length = 0;
  assert.deepEqual([ate(fase2('reagendar', { ...dados, idProfissionalAntigo: undefined }, ped()), lerCom((l) => [...l, linha()])).resultado.code, puts.length], ['agendamento_nao_encontrado', 0]); // proposta sem o barbeiro antigo: nada
  const idOk = ate(fase2('reagendar', dest, ped()), conta());
  assert.deepEqual([idOk.resultado.remarcado, puts[0].path, idOk.efeitos.falha], [true, '/agenda/serie', undefined]); // id da proposta achado: como antes
  puts.length = 0;
  const semLeitura = ate(fase2('reagendar', dados, ped()), conta((q) => (q.path === '/agenda/agendamentos' ? resp(500, {}) : null)));
  assert.deepEqual([semLeitura.resultado.remarcado, puts.length], [true, 1]);
  puts.length = 0;
  // 200 com sucesso:false no PUT: falhou, sem code; a frase de fato e a oferta da equipe orientada; o motivo so na proposta
  const recusa = ate(fase2('reagendar', dados, ped()), conta((q) => (q.m === 'PUT' ? ok({ sucesso: false, mensagem: 'Horario ocupado para Maria no dia 05/12, id 12345678-1234-1234-1234-123456789abc' }) : null)));
  assert.deepEqual([recusa.resultado.ok, recusa.resultado.code, recusa.efeitos.proposta_upd.estado, puts.length], [false, 'agenda_recusou', 'falhou', 1]);
  assert.equal(recusa.efeitos.proposta_upd.resultado.msg, 'Horario ocupado para no dia ##/##, id');
  assert.ok(!JSON.stringify(recusa.resultado).includes('ocupado') && !('msg' in recusa.resultado));
  assert.match(recusa.resultado.orientacao, /continua marcado/);
  const oferta = /"([^"]+\?)"/.exec(recusa.resultado.orientacao)[1];
  assert.equal(require('../workflows/shared/agente.js').bvOfereceEquipe(oferta), true); // a oferta orientada e a que o fluxo reconhece como oferta da equipe
  puts.length = 0;

  // Remarcar para um dia em que o cliente ja tem o mesmo servico (D7): pergunta uma vez, sem buscar; a marca e por dia e some na escrita
  const diaTem = (pedido, data = '2026-12-05') => busca(pedido, { data });
  const q1 = diaTem(ped());
  assert.deepEqual([q1.reqs, q1.final.resultado.ja_tem_no_dia, q1.final.efeitos.pedido.remarcar_dia_visto], [undefined, true, '2026-12-05']);
  assert.match(q1.final.resultado.orientacao, /às 11:20|às 12:00/);
  assert.ok(!/Pedro|Henrique/.test(JSON.stringify(q1.final.resultado)));
  doRecusado(diaTem(ped({ remarcar_dia_visto: '2026-12-05' }))); // a segunda chamada, do mesmo dia, busca
  doRecusado(diaTem(ped({ remarcar_dia_visto: '2026-12-06,2026-12-05' }))); // A, depois B, volta a A: ja perguntado, busca
  doRecusado(diaTem(ped(), '2026-12-06')); // outro dia de destino, sem o mesmo servico: busca
  doRecusado(diaTem(ped({ futuros: [futuros[0], fut('x', '2026-12-05T12:00:00', 'b1', { idServico: 's2' })] }))); // outro servico no dia nao barra
  doRecusado(diaTem(ped(), '2026-11-28')); // o dia da propria ocorrencia: ela nao conta como outra
  assert.equal(e1.efeitos.pedido.remarcar_dia_visto, null); // depois de uma escrita a marca some
  console.log('graces.test.js remarcar depois de recusar o lembrete ok');
}

{ // Cancelar so o que o cliente pediu (27/11): a proposta de cancelar que nasceu com a lista "Remarcar / Cancelar mesmo" ficava
  // pendente enquanto o cliente remarcava, e "ok, segunda então" passava na barreira do sim; e a recusa do lembrete de uma serie
  // recorrente nascia sem a marca, com o DELETE saindo sem a data da ocorrencia.
  const m = require('../workflows/shared/mensagens.js');
  const PC = '55555555-5555-4555-8555-555555555555';
  const INI = '2026-12-04T10:00:00';
  const ag = (id = 'a1', ini = INI, op = '1') => ({ opcao_id: op, idAgenda: id, horaInicio: ini, idServico: 's1', servico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE', recorrente: false });
  const pedido = (extra = {}) => ({ idCliente: 'c1', agendamentos: [ag(), ag('a2', '2026-12-05T11:00:00', '2')], ...extra });
  const fase1 = (ped, o = { id_opcao_agendamento: '1' }) => g.bvGPlano(entrada({ operacao: 'cancelar', ...o }), { opcoes: {}, pedido: ped }, cfg).final;
  // fase 2 com a fala do turno, como o no "Ferramenta cancelar" manda (texto_cliente); -> { barrado } quando o Normalizar ja recusa
  const fase2 = (fala, dados, acao = 'cancelar', ctx = {}) => {
    const n = g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PC, ...(fala === undefined ? {} : { texto_cliente: fala }) }, cfg);
    return n.ok ? g.bvGPlano(n.in, { pedido: pedido(), proposta: { id: PC, acao, dados }, ...ctx }, cfg) : { barrado: n.resultado.code };
  };
  const linha = (id, ini, extra = {}) => ({ idAgenda: id, horaInicio: ini, idServico: 's1', descricaoServico: 'corte adulto', idProfissional: TESTE, ...extra });
  const SIM = ['sim', 'ok, segunda então', 'pode ser às 20', 'pode ser', '👍', 'amanhã às 10 pode ser', 'isso, de manhã', 'beleza, que horas tem?', 'pode tirar'];
  const DITO = ['Cancelar mesmo', 'cancela', 'pode cancelar', 'desmarca', 'sim, cancela', 'Não quero remarcar, pode cancelar', '[áudio transcrito] pode cancelar sim', 'sem problema, pode cancelar'];
  const NAO = ['Remarcar', 'quero remarcar', 'prefiro remarcar em vez de cancelar', 'melhor remarcar do que cancelar', 'remarcar, sem cancelar', 'ao invés de cancelar, remarca', 'não quero cancelar', '20:00', 'Obrigado'];

  // a barreira da fala: soDito tira o sim generico; as negacoes novas valem com e sem soDito
  for (const t of SIM) assert.deepEqual([g.bvgConfirmou(t, 'cancelar'), g.bvgConfirmou(t, 'cancelar', true)], [true, false], t);
  for (const t of DITO) assert.deepEqual([g.bvgConfirmou(t, 'cancelar'), g.bvgConfirmou(t, 'cancelar', true)], [true, true], t);
  for (const t of NAO) assert.deepEqual([g.bvgConfirmou(t, 'cancelar'), g.bvgConfirmou(t, 'cancelar', true)], [false, false], t);
  assert.equal(g.bvgConfirmou('sim', 'agendar', true), true); // soDito so muda o cancelar
  // confirma e derivado da fala: nao entra de fora, e a fase 2 do cancelar o le (o cancelamento dito na proposta da lista)
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PC, confirma: { cancelar_dito: true } }, cfg).resultado.code, 'campo_desconhecido');
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PC, so_sim: true }, cfg).resultado.code, 'campo_desconhecido');
  assert.deepEqual(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PC, texto_cliente: 'sim' }, cfg).in.confirma, { cancelar_dito: false, cancelar: true, outra: true });
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PC, texto_cliente: 'Cancelar mesmo' }, cfg).in.confirma.cancelar_dito, true);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PC }, cfg).in.confirma, undefined); // toque direto: sem fala, sem barreira
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'reagendar', proposta_id: PC, texto_cliente: 'sim' }, cfg).in.confirma, undefined);

  // as quatro propostas que nascem com a lista de decisao (ou sem marca nenhuma): so o cancelamento dito executa
  const daLista = fase1(pedido());
  assert.deepEqual(daLista.efeitos.opcoes.itens.map((x) => x.valor), ['remarcar', 'cancelar']);
  assert.equal(daLista.efeitos.proposta_nova.dados.sim_basta, undefined);
  const conj = fase1(pedido(), { id_opcoes_agendamentos: ['1', '2'] });
  assert.deepEqual([conj.efeitos.proposta_nova.acao, conj.efeitos.proposta_nova.dados.sim_basta, conj.efeitos.opcoes.itens.length], ['cancelar_conjunto', undefined, 2]);
  const doLembrete = m.bvMDecisaoCancelar({ id: 9, inicio: INI, graces_cliente_id: 'c1', dados: { servico: 'corte adulto' } }, 'a1').dados;
  assert.equal(doLembrete.sim_basta, undefined);
  const antiga = { idAgenda: 'a1', horaInicio: INI, recorrente: false, servico: 'corte adulto', resumo: 'Cancelar corte adulto' }; // de antes desta versao
  const tipos = [['da lista', 'cancelar', daLista.efeitos.proposta_nova.dados], ['conjunto', 'cancelar_conjunto', conj.efeitos.proposta_nova.dados], ['do lembrete', 'cancelar', doLembrete], ['antiga', 'cancelar', antiga]];
  for (const [nome, acao, dados] of tipos) {
    for (const t of SIM) {
      const r = fase2(t, dados, acao);
      assert.ok(!r.reqs && r.final.resultado.code === 'cliente_nao_disse_cancelar', `${nome}: ${t}`); // nenhuma chamada a agenda
      assert.deepEqual(r.final.efeitos.proposta_upd, { id: PC, estado: 'falhou', resultado: { ok: false, code: 'cliente_nao_disse_cancelar' } });
      assert.equal(r.final.efeitos.falha.motivo, 'graces|cancelar_sem_dizer');
    }
    for (const t of DITO) assert.deepEqual(fase2(t, dados, acao).reqs.map((q) => [q.m, q.path]), [['GET', '/agenda/agendamentos']], `${nome}: ${t}`);
    for (const t of NAO) assert.equal(fase2(t, dados, acao).barrado, 'cliente_nao_confirmou', `${nome}: ${t}`);
    assert.ok(fase2(undefined, dados, acao).reqs, nome); // sem a fala do turno (chamada direta, sem o no da ferramenta): como antes
  }
  // a recusa tira a lista de decisao do estado, mas nao a lista de horarios de quem esta remarcando
  const decisao = { tipo: 'decisao_cancelamento', itens: [{ id: '1', rotulo: 'Remarcar', valor: 'remarcar' }, { id: '2', rotulo: 'Cancelar mesmo', valor: 'cancelar' }] };
  assert.deepEqual(fase2('sim', antiga, 'cancelar', { opcoes: decisao }).final.efeitos.opcoes, {});
  assert.equal('opcoes' in fase2('pode ser às 20', antiga, 'cancelar', { opcoes: { tipo: 'horario', itens: [{ id: '1', rotulo: '20:00', valor: {} }] } }).final.efeitos, false);
  assert.match(fase2('sim', antiga).final.resultado.orientacao, /siga a remarcação.*chame cancelar de novo com o agendamento.*peça só a confirmação do cancelamento, sem mandar a lista de novo/);

  // sem laco: depois da recusa, a fase 1 do MESMO agendamento sai pela pergunta direta (sem lista), e o "sim" a ela executa
  const visto = fase2('sim', daLista.efeitos.proposta_nova.dados).final.efeitos.pedido;
  assert.deepEqual(visto, { decisao_vista: [{ idAgenda: 'a1', inicio: '2026-12-04T10:00' }] });
  const direta = fase1(pedido(visto));
  assert.deepEqual([direta.efeitos.opcoes, direta.resultado.opcoes, direta.efeitos.proposta_nova.dados.sim_basta], [{}, undefined, true]);
  assert.match(direta.resultado.orientacao, /peça só a confirmação do cancelamento/);
  for (const t of ['sim', 'pode', 'isso', 'Cancelar mesmo']) {
    const d2 = g.bvGPasso(fase2(t, direta.efeitos.proposta_nova.dados).st, [ok([linha('a1', INI)])], cfg);
    assert.deepEqual(d2.reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }], t);
    assert.equal(g.bvGPasso(d2.st, [ok({ sucesso: true })], cfg).final.efeitos.proposta_upd.estado, 'executada', t);
  }
  assert.equal(fase2('não, quero remarcar', direta.efeitos.proposta_nova.dados).barrado, 'cliente_nao_confirmou'); // a pergunta direta tambem ouve o nao
  assert.deepEqual(fase1(pedido(visto), { id_opcao_agendamento: '2' }).efeitos.opcoes.itens.length, 2); // outro agendamento: a lista de decisao, como sempre
  assert.deepEqual(fase1(pedido({ decisao_vista: [{ idAgenda: 'a1', inicio: '2026-12-11T10:00' }] })).efeitos.opcoes.itens.length, 2); // outra ocorrencia do mesmo id tambem
  // varios de uma vez: a mesma saida
  const vistos = fase2('pode ser', conj.efeitos.proposta_nova.dados, 'cancelar_conjunto').final.efeitos.pedido;
  assert.deepEqual(vistos.decisao_vista.map((x) => x.idAgenda), ['a1', 'a2']);
  const diretaC = fase1(pedido(vistos), { id_opcoes_agendamentos: ['1', '2'] });
  assert.deepEqual([diretaC.efeitos.opcoes, diretaC.efeitos.proposta_nova.acao, diretaC.efeitos.proposta_nova.dados.sim_basta], [{}, 'cancelar_conjunto', true]);
  assert.ok(fase2('sim', diretaC.efeitos.proposta_nova.dados, 'cancelar_conjunto').reqs);
  assert.equal(fase1(pedido(visto), { id_opcoes_agendamentos: ['1', '2'] }).efeitos.opcoes.itens.length, 2); // so um dos dois viu a decisao: a lista
  // recusa do lembrete (sessao nova, medido no TESTE em 27/11): "Cancelar mesmo" cria a proposta pelo ramo curto e o "sim" executa
  const curta = fase1(pedido({ confirmacao_recusada: { idAgenda: 'a1', em: '2026-12-03T12:00:00Z' } }));
  assert.deepEqual([curta.efeitos.opcoes, curta.efeitos.proposta_nova.dados.sim_basta], [{}, true]);
  assert.deepEqual(g.bvGPasso(fase2('sim', curta.efeitos.proposta_nova.dados).st, [ok([linha('a1', INI)])], cfg).reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]);

  // serie recorrente: a proposta do lembrete nasce sem a marca; a agenda lida na fase 2 decide, e so a ocorrencia confirmada sai
  const S = (d, extra = { recorrente: true }) => linha('a1', `${d}T10:00:00`, extra);
  const apaga = (agenda, dados = doLembrete) => g.bvGPasso(fase2('Cancelar mesmo', dados).st, [ok(agenda)], cfg);
  assert.equal(doLembrete.recorrente, false);
  assert.deepEqual(apaga([S('2026-12-04'), S('2026-12-11')]).reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]);
  assert.deepEqual(apaga([S('2026-12-11'), S('2026-12-04')]).reqs[0].qs, { data: '2026-12-04' }); // a ocorrencia confirmada, nao a primeira linha do id
  assert.deepEqual(apaga([S('2026-12-04', {}), S('2026-12-11', {})]).reqs[0].qs, { data: '2026-12-04' }); // sem a marca na agenda: o mesmo id em duas linhas
  assert.deepEqual(apaga([S('2026-12-04')]).reqs[0].qs, { data: '2026-12-04' }); // uma ocorrencia so na resposta, com a marca
  // Uma linha so e sem a marca: avulso, ou serie que a leitura mostra assim. A data vai sempre (ocorrencia certa, 27/11): a Graces a
  // ignora no agendamento comum e, na serie, so a ocorrencia sai. Antes o DELETE saia sem a data e nao se sabia o que a serie fazia.
  assert.deepEqual(apaga([S('2026-12-04', {})]).reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]);
  assert.deepEqual(apaga([{ ...S('2026-12-04', {}), idAgenda: 7 }], { ...doLembrete, idAgenda: '7' }).reqs[0].path, '/agenda/7'); // id numerico na agenda
  // a ocorrencia confirmada nao esta na agenda (saiu da serie, ou a equipe mudou o horario): nada e apagado
  for (const agenda of [[S('2026-12-11'), S('2026-12-18')], [S('2026-12-05', {})], [linha('a1', '2026-12-04T11:00:00')]]) {
    const r = apaga(agenda);
    assert.ok(!r.reqs && r.final.resultado.code === 'agendamento_nao_encontrado' && r.final.efeitos.proposta_upd.estado === 'falhou', JSON.stringify(agenda));
  }
  // pacote vem antes: qualquer ocorrencia do id com pacote leva a equipe, mesmo sem a ocorrencia confirmada na agenda
  assert.equal(apaga([S('2026-12-04', { recorrente: true, servicoPacote: { idServico: 's1' } }), S('2026-12-11')]).final.resultado.motivo, 'pacote');
  assert.equal(apaga([S('2026-12-11', { recorrente: true, servicoPacote: { idServico: 's1' } })]).final.resultado.motivo, 'pacote');
  // a data e sempre a da ocorrencia conferida, o que quer que a proposta diga de serie; e a conferencia nao afrouxou: como a Graces
  // ignora a data fora de serie, o agendamento comum que mudou de dia ou de hora nao recebe DELETE nenhum
  for (const rc of [true, false, undefined]) assert.deepEqual(apaga([S('2026-12-04', {})], { ...antiga, recorrente: rc }).reqs[0].qs, { data: '2026-12-04' });
  for (const agenda of [[S('2026-12-05', {})], [linha('a1', '2026-12-04T10:30:00')]]) assert.equal(apaga(agenda, antiga).final.resultado.code, 'agendamento_nao_encontrado');
  // DELETE da ocorrencia sem resposta: as outras ocorrencias seguem na agenda com o mesmo id, e isso nao e "nao cancelou"
  const del = apaga([S('2026-12-04'), S('2026-12-11')]);
  const ver = g.bvGPasso(del.st, [resp(500, {})], cfg);
  assert.deepEqual(ver.reqs[0].path, '/agenda/agendamentos');
  assert.deepEqual([g.bvGPasso(ver.st, [ok([S('2026-12-11')])], cfg).final.efeitos.proposta_upd.estado, g.bvGPasso(ver.st, [ok([S('2026-12-11')])], cfg).final.resultado.verificada], ['executada', true]);
  assert.deepEqual(g.bvGPasso(ver.st, [ok([S('2026-12-04'), S('2026-12-11')])], cfg).reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]); // continua la: repete o mesmo DELETE
  // o mesmo na serie que a leitura mostrou com uma linha so e sem a marca: se a releitura traz os outros dias do id, a ocorrencia sumiu
  // e esta cancelado (pela regra antiga, so pelo id, o DELETE era repetido e a proposta terminava incerta com o horario ja cancelado)
  const ver1 = g.bvGPasso(apaga([S('2026-12-04', {})]).st, [resp(500, {})], cfg);
  assert.equal(g.bvGPasso(ver1.st, [ok([S('2026-12-11', {})])], cfg).final.efeitos.proposta_upd.estado, 'executada');
  assert.deepEqual(g.bvGPasso(ver1.st, [ok([S('2026-12-04', {})])], cfg).reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]);
  // varios de uma vez e o antigo da troca de servico: a ocorrencia de cada um tambem tem de estar na agenda
  const cj = { itens: [{ ordem: 1, idAgenda: 'a1', horaInicio: INI, recorrente: false, servico: 'corte adulto' }, { ordem: 2, idAgenda: 'a2', horaInicio: '2026-12-05T11:00:00', recorrente: false, servico: 'corte adulto' }], resumo: 'Cancelar os dois' };
  const apagaC = (agenda) => g.bvGPasso(fase2('Cancelar mesmo', cj, 'cancelar_conjunto').st, [ok(agenda)], cfg);
  assert.deepEqual(apagaC([linha('a1', INI), linha('a2', '2026-12-05T11:00:00')]).reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]);
  assert.equal(apagaC([linha('a1', INI), linha('a2', '2026-12-06T11:00:00')]).final.resultado.code, 'agendamento_nao_encontrado'); // um dos dois mudou de dia: nenhum e apagado

  { // cancelar pelo `rec` (a recusa em pauta): os futuros da identificacao nao trazem a marca de serie; a fase 2 a le na agenda
    const c = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [], recusaJanelaMin: 120 };
    const AGORA = Date.parse('2026-12-03T12:10:00Z');
    const fut = (ini) => ({ idAgenda: 'serie', idServico: 's1', horaInicio: ini, servico: 'corte adulto', idProfissional: 'b1' });
    const ped = { idCliente: 'c1', identificado: true, futuros: [fut(INI), fut('2026-12-11T10:00:00')],
      confirmacao_recusada: { idAgenda: 'serie', inicio: INI, servico: 'corte adulto', barbeiro: 'Pedro', idProfissional: 'b1', idCliente: 'c1', em: '2026-12-03T12:00:00Z' } };
    const f1 = g.bvGPlano(entrada({ operacao: 'cancelar', id_opcao_agendamento: 'rec' }), { opcoes: {}, pedido: ped, agora_ms: AGORA }, c).final;
    assert.deepEqual([f1.efeitos.proposta_nova.dados.recorrente, f1.efeitos.proposta_nova.dados.sim_basta, f1.efeitos.opcoes], [false, true, {}]);
    const n = g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'cancelar', proposta_id: PC, texto_cliente: 'sim' }, c);
    const pl = g.bvGPlano(n.in, { pedido: ped, proposta: { id: PC, acao: 'cancelar', dados: f1.efeitos.proposta_nova.dados }, agora_ms: AGORA }, c);
    const serie = [INI, '2026-12-11T10:00:00'].map((x) => ({ idAgenda: 'serie', horaInicio: x, idServico: 's1', descricaoServico: 'corte adulto', idProfissional: 'b1', recorrente: true }));
    const d = g.bvGPasso(pl.st, [ok(serie)], c);
    assert.deepEqual(d.reqs, [{ m: 'DELETE', path: '/agenda/serie', qs: { data: '2026-12-04' } }]);
    const fim = g.bvGPasso(d.st, [ok({ sucesso: true })], c).final;
    assert.deepEqual([fim.resultado.cancelado, fim.efeitos.pedido.confirmacao_recusada], [true, null]); // e a recusa sai do pedido (bvgFechaRecusa)
  }

  { // revisao independente (27/11): negacao abreviada ou separada por pontuacao, mencao sem pedido, "marca"/"agenda" como sim,
    // e a serie lida na fase 2 tambem no conjunto e no antigo da troca de servico
    const dois = (t) => [g.bvgConfirmou(t, 'cancelar'), g.bvgConfirmou(t, 'cancelar', true)];
    const NEGADO = ['n cancela', 'n quero cancelar', 'ñ quero cancelar', 'nn cancela', 'naum cancela', 'cancela n', 'cancela nada', 'cancela ainda não', 'cancelar mesmo não', 'cancelar, não',
      'cancelar? não, quero remarcar', 'cancelar... não', 'cancelar jamais', 'Cancelar? Nunca', 'cancela ñ', 'antes de cancelar, tem horário na segunda?', 'no lugar de cancelar, remarca', 'invés de cancelar remarca pra segunda',
      'prefiro remarcar que cancelar', 'não cancela', 'cancela não', 'não precisa cancelar', 'ainda não cancela', 'quero remarcar, não cancelar', 'pode remarcar, só não cancela'];
    const MENCAO = ['já foi cancelado?', 'você cancelou?', 'qual a taxa de cancelamento?', 'vocês cobram se cancelar?', 'se eu desmarcar perco o horário?'];
    const PEDIDO = ['não vou poder ir, cancela', 'não, cancela', 'Não quero remarcar, pode cancelar', 'sem problema, pode cancelar', 'n vou poder ir, cancela', 'cancelar mesmo, não vou poder', 'cancela, não vou poder ir',
      'cancela', 'cancelar', 'cancele', 'eu cancelo', 'desmarca', 'desmarcar', 'desmarque', 'desmarco', 'Cancelar mesmo', 'cancelaaa', 'vou ter que cancelar', 'quero que cancele', 'vê se cancela pra mim', 'não. cancela'];
    for (const t of [...NEGADO, ...MENCAO]) assert.deepEqual(dois(t), [false, false], t);
    for (const t of PEDIDO) assert.deepEqual(dois(t), [true, true], t);
    for (const t of NEGADO.slice(0, 5)) assert.equal(fase2(t, antiga).barrado, 'cliente_nao_confirmou', t); // nem chega a agenda
    // "marca", "agenda" e "quero marcar" estao na lista do sim, mas nao sao sim ao cancelamento: nem na pergunta direta
    const diretaD = { ...antiga, sim_basta: true };
    for (const t of ['marca pra segunda então', 'quero marcar outro horário', 'agenda outro pra mim', 'pode remarcar', 'sim, marca outro']) {
      assert.deepEqual(dois(t), [false, false], t);
      assert.equal(fase2(t, diretaD).barrado, 'cliente_nao_confirmou', t);
    }
    assert.equal(g.bvgConfirmou('marca pra segunda então', 'agendar'), true); // so o cancelar mudou
    for (const t of ['sim', 'pode', 'confirmo o cancelamento']) assert.ok(fase2(t, diretaD).reqs, t);
    assert.ok(fase2('sim, cancela. Depois eu remarco', antiga).reqs); // o pedido dito segue valendo ao lado de "remarco"

    // conjunto e antigo da troca de servico: cada DELETE leva a data da ocorrencia dele, seja serie ou avulso
    const serieA = [linha('a1', INI, { recorrente: true }), linha('a1', '2026-12-11T10:00:00', { recorrente: true }), linha('a2', '2026-12-05T11:00:00')];
    const c1 = apagaC(serieA);
    assert.deepEqual(c1.reqs, [{ m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } }]);
    assert.deepEqual(g.bvGPasso(c1.st, [ok({ sucesso: true })], cfg).reqs, [{ m: 'DELETE', path: '/agenda/a2', qs: { data: '2026-12-05' } }]); // o avulso tambem
    const serieB = [linha('a1', INI), linha('a2', '2026-12-05T11:00:00'), linha('a2', '2026-12-12T11:00:00')]; // o segundo item e a serie, pelo id repetido
    const c2 = apagaC(serieB);
    assert.deepEqual(c2.reqs[0].qs, { data: '2026-12-04' });
    assert.deepEqual(g.bvGPasso(c2.st, [ok({ sucesso: true })], cfg).reqs, [{ m: 'DELETE', path: '/agenda/a2', qs: { data: '2026-12-05' } }]);
    // o antigo da troca de servico: o DELETE dele vem depois do POST, e tambem depois de um POST sem resposta (verificacao)
    const troca = { ...dadosAg, antigo: { idAgenda: 'a1', horaInicio: INI, recorrente: false, servico: 'corte adulto' } };
    const serieT = [linha('a1', INI, { recorrente: true }), linha('a1', '2026-12-11T10:00:00', { recorrente: true })];
    const delAntigo = { m: 'DELETE', path: '/agenda/a1', qs: { data: '2026-12-04' } };
    const posta = (agenda) => g.bvGPasso(f2({ operacao: 'agendar' }, prop('trocar_servico', troca)).st, [ok({ horarios: [dadosAg.hora] }), ok(agenda), ok({ horarios: [] })], cfg);
    assert.equal(posta(serieT).reqs[0].m, 'POST');
    assert.deepEqual(g.bvGPasso(posta(serieT).st, [ok({ sucesso: true, idAgenda: 'n2' })], cfg).reqs, [delAntigo]);
    const semResp = g.bvGPasso(posta(serieT).st, [resp(500, {})], cfg);
    assert.equal(semResp.reqs[0].path, '/agenda/agendamentos');
    assert.deepEqual(g.bvGPasso(semResp.st, [ok([...serieT, { idAgenda: 'n2', idServico: dadosAg.idServico, idProfissional: TESTE, horaInicio: `${dadosAg.data}T${dadosAg.hora}:00` }])], cfg).reqs, [delAntigo]);
    assert.deepEqual(g.bvGPasso(posta([linha('a1', INI)]).st, [ok({ sucesso: true, idAgenda: 'n2' })], cfg).reqs, [delAntigo]); // antigo avulso: a mesma data
    // segunda passada da revisao: o sim a pergunta direta pode trazer "agendamento" ou "marcado" (so o verbo de marcar/agendar barra);
    // o plural do pedido vale; pergunta SOBRE cancelar nao e pedido; "desmarque" negado e "mantém" nao cancelam
    for (const t of ['sim, o agendamento de sábado', 'sim, meu agendamento', 'sim, o que está marcado pra sábado', 'sim, o horário marcado', 'sim, confirmo o cancelamento do agendamento', 'pode ir desmarcando']) {
      assert.deepEqual(dois(t), [true, false], t);
      assert.ok(fase2(t, diretaD).reqs, t); // executa a pergunta direta
      assert.equal(fase2(t, antiga).final.resultado.code, 'cliente_nao_disse_cancelar', t); // nao a proposta da lista
    }
    for (const t of ['marca segunda às 20', 'tá bom, vamos remarcar', 'sim, mas quero remarcar', 'marque pra sexta', 'agende outro', 'sim, mantém o agendamento', 'pode manter o agendamento', 'sim, quero manter', 'ok, mantenha']) assert.deepEqual(dois(t), [false, false], t);
    for (const t of ['cancelem', 'cancelem pra mim', 'desmarquem', 'podem cancelar', 'pode cancelar?', 'cancela pra mim?', 'posso cancelar?', 'cancela, depois eu remarco']) assert.deepEqual(dois(t), [true, true], t);
    for (const t of ['não cancelem', 'cancelem não', 'n cancelem', 'não desmarque', 'desmarque não', 'nao desmarquem', 'como faço pra cancelar?', 'por que cancelar?', 'cancelar pra quê?', 'cancelar por quê?', 'até quando posso cancelar?',
      'posso cancelar depois se precisar?', 'dá pra cancelar depois?', 'o que acontece se eu cancelo?', 'se eu cancelo perco?', 'e se eu desmarco?']) assert.deepEqual(dois(t), [false, false], t);
  }
  console.log('graces.test.js cancelar so o que o cliente pediu ok');
}

{ // Cancelar outro agendamento com um agendamento aguardando o sim (PROD, 25/11): cliente com corte em 03/12 pediu 28/11 09:20, ouviu
  // "voce ja tem um corte em 03/12, posso confirmar mais este?" e respondeu "o do dia 03/12 pode cancelar". O modelo chamou cancelar: a
  // proposta de agendar virou substituida, o "Cancelar mesmo" apagou o de 03/12 e o de 28/11 nunca foi criado.
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', PP = '55555555-5555-4555-8555-555555555555';
  const c = { ...cfg, ambiente: 'producao', escritaLiberada: true, redirecionar: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3, textos: { encaminhar_equipe: 'TEXTO EQUIPE' } };
  const ent = (o, cf = c) => { const n = g.bvGNormalizar({ ...base, ambiente: cf.ambiente, ...o }, cf); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const ag03 = { opcao_id: '1', idAgenda: 'ag03', horaInicio: '2026-12-03T12:00:00', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', profissional: 'Rodrigo', recorrente: false };
  const dPend = { idCliente: 'c1', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', barbeiro: 'Rodrigo', data: '2026-11-28', hora: '09:20', valor: 90, minutos: 40, resumo: 'corte adulto com Rodrigo em sábado, 28/11 às 09:20 (R$ 90,00)' };
  const pend = (extra = {}, acao = 'agendar') => ({ acao, dados: { ...dPend, ...extra } });
  const ped = (extra = {}) => ({ idCliente: 'c1', agendamentos: [ag03], futuros: [{ idAgenda: 'ag03', idServico: 'sv-adulto', horaInicio: '2026-12-03T12:00:00', servico: 'corte adulto', idProfissional: 'rod' }], ...extra });
  const canc = (pendente, pedido = ped(), extra = {}, cf = c, ctx = {}) => g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1', ...extra }, cf), { opcoes: {}, pedido, pendente, ...ctx }, cf);
  const lista = (r, acao = 'cancelar') => assert.deepEqual([r.final.efeitos.proposta_nova.acao, r.final.efeitos.opcoes.tipo, r.final.resultado.sugerir_remarcar], [acao, 'decisao_cancelamento', true]);

  // 1. mesmo servico: sai a proposta de remarcar o agendamento para o horario que aguardava o sim, sem chamada a Graces e sem a lista
  const conv = canc(pend());
  assert.ok(!conv.reqs);
  assert.equal(conv.final.resultado.resumo, 'Remarcar corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com Rodrigo'); // as duas pontas
  assert.deepEqual(conv.final.efeitos, { proposta_nova: { acao: 'reagendar', resumo: conv.final.resultado.resumo,
    dados: { idAgenda: 'ag03', horaInicio: '2026-12-03T12:00:00', recorrente: false, idProfissionalAntigo: 'rod', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', barbeiro: 'Rodrigo', data: '2026-11-28', hora: '09:20', minutos: 40, resumo: conv.final.resultado.resumo } } });
  assert.match(conv.final.resultado.orientacao, /pediu para cancelar este outro: em vez do cancelamento, saiu a remarcação.*Nada foi cancelado nem marcado ainda.*Com o sim, chame reagendar só com o proposta_id\. Se ele disser que quer só cancelar.*chame cancelar de novo com o id_opcao_agendamento$/);
  assert.equal(canc(pend({ indicado: true })).final.efeitos.proposta_nova.dados.indicado, true); // a fila da vez segue contando o barbeiro indicado
  assert.equal(canc(pend(), ped(), {}, c, { dia: { agendados: 3 } }).final.efeitos.proposta_nova.acao, 'reagendar'); // remarcar nao conta no teto do dia
  // o horario e sempre o da proposta pendente (estado): um id de horario vindo na chamada nao entra
  const ofOutro = { tipo: 'horario', itens: [{ id: '7', rotulo: '15:00', valor: { data: '2026-12-10', hora: '15:00', idProfissional: 'kiel', apelido: 'Kiel', idServico: 'sv-adulto', servico: 'corte adulto', preco: 90, minutos: 40 } }] };
  assert.deepEqual(g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1', id_opcao_horario: '7' }), { opcoes: ofOutro, pedido: ped(), pendente: pend() }, c).final.efeitos.proposta_nova.dados.hora, '09:20');
  const ofSeq = { tipo: 'sequencia', itens: [{ id: '7', rotulo: '15:00 Kiel', valor: { data: '2026-12-10', itens: [{ idServico: 'sv-x', servico: 'barba', idProfissional: 'kiel', apelido: 'Kiel', hora: '15:00', minutos: 20, valor: 50 }] } }] };
  const comSeq = g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1', id_opcao_horario: '7' }), { opcoes: ofSeq, pedido: ped(), pendente: pend({ idServico: 'sv-infantil', servico: 'Corte Infantil' }) }, c);
  assert.deepEqual([!comSeq.reqs, comSeq.final.efeitos.proposta_nova.acao, comSeq.final.efeitos.proposta_nova.dados.hora], [true, 'trocar_servico', '09:20']); // nem uma sequencia ofertada
  // sem a correcao (ctx.pendente ignorado) sai a lista "Remarcar / Cancelar mesmo": e o que segue valendo sem proposta pendente
  lista(canc(undefined));
  lista(canc(null));

  // 2. o sim: a fase 2 decide pela acao da proposta, seja qual for a ferramenta que o modelo repetir (reagendar, agendar ou cancelar)
  const propR = { id: PP, acao: 'reagendar', dados: conv.final.efeitos.proposta_nova.dados };
  // como o no Contexto: a proposta so chega ao plano se a ferramenta a reivindica (in.acoes); senao chega so a `info` dela
  const fase2 = (operacao, fala, proposta = propR, valida = true) => {
    const e = ent({ operacao, proposta_id: PP, ...(fala === undefined ? {} : { texto_cliente: fala }) });
    const reivindica = valida && e.acoes.split(',').includes(proposta.acao);
    return g.bvGPlano(e, { pedido: ped(), ...(reivindica ? { proposta } : {}), info: { estado: 'pendente', acao: proposta.acao, valida, mesmo_turno: false, antes_da_pergunta: false } }, c);
  };
  const agendaC = [{ idAgenda: 'ag03', horaInicio: '2026-12-03T12:00:00', idServico: 'sv-adulto', idProfissional: 'rod' }];
  const put = { m: 'PUT', path: '/agenda/ag03', body: { horaInicioOriginal: '2026-12-03T12:00:00', horaInicioNovo: '2026-11-28T09:20:00', idProfissional: 'rod' } };
  for (const [op, fala] of [['reagendar', 'sim'], ['agendar', 'pode confirmar'], ['cancelar', 'sim'], ['cancelar', 'Pode'], ['cancelar', 'isso'], ['cancelar', '👍']]) {
    const s = fase2(op, fala);
    assert.deepEqual(g.bvGPasso(s.st, [ok({ minutos: 40, horarios: ['09:20'] }), ok(agendaC), ok({ horarios: [] })], c).reqs, [put], `${op}: ${fala}`);
  }
  assert.equal(g.BVG_ACOES.cancelar, 'cancelar,cancelar_conjunto,reagendar,trocar_servico'); // o mapa deixa o cancelar reivindicar as duas
  // O sim so vale se vier ANTES da oracao do cancelar (segunda revisao de 28/11). Com ele, a fala que cita cancelar confirma o resumo
  // de remarcar (tirar o agendamento antigo e o que o resumo diz), por qualquer das tres ferramentas
  const SIM_ANTES = ['sim, pode cancelar o do dia 03 e pôr no dia 05', 'pode sim, cancela o do dia 03 e marca no sábado', 'sim, pode cancelar o do dia 03', 'pode trocar, cancela o antigo', 'sim, e pode cancelar o de 03'];
  for (const fala of SIM_ANTES) {
    for (const op of ['reagendar', 'agendar', 'cancelar']) {
      assert.deepEqual(g.bvGPasso(fase2(op, fala).st, [ok({ minutos: 40, horarios: ['09:20'] }), ok(agendaC), ok({ horarios: [] })], c).reqs, [put], `${op}: ${fala}`);
    }
  }
  // Sem sim antes da oracao do cancelar, nenhuma ferramenta reivindica a proposta de remarcar: nada e lido nem escrito, a proposta
  // SEGUE pendente (sem proposta_upd) e sai a pergunta fechada, com as duas saidas. Antes, "pode cancelar mesmo", "só cancela por
  // favor" e "quero só cancelar" executavam a remarcacao (19 de 27 respostas de quem pedia so cancelar)
  const fechada = (r, rot) => {
    assert.ok(!r.reqs, rot);
    assert.deepEqual([r.final.resultado.code, Object.keys(r.final.efeitos), r.final.efeitos.falha.motivo], ['cliente_nao_confirmou', ['falha'], 'graces|sim_so_no_cancelar'], rot);
  };
  const SEM_SIM_ANTES = ['pode cancelar mesmo', 'cancelar mesmo por favor', 'pode só cancelar', 'quero só cancelar', 'só cancela por favor', 'pode cancelar tudo', 'ok cancela os dois', 'na verdade quero cancelar', 'cancela por favor',
    'por favor cancela', 'quero cancelar', 'eu quero é cancelar', 'cancela mesmo, ok', 'pode cancelar', 'ok cancela', 'sim, cancela', 'confirmo o cancelamento',
    'isso, cancela o de quinta e passa pra sábado', 'isso, cancela o do dia 03 e fica o de 28', 'ok, desmarca aquele e põe nesse']; // as tres ultimas aceitam o resumo e custam uma pergunta
  for (const fala of SEM_SIM_ANTES) for (const op of ['reagendar', 'agendar', 'cancelar']) fechada(fase2(op, fala), `${op}: ${fala}`);
  const perg = fase2('reagendar', 'pode cancelar mesmo').final.resultado.orientacao;
  assert.match(perg, /^a mensagem do cliente fala em cancelar e não traz um sim a este resumo antes disso: nada foi feito na agenda e o resumo segue aguardando\. Não escolha por ele: pergunte, numa frase só, se ele confirma o resumo \(o agendamento sai do horário atual e fica no novo\) ou se prefere só cancelar, sem o horário novo \(peça a resposta em uma palavra: sim ou cancelar\)\. Com o sim ao resumo, chame esta ferramenta de novo com o proposta_id\. Se for para cancelar, chame cancelar com o id_opcao_agendamento/);
  // o cancelamento dito, sem sim nenhum: pelo cancelar, a mesma pergunta fechada (cuja orientacao manda cancelar direto quando a fala
  // ja diz "só cancela" ou "cancelar mesmo"); pelas outras duas ferramentas, a recusa de sempre, na entrada
  for (const fala of ['Cancelar mesmo', 'cancela', 'Cancelar', 'desmarca', 'cancelem', 'não, só cancela', 'só cancela']) {
    fechada(fase2('cancelar', fala), fala);
    for (const op of ['reagendar', 'agendar']) assert.equal(g.bvGNormalizar({ ...base, operacao: op, proposta_id: PP, texto_cliente: fala }, cfg).resultado.code, 'cliente_nao_confirmou', fala);
  }
  assert.match(fase2('cancelar', 'Cancelar mesmo').final.resultado.orientacao, /faça isso direto, sem perguntar, só se a mensagem já diz com todas as letras que é só para cancelar \("só cancela", "cancelar mesmo"\)$/);
  // proposta vencida: a recusa nao diz que o resumo segue aguardando; manda refazer (D4 da revisao: a orientacao levava a lista)
  for (const op of ['reagendar', 'agendar', 'cancelar']) assert.deepEqual([fase2(op, 'pode cancelar mesmo', propR, false).final.resultado.code, fase2(op, 'pode cancelar mesmo', propR, false).final.efeitos], ['proposta_expirada', { falha: { motivo: 'graces|proposta_expirada', operacao: op, code: 'proposta_expirada', status: 0, trace: null } }], op);
  // P8c (09/12): o sim a uma proposta VENCIDA POR TEMPO nunca executa: renova (proposta nova + resumo, nada na agenda). A info traz
  // `sem_equipe` (a conversa passou pela equipe depois dela) e `dados`; o relogio e o agora_ms do fluxo (11/12 10:00 em SP = 13:00 UTC)
  {
    const AGORA = Date.parse('2026-12-11T13:00:00Z');
    const dFut = { ...dPend, data: '2026-12-12', hora: '15:00', resumo: 'corte adulto com Rodrigo em sábado, 12/12 às 15:00 (R$ 90,00)' };
    const dRem = { ...conv.final.efeitos.proposta_nova.dados, data: '2026-12-12', hora: '15:00', resumo: 'Remarcar corte adulto de 03/12 12:00 para sábado, 12/12 às 15:00 com Rodrigo' };
    const dCanc = { idAgenda: 'ag03', recorrente: false, servico: 'corte adulto', barbeiro: 'Rodrigo', horaInicio: '2026-12-14T12:00:00', resumo: 'Cancelar corte adulto em segunda-feira, 14/12 às 12:00 com Rodrigo' };
    const venc = (operacao, fala, acao, dados, info = {}, cf = c, ctx = {}) => g.bvGPlano(ent({ operacao, proposta_id: PP, ...(fala === undefined ? {} : { texto_cliente: fala }) }, cf),
      { pedido: ped(), info: { estado: 'pendente', acao, dados, valida: false, sem_equipe: true, mesmo_turno: false, antes_da_pergunta: false, ...info }, agora_ms: AGORA, ...ctx }, cf);
    const FALHA = (op) => ({ motivo: 'graces|proposta_renovada', operacao: op, code: 'proposta_renovada', status: 0, trace: null });
    // renova: proposta nova (o efeito da fase 1) + o mesmo resumo, sem chamada a Graces nem escrita; a falha registra a medida
    for (const [op, fala, acao, dados] of [['agendar', 'sim', 'agendar', dFut], ['agendar', 'Sim, pode confirmar', 'agendar', dFut], ['reagendar', 'sim', 'reagendar', dRem], ['cancelar', 'sim', 'reagendar', dRem], ['agendar', 'pode confirmar', 'trocar_servico', dFut],
      ['agendar', 'sim', 'agendar_conjunto', { idCliente: 'c1', itens: [dFut, { ...dFut, hora: '15:40' }], resumo: 'sequência' }]]) {
      const r = venc(op, fala, acao, dados);
      assert.ok(!r.reqs, `${op}/${acao}: nada vai a Graces`);
      assert.deepEqual([r.final.resultado.ok, r.final.resultado.aguardando_confirmacao, r.final.resultado.resumo], [true, true, dados.resumo], `${op}/${acao}`);
      assert.deepEqual(r.final.efeitos, { proposta_nova: { acao, dados, resumo: dados.resumo }, falha: FALHA(op) }, `${op}/${acao}`);
      assert.match(r.final.resultado.orientacao, new RegExp(`nada foi feito na agenda.*chame ${op} só com o proposta_id$`), `${op}/${acao}`);
    }
    // cancelar: pelo caminho do bvgCancDireto (so a confirmacao do cancelamento, o sim basta), com o sim generico da pergunta direta
    const rc = venc('cancelar', 'sim', 'cancelar', { ...dCanc, sim_basta: true });
    assert.ok(!rc.reqs);
    assert.deepEqual(rc.final.efeitos, { opcoes: {}, proposta_nova: { acao: 'cancelar', dados: { ...dCanc, sim_basta: true }, resumo: dCanc.resumo }, falha: FALHA('cancelar') });
    // guarda 3: a da lista "Remarcar / Cancelar mesmo" (sem sim_basta) so renova com o cancelamento dito; com o sim generico, nao disse
    const rd = venc('cancelar', 'sim', 'cancelar', dCanc);
    assert.deepEqual([rd.final.resultado.code, rd.final.efeitos.proposta_upd.estado, rd.final.efeitos.proposta_nova], ['cliente_nao_disse_cancelar', 'falhou', undefined]);
    const rdito = venc('cancelar', 'cancelar mesmo', 'cancelar', dCanc);
    assert.deepEqual([rdito.final.resultado.aguardando_confirmacao, rdito.final.efeitos.proposta_nova.dados.sim_basta, rdito.final.efeitos.falha.motivo], [true, true, 'graces|proposta_renovada']);
    // guarda 1: as barreiras da escrita valem antes do resumo (a recusa sai no lugar dele; nunca proposta nova)
    const barra = (r, code, rot) => { assert.ok(!r.reqs, rot); assert.deepEqual([r.final.resultado.code, r.final.efeitos.proposta_nova, (r.final.efeitos.proposta_upd || {}).estado], [code, undefined, 'falhou'], rot); };
    barra(venc('agendar', 'sim', 'agendar', { ...dFut, idProfissional: JAY }), 'barbeiro_humano', 'Jayme');
    barra(venc('agendar', 'sim', 'agendar_conjunto', { idCliente: 'c1', itens: [dFut, { ...dFut, idProfissional: JAY }], resumo: 'x' }), 'barbeiro_humano', 'Jayme no conjunto');
    barra(venc('agendar', 'sim', 'agendar', { ...dFut, barbeiro: 'Jayme', idProfissional: 'x' }), 'barbeiro_humano', 'Jayme pelo apelido');
    const sobre = (extra) => g.bvGPlano(ent({ operacao: 'agendar', proposta_id: PP, texto_cliente: 'sim' }), { pedido: ped(extra), info: { estado: 'pendente', acao: 'agendar', dados: dFut, valida: false, sem_equipe: true, mesmo_turno: false }, agora_ms: AGORA }, c);
    barra(sobre({ ultimo: { humano: true } }), 'barbeiro_humano', 'cliente so da equipe (bvgDaEquipe)');
    barra(venc('agendar', 'sim', 'agendar', { ...dFut, servico: 'corte adulto 2ª vez' }), 'servico_nao_oferecido', 'segunda vez');
    barra(venc('agendar', 'sim', 'agendar', { ...dFut, idProfissional: TESTE }), 'barbeiro_de_teste', 'barbeiro de teste');
    assert.equal(venc('agendar', 'sim', 'agendar', dFut, {}, { ...c, escritaLiberada: false }).final.efeitos.proposta_nova, undefined, 'escrita fechada: a trava de sempre vem antes, sem proposta nova');
    // guarda 2: data e hora ja passadas (ou sem como saber) seguem no proposta_expirada de sempre, sem proposta nova
    const expirada = (r, rot) => assert.deepEqual([r.final.resultado.code, Object.keys(r.final.efeitos), r.final.efeitos.falha.motivo], ['proposta_expirada', ['falha'], 'graces|proposta_expirada'], rot);
    expirada(venc('agendar', 'sim', 'agendar', { ...dFut, data: '2026-12-11', hora: '09:59' }), 'uma hora antes');
    expirada(venc('agendar', 'sim', 'agendar', { ...dFut, data: '2026-12-10' }), 'ontem');
    expirada(venc('agendar', 'sim', 'agendar_conjunto', { idCliente: 'c1', itens: [dFut, { ...dFut, data: '2026-12-01' }], resumo: 'x' }), 'um item passado');
    expirada(venc('cancelar', 'sim', 'cancelar', { ...dCanc, horaInicio: '2026-12-11T09:00:00', sim_basta: true }), 'cancelar de horario passado');
    expirada(venc('agendar', 'sim', 'agendar', dFut, {}, c, { agora_ms: undefined }), 'sem relogio');
    expirada(venc('agendar', 'sim', 'agendar', { ...dFut, hora: undefined }), 'sem horario');
    assert.ok(venc('agendar', 'sim', 'agendar', { ...dFut, data: '2026-12-11', hora: '10:01' }).final.efeitos.proposta_nova, 'um minuto a frente ainda renova');
    // guarda do P8b: proposta invalidada pela equipe (transferencia ou fala da equipe depois dela) nunca renova; info sem `equipe` (contexto antigo) tambem nao
    expirada(venc('agendar', 'sim', 'agendar', dFut, { sem_equipe: undefined }), 'info sem equipe');
    expirada(venc('agendar', 'sim', 'agendar', dFut, { sem_equipe: false }), 'equipe');
    expirada(venc('cancelar', 'sim', 'cancelar', { ...dCanc, sim_basta: true }, { sem_equipe: false }), 'equipe no cancelar');
    // a fala que nao executaria a proposta segue no proposta_expirada: cancelamento sem sim antes, e o cancelar com proposta que nao e de cancelar sem o sim de remarcar
    assert.ok(venc('agendar', 'sim, e pode cancelar o de quinta', 'agendar', dFut).final.efeitos.proposta_nova, 'com o sim antes do cancelar, a fala confirma (bvgFalaConfirma outra)');
    expirada(venc('agendar', 'pode cancelar mesmo', 'agendar', dFut), 'cancelar sem sim');
    expirada(venc('cancelar', 'cancelar mesmo', 'reagendar', dRem), 'cancelar tool, proposta de remarcar, sem sim_geral');
    expirada(venc('reagendar', 'sim', 'cancelar', { ...dCanc, sim_basta: true }), 'a ferramenta nao reivindica cancelar');
    expirada(venc('agendar', 'sim', 'agendar', { ...dFut, resumo: undefined }), 'sem resumo');
    expirada(venc('agendar', 'sim', undefined, dFut), 'sem acao');
    // valida e mesmo turno seguem como antes (a renovacao so existe para a vencida)
    assert.equal(venc('agendar', 'sim', 'agendar', dFut, { valida: true }).final.resultado.code, 'proposta_nao_pendente');
    assert.equal(venc('agendar', 'sim', 'agendar', dFut, { mesmo_turno: true }).final.resultado.code, 'confirmacao_no_mesmo_turno');
    assert.equal(venc('agendar', 'sim', 'agendar', dFut, { estado: 'executada' }).final.resultado.code, 'proposta_nao_pendente');
    // B1: a sequencia vencida com um item "2ª vez" recusa (a barreira do conjunto e a mesma da fase 2, dentro de bvgBarreirasProposta)
    barra(venc('agendar', 'sim', 'agendar_conjunto', { idCliente: 'c1', itens: [dFut, { ...dFut, servico: 'barba 2ª vez' }], resumo: 'x' }), 'servico_nao_oferecido', 'segunda vez num item do conjunto');
    // B2: a guarda de data passada fecha com relogio nulo, vazio ou zero, hora sem zero a esquerda e conjunto vazio
    for (const ag of [null, '', 0, 'x']) expirada(venc('agendar', 'sim', 'agendar', dFut, {}, c, { agora_ms: ag }), `relogio ${JSON.stringify(ag)}`);
    expirada(venc('agendar', 'sim', 'agendar', { ...dFut, hora: '9:00' }), 'hora sem zero a esquerda');
    expirada(venc('agendar', 'sim', 'agendar_conjunto', { idCliente: 'c1', itens: [], resumo: 'x' }), 'conjunto vazio');
    // B3: o cancelar de varios com um agendamento de pacote leva a orientacao de pacote, como a fase 1
    const rp = venc('cancelar', 'sim', 'cancelar_conjunto', { itens: [{ ...dCanc, pacote: true }, { ...dCanc, idAgenda: 'ag04' }], resumo: 'Cancelar dois', sim_basta: true });
    assert.ok(rp.final.resultado.pacote, 'orientacao de pacote no cancelar_conjunto renovado');
    // B5: a renovacao liga ao que vai para o banco: o Persistir insere uma proposta nova pendente (neste turno) e o Substituir pendente encerra a antiga
    const rn = venc('agendar', 'sim', 'agendar', dFut);
    const ps = g.bvGParams(ent({ operacao: 'agendar', proposta_id: PP, texto_cliente: 'sim' }), rn.final.efeitos);
    assert.deepEqual([ps[3], ps[4], ps[5] && JSON.parse(ps[5]).resumo, ps[6], ps[7], ps[9]], [base.turno_id, 'agendar', dFut.resumo, '', null, 'graces|proposta_renovada']);
    // o sim a proposta nova (reivindicada no turno seguinte) executa pelo caminho de sempre: comeca pela releitura da agenda
    const sim2 = g.bvGPlano(ent({ operacao: 'agendar', proposta_id: PP, texto_cliente: 'sim' }), { pedido: ped(), proposta: { id: PP, acao: 'agendar', dados: dFut } }, c);
    assert.ok(sim2.reqs && sim2.reqs.every((q) => q.m === 'GET'), 'o sim a proposta nova comeca pela releitura da agenda');
  }
  // Pelo cancelar, a proposta de remarcar reivindicada (ha palavra de sim antes da oracao do cancelar, ou nao ha a fala do turno) ainda
  // passa pela regra do sim dela (sim_geral): negacao e chamada sem fala nao executam; a proposta deixa de valer e fica contada
  for (const fala of ['não quero, pode cancelar', 'nem quero mais, pode cancelar', undefined]) {
    const r = fase2('cancelar', fala);
    assert.ok(!r.reqs, String(fala));
    assert.deepEqual([r.final.resultado.code, r.final.efeitos.proposta_upd, r.final.efeitos.falha.motivo], ['cliente_nao_confirmou', { id: PP, estado: 'falhou', resultado: { ok: false, code: 'cliente_nao_confirmou' } }, 'graces|cancelar_sem_confirmar'], String(fala));
    assert.match(r.final.resultado.orientacao, /nada foi feito na agenda.*chame cancelar com o id_opcao_agendamento, sem proposta_id/, String(fala));
  }
  // "pode remarcar" pelo cancelar para na entrada, antes de reivindicar (a proposta segue pendente): limite registrado
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PP, texto_cliente: 'pode remarcar' }, cfg).resultado.code, 'cliente_nao_confirmou');
  // a regra de 27/11 nao afrouxa: a proposta de cancelar da lista segue exigindo o cancelamento dito, e o sim generico nao a executa
  const propC = { id: PP, acao: 'cancelar', dados: { idAgenda: 'ag03', horaInicio: '2026-12-03T12:00:00', recorrente: false, servico: 'corte adulto', barbeiro: 'Rodrigo', resumo: 'Cancelar corte adulto em quinta-feira, 03/12 às 12:00 com Rodrigo' } };
  for (const fala of ['sim', 'Pode', 'isso', '👍']) assert.equal(fase2('cancelar', fala, propC).final.resultado.code, 'cliente_nao_disse_cancelar', fala);
  assert.deepEqual(fase2('cancelar', 'Cancelar mesmo', propC).reqs.map((q) => q.path), ['/agenda/agendamentos']);
  // sim_geral e derivado da fala: nao entra de fora, e so existe na fase 2 do cancelar
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PP, sim_geral: true }, cfg).resultado.code, 'campo_desconhecido');
  assert.deepEqual(['sim', 'Cancelar mesmo', 'sim, pode cancelar o do dia 03', 'cancela'].map((t) => g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PP, texto_cliente: t }, cfg).in.sim_geral), [true, undefined, true, undefined]);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'reagendar', proposta_id: PP, texto_cliente: 'sim' }, cfg).in.sim_geral, undefined);

  // a orientacao "nenhum horário ficou reservado" e so de cancelamento (um e varios): depois de remarcar, trocar ou agendar ela nao sai
  const ate = (pl, resps) => { let r = pl; for (const x of resps) r = g.bvGPasso(r.st, x, c); return r.final; };
  const RES = /Nenhum horário ficou reservado/, rev = [ok({ minutos: 40, horarios: ['09:20'] }), ok(agendaC), ok({ horarios: [] })];
  const feitoR = ate(fase2('reagendar', 'sim'), [rev, [ok({ sucesso: true })]]).resultado;
  assert.deepEqual([feitoR.feito, RES.test(feitoR.orientacao)], ['Remarcado: corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com Rodrigo', false]);
  const feitoA = ate(fase2('agendar', 'sim', { id: PP, acao: 'agendar', dados: dPend }), [rev, [ok({ sucesso: true, idAgenda: 'n1' })]]).resultado;
  assert.deepEqual([/^Agendado: /.test(feitoA.feito), RES.test(feitoA.orientacao)], [true, false]);
  const itensC = [{ ordem: 1, idAgenda: 'ag03', horaInicio: '2026-12-03T12:00:00', servico: 'corte adulto' }, { ordem: 2, idAgenda: 'ag10', horaInicio: '2026-12-10T12:00:00', servico: 'corte adulto' }];
  const propCC = { id: PP, acao: 'cancelar_conjunto', dados: { itens: itensC, resumo: 'Cancelar corte adulto em quinta-feira, 03/12 às 12:00 e corte adulto em quinta-feira, 10/12 às 12:00' } };
  const feitoCC = ate(fase2('cancelar', 'cancela os dois', propCC), [[ok([...agendaC, { idAgenda: 'ag10', horaInicio: '2026-12-10T12:00:00', idServico: 'sv-adulto', idProfissional: 'rod' }])], [ok({ sucesso: true })], [ok({ sucesso: true })]]).resultado;
  assert.deepEqual([/^Cancelado: /.test(feitoCC.feito), RES.test(feitoCC.orientacao)], [true, true]);

  // 3. outro servico: sai a troca (o novo entra no lugar do antigo), com o resumo das duas pontas e sem ler o pacote de novo
  const inf = { idServico: 'sv-infantil', servico: 'Corte Infantil', idProfissional: 'ph', barbeiro: 'Pedro Henrique', valor: 70 };
  const troca = canc(pend(inf));
  assert.ok(!troca.reqs);
  assert.equal(troca.final.resultado.resumo, 'Trocar serviço: Corte Infantil com Pedro Henrique em sábado, 28/11 às 09:20 (R$ 70,00), no lugar de corte adulto de 03/12 às 12:00');
  assert.deepEqual([troca.final.efeitos.proposta_nova.acao, troca.final.efeitos.proposta_nova.dados.antigo, troca.final.efeitos.opcoes, troca.final.efeitos.falha],
    ['trocar_servico', { idAgenda: 'ag03', horaInicio: '2026-12-03T12:00:00', recorrente: false, servico: 'corte adulto' }, undefined, undefined]);
  assert.match(troca.final.resultado.orientacao, /em vez do cancelamento, saiu a troca.*Com o sim, chame agendar só com o proposta_id/);
  assert.equal(canc(pend(inf), ped(), {}, c, { dia: { agendados: 3 } }).final.efeitos.proposta_nova.acao, 'trocar_servico'); // trocar nao e agendamento novo
  // a marca do pacote da proposta pendente segue (a fase 2 rele a secao); sem ela, valor avulso
  const trocaP = canc(pend({ ...inf, pacote: true })).final;
  assert.deepEqual([trocaP.efeitos.proposta_nova.dados.pacote, /\(abatido do seu pacote\), no lugar de/.test(trocaP.resultado.resumo), /sai do pacote/.test(trocaP.resultado.pacote)], [true, true, true]);
  assert.equal(troca.final.efeitos.proposta_nova.dados.pacote, undefined);
  // o sim a troca pelo cancelar: POST do novo e so depois o DELETE do antigo, na ocorrencia dele
  const propT = { id: PP, acao: 'trocar_servico', dados: troca.final.efeitos.proposta_nova.dados };
  const post = g.bvGPasso(fase2('cancelar', 'sim', propT).st, [ok({ minutos: 40, horarios: ['09:20'] }), ok(agendaC), ok({ horarios: [] })], c);
  assert.deepEqual([post.reqs[0].m, post.reqs[0].body.idServico, post.reqs[0].body.idProfissional, post.reqs[0].body.horaInicio], ['POST', 'sv-infantil', 'ph', '09:20']);
  assert.deepEqual(g.bvGPasso(post.st, [ok({ sucesso: true, idAgenda: 'n9' })], c).reqs, [{ m: 'DELETE', path: '/agenda/ag03', qs: { data: '2026-12-03' } }]);
  for (const op of ['agendar', 'reagendar', 'cancelar']) for (const fala of ['ok, cancela esse', 'pode cancelar mesmo', 'cancela por favor']) fechada(fase2(op, fala, propT), `troca, ${op}: ${fala}`); // D8 da revisao
  fechada(fase2('cancelar', 'Cancelar mesmo', propT), 'troca');
  assert.deepEqual([fase2('cancelar', 'não quero, pode cancelar', propT).final.resultado.code, fase2('cancelar', 'não quero, pode cancelar', propT).final.efeitos.proposta_upd.estado], ['cliente_nao_confirmou', 'falhou']); // a troca tambem passa pelo sim_geral
  const feitoT = ate(fase2('cancelar', 'sim', propT), [rev, [ok({ sucesso: true, idAgenda: 'n9' })], [ok({ sucesso: true })]]).resultado;
  assert.deepEqual([/^Serviço trocado: /.test(feitoT.feito), RES.test(feitoT.orientacao)], [true, false]);
  // a troca tambem pelo reagendar e pelo agendar: o contexto manda chamar "a ferramenta desta ação" e trocar_servico nao e ferramenta
  assert.equal(g.BVG_ACOES.reagendar, 'reagendar,trocar_servico');
  for (const op of ['reagendar', 'agendar']) assert.equal(g.bvGPasso(fase2(op, 'sim', propT).st, [ok({ minutos: 40, horarios: ['09:20'] }), ok(agendaC), ok({ horarios: [] })], c).reqs[0].m, 'POST', op);

  // 4. NAO converte (segue o cancelar de sempre, com a lista): proposta que nao e de um agendamento so, varios agendamentos, outro
  // cadastro do telefone, o mesmo inicio, busca neste turno, proposta sem os dados do horario, e pacote x avulso do mesmo servico
  for (const acao of ['agendar_conjunto', 'reagendar', 'trocar_servico', 'cancelar', 'cancelar_conjunto', null]) lista(canc(pend({}, acao)));
  const semConv = {
    'outro cadastro': canc(pend({ idCliente: 'c2' })),
    'sem cliente na proposta': canc(pend({ idCliente: undefined })),
    'o mesmo inicio': canc(pend({ data: '2026-12-03', hora: '12:00' })),
    'busca de horario neste turno': canc(pend(), ped({ busca: { turno: T2, n: 3 } })),
    'sem data': canc(pend({ data: undefined })),
    'hora invalida': canc(pend({ hora: '9h20' })),
    'sem barbeiro': canc(pend({ idProfissional: undefined })),
    'sem nome do barbeiro': canc(pend({ barbeiro: '' })),
    'sem servico': canc(pend({ idServico: undefined })),
    'dados ausentes': canc({ acao: 'agendar' }),
    'pelo pacote, agendamento avulso do mesmo servico': canc(pend({ pacote: true })),
  };
  for (const [caso, r] of Object.entries(semConv)) { assert.equal(r.final.efeitos.proposta_nova.acao, 'cancelar', caso); assert.equal(r.final.efeitos.opcoes.tipo, 'decisao_cancelamento', caso); }
  assert.equal(canc(pend(), ped({ busca: { turno: T1, n: 3 } })).final.efeitos.proposta_nova.acao, 'reagendar'); // busca de turno anterior nao impede
  // agendamento sem id ou sem servico no estado: nao converte
  for (const falta of ['idAgenda', 'idServico']) lista(canc(pend(), ped({ agendamentos: [{ ...ag03, [falta]: undefined }] })));
  const ag10 = { ...ag03, opcao_id: '2', idAgenda: 'ag10', horaInicio: '2026-12-10T12:00:00' };
  lista(canc(pend(), ped({ agendamentos: [ag03, ag10] }), { id_opcao_agendamento: undefined, id_opcoes_agendamentos: '1,2' }), 'cancelar_conjunto');
  lista(canc(pend(), ped({ agendamentos: [ag03, ag10] }), { id_opcoes_agendamentos: '1,2' }), 'cancelar_conjunto'); // os dois campos juntos: varios
  assert.equal(canc(pend(), ped(), { id_opcao_agendamento: '9' }).final.resultado.code, 'opcao_desconhecida'); // agendamento que nao resolve: como sempre
  // agendamento do pacote: remarcar mantem a sessao (segue), e pelo pacote dos dois lados tambem
  const pedPac = ped({ agendamentos: [{ ...ag03, pacote: true }] });
  assert.deepEqual([canc(pend(), pedPac).final.efeitos.proposta_nova.acao, canc(pend(), pedPac).final.efeitos.proposta_nova.dados.pacote], ['reagendar', true]);
  assert.equal(canc(pend({ pacote: true }), pedPac).final.efeitos.proposta_nova.acao, 'reagendar');

  // 5. as barreiras de remarcar e de trocar valem para a chamada convertida
  // clausula petrea: agendamento com o barbeiro so da equipe encaminha, sem proposta e sem o nome; o horario dele tambem (defesa)
  for (const r of [canc(pend(), ped({ agendamentos: [{ ...ag03, idProfissional: JAY, profissional: 'Jayme' }] })), canc(pend(inf), ped({ agendamentos: [{ ...ag03, idProfissional: JAY, profissional: 'Jayme' }] })),
    canc(pend({ idProfissional: JAY, barbeiro: 'Jayme' })), canc(pend({ ...inf, idProfissional: JAY, barbeiro: 'Jayme' }))]) {
    assert.deepEqual([r.final.resultado.code, r.final.efeitos.proposta_nova, r.final.efeitos.pedido.handoff], ['encaminhar_equipe', undefined, true]);
    assert.ok(!JSON.stringify(r.final.resultado).includes('Jayme'));
  }
  lista(canc(undefined, ped({ agendamentos: [{ ...ag03, idProfissional: JAY, profissional: 'Jayme' }] }))); // sem proposta pendente, cancelar o dele segue como era (decisao de 17/11)
  // G-d (16/12): a decisao leva a marca do barbeiro so da equipe, lida pelo fluxo no toque "Remarcar" (bvRemarcarDaEquipe); o cancelar nao muda
  const agJ = { ...ag03, idProfissional: 'outro-id', profissional: 'Jaime ' }, cA = { ...c, humanos: [{ id: JAY, nome: 'Jayme', apelidos: ['Jaime'] }] }; // pelo apelido tambem
  const hum = (r) => [r.final.efeitos.proposta_nova.acao, r.final.efeitos.opcoes.humano];
  assert.deepEqual(hum(canc(undefined, ped({ agendamentos: [{ ...ag03, idProfissional: JAY, profissional: 'Jayme' }] }))), ['cancelar', true]);
  assert.deepEqual(hum(canc(undefined, ped({ agendamentos: [agJ] }), {}, cA)), ['cancelar', true]);
  assert.deepEqual(hum(canc(undefined)), ['cancelar', false]);
  assert.deepEqual(hum(canc(undefined, ped({ agendamentos: [agJ, { ...agJ, opcao_id: '2', idAgenda: 'ag10' }] }), { id_opcoes_agendamentos: '1,2' }, cA)), ['cancelar_conjunto', true]);
  assert.deepEqual(hum(canc(undefined, ped({ agendamentos: [agJ, { ...ag03, opcao_id: '2', idAgenda: 'ag10' }] }), { id_opcoes_agendamentos: '1,2' }, cA)), ['cancelar_conjunto', false]); // so um dele: o modelo pergunta, a busca barra
  // outro servico aguardando o sim e agendamento do pacote: a troca ficaria com a equipe ("pacote_equipe", que fala em trocar o servico
  // e se repetia a cada chamada), e o cliente pediu cancelar. Nao converte: o cancelar de sempre, com o aviso do pacote
  const pacT = canc(pend(inf), pedPac);
  lista(pacT);
  assert.match(pacT.final.resultado.pacote, /agendamento do pacote do cliente: remarcar mantém a sessão/);
  assert.equal(canc(pend({ ...inf, pacote: true }), pedPac).final.efeitos.proposta_nova.acao, 'cancelar'); // com a proposta pelo pacote tambem
  // TESTE: so se mexe em agendamento do barbeiro de teste; com ele, a conversao sai (o horario e de barbeiro real, a escrita vai ao de teste)
  assert.equal(canc(pend(), ped(), {}, cfg).final.resultado.code, 'escrita_fora_do_teste');
  const pedT = ped({ agendamentos: [{ ...ag03, idProfissional: TESTE, profissional: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' }] });
  assert.equal(canc(pend(), pedT, {}, cfg).final.resultado.resumo, 'Remarcar corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com Rodrigo');
  assert.equal(canc(pend(inf), pedT, {}, cfg).final.efeitos.proposta_nova.acao, 'trocar_servico');
  assert.equal(canc(pend({ idProfissional: TESTE }), pedT, {}, cfg).final.resultado.code, 'opcao_desconhecida'); // o barbeiro de teste nunca e o horario proposto
  // escrita desligada e cliente nao identificado: as recusas de sempre
  assert.equal(canc(pend(), ped(), {}, { ...c, escritaLiberada: false }).final.resultado.code, 'escrita_desabilitada');
  // serie recorrente: a proposta leva a ocorrencia (id e inicio) e a marca, como em toda remarcacao
  assert.equal(canc(pend(), ped({ agendamentos: [{ ...ag03, recorrente: true }] })).final.efeitos.proposta_nova.dados.recorrente, true);
  // agendamento recusado no lembrete, pelo `rec`: converte igual
  const AGORA = Date.parse('2026-11-27T15:00:00Z');
  const pedRec = { idCliente: 'c1', futuros: [{ idAgenda: 'ag03', idServico: 'sv-adulto', horaInicio: '2026-12-03T12:00:00', servico: 'corte adulto', idProfissional: 'rod' }],
    confirmacao_recusada: { idAgenda: 'ag03', em: '2026-11-27T14:30:00.000Z', inicio: '2026-12-03T12:00:00', servico: 'corte adulto', barbeiro: 'Rodrigo', idProfissional: 'rod', idCliente: 'c1' } };
  const rcv = g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: 'rec' }), { opcoes: {}, pedido: pedRec, pendente: pend(), agora_ms: AGORA }, { ...c, recusaJanelaMin: 120 }).final;
  assert.deepEqual([rcv.efeitos.proposta_nova.acao, rcv.efeitos.proposta_nova.dados.idAgenda], ['reagendar', 'ag03']);

  const ofA = { tipo: 'horario', itens: [{ id: '1', rotulo: '09:20', valor: { data: '2026-11-28', hora: '09:20', idProfissional: 'rod', apelido: 'Rodrigo', idServico: 'sv-adulto', servico: 'corte adulto', preco: 90, minutos: 40 } }] };
  // 6. A mesma regra diante de um agendamento NOVO ("o do dia 03/12 pode cancelar" passava por "pode", "ok, cancela esse" por "ok"):
  // sem sim antes da oracao do cancelar a ferramenta so reivindica proposta de cancelar (acoes); a de agendar e a de sequencia seguem
  // pendentes (a de agendar e o que o cancelar seguinte converte) e sai a pergunta fechada
  const f2n = (t, op = 'agendar') => g.bvGNormalizar({ ...base, operacao: op, proposta_id: PP, texto_cliente: t }, cfg);
  const SO_NO_CANCELAR = ['pode cancelar', 'O do dia 03/12 pode cancelar', 'pode cancelar o de quinta', 'ok, cancela esse', 'sim, cancela o de quinta', 'pode desmarcar o outro', 'confirmo o cancelamento', 'cancela 👍',
    'ok, cancele esse', 'ok, cancelem o outro', 'ok, cancelo esse', 'isso, desmarque o outro', 'pode, cancelaaa o outro', 'quero o cancelamento', '[áudio transcrito] Pode cancelar o do dia três.',
    // o sim de cortesia DEPOIS do verbo nao vale (segunda revisao): criava o agendamento novo sem sim a ele, ou um que o cliente recusou
    'cancela o de quinta por favor', 'cancela o do dia 03 tá', 'cancela o outro, ok?', 'pode cancelar o outro sim', 'cancela o de quinta blz', 'pode cancelar o agendamento de quinta', 'cancela tudo por favor', 'desmarca tudo, tá',
    'melhor cancelar o agendamento', 'cancela esse que você ia marcar', 'sim, desmarque o outro por favor',
    // sim colado no verbo, sem virgula ou com a virgula sem espaco; e o sim que vem depois da PRIMEIRA oracao do cancelar (dois verbos)
    'sim cancela o outro', 'marca e cancela o outro', 'confirma e desmarca o outro', 'sim\ncancela o de quinta', 'ok,cancela esse', 'isso,cancela o outro', 'cancela o de quinta, pode marcar esse e desmarca o outro'];
  for (const t of SO_NO_CANCELAR) {
    assert.deepEqual([f2n(t).ok, f2n(t).in.sim_no_cancelar, f2n(t).in.acoes], [true, true, ''], t);
    assert.deepEqual([f2n(t, 'reagendar').in.sim_no_cancelar, f2n(t, 'reagendar').in.acoes], [true, ''], t);
    assert.equal(g.bvgConfirmou(t, 'agendar'), true, t); // a regra do sim nao mudou: quem decide e a reivindicacao
  }
  // com o sim antes da oracao do cancelar, e nas falas que so citam cancelamento, confirma como antes (as 19 da bateria da revisao)
  const SIM_FORA = ['sim, e pode cancelar o de quinta', 'pode marcar, qualquer coisa eu cancelo', 'pode confirmar, se precisar cancelar eu aviso', 'pode, o outro já foi cancelado', 'confirma, e se chover eu cancelo',
    'sim, tem taxa de cancelamento?', 'ok, mas se eu precisar desmarcar como faço?', 'sim, o que eu tinha cancelei ontem', 'isso, já cancelei o outro pelo site', 'pode sim, até quando posso cancelar?',
    'sim! desculpa ter cancelado semana passada', 'pode marcar, cancelou o da semana passada né?', 'sim, sem cancelamento dessa vez', 'pode marcar esse, o de quinta eu já desmarquei', 'fechado, e se eu atrasar vocês cancelam?',
    'pode confirmar, dessa vez eu vou, da outra tive que cancelar', 'sim, pode confirmar. obrigado por ter cancelado o outro', 'isso mesmo, e a política de cancelamento qual é?', 'pode, só me avisa se o barbeiro cancelar',
    'ok pode marcar, se der algum problema eu desmarco com antecedência', 'pode marcar e desmarca o de sexta', 'pode, e cancele o de quinta', 'pode marcar, cancela o de quinta e desmarca o outro', 'confirma esse e cancela o outro',
    'sim', 'pode', 'pode confirmar', '👍', 'marca pra segunda então'];
  for (const t of SIM_FORA) assert.deepEqual([f2n(t).ok, f2n(t).in.sim_no_cancelar, f2n(t).in.acoes], [true, undefined, 'agendar,trocar_servico,agendar_conjunto,reagendar'], t);
  // sem sim nenhum, a recusa de sempre, na entrada, com a orientacao de sempre
  for (const t of ['Obrigado', 'cancela', 'Cancelar mesmo', 'não, pode cancelar', 'sim, pode marcar. se eu não puder ir eu desmarco']) {
    assert.deepEqual([f2n(t).ok, f2n(t).resultado.code], [false, 'cliente_nao_confirmou'], t);
    assert.match(f2n(t).resultado.orientacao, /pergunte de novo se pode confirmar$/, t);
  }
  // acoes: o mapa que o no Contexto usa para reivindicar sai daqui, so na fase 2; nenhuma das marcas entra de fora
  assert.deepEqual(['agendar', 'reagendar', 'cancelar'].map((op) => f2n('sim', op).in.acoes), [g.BVG_ACOES.agendar, g.BVG_ACOES.reagendar, g.BVG_ACOES.cancelar]);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', proposta_id: PP }, cfg).in.acoes, g.BVG_ACOES.cancelar); // sem a fala do turno tambem
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', id_opcao_agendamento: '1', texto_cliente: 'cancela' }, cfg).in.acoes, undefined); // fase 1 nao reivindica
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'cancelar', id_opcao_agendamento: '1', texto_cliente: 'pode cancelar' }, cfg).in.sim_no_cancelar, undefined); // nem leva a marca
  for (const campo of ['acoes', 'sim_no_cancelar']) assert.equal(g.bvGNormalizar({ ...base, operacao: 'agendar', proposta_id: PP, [campo]: 'agendar' }, cfg).resultado.code, 'campo_desconhecido');
  // pelo cancelar a proposta de cancelar segue reivindicada, com a regra dela (27/11): a marca so tira as que nao sao de cancelar
  assert.deepEqual([f2n('pode cancelar', 'cancelar').in.sim_no_cancelar, f2n('pode cancelar', 'cancelar').in.acoes, f2n('Cancelar mesmo', 'cancelar').in.acoes], [true, 'cancelar,cancelar_conjunto', 'cancelar,cancelar_conjunto']);
  assert.deepEqual(fase2('cancelar', 'pode cancelar', propC).reqs.map((q) => q.path), ['/agenda/agendamentos']);
  for (const op of ['agendar', 'reagendar']) assert.equal(fase2(op, 'pode cancelar', propC).final.resultado.code, 'proposta_outra_ferramenta', op); // essas duas nunca reivindicaram cancelamento (proposta valida: codigo proprio, P8b)
  // a pergunta fechada do agendamento novo (um e sequencia): as duas saidas, sem mandar chamar cancelar agora
  const propA = { id: PP, acao: 'agendar', dados: dPend }, propS = { id: PP, acao: 'agendar_conjunto', dados: { idCliente: 'c1', itens: [], resumo: 'x' } };
  for (const prop of [propA, propS]) {
    const rd = fase2('agendar', 'O do dia 03/12 pode cancelar', prop);
    fechada(rd, prop.acao);
    assert.match(rd.final.resultado.orientacao, /o resumo segue aguardando\. Não escolha por ele: pergunte, numa frase só, se ele confirma este agendamento novo \(o que ele já tem continua marcado\) ou se é para cancelar o que ele já tem \(peça a resposta em uma palavra: sim ou cancelar\)\. Com o sim ao resumo, chame esta ferramenta de novo com o proposta_id\. Se for para cancelar, chame cancelar com o id_opcao_agendamento/, prop.acao);
    assert.equal(fase2('agendar', 'O do dia 03/12 pode cancelar', prop, false).final.resultado.code, 'proposta_expirada', prop.acao); // vencida: refazer o resumo
    assert.ok(fase2('agendar', 'sim, e pode cancelar o de quinta', prop).reqs, prop.acao); // com o sim antes, executa como sempre (a sequencia tambem)
  }
  // a info sem a acao ou sem a validade (contexto de antes desta versao) cai na recusa de sempre; os outros motivos vem antes
  // Quem NAO tem outro agendamento (futuros lidos e vazios), diante do agendamento novo ou da sequencia (28/11 a noite): a regra e a
  // mesma (nada e reivindicado, a proposta segue pendente), mas a pergunta nao fala em "cancelar o que ele já tem" nem manda chamar
  // cancelar: pergunta se ele confirma ou desistiu. Futuros ausentes, nulos, em outro formato ou com agendamento: o texto de sempre;
  // remarcar e trocar tambem
  const pergDe = (pedido, acao, fala = 'quero só cancelar') => g.bvGPlano(ent({ operacao: 'agendar', proposta_id: PP, texto_cliente: fala }), { pedido, info: { estado: 'pendente', acao, valida: true, mesmo_turno: false, antes_da_pergunta: false } }, c);
  const SEM_OUTRO = 'a mensagem do cliente fala em cancelar e não traz um sim a este resumo antes disso: nada foi feito na agenda e o resumo segue aguardando. A conversa não leu outro agendamento dele. Não escolha por ele: pergunte, numa frase só, se ele confirma este agendamento novo ou se desistiu dele (peça a resposta em uma palavra: sim ou não). Com o sim, chame esta ferramenta de novo com o proposta_id. Com o não, não chame ferramenta de escrita: diga que nada foi marcado e ofereça buscar outro horário';
  for (const acao of ['agendar', 'agendar_conjunto']) {
    for (const fala of ['quero só cancelar', 'se precisar eu desmarco depois, pode confirmar', 'cancela por favor', 'ok, cancela esse']) {
      const rs = pergDe({ idCliente: 'c1', futuros: [] }, acao, fala);
      fechada(rs, `${acao} sem outro: ${fala}`);
      assert.equal(rs.final.resultado.orientacao, SEM_OUTRO, `${acao}: ${fala}`);
    }
    const antes = fase2('agendar', 'quero só cancelar', acao === 'agendar' ? propA : propS).final.resultado.orientacao; // com outro agendamento
    assert.match(antes, /ou se é para cancelar o que ele já tem \(peça a resposta em uma palavra: sim ou cancelar\)\. Com o sim ao resumo, chame esta ferramenta de novo com o proposta_id\. Se for para cancelar, chame cancelar com o id_opcao_agendamento/, acao);
    for (const pd of [{ idCliente: 'c1' }, { idCliente: 'c1', futuros: null }, { idCliente: 'c1', futuros: {} }, { idCliente: 'c1', futuros: 'x' }, ped()]) {
      fechada(pergDe(pd, acao), acao);
      assert.equal(pergDe(pd, acao).final.resultado.orientacao, antes, acao);
    }
    assert.equal(pergDe({ idCliente: 'c1', futuros: [] }, acao, 'sim').final.resultado.code, g.BVG_ACOES.agendar.split(',').includes(acao) ? 'proposta_nao_pendente' : 'proposta_outra_ferramenta', acao); // sem a marca, a recusa de sempre (valida: se a acao e desta ferramenta, so a corrida a deixa sem reivindicar; senao, codigo proprio, P8b)
  }
  const antesR = fase2('reagendar', 'quero só cancelar').final.resultado.orientacao;
  // o registro leva a ferramenta chamada, nos dois textos (revisao, 28/11 a noite)
  assert.equal(fase2('reagendar', 'quero só cancelar').final.efeitos.falha.operacao, 'reagendar');
  assert.equal(pergDe({ idCliente: 'c1', futuros: [] }, 'agendar').final.efeitos.falha.operacao, 'agendar');
  assert.match(antesR, /ou se prefere só cancelar, sem o horário novo \(peça a resposta em uma palavra: sim ou cancelar\)/);
  for (const acao of ['reagendar', 'trocar_servico']) assert.equal(pergDe({ idCliente: 'c1', futuros: [] }, acao).final.resultado.orientacao, antesR, acao);
  const naoReiv = (fala, info) => g.bvGPlano(ent({ operacao: 'agendar', proposta_id: PP, texto_cliente: fala }), { pedido: ped(), info }, c).final;
  for (const info of [{ estado: 'pendente', mesmo_turno: false }, { estado: 'pendente', acao: 'agendar', mesmo_turno: false }]) assert.equal(naoReiv('pode cancelar', info).resultado.code, 'proposta_expirada');
  assert.equal(naoReiv('pode cancelar', { estado: 'pendente', valida: true, mesmo_turno: false }).resultado.code, 'proposta_outra_ferramenta');
  assert.equal(naoReiv('sim', { estado: 'pendente', acao: 'agendar', valida: true, mesmo_turno: false }).resultado.code, 'proposta_nao_pendente'); // sem a marca
  assert.equal(naoReiv('pode cancelar', { estado: 'executada', acao: 'agendar', valida: false, mesmo_turno: false }).resultado.code, 'proposta_nao_pendente');
  assert.equal(naoReiv('pode cancelar', { estado: 'pendente', acao: 'agendar', valida: true, mesmo_turno: true }).resultado.code, 'confirmacao_no_mesmo_turno');
  assert.equal(naoReiv('pode cancelar', { estado: 'pendente', acao: 'agendar', valida: true, mesmo_turno: false, antes_da_pergunta: true }).resultado.code, 'confirmacao_antes_da_pergunta');

  // 6b. Proposta de agendar do MESMO turno ("marca sábado 9h20 e cancela o do dia 03/12" numa mensagem so): agendar fase 1 e cancelar
  // no mesmo turno deixavam a proposta de agendar substituida e, no "Cancelar mesmo", a agenda vazia. Converte igual
  const doTurno = { ...pend(), mesmo_turno: true };
  const mt = canc(doTurno);
  assert.deepEqual([mt.final.resultado.resumo, mt.final.efeitos.proposta_nova.acao, mt.final.efeitos.opcoes], ['Remarcar corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com Rodrigo', 'reagendar', undefined]);
  // a busca de horario deste turno e a que gerou a proposta: nao impede, e o horario dela nao volta a esperar a escolha do cliente
  for (const busca of [{ turno: T2, n: 3, livre: null, hora: false, outros: false }, { turno: T2, n: 3, livre: '1', hora: true, outros: true }]) {
    assert.equal(canc(doTurno, ped({ busca })).final.efeitos.proposta_nova.acao, 'reagendar');
    assert.equal(canc({ ...pend(inf), mesmo_turno: true }, ped({ busca })).final.efeitos.proposta_nova.acao, 'trocar_servico');
  }
  lista(canc({ ...pend(), mesmo_turno: false }, ped({ busca: { turno: T2, n: 3 } }))); // proposta de turno anterior e busca neste turno: o cliente esta vendo outra coisa
  // Ordem inversa no mesmo turno (cancelar e depois agendar fase 1): o cancelar sai com a lista (ainda nao ha proposta) e o agendar
  // seguinte a substitui pelo resumo do horario novo, com o aviso de que ele ja tem o outro e o caminho da troca. Nada e apagado; o
  // pedido de cancelar fica para a resposta do cliente a esse resumo (ai a proposta de agendar e de turno anterior e converte)
  const inv1 = canc(undefined);
  lista(inv1);
  const inv2 = semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: inv1.final.efeitos.opcoes, pedido: ped({ horarios_oferta: ofA }), pendente: { acao: 'cancelar', dados: inv1.final.efeitos.proposta_nova.dados, mesmo_turno: true } }, c)).final;
  assert.deepEqual([inv2.efeitos.proposta_nova.acao, inv2.resultado.ja_tem, /não chame cancelar: chame reagendar/.test(inv2.resultado.orientacao)], ['agendar', 'corte adulto em quinta-feira, 03/12 às 12:00', true]);
  assert.equal(canc({ acao: 'agendar', dados: inv2.efeitos.proposta_nova.dados, mesmo_turno: false }).final.efeitos.proposta_nova.acao, 'reagendar'); // no turno seguinte, "pode cancelar o de 03/12" converte
  // Duas chamadas de cancelar no mesmo turno: a primeira converte; a segunda encontra a proposta de remarcar (ou de trocar) deste
  // agendamento, deste turno, e devolve o mesmo resumo, sem proposta nova e sem lista (antes a proposta de cancelar a substituia e o
  // "Cancelar mesmo" apagava o horario sem criar o novo)
  for (const [acao, dados] of [['reagendar', conv.final.efeitos.proposta_nova.dados], ['trocar_servico', troca.final.efeitos.proposta_nova.dados]]) {
    const de2 = canc({ acao, dados, mesmo_turno: true });
    assert.deepEqual([de2.final.resultado.resumo, de2.final.resultado.aguardando_confirmacao, de2.final.efeitos], [dados.resumo, true, {}], acao);
    assert.match(de2.final.resultado.orientacao, /nada foi cancelado e nenhuma lista sai.*não chame cancelar de novo neste turno/, acao);
    lista(canc({ acao, dados, mesmo_turno: false })); // no turno seguinte ("não, só cancela") sai a lista de sempre
    lista(canc({ acao, dados, mesmo_turno: true }, ped({ agendamentos: [{ ...ag03, idAgenda: 'outro' }] }))); // proposta de outro agendamento
    lista(canc({ acao, dados, mesmo_turno: true }, ped({ agendamentos: [{ ...ag03, horaInicio: '2026-12-10T12:00:00' }] }))); // outra ocorrencia da serie
    lista(canc({ acao, dados: { ...dados, resumo: undefined }, mesmo_turno: true })); // sem resumo para repetir
  }
  lista(canc({ acao: 'cancelar', dados: inv1.final.efeitos.proposta_nova.dados, mesmo_turno: true })); // cancelar repetido sem conversao: como sempre
  lista(canc({ acao: 'reagendar', dados: conv.final.efeitos.proposta_nova.dados, mesmo_turno: true }, ped({ agendamentos: [ag03, ag10] }), { id_opcoes_agendamentos: '1,2' }), 'cancelar_conjunto');

  // 7. Aviso de duplicidade para qualquer agendamento futuro (owner, 28/11) e a conversao se encontram: corte infantil no sabado com o
  // corte adulto da sexta de pe (PROD, 25/11). O resumo sai com o aviso; o cliente pede para cancelar o antigo e sai a troca, nao a lista
  const sexta = { opcao_id: '1', idAgenda: 'agsex', horaInicio: '2026-11-27T18:40:00', idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'ph', profissional: 'Pedro Henrique', recorrente: false };
  const pedB = { idCliente: 'c2', futuros: [{ idAgenda: 'agsex', idServico: 'sv-adulto', horaInicio: '2026-11-27T18:40:00', servico: 'corte adulto', idProfissional: 'ph' }] };
  const ofSab = { tipo: 'horario', itens: [{ id: '1', rotulo: '16:00', valor: { data: '2026-11-28', hora: '16:00', idProfissional: 'ph', apelido: 'Pedro Henrique', idServico: 'sv-infantil', servico: 'Corte Infantil', preco: 70, minutos: 40 } }] };
  const aviso = semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1', turno_id: T1 }), { opcoes: ofSab, pedido: pedB }, c)).final;
  assert.equal(aviso.resultado.ja_tem, 'corte adulto em sexta-feira, 27/11 às 18:40');
  assert.match(aviso.resultado.orientacao, /não chame cancelar: chame agendar com este id_opcao_horario e substitui_id_opcao_agendamento/);
  assert.equal(aviso.efeitos.proposta_nova.acao, 'agendar');
  const depois = g.bvGPlano(ent({ operacao: 'cancelar', id_opcao_agendamento: '1' }), { opcoes: {}, pedido: { ...pedB, agendamentos: [sexta] }, pendente: { acao: 'agendar', dados: aviso.efeitos.proposta_nova.dados } }, c).final;
  assert.deepEqual([depois.efeitos.proposta_nova.acao, depois.efeitos.opcoes, depois.resultado.resumo],
    ['trocar_servico', undefined, 'Trocar serviço: Corte Infantil com Pedro Henrique em sábado, 28/11 às 16:00 (R$ 70,00), no lugar de corte adulto de 27/11 às 18:40']);
  // e o caso A inteiro, pela proposta que a fase 1 do agendar gravou: aviso do mesmo servico em outro dia, depois a remarcacao
  const avisoA = semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '1', turno_id: T1 }), { opcoes: ofA, pedido: ped() }, c)).final;
  assert.match(avisoA.resultado.ja_tem, /^corte adulto em quinta-feira, 03\/12 às 12:00$/);
  assert.equal(canc({ acao: 'agendar', dados: avisoA.efeitos.proposta_nova.dados }).final.resultado.resumo, 'Remarcar corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com Rodrigo');

  // 8. Outro servico na hora exata do agendamento que ele ja tem (PROD, 25/11: "é para meu filho", "pode ser no mesmo horário"): a
  // ferramenta dizia "um serviço a mais" e a lista saia sem a hora dele. Agora diz que trocar mantendo o horario so a equipe faz
  const infSv = { idServico: 'sv-infantil', nome: 'Corte Infantil', preco: 70, minutos: 40 };
  const pedE = { idCliente: 'c2', agendamentos: [sexta], servicos_vistos: [{ id: 's2', ...infSv }], futuros: [{ idAgenda: 'agsex', idServico: 'sv-adulto', horaInicio: '2026-11-27T18:40:00', servico: 'corte adulto', idProfissional: 'ph', fim: '19:20' }] };
  const buscaE = (extra, grades, pedido = pedE) => { const pl = g.bvGPlano(ent({ operacao: 'horarios_livres', id_opcao_servico: 's2', data: '2026-11-27', sinais: IDADE, ...extra }), { opcoes: {}, pedido }, c); return g.bvGPasso(pl.st, grades, c).final; };
  const gr = (hs) => ok({ horarios: hs, minutos: 40, funcionamento: { horaFim: '21:00' } }), semOcup = ok({ horarios: [] });
  const me = buscaE({ id_opcao_agendamento: '1', hora: '18:40' }, [gr(['12:40', '13:20', '19:20']), semOcup]);
  assert.match(me.resultado.mesmo_horario, /^18:40 é o horário de corte adulto que o cliente já tem nesse dia, e a busca é de outro serviço \(Corte Infantil\)\. Trocar o serviço mantendo esse mesmo horário só a equipe faz: .*passe para a equipe ou outro horário \(os da lista vão junto\).*transferir_atendimento com motivo nao_resolvi.*substitui_id_opcao_agendamento/);
  assert.deepEqual([me.resultado.ja_tem_no_dia, /^siga mesmo_horario antes de qualquer outra coisa/.test(me.resultado.orientacao), /serviço a mais:/.test(JSON.stringify(me.resultado)), me.efeitos.opcoes.tipo], [undefined, true, false, 'horario']);
  assert.match(buscaE({ hora: '18:40' }, [gr(['12:40', '13:20']), semOcup], { ...pedE, barbeiro: { idProfissional: 'ph', apelido: 'Pedro Henrique' } }).resultado.mesmo_horario, /^18:40 é o horário/); // sem informar o agendamento tambem
  // controle: outra hora do dia segue como servico a mais; e a hora dele livre com outro barbeiro (qualquer) segue ao resumo, como antes
  const outraHora = buscaE({ id_opcao_agendamento: '1', hora: '13:20' }, [gr(['12:40', '13:20', '19:20']), semOcup]);
  assert.deepEqual([outraHora.resultado.mesmo_horario, /um serviço a mais/.test(outraHora.resultado.ja_tem_no_dia)], [undefined, true]);
  // a hora pedida nao esta na lista por estar ocupada por outra pessoa, e o agendamento dele e em outra hora do dia: servico a mais
  const ocupada = buscaE({ id_opcao_agendamento: '1', hora: '15:00' }, [gr(['12:40', '14:20', '15:40', '19:20']), semOcup]);
  assert.deepEqual([ocupada.resultado.mesmo_horario, /um serviço a mais/.test(ocupada.resultado.ja_tem_no_dia)], [undefined, true]);
  const semHora = buscaE({ id_opcao_agendamento: '1' }, [gr(['12:40', '19:20']), semOcup]);
  assert.deepEqual([semHora.resultado.mesmo_horario, /um serviço a mais/.test(semHora.resultado.ja_tem_no_dia)], [undefined, true]);
  const pedQ = { ...pedE, servico: { ...infSv, opcao_id: 's2' }, barbeiros: [{ opcao_id: '1', idProfissional: 'ph', apelido: 'Pedro Henrique' }, { opcao_id: '2', idProfissional: 'kiel', apelido: 'Kiel' }] };
  const livreOutro = buscaE({ qualquer: true, hora: '18:40' }, [gr(['12:40']), gr(['18:40']), semOcup, semOcup], pedQ);
  assert.deepEqual([livreOutro.resultado.mesmo_horario, !!livreOutro.resultado.horario_pedido_livre, /um serviço a mais/.test(livreOutro.resultado.ja_tem_no_dia)], [undefined, true, true]);
  // Registro da afirmacao de dia e hora sem lastro (shared/agente.js, 28/11): o turno que cria proposta tambem e avaliado, entao os
  // resumos que as ferramentas devolvem (com os deste bloco: remarcacao e troca convertidas, aviso de duplicidade) nao podem marcar.
  // Lastro so com o que o cliente ja tem na agenda (03/12 12:00); a proposta pendente nao e lastro
  {
    const lastro = bvLastro({ futuros: ped().futuros });
    const ofSeq2 = { tipo: 'sequencia', itens: [{ id: '7', rotulo: '09:20 Rodrigo', valor: { data: '2026-11-28', itens: [{ idServico: 'sv-adulto', servico: 'corte adulto', idProfissional: 'rod', apelido: 'Rodrigo', hora: '09:20', minutos: 40, valor: 90 },
      { idServico: 'sv-barba', servico: 'barba', idProfissional: 'rod', apelido: 'Rodrigo', hora: '10:00', minutos: 20, valor: 50 }] } }] };
    const seq = semPacote(g.bvGPlano(ent({ operacao: 'agendar', id_opcao_horario: '7', turno_id: T1 }), { opcoes: ofSeq2, pedido: ped() }, c)).final.resultado;
    assert.equal(seq.resumo, 'corte adulto às 09:20 (R$ 90,00) + barba às 10:00 (R$ 50,00) com Rodrigo em sábado, 28/11');
    const resumos = [avisoA.resultado.resumo, conv.final.resultado.resumo, troca.final.resultado.resumo, trocaP.resultado.resumo, inv1.final.resultado.resumo, seq.resumo, propCC.dados.resumo];
    assert.deepEqual(resumos.map((r) => /\d{2}\/\d{2}/.test(r) && /\d{2}:\d{2}/.test(r)), resumos.map(() => true)); // todos citam dia e hora
    for (const r of resumos) {
      for (const fala of [`${r}. Posso confirmar?`, `Vou marcar ${r}. Posso confirmar?`, `Fica assim: ${r}. Confirma?`, `${r}. Você já tem ${avisoA.resultado.ja_tem}. Posso confirmar mais este?`,
        `${r}. Você já tem um corte agendado: ${avisoA.resultado.ja_tem}. Posso confirmar mais este?`, `Você confirma (${r}) ou prefere só cancelar?`, `${r}. Prefere remarcar ou cancelar mesmo?`]) {
        assert.equal(bvSemLastro([fala], lastro), null, fala);
      }
    }
    // o texto final das escritas (bvgFeito) tem lastro nos dados da propria proposta executada; o do cancelamento nem e avaliado
    // ("Serviço trocado" nao e forma de afirmacao lida: fica fora da conta, com ou sem escrita)
    for (const [feito, dados, semEscrita] of [[feitoA.feito, dPend, '28/11 09:20'], [feitoR.feito, propR.dados, '03/12 12:00'], [feitoT.feito, propT.dados, null]]) {
      assert.equal(bvSemLastro([`Prontinho! ${feito}.`], bvLastro({ escritas: [dados] })), null, feito);
      assert.equal(bvSemLastro([`Prontinho! ${feito}.`], bvLastro({})), semEscrita, feito); // sem a escrita, marcaria
    }
    assert.equal(bvSemLastro([`Prontinho! ${feitoCC.feito}.`], bvLastro({})), null);
    // e a afirmacao indevida no turno do resumo marca (e o que o registro com_proposta conta)
    assert.equal(bvSemLastro([`Agendado: ${avisoA.resultado.resumo}.`], lastro), '28/11 09:20');
  }
  console.log('graces.test.js cancelar com agendar pendente ok');
}

// ---- Toque que agenda (owner, 04/12/2026): o toque comprovado no horario da lista grava na mesma chamada, sem resumo ----
{
  const EM = '2026-12-04T15:00:00.000Z', D = '2026-12-10', JAY = 'id-jay';
  const c = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3, confirmaAteDias: 3 };
  const item = (id, hora, extra = {}) => ({ id, rotulo: hora, valor: { data: D, hora, idProfissional: 'kiel', apelido: 'Kiel', idServico: 'sv-corte', servico: 'corte adulto', preco: 90, minutos: 40, ...extra } });
  const of = { tipo: 'horario', em: EM, completa: true, itens: [item('1', '14:00'), item('2', '14:40')] };
  const ped = (extra = {}) => ({ idCliente: 'c1', cliente_nome: 'Ana', futuros: [], ...extra });
  const ent = (o = {}, cf = c) => { const n = g.bvGNormalizar({ ...base, ambiente: cf.ambiente, operacao: 'agendar', id_opcao_horario: '1', toque: `1@${EM}`, ...o }, cf); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const plano = (o = {}, ctx = {}, cf = c) => g.bvGPlano(ent(o, cf), { opcoes: of, pedido: ped(), dia: { agendados: 0 }, ...ctx }, cf);
  const passo = (p, resps, cf = c) => g.bvGPasso(p.st, resps, cf);
  const livre = (...hs) => [ok({ horarios: hs }), ok([]), ok({ horarios: [] })];
  const resumo = (p) => { const f = passo(p, p.reqs.map(() => ok([]))).final; return [f.resultado.aguardando_confirmacao, f.efeitos.proposta_nova.acao, f.efeitos.proposta_nova.estado, !!f.efeitos.pedido]; };
  const HOJE = [true, 'agendar', undefined, false]; // o comportamento de antes: resumo, proposta pendente, nada no pedido

  // o campo vem do fluxo e passa pela entrada; sem ele (chave desligada no Preparar, ou turno sem toque) tudo segue pelo resumo
  assert.equal(ent().toque, `1@${EM}`);
  assert.deepEqual(resumo(plano({ toque: undefined })), HOJE);
  assert.deepEqual(resumo(plano({ toque: '' })), HOJE);

  // cliente sem cadastro (owner, 07/12): o toque guardado pelo fluxo (pedido.toque_cadastro) grava direto no agendar depois do cadastro,
  // so na mesma oferta e opcao e fora da janela
  const sc = passo(plano({ toque: undefined }, { pedido: ped({ toque_cadastro: `1@${EM}` }) }), [ok([])]);
  assert.deepEqual(sc.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios']); // gravacao direta
  assert.deepEqual(resumo(plano({ toque: undefined }, { pedido: ped({ toque_cadastro: '1@2026-12-04T14:00:00.000Z' }) })), HOJE); // outra oferta
  assert.deepEqual(resumo(plano({ toque: undefined, id_opcao_horario: '2' }, { pedido: ped({ toque_cadastro: `1@${EM}` }) })), HOJE); // outra opcao
  assert.deepEqual(resumo(plano({ toque: undefined }, { pedido: ped({ toque_cadastro: `1@${EM}`, futuros: [{ idAgenda: 'x', horaInicio: `${D}T09:00:00` }] }) })), HOJE); // janela

  // turno de retorno (08/12): a prova guardada antes da equipe nao vale; o agendamento sai pelo resumo
  assert.deepEqual(resumo(plano({ toque: undefined, turno_id: T2 }, { pedido: ped({ toque_cadastro: `1@${EM}`, retorno: T2 }) })), HOJE);
  assert.equal(passo(plano({ toque: undefined, turno_id: T2 }, { pedido: ped({ toque_cadastro: `1@${EM}`, retorno: 'T0' }) }), [ok([])]).reqs.length, 3); // retorno de outro turno: vale

  // 1) agendar: leitura do pacote -> revalidacao -> POST -> feito, tudo numa chamada; a proposta nasce ja executada
  let p = plano();
  assert.deepEqual(p.reqs.map((q) => q.path), ['/agenda/pacotes']);
  p = passo(p, [ok([])]);
  assert.deepEqual(p.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios']);
  assert.equal(p.reqs[0].qs.idProfissional, 'kiel');
  const post = passo(p, livre('14:00', '14:40'));
  assert.deepEqual([post.reqs.length, post.reqs[0].m, post.reqs[0].path, post.reqs[0].body.idProfissional, post.reqs[0].body.horaInicio, post.reqs[0].body.idCliente], [1, 'POST', '/agenda', 'kiel', '14:00', 'c1']);
  // a proposta direta leva o turno do toque como id: e o rastro da escrita na Graces (idIntegracao), um por turno
  assert.deepEqual([post.st.meta.proposta.id, post.reqs[0].body.idIntegracao], [T2, `bv-${T2.slice(0, 8)}`]);
  let f = passo(post, [ok({ sucesso: true, idAgenda: 'n1' })]).final;
  assert.deepEqual([f.resultado.ok, f.resultado.agendado, f.resultado.aguardando_confirmacao, f.resultado.proposta_id], [true, true, undefined, undefined]);
  assert.match(f.resultado.feito, /^Agendado: corte adulto com Kiel em quinta-feira, 10\/12 às 14:00 \(R\$ 90,00\)$/);
  assert.match(f.resultado.orientacao, /está agendado, numa mensagem só.*o valor ou "abatido do seu pacote", como vieram.*não pergunte se pode confirmar \(já está gravado\) e não termine com pergunta$/);
  assert.equal(f.efeitos.proposta_upd, undefined);
  assert.deepEqual([f.efeitos.proposta_nova.acao, f.efeitos.proposta_nova.estado, f.efeitos.proposta_nova.resultado, f.efeitos.proposta_nova.dados.hora], ['agendar', 'executada', { ok: true, code: undefined }, '14:00']);
  assert.deepEqual([f.efeitos.pedido.direta, f.efeitos.opcoes, f.efeitos.pedido.futuros.map((x) => x.idAgenda), f.efeitos.mensagens.criar.map((x) => x.idAgenda)], [T2, {}, ['n1'], ['n1']]);
  // Persistir: sem proposta a atualizar ($7 vazio), o estado e o resultado da nova vao em $8 e $9; a proposta comum segue sem eles
  let ps = g.bvGParams(ent(), f.efeitos, null);
  assert.deepEqual([ps[4], ps[6], ps[7], ps[8]], ['agendar', '', 'executada', '{"ok":true}']);
  ps = g.bvGParams(ent(), passo(plano({ toque: undefined }), [ok([])]).final.efeitos, null);
  assert.deepEqual([ps[4], ps[6], ps[7], ps[8]], ['agendar', '', null, null]);

  // com pacote lido: grava pela secao relida na hora e a conclusao diz o abatimento
  const SEC = '99999999-9999-4999-8999-999999999999', pac = ok([{ secoes: [{ idProdutoServico: 'sv-corte', idClienteItemPacote: SEC }] }]);
  p = passo(plano(), [pac]);
  assert.deepEqual(p.reqs.map((q) => q.path), ['/agenda/horarios-livres', '/agenda/agendamentos', '/agenda/horarios', '/agenda/pacotes']);
  f = passo(passo(p, [...livre('14:00'), pac]), [ok({ sucesso: true, idAgenda: 'n2' })]).final;
  assert.match(f.resultado.feito, /às 14:00 \(abatido do seu pacote\)$/);
  assert.equal(f.efeitos.proposta_nova.estado, 'executada');
  // leitura do pacote que falhou: nada e gravado direto (sairia avulso sem o cliente ver o valor); o resumo de sempre, com a falha
  f = passo(plano(), [resp(500, {})]).final;
  assert.deepEqual([f.resultado.aguardando_confirmacao, f.efeitos.proposta_nova.estado, f.efeitos.falha.motivo, f.efeitos.pedido], [true, undefined, 'graces|sem_resposta', undefined]);

  // 2) sequencia: uma revalidacao, um POST por servico, proposta agendar_conjunto ja executada
  const ofSeq = { tipo: 'sequencia', em: EM, itens: [{ id: '1', rotulo: '10:00 Kiel', valor: { data: D, itens: [{ idServico: 'sv-corte', servico: 'corte adulto', idProfissional: 'kiel', apelido: 'Kiel', hora: '10:00', minutos: 40, valor: 90 }, { idServico: 'sv-barba', servico: 'barba', idProfissional: 'kiel', apelido: 'Kiel', hora: '10:40', minutos: 20, valor: 50 }] } }] };
  const seq = (o = {}, ctx = {}) => { const s = plano(o, { opcoes: ofSeq, ...ctx }); return s.reqs ? passo(s, s.reqs.map(() => ok([]))) : s; };
  p = seq();
  // no caminho direto a sequencia rele tambem a agenda do cliente, por ultimo (a rede contra o duplicado)
  assert.deepEqual(p.reqs.map((q) => [q.path, q.qs.idCliente]), [['/agenda/horarios-livres', undefined], ['/agenda/horarios-livres', undefined], ['/agenda/horarios', undefined], ['/agenda/horarios', undefined], ['/agenda/agendamentos', 'c1']]);
  const SEQ_LIVRE = [ok({ horarios: ['10:00'] }), ok({ horarios: ['10:40'] }), ok({ horarios: [] }), ok({ horarios: [] })];
  const seqPost = passo(p, [...SEQ_LIVRE, ok([])]);
  assert.deepEqual([seqPost.reqs[0].m, seqPost.reqs[0].body.horaInicio, seqPost.reqs[0].body.idIntegracao], ['POST', '10:00', `bv-${T2.slice(0, 8)}-1`]);
  const seq2 = passo(seqPost, [ok({ sucesso: true, idAgenda: 'q1' })]);
  f = passo(seq2, [ok({ sucesso: true, idAgenda: 'q2' })]).final;
  assert.deepEqual([f.resultado.ok, f.efeitos.proposta_nova.acao, f.efeitos.proposta_nova.estado, f.efeitos.proposta_upd, f.efeitos.pedido.direta], [true, 'agendar_conjunto', 'executada', undefined, T2]);
  assert.match(f.resultado.feito, /^Agendado: corte adulto às 10:00 \(R\$ 90,00\) \+ barba às 10:40 \(R\$ 50,00\) com Kiel em quinta-feira, 10\/12$/);
  assert.deepEqual(seq({ toque: undefined }).final.resultado.aguardando_confirmacao, true); // sem a prova, o resumo unico de sempre

  // 3) estados finais saem em proposta_nova: falhou, incerta e parcial (nunca proposta_upd: a proposta nao existe no banco)
  const fim = (r) => [r.final.efeitos.proposta_nova.estado, r.final.efeitos.proposta_upd, r.final.efeitos.pedido.direta, r.final.resultado.ok];
  assert.deepEqual(fim(passo(post, [resp(409, { code: 'CONFLITO' })])), ['falhou', undefined, T2, false]);
  const ver = passo(post, [resp(503, {})]);
  assert.deepEqual(ver.reqs.map((q) => q.path), ['/agenda/agendamentos']); // escrita sem resposta: verifica antes de repetir, como na fase 2 de sempre
  assert.deepEqual(fim(passo(ver, [resp(500, {})])), ['incerta', undefined, T2, false]);
  assert.deepEqual(fim(passo(seq2, [resp(409, { code: 'CONFLITO' })])), ['parcial', undefined, T2, false]);

  // 4) horario tomado na hora de gravar: reoferta do mesmo barbeiro e dia, proposta `falhou`, nenhum POST
  f = passo(passo(plano(), [ok([])]), livre('15:20', '16:00')).final;
  assert.deepEqual([f.resultado.code, f.resultado.opcoes.map((o) => o.hora), f.efeitos.opcoes.tipo, f.efeitos.proposta_nova.estado, f.efeitos.pedido.direta], ['horario_indisponivel', ['15:20', '16:00'], 'horario', 'falhou', T2]);

  // 5) novo toque idempotente: o horario nao esta livre porque o agendamento do proprio cliente ja esta nele -> feito, sem segundo POST
  const meu = { idAgenda: 'x1', idServico: 'sv-corte', idProfissional: 'kiel', horaInicio: `${D}T14:00:00` };
  const reval = passo(plano(), [ok([])]);
  const idem = passo(reval, [ok({ horarios: ['15:20'] }), ok([meu]), ok({ horarios: [] })]);
  assert.equal(idem.reqs, undefined);
  assert.deepEqual([idem.final.resultado.agendado, idem.final.resultado.verificada, idem.final.efeitos.proposta_nova.estado, idem.final.efeitos.pedido.futuros.map((x) => x.idAgenda), idem.final.efeitos.mensagens.criar.map((x) => x.idAgenda)], [true, true, 'executada', ['x1'], ['x1']]);
  // de outro barbeiro, de outro servico ou em outra hora nao e o dele nesse horario: reoferta
  for (const outro of [{ idProfissional: 'pedro' }, { idServico: 'sv-barba' }, { horaInicio: `${D}T15:00:00` }]) assert.equal(passo(reval, [ok({ horarios: ['15:20'] }), ok([{ ...meu, ...outro }]), ok({ horarios: [] })]).final.resultado.code, 'horario_indisponivel');
  // so no caminho direto: na fase 2 de sempre (sim ao resumo) o horario tomado segue reofertando
  const f2n = g.bvGPlano(ent({ toque: undefined, id_opcao_horario: undefined, proposta_id: '33333333-3333-4333-8333-333333333333', texto_cliente: 'sim' }), { pedido: ped(), proposta: { id: '33333333-3333-4333-8333-333333333333', acao: 'agendar', dados: reval.st.meta.proposta.dados } }, c);
  // (M02) fora do toque o agendamento do proprio cliente nesse inicio, barbeiro e servico e "ja marcado", sem POST; o dos outros segue reofertando
  const jm = passo(f2n, [ok({ horarios: ['15:20'] }), ok([meu]), ok({ horarios: [] })]).final;
  assert.deepEqual([jm.resultado.code, jm.resultado.ok, jm.resultado.opcoes], ['ja_marcado', false, undefined]);
  // o 174868: o horario esta ocupado por agendamento dele de OUTRO servico (a Graces ja o tem como tomado): tambem e "ja marcado", com servico e barbeiro da agenda
  const jo = passo(f2n, [ok({ horarios: [] }), ok([{ ...meu, idServico: 'sv-barba', descricaoServico: 'barba' }]), ok({ horarios: [] })]).final;
  assert.deepEqual([jo.resultado.code, jo.resultado.opcoes], ['ja_marcado', undefined]);
  assert.match(jo.resultado.orientacao, /barba/);
  for (const outro of [{ idProfissional: 'pedro' }, { horaInicio: `${D}T15:00:00` }]) assert.equal(passo(f2n, [ok({ horarios: ['15:20'] }), ok([{ ...meu, ...outro }]), ok({ horarios: [] })]).final.resultado.code, 'horario_indisponivel');

  // 5b) rede contra o duplicado com a agenda relida NA HORA de gravar (os futuros do pedido podem estar vazios por falha de leitura na
  // identificacao, ou velhos): outro agendamento futuro do cliente, ou agenda nao lida -> nenhum POST; os futuros sao atualizados e a
  // chamada seguinte, com a tentativa do turno ja marcada, sai pelo resumo com o aviso
  const OUTRO = { idAgenda: 'z9', idServico: 'sv-barba', descricaoServico: 'barba', idProfissional: 'pedro', horaInicio: '2026-12-12T09:00:00' };
  const semPost = (r) => [r.reqs, r.final.resultado.code, r.final.efeitos.proposta_nova.estado, r.final.efeitos.pedido.direta, r.final.efeitos.opcoes];
  // 2a: a leitura dos futuros falhou na identificacao (futuros = []) e a agenda tem um agendamento
  let dup = passo(reval, [ok({ horarios: ['14:00'] }), ok([OUTRO]), ok({ horarios: [] })]);
  assert.deepEqual(semPost(dup), [undefined, 'confirmar_antes', 'falhou', T2, undefined]);
  assert.deepEqual(dup.final.efeitos.pedido.futuros, [{ idAgenda: 'z9', idServico: 'sv-barba', horaInicio: '2026-12-12T09:00:00', servico: 'barba', idProfissional: 'pedro' }]);
  assert.match(dup.final.resultado.orientacao, /nada foi marcado.*Chame agendar de novo, neste turno, com a mesma opção de horário/);
  // ... e a chamada seguinte do mesmo turno, com o que o Persistir gravou, e o resumo com o aviso
  f = passo(plano({}, { pedido: ped(dup.final.efeitos.pedido) }), [ok([])]).final;
  assert.deepEqual([f.resultado.aguardando_confirmacao, f.resultado.ja_tem, f.efeitos.proposta_nova.estado], [true, 'barba em sábado, 12/12 às 09:00', undefined]);
  // 2b: escrita incerta num turno (o agendamento das 14:00 existe e nao entrou nos futuros) e toque em OUTRO horario no seguinte
  const revalB = passo(plano({ id_opcao_horario: '2', toque: `2@${EM}` }), [ok([])]);
  dup = passo(revalB, [ok({ horarios: ['14:40'] }), ok([meu]), ok({ horarios: [] })]);
  assert.deepEqual(semPost(dup), [undefined, 'confirmar_antes', 'falhou', T2, undefined]);
  assert.deepEqual(dup.final.efeitos.pedido.futuros.map((x) => x.idAgenda), ['x1']);
  // agenda do cliente nao lida: tambem nao grava (os futuros do pedido ficam como estavam)
  for (const ruim of [resp(500, {}), resp(0), ok({ nada: 1 })]) {
    dup = passo(reval, [ok({ horarios: ['14:00'] }), ruim, ok({ horarios: [] })]);
    assert.deepEqual([...semPost(dup), dup.final.efeitos.pedido.futuros], [undefined, 'confirmar_antes', 'falhou', T2, undefined, undefined]);
  }
  // em PROD o agendamento com o barbeiro de teste nao e visivel ao cliente comum e nao segura o toque (como no aviso de duplicidade)
  assert.equal(passo(reval, [ok({ horarios: ['14:00'] }), ok([{ ...OUTRO, idProfissional: TESTE }]), ok({ horarios: [] })]).reqs[0].m, 'POST');
  // sequencia: a mesma regra, com a agenda lida no mesmo estagio da revalidacao
  for (const ag of [ok([OUTRO]), resp(500, {})]) {
    dup = passo(seq(), [...SEQ_LIVRE, ag]);
    assert.deepEqual(semPost(dup).slice(0, 4), [undefined, 'confirmar_antes', 'falhou', T2]);
  }
  assert.deepEqual(passo(seq(), [...SEQ_LIVRE, ok([OUTRO])]).final.efeitos.pedido.futuros.map((x) => x.idAgenda), ['z9']);
  // so no caminho direto: no sim ao resumo (o cliente viu o aviso) o outro agendamento nao segura a escrita, na sequencia nem a agenda e pedida
  assert.equal(passo(f2n, [ok({ horarios: ['14:00'] }), ok([OUTRO]), ok({ horarios: [] })]).reqs[0].m, 'POST');
  const seqN = g.bvGPlano(ent({ toque: undefined, id_opcao_horario: undefined, proposta_id: '33333333-3333-4333-8333-333333333333', texto_cliente: 'sim' }), { pedido: ped(), proposta: { id: '33333333-3333-4333-8333-333333333333', acao: 'agendar_conjunto', dados: seqPost.st.meta.proposta.dados } }, c);
  assert.deepEqual([seqN.reqs.length, passo(seqN, SEQ_LIVRE).reqs[0].m], [4, 'POST']);

  // 6) a prova e do codigo: id diferente do tocado, oferta diferente (em), oferta de outro tipo ou sem carimbo -> resumo
  // (M02) toque da oferta atual em OUTRO horario que o id pedido: recusa com orientacao, sem resumo, sem proposta e sem escrita
  const rec = plano({ toque: `2@${EM}` });
  assert.equal(rec.reqs, undefined);
  assert.deepEqual([rec.final.resultado.code, rec.final.resultado.aguardando_confirmacao, !!(rec.final.efeitos || {}).proposta_nova], ['toque_outro_horario', undefined, false]);
  assert.match(rec.final.resultado.orientacao, /id 2\)/);
  assert.equal(rec.final.efeitos.falha.motivo, 'graces|toque_outro_horario'); // fica registro da barreira (como mesmo_servico)
  // a oferta de sequencia tem a mesma barreira (antes da proposta agendar_conjunto)
  const sqo = { tipo: 'sequencia', em: EM, itens: ['1', '2'].map((id) => ({ id, rotulo: `1${id}:00`, valor: { data: D, itens: [{ idServico: 'sv-corte', servico: 'corte adulto', idProfissional: 'kiel', apelido: 'Kiel', hora: `1${id}:00`, minutos: 40, valor: 90 }] } })) };
  const rs = plano({ id_opcao_horario: '2', toque: `1@${EM}` }, { opcoes: sqo });
  assert.deepEqual([rs.reqs, rs.final.resultado.code], [undefined, 'toque_outro_horario']);
  assert.equal(plano({ id_opcao_horario: '2' }).final.resultado.code, 'toque_outro_horario'); // o modelo trocou o id: nunca resume outro horario
  // (suite R1, 12/12) com o toque nesta oferta, horarios_livres nao busca: a busca trocava a oferta e o `em`, e a prova caia no resumo
  const hl = (o = {}, ctx = {}) => plano({ operacao: 'horarios_livres', id_opcao_horario: undefined, data: D, hora: '14:00', ...o }, ctx);
  const cod = (p) => p.final && p.final.resultado.code;
  const jt = hl();
  assert.deepEqual([jt.reqs, cod(jt), jt.final.efeitos.opcoes, jt.final.efeitos.falha.motivo], [undefined, 'ja_tocou', undefined, 'graces|toque_sem_busca']);
  assert.match(jt.final.resultado.orientacao, /"14:00" da lista \(id 1\).*id_opcao_horario 1/);
  assert.equal(cod(hl({ toque: `2@${EM}` })), 'ja_tocou'); // o toque em qualquer item desta oferta
  for (const [o, ctx] of [[{ toque: undefined }, {}], [{ toque: '1@2026-12-04T14:00:00.000Z' }, {}], [{}, { opcoes: { ...of, tipo: 'barbeiro' } }], [{}, { opcoes: { ...of, em: undefined } }]]) {
    assert.notEqual(cod(hl(o, ctx)), 'ja_tocou', JSON.stringify([o, ctx])); // sem toque, toque de outra oferta, oferta de outro tipo ou sem carimbo: busca
  }
  // item de sequencia tocado sem a prova (sinais.escolha_seq, do fluxo; PROD 17/12 e 18/12, contatos 994 e 3788): a busca de um servico so
  // trocaria a oferta e o agendar sairia de um servico, sem a outra pessoa. Nada e buscado e a orientacao manda o agendar da sequencia
  const esc = (id, em = EM) => JSON.stringify({ escolha_seq: `${id}@${em}` });
  const js = hl({ toque: undefined, sinais: esc('2'), id_opcao_servico: undefined }, { opcoes: sqo });
  assert.deepEqual([js.reqs, cod(js), js.final.efeitos.falha.motivo], [undefined, 'ja_tocou', 'graces|toque_sem_busca']);
  assert.match(js.final.resultado.orientacao, /"12:00" da lista \(id 2\).*id_opcao_horario 2, com agendar \(os serviços da sequência vão juntos num resumo só\)$/);
  assert.doesNotMatch(js.final.resultado.orientacao, /linha do toque/);
  for (const [o, ctx] of [[{ toque: undefined, sinais: esc('2') }, {}], [{ toque: undefined, sinais: esc('2', '2026-12-04T14:00:00.000Z') }, { opcoes: sqo }], [{ toque: undefined }, { opcoes: sqo }]]) {
    assert.notEqual(cod(hl(o, ctx)), 'ja_tocou', JSON.stringify([o, ctx])); // escolha em lista de horarios (como antes), de outra oferta, ou sem escolha: busca
  }
  // revisao 18/12: o toque junto de outra mensagem (sinais.escolha, sem escolha_seq) busca: "18:00 Kiel" e "tem amanhã com o Black?"
  assert.notEqual(cod(hl({ toque: undefined, sinais: JSON.stringify({ escolha: `2@${EM}` }), texto_cliente: 'ah não, tem amanhã com o Black?' }, { opcoes: sqo })), 'ja_tocou');
  assert.deepEqual(resumo(plano({ id_opcao_horario: '2', toque: undefined })), HOJE); // sem toque o id do modelo segue pelo resumo
  assert.deepEqual(resumo(plano({ toque: '1@2026-12-04T14:00:00.000Z' })), HOJE);
  assert.deepEqual(resumo(plano({ toque: '1@undefined' }, { opcoes: { ...of, em: undefined } })), HOJE);
  // meus_agendamentos no meio trocou a oferta: o horario ainda resolve pelo pedido (horarios_oferta), mas a oferta atual nao e a tocada
  assert.deepEqual(resumo(plano({}, { opcoes: { tipo: 'agendamento', em: EM, itens: [] }, pedido: ped({ horarios_oferta: of }) })), HOJE);
  // 7) Janela da confirmacao (owner, 05/12): com agendamento do cliente no dia do novo (D = 10/12) ou nos 3 dias seguintes, o toque
  // comprovado sai pelo resumo com o aviso; fora dela grava direto, e a mensagem de agendado nao fala dos outros agendamentos
  const dia = (n) => { const x = new Date(`${D}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const fut = (n, extra = {}) => ({ idAgenda: `f${n}`, idServico: 'sv-barba', horaInicio: `${dia(n)}T09:00:00`, servico: 'barba', ...extra });
  const bruto = (n) => ({ idAgenda: `f${n}`, idServico: 'sv-barba', descricaoServico: 'barba', idProfissional: 'pedro', horaInicio: `${dia(n)}T09:00:00` });
  // fase 1, pelos futuros da conversa: D-1 e D+4 gravam; D, D+1 e D+3 confirmam. Agendar e sequencia.
  const fase1 = (futuros, sequencia) => { const r = (sequencia ? seq : (o, ctx) => passo(plano(o, ctx), [ok([])]))({}, { pedido: ped({ futuros }) }); return r.reqs ? 'direto' : [r.final.resultado.aguardando_confirmacao, !!r.final.resultado.ja_tem, r.final.efeitos.proposta_nova.estado].join(); };
  for (const sequencia of [false, true]) {
    for (const n of [-1, 4, 30]) assert.equal(fase1([fut(n)], sequencia), 'direto', `fase 1 D${n} seq=${sequencia}`);
    for (const n of [0, 1, 3]) assert.equal(fase1([fut(n)], sequencia), 'true,true,', `fase 1 D+${n} seq=${sequencia}`);
    assert.equal(fase1([fut(-1), fut(2), fut(30)], sequencia), 'true,true,'); // basta um na janela
    assert.equal(fase1([fut(0, { horaInicio: `${D}T23:30:00` })], sequencia), 'true,true,'); // o mesmo dia, em qualquer hora
    // serie semanal (sabados 12, 19, 26/12...): D = 10/12 (quinta) cai na janela do sabado; D na terca seguinte, nao
    const serie = [2, 9, 16, 23, 30, 37].map((n) => fut(n, { idAgenda: 'serie', recorrente: true }));
    assert.equal(fase1(serie, sequencia), 'true,true,');
    assert.equal(fase1(serie.map((x, k) => fut([-1, 6, 13, 20, 27, 34][k], { idAgenda: 'serie', recorrente: true })), sequencia), 'direto'); // o da vespera e o de D+6: nenhum na janela
  }
  // gravou direto com outros agendamentos fora da janela: nada de aviso na mensagem de agendado, e os futuros somam o novo
  f = passo(passo(passo(plano({}, { pedido: ped({ futuros: [fut(-1), fut(30)] }) }), [ok([])]), [ok({ horarios: ['14:00'] }), ok([bruto(-1), bruto(30)]), ok({ horarios: [] })]), [ok({ sucesso: true, idAgenda: 'n7' })]).final;
  assert.deepEqual([f.resultado.agendado, f.resultado.ja_tem, /já tem|outro agendamento/.test(JSON.stringify(f.resultado)), f.efeitos.pedido.futuros.map((x) => x.idAgenda)], [true, undefined, false, ['f-1', 'f30', 'n7']]);
  // agenda relida na hora de gravar (os futuros da conversa estavam vazios ou velhos): as mesmas fronteiras, sem POST dentro da janela
  const relida = (ags, sequencia) => { const r = sequencia ? passo(seq(), [...SEQ_LIVRE, ok(ags)]) : passo(reval, [ok({ horarios: ['14:00'] }), ok(ags), ok({ horarios: [] })]); return r.reqs ? r.reqs[0].m : r.final.resultado.code; };
  for (const sequencia of [false, true]) {
    for (const n of [-1, 4, 30]) assert.equal(relida([bruto(n)], sequencia), 'POST', `relida D${n} seq=${sequencia}`);
    for (const n of [0, 1, 3]) assert.equal(relida([bruto(n)], sequencia), 'confirmar_antes', `relida D+${n} seq=${sequencia}`);
    assert.equal(relida([-1, 6, 13, 20, 27, 34].map(bruto), sequencia), 'POST'); // serie semanal fora da janela
    assert.equal(relida([2, 9, 16, 23, 30, 37].map(bruto), sequencia), 'confirmar_antes');
    // a janela olha a agenda inteira, nao so os 10 que vao para os futuros da conversa
    const muitos = [...Array.from({ length: 12 }, (_, k) => bruto(-20 + k)), bruto(1)];
    assert.equal(relida(muitos, sequencia), 'confirmar_antes');
  }
  assert.equal(passo(reval, [ok({ horarios: ['14:00'] }), ok([...Array.from({ length: 12 }, (_, k) => bruto(-20 + k)), bruto(1)]), ok({ horarios: [] })]).final.efeitos.pedido.futuros.length, 10);
  // a chave vem da configuracao (graces.confirma_ate_dias): 0 = so o mesmo dia; sem ela, na duvida, do dia do novo em diante
  const com = (dias, n) => { const r = passo(g.bvGPlano(ent({}, { ...c, confirmaAteDias: dias }), { opcoes: of, pedido: ped({ futuros: [fut(n)] }), dia: { agendados: 0 } }, { ...c, confirmaAteDias: dias }), [ok([])], { ...c, confirmaAteDias: dias }); return r.reqs ? 'direto' : 'resumo'; };
  assert.deepEqual([com(0, 0), com(0, 1), com(7, 7), com(7, 8), com(undefined, 30), com(undefined, -1)], ['resumo', 'direto', 'resumo', 'direto', 'resumo', 'direto']);
  // futuros nao lidos (varios cadastros com o cadastro escolhido, cadastro feito na conversa): sem base para o aviso, segue pelo resumo
  assert.deepEqual(resumo(plano({}, { pedido: { idCliente: 'c1' } })), HOJE);
  // 8) uma tentativa direta por turno: a segunda chamada no mesmo turno nao grava; no turno seguinte a marca nao vale
  assert.deepEqual(resumo(plano({}, { pedido: ped({ direta: T2 }) })), HOJE);
  assert.ok(passo(plano({}, { pedido: ped({ direta: T1 }) }), [ok([])]).reqs);
  // 9) troca de servico e horario de busca de remarcacao (marca `rec`) nunca gravam sem o resumo
  const agX = { opcao_id: '1', idAgenda: 'a9', idServico: 'sv-barba', servico: 'barba', horaInicio: '2026-12-20T09:00:00', idProfissional: 'kiel', profissional: 'Kiel' };
  f = passo(plano({ substitui_id_opcao_agendamento: '1' }, { pedido: ped({ agendamentos: [agX] }) }), [ok([])]).final;
  assert.deepEqual([f.resultado.aguardando_confirmacao, f.efeitos.proposta_nova.acao, f.efeitos.proposta_nova.estado], [true, 'trocar_servico', undefined]);
  const ofRec = { ...of, itens: [item('1', '14:00', { rec: { idAgenda: 'a9', inicio: '2026-12-20T09:00' } })] };
  assert.deepEqual(resumo(plano({}, { opcoes: ofRec })), HOJE);
  // 10) sem cadastro, varios cadastros sem escolha, turno da busca e teto diario: as recusas de sempre, sem nada consultado
  assert.equal(plano({}, { pedido: { cliente_sem_cadastro: true } }).final.resultado.code, 'cadastre_primeiro');
  assert.equal(plano({}, { pedido: {} }).final.resultado.code, 'cliente_nao_identificado');
  assert.equal(plano({}, { pedido: ped({ busca: { turno: T2, n: 2, livre: null, hora: false, outros: false } }) }).final.resultado.code, 'cliente_nao_escolheu');
  assert.equal(plano({}, { dia: { agendados: 3 } }).final.resultado.motivo, 'limite_agendamentos');

  // 11) clausula petrea: cliente do barbeiro da equipe e horario com barbeiro da equipe transferem antes de qualquer consulta; o
  // cliente comum, com a mesma chamada, segue para a escrita (controle)
  for (const ctx of [{ pedido: ped({ ultimo: { humano: 'Jayme' } }) }, { opcoes: { ...of, itens: [item('1', '14:00', { idProfissional: JAY, apelido: 'Jayme' })] } }]) {
    const e = plano({}, ctx);
    assert.deepEqual([e.reqs, e.final.resultado.code, e.final.resultado.motivo, e.final.efeitos.pedido.handoff, e.final.efeitos.proposta_nova], [undefined, 'encaminhar_equipe', 'barbeiro_humano', true, undefined]);
  }
  assert.deepEqual(seq({}, { pedido: ped({ ultimo: { humano: 'Jayme' } }) }).final.resultado.motivo, 'barbeiro_humano');
  assert.ok(plano().reqs);
  // ... e o caminho direto passa pelas barreiras da fase 2: a marca que surge depois da fase 1 (estado do passo) barra antes de consultar
  const comMarca = (extra) => { const s = plano(); s.st.ctx.pedido = { ...s.st.ctx.pedido, ...extra }; return passo(s, [ok([])]); };
  f = comMarca({ ultimo: { humano: 'Jayme' } });
  assert.deepEqual([f.reqs, f.final.resultado.code, f.final.efeitos.proposta_nova.estado, f.final.efeitos.pedido.direta], [undefined, 'barbeiro_humano', 'falhou', T2]);
  assert.ok(comMarca({}).reqs);
  // barbeiro de teste nunca e escolhido pelo modelo, com ou sem toque; no TESTE a escrita direta tambem vai ao barbeiro de teste
  assert.equal(plano({}, { opcoes: { ...of, itens: [item('1', '14:00', { idProfissional: TESTE })] } }).final.resultado.code, 'opcao_desconhecida');
  const t = passo(plano({}, {}, cfg), [ok([])], cfg);
  assert.equal(t.reqs[0].qs.idProfissional, TESTE);
  assert.equal(passo(t, livre('14:00'), cfg).reqs[0].body.idProfissional, TESTE);
  // "2a vez" e recusado antes de qualquer consulta
  assert.equal(plano({}, { opcoes: { ...of, itens: [item('1', '14:00', { servico: 'corte 2ª vez' })] } }).final.resultado.code, 'servico_nao_oferecido');

  // texto final: so o de agendar cobra o valor e proibe a pergunta; os demais seguem como eram
  const ag2 = { opcao_id: '1', idAgenda: 'a9', idServico: 'sv-corte', servico: 'corte adulto', horaInicio: '2026-12-20T09:00:00', idProfissional: 'kiel', profissional: 'Kiel' };
  const re = g.bvGPlano(ent({ operacao: 'reagendar', id_opcao_agendamento: '1' }), { opcoes: of, pedido: ped({ agendamentos: [ag2], futuros: [] }), dia: {} }, c).final;
  assert.deepEqual([re.resultado.aguardando_confirmacao, re.efeitos.proposta_nova.acao, re.efeitos.proposta_nova.estado], [true, 'reagendar', undefined]); // remarcar com o toque: resumo, como antes

  // 12) duas pessoas ou mais (G-a, PROD 15/12: "As 2 crianças estão agendadas" com um agendamento so gravado; noutro, 1 de 2 marcado e a
  // equipe marcou o outro). A conta fica no pedido (pedido.pessoas) e a escrita diz quantas faltam; sem a prova na sessao, nada muda
  {
    const falas = (...fs) => JSON.stringify({ falas: fs }); // sinais.falas, do fluxo (bvSinaisTurno)
    const grava = (o, ctx) => passo(passo(passo(plano(o, ctx), [ok([])]), livre('14:00', '14:40')), [ok({ sucesso: true, idAgenda: 'n1' })]).final;
    const R1 = 'corte adulto com Kiel em quinta-feira, 10/12 às 14:00 (R$ 90,00)';
    // o caso: "2 crianças" dito tres turnos antes do toque
    const f1 = grava({ sinais: falas('Corte Infantil ate 11 an', '2 crianças', 'Kiel', 'Pode ser hoje depois das 18', '14:00') });
    assert.deepEqual([f1.resultado.agendado, f1.resultado.feito, f1.efeitos.proposta_nova.estado], [true, `Agendado: ${R1}`, 'executada']); // a escrita segue igual
    assert.deepEqual(f1.efeitos.pedido.pessoas, { pedidas: 2, marcadas: 1, feitos: [R1], inicios: ['2026-12-10T14:00'] }); // o inicio do gravado (bvgProximaPessoa)
    assert.equal(f1.efeitos.pedido.direta, T2); // o resto do pedido da escrita direta fica
    assert.match(f1.resultado.falta_pessoas, /^o pedido é de 2 pessoas e, com este, 1 agendamento foi gravado nesta conversa: falta 1\. Diga só o que foi marcado agora, nunca que todos estão marcados, e que falta marcar a 2ª pessoa/);
    // a segunda pessoa, num turno seguinte (a conta ja esta no pedido, as falas ja sairam da janela): completa, sem aviso
    const f2 = grava({}, { pedido: ped({ pessoas: f1.efeitos.pedido.pessoas }) });
    assert.deepEqual([f2.resultado.falta_pessoas, f2.efeitos.pedido.pessoas], [undefined, { pedidas: 2, marcadas: 2, feitos: [R1, R1], inicios: ['2026-12-10T14:00', '2026-12-10T14:00'] }]);
    // "pra mim e meus dois filhos" sao 3: faltam 2
    assert.match(grava({ sinais: falas('pra mim e meus dois filhos, amanhã', '14:00') }).resultado.falta_pessoas, /pedido é de 3 pessoas .*: faltam 2\. .*a 2ª pessoa/);
    // uma pessoa so (o dependente no cadastro do titular) ou nenhuma fala: nada no pedido, nada no resultado
    for (const o of [{ sinais: falas('pro meu filho de 10 anos', '14:00') }, {}]) { const x = grava(o); assert.deepEqual([x.efeitos.pedido.pessoas, x.resultado.falta_pessoas], [undefined, undefined], JSON.stringify(o)); }
    // a sequencia dos dois (agendar_conjunto, um item por pessoa): as duas marcadas num resumo so, sem aviso
    const sqPost = () => passo(passo(seq({ sinais: falas('eu e meu filho', '10:00 Kiel') }), [...SEQ_LIVRE, ok([])]), [ok({ sucesso: true, idAgenda: 'q1' })]);
    const sq = passo(sqPost(), [ok({ sucesso: true, idAgenda: 'q2' })]).final;
    assert.deepEqual([sq.resultado.falta_pessoas, sq.efeitos.pedido.pessoas.marcadas, sq.efeitos.pedido.pessoas.feitos.length], [undefined, 2, 1]);
    // sequencia parcial (409 no segundo item): so o criado conta
    const pa = passo(sqPost(), [resp(409, { code: 'CONFLITO' })]).final;
    assert.deepEqual([pa.efeitos.proposta_nova.estado, pa.efeitos.pedido.pessoas, /falta 1\./.test(pa.resultado.falta_pessoas)], ['parcial', { pedidas: 2, marcadas: 1, feitos: [], inicios: ['2026-12-10T10:00'] }, true]);
    // escrita que falhou nao conta
    const fa = passo(passo(passo(plano({ sinais: falas('2 crianças', '14:00') }), [ok([])]), livre('14:00')), [resp(409, { code: 'CONFLITO' })]).final;
    assert.deepEqual([fa.efeitos.proposta_nova.estado, fa.efeitos.pedido.pessoas.marcadas, fa.resultado.falta_pessoas], ['falhou', 0, undefined]);
    // o sim (fase 2: proposta_upd) conta igual ao toque; a busca so guarda as pedidas (nenhuma escrita), e a mesma conta nao mexe no pedido
    const fim2 = (estado, pedido) => ({ final: { resultado: { ok: true }, efeitos: { ...(estado ? { proposta_upd: { id: 'p', estado } } : {}), ...(pedido ? { pedido } : {}) } } });
    const st2 = (op, sinais, pessoas, proposta) => ({ in: { operacao: op, sinais }, ctx: { pedido: pessoas ? { pessoas } : {} }, meta: { op, ...(proposta ? { proposta } : {}) } });
    let u = g.bvgPessoasFalta(fim2('executada'), st2('agendar', { falas: ['nós dois', 'sim'] }, null, { acao: 'agendar', dados: { resumo: R1 } })).final;
    assert.deepEqual([u.efeitos.pedido.pessoas, /falta 1\./.test(u.resultado.falta_pessoas)], [{ pedidas: 2, marcadas: 1, feitos: [R1] }, true]);
    u = g.bvgPessoasFalta(fim2(null, { busca: 1 }), st2('horarios_livres', { falas: ['2 crianças'] })).final;
    assert.deepEqual([u.efeitos.pedido, u.resultado.falta_pessoas], [{ busca: 1, pessoas: { pedidas: 2, marcadas: 0, feitos: [] } }, undefined]);
    const igual = fim2(null, { busca: 1 });
    assert.equal(g.bvgPessoasFalta(igual, st2('horarios_livres', { falas: ['2 crianças'] }, { pedidas: 2, marcadas: 0, feitos: [] })), igual);
    // revisao da onda 2: a conta recomeca na ultima fala que reduz o pedido ("só eu mesmo" e o toque nao dizem que falta alguem)
    for (const f of ['só eu mesmo', 'Só pra mim', 'so ela vai', 'só um', 'só uma']) {
      u = g.bvgPessoasFalta(fim2('executada'), st2('agendar', { falas: ['nós dois', f, '14:00'] }, { pedidas: 2, marcadas: 0, feitos: [] }, { acao: 'agendar', dados: { resumo: R1 } })).final;
      assert.deepEqual([u.resultado.falta_pessoas, u.efeitos.pedido.pessoas], [undefined, { pedidas: 0, marcadas: 1, feitos: [R1] }], f); // a conta nova fica no pedido
    }
    for (const f of ['pra mim só um corte, pro meu filho infantil', 'só um corte pra cada', 'só uma barba pra ele']) { // o serviço, não a pessoa
      u = g.bvgPessoasFalta(fim2('executada'), st2('agendar', { falas: ['nós dois', f, '14:00'] }, { pedidas: 2, marcadas: 0, feitos: [] }, { acao: 'agendar', dados: { resumo: R1 } })).final;
      assert.equal(/falta 1\./.test(u.resultado.falta_pessoas), true, f);
    }
    u = g.bvgPessoasFalta(fim2('executada'), st2('agendar', { falas: ['nós três', 'só eu e meu filho', '14:00'] }, { pedidas: 3, marcadas: 0, feitos: [] }, { acao: 'agendar', dados: { resumo: R1 } })).final;
    assert.deepEqual([u.efeitos.pedido.pessoas.pedidas, /falta 1\./.test(u.resultado.falta_pessoas)], [2, true]); // a propria fala que reduz conta
    u = g.bvgPessoasFalta(fim2('executada'), st2('agendar', { falas: ['só eu', 'na verdade somos 2', '14:00'] }, null, { acao: 'agendar', dados: { resumo: R1 } })).final;
    assert.equal(/falta 1\./.test(u.resultado.falta_pessoas), true); // depois dela, o pedido volta a crescer
    const busca0 = fim2(null, { busca: 1 });
    assert.deepEqual(g.bvgPessoasFalta(busca0, st2('horarios_livres', { falas: ['só eu'] }, { pedidas: 2, marcadas: 0, feitos: [] })).final.efeitos.pedido.pessoas, { pedidas: 0, marcadas: 0, feitos: [] });
    assert.equal(g.bvgPessoasFalta(busca0, st2('horarios_livres', { falas: ['só eu'] }, { pedidas: 0, marcadas: 0, feitos: [] })), busca0); // ja zerada: nada muda
    for (const acao of ['reagendar', 'trocar_servico', 'cancelar']) assert.equal(g.bvgPessoasFalta(fim2('executada'), st2(acao, {}, { pedidas: 2, marcadas: 1, feitos: [R1] }, { acao, dados: {} })).final.resultado.falta_pessoas, undefined, acao);
    // a contagem: o maior numero dito, mais quem escreve quando o numero e so dos outros; sem numero, 2; sem a prova, 0
    for (const [f, n] of [['2 crianças', 2], ['queria marcar 2 horários pra mim e pro meu amigo', 2], ['pra mim e meus dois filhos', 3], ['Nós 3 queremos horário', 3], ['somos 3, tem horário?', 3],
      ['horário para 3 pessoas', 3], ['pros 3', 3], ['eu e meu filho', 2], ['pro meu filho de 10 anos', 0], ['tem corte para crianças?', 0], ['tenho 2 crianças', 0], ['pode ser às 3', 0], ['14:00', 0]]) assert.equal(g.bvgPessoas(f), n, f);
    // D2 (owner, 18/12): "N cortes" numa fala e outra pessoa citada em qualquer fala da sessao valem N; sem outra pessoa, nao (o agente
    // pergunta, e a resposta que a cita prova). Falas reais de PROD (nomes trocados)
    const pedidasDe = (...fs) => { const x = g.bvgPessoasFalta(fim2(null, { busca: 1 }), st2('horarios_livres', { falas: fs })).final.efeitos.pedido; return x.pessoas ? x.pessoas.pedidas : 0; };
    for (const [fs, n] of [
      [['Oi tudo bem? Queria marcar dois cortes hoje às 19', 'Sim Para o meu pai', 'corte adulto'], 2], // 3788
      [['2 cortes', '1 corte adulto pra mim 1 juvenil pro meu irmão'], 2], // 3832
      [['2 crianças e 1 adulto'], 3], [['1 adulto e 2 crianças'], 3], // 8731: a soma dos grupos, nao o maior numero
      [['Criança São 2 Ana e Bia'], 2], // 3851
      [['quero três cortes amanhã', 'pra mim, meu filho e meu sobrinho'], 3], [['queria dois horários', 'um pra mim e outro pra minha esposa'], 2],
      [['dois cortes', 'vai mais alguém comigo'], 2], [['dois cortes', 'um pra mim outro pro meu filho'], 2],
      // revisao 18/12: o "sim" so prova logo depois da fala do numero (a resposta a "para você e mais alguém?"); vale o ultimo numero dito
      [['Oi, tudo bem? Queria marcar dois cortes amanhã às 17', 'Sim, para o meu pai'], 2], [['dois cortes amanhã', 'tem com o Kiel?', 'sim pro meu pai'], 0],
      [['dois cortes pra mim e pro meu filho', 'na verdade três cortes, meu irmão vai junto'], 3],
      // revisao 18/12 (2a): o "sim" tem de citar a pessoa e a fala do numero nao; um "sim" a outra pergunta nao prova
      [['dois horários pro meu filho', 'sim'], 0], [['quero 2 cortes pro meu filho, um hoje e outro daqui 15 dias', 'Sim, corte infantil'], 0],
      [['me manda dois horários pra eu escolher', 'sim, pode ser hoje', 'é pro meu filho'], 0],
      [['Queria marcar dois cortes hoje às 19', 'Isso, pro meu pai'], 2], [['Queria marcar dois cortes hoje às 19', 'Simm pro meu pai'], 2],
      [['Queria marcar dois cortes hoje às 19', 'É sim, pro meu pai'], 2],
      // limite aceito (revisao 18/12): sem quem escreve nem o "sim", o numero com uma pessoa so nao prova; o agente pergunta
      [['duas barbas', 'pro meu irmão'], 0], [['Queria marcar dois cortes hoje às 19', 'Para o meu pai'], 0],
      // nao provam: sem outra pessoa, pacote, cancelar, remarcar, cabelo e barba de uma pessoa, "N servicos", hora, dois nomes sem numero (280)
      [['Queria marcar dois cortes hoje às 19'], 0], [['Queria marcar dois cortes hoje às 19', 'Sim'], 0], [['tenho dois cortes no pacote', 'pro meu filho'], 0],
      [['quero desmarcar os dois cortes', 'do meu filho'], 0], [['faltam dois cortes do meu plano', 'pro meu pai'], 0], [['marca dois horários, sábado e domingo', 'pra mim'], 0],
      [['quero remarcar dois horários', 'do meu filho'], 0], [['pode cancelar os 2 horários', 'do meu pai'], 0], [['quero dois horários seguidos', 'cabelo e barba pro meu filho'], 0],
      [['quero 2 serviços pro meu filho'], 0], [['são 2 horas?', 'pro meu filho'], 0], [['são 2 e meia', 'pro meu filho'], 0], [['são 2 da tarde', 'pro meu filho'], 0],
      [['Ana e Bia, com o Pedro'], 0],
      // revisao 18/12: falas de uma pessoa so (16, da revisao independente)
      [['dois horários pro meu filho'], 0], [['quero 2 cortes pro meu filho, um hoje e outro daqui 15 dias'], 0], [['tem 2 horários com o Pedro? é pro meu pai'], 0],
      [['tem 2 horários com o Pedro?', 'é pro meu pai'], 0], [['faço dois cortes no mês', 'pode ser depois das 18, que eu pego meu filho na escola'], 0],
      [['me manda dois horários pra eu escolher', 'é pro meu filho'], 0], [['vi duas vagas no sábado', 'quero a das 10 pro meu filho'], 0],
      [['meu filho já são 2 meses sem cortar, tem horário hoje?'], 0], [['já são 2 semanas que tento marcar pro meu pai'], 0], [['quanto são 2 cortes?', 'pro meu filho'], 0],
      [['são 2 hrs?', 'pro meu filho'], 0], [['queria dois horários pra semana que vem, um na terça e outro no sábado', 'é pro meu sobrinho'], 0],
      [['minha filha que indicou, queria dois cortes esse mês'], 0], [['marca dois cortes pro meu filho, um agora e outro no natal'], 0],
      [['quero marcar 2 barbas pro meu pai, uma hoje e uma sexta'], 0], [['quero corte e barba', 'pode ser dois horários seguidos', 'pro meu pai'], 0]]) assert.equal(pedidasDe(...fs), n, JSON.stringify(fs));

    // D1 (owner, 18/12; PROD 18/12, contato 3788): dois horarios tocados no mesmo turno com duas pessoas por marcar. O resumo do 1o guarda o
    // outro (pessoas.proximos, com o que a escrita apaga); a escrita entrega o guardado ao modelo, com o barbeiro dele no pedido, e registra
    const F3788 = ['Queria marcar dois cortes hoje às 19', 'Sim Para o meu pai'], PR = '44444444-4444-4444-8444-444444444444';
    const ofB = { ...of, itens: [of.itens[0], { ...of.itens[1], rotulo: '14:40 Black', valor: { ...of.itens[1].valor, idProfissional: 'black', apelido: 'Black' } }] };
    const sin = (fs, ts = ['1', '2']) => JSON.stringify({ falas: fs, toques: ts.map((x) => `${x}@${EM}`) });
    const resumo1 = (o, ctx = {}) => passo(plano({ toque: undefined, ...o }, { opcoes: ofB, ...ctx }), [ok([])]).final;
    const r1 = resumo1({ sinais: sin([...F3788, '14:00 14:40 Black']) });
    assert.deepEqual([r1.resultado.aguardando_confirmacao, r1.efeitos.proposta_nova.acao, r1.efeitos.proposta_nova.dados.hora], [true, 'agendar', '14:00']);
    assert.match(r1.resultado.proximos_tocados, /^o cliente tocou em mais de um horário e o pedido é de 2 pessoas: este resumo é de uma delas, e "14:40 Black" fica guardado para a próxima, marcado depois do sim deste/);
    assert.deepEqual(r1.efeitos.pedido.pessoas, { pedidas: 2, marcadas: 0, feitos: [], proximos: [{ rotulo: '14:40 Black', data: D, hora: '14:40', idProfissional: 'black', apelido: 'Black', servico: 'corte adulto' }] });
    // sem duas pessoas, com o id fora dos tocados, com um toque so, com quem ja esta marcado, com mais tocados que pessoas ou na lista de
    // remarcacao (`rec`, revisao 18/12): nada guardado (o Preparar manda o ultimo)
    const ofR = { ...ofB, itens: ofB.itens.map((x) => ({ ...x, valor: { ...x.valor, rec: { idAgenda: 'a1' } } })) };
    const ofT = { ...ofB, itens: [...ofB.itens, { ...ofB.itens[1], id: '3', rotulo: '15:20 Black', valor: { ...ofB.itens[1].valor, hora: '15:20' } }] };
    for (const [o, ctx] of [[{ sinais: sin(['14:00 14:40 Black']) }, {}], [{ sinais: sin(F3788, ['2', '3']) }, {}], [{ sinais: sin(F3788, ['1']) }, {}],
      [{ sinais: sin(F3788, ['1', '2', '3']) }, { opcoes: ofT }], [{ id_opcao_horario: '3', sinais: sin(F3788, ['3', '1']) }, { opcoes: { ...ofR, itens: [{ ...ofB.itens[0], id: '3' }, ...ofR.itens] } }],
      [{ sinais: sin(F3788) }, { pedido: ped({ pessoas: { pedidas: 2, marcadas: 1, feitos: [R1] } }) }]]) {
      const x = resumo1(o, ctx);
      assert.deepEqual([x.resultado.proximos_tocados, ((x.efeitos.pedido || {}).pessoas || {}).proximos], [undefined, undefined], JSON.stringify(o));
    }
    // o sim ("Pode", turno seguinte): grava o 1o e entrega o guardado, sem esperar a cobranca do cliente
    const sim = (pessoas) => {
      let q = plano({ toque: undefined, id_opcao_horario: undefined, proposta_id: PR, turno_id: T1, sinais: JSON.stringify({ falas: [...F3788, 'Pode'] }) },
        { pedido: ped({ pessoas }), proposta: { id: PR, acao: 'agendar', dados: r1.efeitos.proposta_nova.dados } });
      for (let k = 0; q.reqs && k < 6; k++) q = passo(q, q.reqs.map((x) => (x.m === 'POST' ? ok({ sucesso: true, idAgenda: 'n9' }) : x.path === '/agenda/horarios-livres' ? ok({ horarios: ['14:00'] }) : ok([]))));
      return q.final;
    };
    const w = sim(r1.efeitos.pedido.pessoas), RK = 'corte adulto com Kiel em quinta-feira, 10/12 às 14:00 (R$ 90,00)';
    assert.match(w.resultado.falta_pessoas, /falta 1\. .*a 2ª pessoa; o horário que o cliente já tocou para ela é 14:40 com Black em quinta-feira, 10\/12 \(era da lista de corte adulto, mas o serviço é o dela\)\. Na mesma resposta, sem esperar o cliente pedir: .*data 2026-12-10 e hora 14:40 \(o barbeiro já fica Black\)/);
    // a marca `tocado` leva o barbeiro tambem na outra faixa (a 2a pessoa pode ser crianca; a lista de um barbeiro so nao tem o nome no titulo)
    assert.deepEqual([w.efeitos.pedido.barbeiro, w.efeitos.pedido.barbeiro_ag], [{ idProfissional: 'black', apelido: 'Black', tocado: true }, null]);
    assert.deepEqual(w.efeitos.pedido.pessoas, { pedidas: 2, marcadas: 1, feitos: [RK], inicios: ['2026-12-10T14:00'], vez: { data: D, hora: '14:40', apelido: 'Black' } }); // o guardado saiu: foi entregue
    // a lista antiga, apagada na gravacao (TESTE 18/12, R93): o id velho manda buscar o horario da proxima pessoa, nunca a equipe
    const vz = plano({ toque: undefined, id_opcao_horario: '2' }, { pedido: ped({ pessoas: w.efeitos.pedido.pessoas }), opcoes: {} }).final;
    assert.deepEqual([vz.resultado.code, vz.efeitos.falha.motivo], ['buscar_proxima', 'graces|proxima_sem_busca']);
    assert.match(vz.resultado.orientacao, /chame agora horarios_livres com o serviço dela .*data 2026-12-10 e hora 14:40 \(o barbeiro já fica Black\)/);
    assert.equal(plano({ toque: undefined, id_opcao_horario: '2' }, { pedido: ped({ pessoas: { pedidas: 2, marcadas: 1, feitos: [RK] } }), opcoes: {} }).final.resultado.code, 'opcao_desconhecida');
    // registro do que ficou faltando (D, 18/12): quantos de quantos; a escrita que completa nao registra
    assert.deepEqual(w.efeitos.falha, { motivo: 'graces|falta_pessoas', operacao: 'agendar', code: '1_de_2', status: 0, trace: null });
    const w2 = g.bvgPessoasFalta(fim2('executada'), st2('agendar', { falas: F3788 }, w.efeitos.pedido.pessoas, { acao: 'agendar', dados: { resumo: R1 } })).final;
    assert.deepEqual([w2.resultado.falta_pessoas, w2.efeitos.falha, w2.efeitos.pedido.barbeiro, w2.efeitos.pedido.pessoas.marcadas], [undefined, undefined, undefined, 2]);
    // sem guardado, o aviso de sempre (e o barbeiro do pedido fica como estava)
    const w3 = sim({ pedidas: 2, marcadas: 0, feitos: [] });
    assert.match(w3.resultado.falta_pessoas, /a 2ª pessoa; peça o que faltar dela \(serviço, barbeiro ou horário\)$/);
    assert.equal(w3.efeitos.pedido.barbeiro, undefined);

    // a 2a pessoa no mesmo barbeiro, colada e com o mesmo servico: nao e duplicidade nem servico contido, e o resumo nao diz "você já
    // tem esse horário" (PROD 18/12, 3788). Sem ninguem por marcar, as barreiras de sempre
    const fK = { idAgenda: 'n9', horaInicio: `${D}T14:00:00`, fim: '14:40', idProfissional: 'kiel', idServico: 'sv-corte', servico: 'corte adulto' };
    const seg = (pessoas) => { const q = plano({ toque: undefined, id_opcao_horario: '2' }, { pedido: ped({ futuros: [fK], ...(pessoas ? { pessoas } : {}) }) }); return (q.reqs ? passo(q, [ok([])]) : q).final.resultado; };
    const r2 = seg({ pedidas: 2, marcadas: 1, feitos: [RK], inicios: [`${D}T14:00`] });
    assert.deepEqual([r2.aguardando_confirmacao, r2.ja_tem, r2.code], [true, undefined, undefined]);
    for (const ps of [null, { pedidas: 2, marcadas: 2, feitos: [RK, RK], inicios: [`${D}T14:00`] }]) assert.equal(seg(ps).code, 'servico_incluso', JSON.stringify(ps));
    // a duplicidade cita o agendamento pelo nome, com dia e hora, e nunca "esse horário"
    const r3 = passo(plano({ toque: undefined, id_opcao_horario: '2' }, { pedido: ped({ futuros: [{ ...fK, horaInicio: '2026-12-11T09:00:00', fim: '09:40' }] }) }), [ok([])]).final.resultado;
    assert.equal(r3.ja_tem, 'corte adulto em sexta-feira, 11/12 às 09:00');
    assert.match(r3.orientacao, /^o cliente já tem corte adulto em sexta-feira, 11\/12 às 09:00: mande o resumo normalmente, diga em uma frase que ele já tem corte adulto em sexta-feira, 11\/12 às 09:00 marcado \(cite esse dia e essa hora, nunca "esse horário"\)/);
  }
  console.log('graces.test.js toque que agenda ok');
}

// Pendente de cancelar ou remarcar encerrada por outra proposta (PROD, 13/12, contato 8731; sem nome nem telefone): com a lista
// "Remarcar / Cancelar mesmo" dos dois cortes infantis de domingo aberta, o cliente pediu "marca para os três na terça" e tocou no
// horario do adulto. O toque gravou direto, o Substituir pendente encerrou o cancelar_conjunto e nada disse que as crianças seguiam no
// domingo: o agente tinha dito "vamos remarcar os três". Agora o resultado diz o que continua marcado e o registro fica.
{
  const EM = '2026-12-13T15:10:20.000Z', D = '2026-12-15', INF = 'Corte Infantil ate 11 anos';
  const c = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [], agendamentosMaxDia: 3, confirmaAteDias: 3 };
  const item = (id, hora) => ({ id, rotulo: hora, valor: { data: D, hora, idProfissional: 'rod', apelido: 'Rodrigo', idServico: 'sv-adulto', servico: 'corte adulto', preco: 90, minutos: 40 } });
  const of = { tipo: 'horario', em: EM, itens: [item('1', '18:00'), item('2', '18:40'), item('3', '19:20')] };
  const k1 = { idAgenda: 'k1', idServico: 'sv-inf', servico: INF, horaInicio: '2026-12-13T12:40:00', idProfissional: 'kiel' };
  const k2 = { ...k1, idAgenda: 'k2', horaInicio: '2026-12-13T13:20:00' };
  const ped = (extra = {}) => ({ idCliente: 'c1', cliente_nome: 'Ana', futuros: [k1, k2], agendamentos: [{ ...k1, opcao_id: '1', profissional: 'Kiel' }, { ...k2, opcao_id: '2', profissional: 'Kiel' }], ...extra });
  const itC = (x, k) => ({ ordem: k + 1, idAgenda: x.idAgenda, horaInicio: x.horaInicio, servico: x.servico });
  const canc = { acao: 'cancelar_conjunto', dados: { itens: [k1, k2].map(itC), resumo: `Cancelar ${INF} em domingo, 13/12 às 12:40 e ${INF} em domingo, 13/12 às 13:20` }, mesmo_turno: false };
  const ent = (o = {}) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'agendar', id_opcao_horario: '3', toque: `3@${EM}`, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const plano = (o = {}, ctx = {}) => g.bvGPlano(ent(o), { opcoes: of, pedido: ped(), dia: { agendados: 1 }, pendente: canc, ...ctx }, c);
  const passo = (p, resps) => g.bvGPasso(p.st, resps, c);
  const direto = (ctx = {}) => passo(passo(passo(plano({}, ctx), [ok([])]), [ok({ horarios: ['19:20'] }), ok([k1, k2]), ok({ horarios: [] })]), [ok({ sucesso: true, idAgenda: 'n1' })]).final;
  const AVISO = /^a confirmação que estava pendente \(cancelar\) deixou de valer e nada foi feito nela: Corte Infantil ate 11 anos em domingo, 13\/12 às 12:40 e Corte Infantil ate 11 anos em domingo, 13\/12 às 13:20 continuam marcados como estavam\. .*numa frase sem pergunta.*sem dizer que foram remarcados ou cancelados.*fica para a próxima mensagem dele$/;

  // 1) o caso: o toque do adulto grava direto (fora da janela: as crianças estão antes do dia novo) e o resultado diz o que ficou
  let f = direto();
  assert.deepEqual([f.resultado.agendado, f.efeitos.proposta_nova.acao, f.efeitos.proposta_nova.estado], [true, 'agendar', 'executada']); // a gravação direta segue (decisão de 04/12)
  assert.match(f.resultado.pendente_descartada, AVISO);
  assert.deepEqual(f.efeitos.falha, { motivo: 'graces|pendente_descartada', operacao: 'agendar', code: 'pendente_descartada', status: 0, trace: null });
  // 2) sem o toque, o resumo do adulto também encerra a pendente: o mesmo aviso
  f = passo(plano({ toque: undefined }), [ok([])]).final;
  assert.deepEqual([f.resultado.aguardando_confirmacao, f.efeitos.proposta_nova.acao], [true, 'agendar']);
  assert.match(f.resultado.pendente_descartada, AVISO);
  // 3) a proposta nova que toca a mesma ocorrência não descarta nada dela: remarcar a criança das 12:40 deixa avisada só a das 13:20
  const ofInf = { tipo: 'horario', em: EM, itens: [{ id: '1', rotulo: '19:20 Kiel', valor: { data: D, hora: '19:20', idProfissional: 'kiel', apelido: 'Kiel', idServico: 'sv-inf', servico: INF, preco: 70, minutos: 40 } }] };
  f = g.bvGPlano(ent({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1', toque: undefined }), { opcoes: ofInf, pedido: ped(), dia: {}, pendente: canc }, c).final;
  assert.equal(f.efeitos.proposta_nova.acao, 'reagendar');
  assert.match(f.resultado.pendente_descartada, /nela: Corte Infantil ate 11 anos em domingo, 13\/12 às 13:20 continua marcado como estava\. .*sem dizer que foi remarcado ou cancelado/);
  const um = { acao: 'cancelar', dados: { ...itC(k1, 0), resumo: 'r' }, mesmo_turno: false };
  f = g.bvGPlano(ent({ operacao: 'reagendar', id_opcao_agendamento: '1', id_opcao_horario: '1', toque: undefined }), { opcoes: ofInf, pedido: ped(), dia: {}, pendente: um }, c).final;
  assert.deepEqual([f.efeitos.proposta_nova.acao, f.resultado.pendente_descartada, f.efeitos.falha], ['reagendar', undefined, undefined]); // a remarcação de sempre depois de "Remarcar"
  // 4) sem pendente, ou com pendente de agendar (o resumo novo já diz o que vale), nada muda
  for (const pendente of [undefined, null, { acao: 'agendar', dados: { idCliente: 'c1', data: D, hora: '18:00', resumo: 'r' }, mesmo_turno: false }]) {
    f = direto({ pendente });
    assert.deepEqual([f.resultado.agendado, f.resultado.pendente_descartada, f.efeitos.falha], [true, undefined, undefined], JSON.stringify(pendente));
  }
  // 5) a falha que já vinha (pacote não lido) fica; o aviso vai junto
  f = passo(plano(), [resp(500, {})]).final;
  assert.deepEqual([f.efeitos.falha.motivo, !!f.resultado.pendente_descartada], ['graces|sem_resposta', true]);
  console.log('graces.test.js pendente de cancelar encerrada por outra proposta ok');
}

// ---- Listas de servico e transferencia (C5, PROD 07/12): lista de um servico so e lista anexada ao texto da transferencia ----
{
  const a = require('../workflows/shared/agente.js');
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
  const c = { ...cfg, humanos: [{ id: JAY, nome: 'Jayme' }], textos: { encaminhar_equipe: 'Vou passar para a equipe, que continua por aqui.' } };
  const cfgC = { saida: { max_mensagens: 4, max_chars_mensagem: 500 }, lista: { max_itens: 10, max_titulo: 24 } };
  // o no Persistir so troca a oferta quando a ferramenta manda uma (ausente = fica a de antes); o Compor compara com a de antes do turno
  const persistir = (antes, ef) => (ef.opcoes === undefined ? antes : ef.opcoes);
  const listas = (antes, depois, texto) => a.bvCompor(texto, depois, cfgC, JSON.stringify(depois) !== JSON.stringify(antes)).filter((m) => m.tipo === 'lista');
  const passo = (o, ctx, corpos) => { const p0 = g.bvGPlano(entrada(o), ctx, c); return p0.reqs ? conferidos(g.bvGPasso(p0.st, corpos(p0.reqs), c), c).final : p0.final; };

  // 175724 (pai e filho): o combo do pai ja estava listado; a busca do corte do filho achou um servico so e virou oferta de um item,
  // e "Qual horário fica melhor para vocês hoje?" saiu com essa lista. Agora a oferta fica como estava e o id vale pelo servicos_vistos.
  const combos = { tipo: 'servico', itens: [{ id: 's1', rotulo: 'Cabelo adulto + barba', valor: { idServico: '87786a8a-706d-4695-acca-ecfc4c27fd14', nome: 'Cabelo adulto + barba', preco: 140, minutos: 80 } },
    { id: 's2', rotulo: 'Cabelo máquina + barba', valor: { idServico: 'febb3111-6490-40af-ba73-c690f2f345ef', nome: 'Cabelo máquina + barba', preco: 120, minutos: 80 } }] };
  const vistos0 = combos.itens.map((x) => ({ id: x.id, ...x.valor }));
  const INF = { idServico: 'e11a4ebe-3564-4846-9ede-f1de686db806', descricaoAgenda: 'Corte Infantil ate 11 anos', tempoPadrao: 40, valorPadrao: 65, ativo: true };
  const INF2 = { idServico: '0dd5817f-45ae-4069-9eb0-fdb375d331e8', descricaoAgenda: 'Corte Infantil 2º vez', tempoPadrao: 40, valorPadrao: 32.5, ativo: true };
  const ctx1 = { opcoes: combos, pedido: { idCliente: 'c1', servicos_vistos: vistos0 } };
  const f = passo({ operacao: 'listar_servicos', texto: 'infantil' }, ctx1, (reqs) => reqs.map(() => ok([INF, INF2])));
  assert.deepEqual(f.resultado.servicos, [{ id: 's3', nome: 'Corte Infantil ate 11 anos', preco: 65 }]); // o "2a vez" sai: sobra um
  assert.equal(f.efeitos.opcoes, undefined);
  assert.match(f.resultado.orientacao, /não vai em lista: diga o nome dele no texto/); // R6, 08/12: sem o aviso saía "o serviço é este:"
  assert.deepEqual(f.efeitos.pedido.servicos_vistos.map((x) => x.id), ['s1', 's2', 's3']);
  assert.equal(f.efeitos.pedido.servico_consultado, 's3'); // vai ao contexto do turno seguinte (bvContextoPedido)
  assert.match(a.bvContextoPedido({ ...ctx1.pedido, ...f.efeitos.pedido }, false, a.bvNeutralizar), /s3 = Corte Infantil ate 11 anos/);
  // lista de dois ou mais: vira oferta e a marca sai; sem resultado, nada muda
  const f2 = passo({ operacao: 'listar_servicos', texto: 'infantil' }, ctx1, (reqs) => reqs.map(() => ok([INF, { ...INF, idServico: 'outro', descricaoAgenda: 'Corte Infantil com desenho' }])));
  assert.deepEqual([f2.efeitos.opcoes.itens.length, f2.efeitos.pedido.servico_consultado, f2.resultado.orientacao], [2, null, undefined]);
  const f0 = passo({ operacao: 'listar_servicos', texto: 'infantil' }, ctx1, (reqs) => reqs.map(() => ok([])));
  assert.deepEqual([f0.efeitos.opcoes, 'servico_consultado' in f0.efeitos.pedido], [undefined, false]);
  const PERG = 'Qual horário fica melhor para vocês hoje?';
  assert.deepEqual(listas(combos, persistir(combos, f.efeitos), PERG), []);
  // como era: a oferta de um item, nova no turno, ia junto da pergunta do horario
  const umItem = { tipo: 'servico', itens: [{ id: 's3', rotulo: 'Corte Infantil ate 11', valor: { idServico: INF.idServico } }] };
  assert.equal(listas(combos, umItem, PERG).length, 1);
  // sem oferta nenhuma antes, tambem nada sai
  assert.deepEqual(listas({}, persistir({}, f.efeitos), 'Corte infantil sai por R$ 65,00. Quer que eu veja um horário?'), []);
  // a conversa segue: horarios_livres resolve o servico pelo id e pelo nome, sem a oferta dele
  const ctx2 = { opcoes: persistir(combos, f.efeitos), pedido: { ...ctx1.pedido, ...f.efeitos.pedido } };
  for (const id_opcao_servico of ['s3', 'Corte Infantil ate 11 anos']) {
    const h = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_servico, qualquer: true, data: '2026-12-20', sinais: IDADE }), ctx2, c);
    assert.deepEqual(h.reqs.map((q) => [q.path, q.qs.idServico]), [['/servicos/profissionais', INF.idServico]], id_opcao_servico);
  }
  // o combo do pai segue resolvendo pela oferta que ficou
  assert.deepEqual(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_servico: 's1', qualquer: true, data: '2026-12-20' }), ctx2, c).reqs[0].qs.idServico, combos.itens[0].valor.idServico);
  // id que nunca foi listado continua recusado
  assert.equal(g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_servico: 's9', qualquer: true, data: '2026-12-20' }), ctx2, c).final.resultado.code, 'opcao_desconhecida');

  // 173886: meus_agendamentos e transferir_atendimento no mesmo turno (agendamento com o barbeiro que so a equipe agenda); o texto da
  // transferencia saiu com a lista dos agendamentos. Agora a transferencia zera a oferta e nada vai junto.
  const AGS = [{ idAgenda: 'a1', idServico: 'sv-corte', descricaoServico: 'corte adulto', horaInicio: '2026-12-22T14:00:00', idProfissional: 'pedro', profissional: 'Pedro Henrique' },
    { idAgenda: 'a2', idServico: 'sv-dep', descricaoServico: 'depilação', horaInicio: '2026-12-22T14:00:00', idProfissional: JAY, profissional: 'Jayme' }];
  const antesT = {};
  const m = passo({ operacao: 'meus_agendamentos' }, { opcoes: antesT, pedido: { idCliente: 'c1' } }, () => [ok(AGS)]);
  assert.equal(m.efeitos.opcoes.itens.length, 2);
  const ofM = persistir(antesT, m.efeitos);
  const t = passo({ operacao: 'transferir_atendimento', motivo: 'barbeiro_equipe' }, { opcoes: ofM, pedido: { idCliente: 'c1', ...m.efeitos.pedido } }, null);
  assert.deepEqual([t.resultado.code, t.efeitos.pedido.handoff, t.efeitos.opcoes], ['encaminhar_equipe', true, {}]);
  const ofT = persistir(ofM, t.efeitos);
  assert.deepEqual(listas(antesT, ofT, t.resultado.texto), []);
  assert.deepEqual(listas(antesT, ofT, `${t.resultado.texto}\nOPCOES:\n1 | 22/12 14:00 corte adulto`), []); // nem com o bloco do modelo
  assert.equal(listas(antesT, ofM, t.resultado.texto).length, 1); // como era: a lista lida no turno ia junto
  // a barreira de escrita que transfere (horarios_livres do agendamento com o Jayme) tambem zera
  const hj = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '2', qualquer: true, data: '2026-12-29' }), { opcoes: ofM, pedido: { idCliente: 'c1', ...m.efeitos.pedido } }, c).final;
  assert.deepEqual([hj.resultado.code, hj.efeitos.opcoes], ['encaminhar_equipe', {}]);

  // turno de retorno do atendimento humano: nao transfere, entao a oferta em pauta fica (bvgSemRetransferir)
  const r1 = g.bvGPlano(entrada({ operacao: 'transferir_atendimento', motivo: 'pediu_pessoa' }), { opcoes: ofM, pedido: { idCliente: 'c1', retorno: T2 } }, c).final;
  assert.deepEqual([r1.resultado.code, r1.efeitos.handoff, r1.efeitos.opcoes], ['equipe_neste_turno', undefined, undefined]);
  const r2 = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_agendamento: '2', qualquer: true, data: '2026-12-29' }), { opcoes: ofM, pedido: { idCliente: 'c1', retorno: T2, ...m.efeitos.pedido } }, c).final;
  assert.deepEqual([r2.resultado.code, r2.efeitos.opcoes], ['equipe_neste_turno', undefined]);
  assert.deepEqual(persistir(ofM, r2.efeitos), ofM);
  console.log('graces.test.js listas de servico e transferencia ok');
}

{ // Cadastros homonimos e nome do contato (07/12, D1 e D5; PROD 175695: dois cadastros com o mesmo nome no mesmo celular viravam lista
  // com dois titulos iguais e o toque nao virava id). Nomes ficticios; as respostas tem o formato real da Graces (nome com espaco no fim).
  const id = () => g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, cfg).st;
  const cad = (idCliente, nomeCliente, sobrenomeCliente) => ({ idCliente, nomeCliente, sobrenomeCliente, celular: '11999998888' });
  const DOIS = [cad('h1', 'CARLOS', 'MENDES '), cad('h2', 'Carlos', 'Mendes')]; // o caso real: o mesmo nome, grafia diferente
  const st = (ctx = { pedido: {}, opcoes: {} }) => ({ ...g.bvGPasso(id(), [ok(DOIS)], cfg).st, ctx });
  // um estagio, em paralelo: historico (o mesmo pageSize do cadastro unico) e agendamentos de cada cadastro; nada de lista
  let h = g.bvGPasso(id(), [ok(DOIS)], cfg);
  assert.deepEqual(h.reqs.map((q) => [q.path, q.qs.idCliente]), [['/agenda/historico', 'h1'], ['/agenda/agendamentos', 'h1'], ['/agenda/historico', 'h2'], ['/agenda/agendamentos', 'h2']]);
  assert.equal(h.reqs[0].qs.pageSize, 100);
  const AG = [{ idAgenda: 'ag-h2', idServico: 's1', horaInicio: '2026-12-09T18:00:00', descricaoServico: 'corte adulto', idProfissional: 'b1' }];
  const vis = (d) => [{ idServico: '046519b1-e111-44b4-8779-3e64366f9d8f', descricaoServico: 'corte adulto', idProfissional: 'b1', profissional: 'Pedro', dataAbertura: d, idComanda: d }];
  // 1) o cadastro com agendamento futuro, mesmo com a visita mais antiga; segue o caminho do cadastro unico (catalogo do ultimo servico)
  let r = g.bvGPasso(h.st, [ok(vis('2026-11-20T10:00:00')), ok([]), ok(vis('2026-09-01T10:00:00')), ok(AG)], cfg);
  assert.deepEqual(r.reqs.map((q) => q.path), ['/agenda/servicos', '/servicos/profissionais']);
  let f = g.bvGPasso(r.st, [ok([{ idServico: '046519b1-e111-44b4-8779-3e64366f9d8f', descricaoAgenda: 'corte adulto', valorPadrao: 85, tempoPadrao: 40, ativo: true }]), ok([{ idProfissional: 'b1', apelido: 'Pedro' }])], cfg).final;
  assert.deepEqual([f.efeitos.pedido.idCliente, f.efeitos.pedido.cliente_nome, f.efeitos.pedido.contato_nome, f.efeitos.pedido.futuros.map((a) => a.idAgenda), f.efeitos.opcoes, f.resultado.varios],
    ['h2', 'Carlos', 'Carlos Mendes', ['ag-h2'], undefined, undefined]);
  assert.deepEqual(f.efeitos.falha, { motivo: 'cliente|homonimo', operacao: 'identificar_cliente', code: 'homonimo', status: 0, trace: null }); // so o codigo, para a equipe unificar
  assert.equal(f.efeitos.contato_nome, 'Carlos Mendes'); // D5: nome da Graces no contato
  assert.ok(!JSON.stringify(f.efeitos.falha).includes('Carlos'));
  assert.ok(!JSON.stringify(f.resultado).includes('h2'));
  // 2) sem futuro: a visita mais recente; 3) sem futuro nem visita (ou com as leituras falhando): o primeiro
  const escolhido = (resps) => { const x = g.bvGPasso(h.st, resps, cfg); return (x.final || g.bvGPasso(x.st, [resp(500, {}), resp(500, {})], cfg).final).efeitos.pedido.idCliente; };
  assert.equal(escolhido([ok(vis('2026-09-01T10:00:00')), ok([]), ok(vis('2026-11-20T10:00:00')), ok([])]), 'h2');
  assert.equal(escolhido([ok(vis('2026-11-20T10:00:00')), ok([]), ok(vis('2026-09-01T10:00:00')), ok([])]), 'h1');
  assert.equal(escolhido([ok([]), ok([]), ok([]), ok([])]), 'h1');
  assert.equal(escolhido([resp(500, {}), resp(0, null), resp(500, {}), resp(500, {})]), 'h1');
  // em PROD o agendamento com o barbeiro de teste nao conta como futuro
  const comTeste = [ok(vis('2026-11-20T10:00:00')), ok([]), ok(vis('2026-09-01T10:00:00')), ok([{ ...AG[0], idProfissional: TESTE }])];
  assert.deepEqual([g.bvGPasso(h.st, comTeste, { ...cfg, ambiente: 'producao' }).st.meta.ped.idCliente, g.bvGPasso(h.st, comTeste, cfg).st.meta.ped.idCliente], ['h1', 'h2']);
  // ultimo servico com barbeiro so da equipe (clausula do Jayme): a marca sai no resultado final do homonimo tambem
  const cj = { ...cfg, humanos: [{ id: 'jay', nome: 'Jayme' }] };
  f = g.bvGPasso(g.bvGPasso(id(), [ok(DOIS)], cj).st, [ok([]), ok([]), ok([{ idServico: '046519b1-e111-44b4-8779-3e64366f9d8f', idProfissional: 'jay', profissional: 'jayme ', dataAbertura: '2026-11-20T10:00:00' }]), ok([])], cj).final;
  assert.deepEqual([f.efeitos.pedido.idCliente, f.efeitos.pedido.ultimo, f.efeitos.falha.motivo], ['h2', { humano: 'Jayme' }, 'cliente|homonimo']);
  // no maximo 3 cadastros lidos (6 consultas)
  h = g.bvGPasso(id(), [ok([...DOIS, cad('h3', 'carlos', 'mendes'), cad('h4', 'Carlos', 'Mendes')])], cfg);
  assert.deepEqual([h.reqs.length, [...new Set(h.reqs.map((q) => q.qs.idCliente))]], [6, ['h1', 'h2', 'h3']]);
  // meus_agendamentos sem cliente na sessao: o estagio dos homonimos e a lista do escolhido, sem consulta a mais
  let m = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'meus_agendamentos' }), { pedido: {}, opcoes: {} }, cfg).st, [ok(DOIS)], cfg);
  assert.equal(m.reqs.length, 4);
  f = g.bvGPasso(m.st, [ok([]), ok([]), ok([]), ok(AG)], cfg).final;
  assert.deepEqual([f.efeitos.pedido.idCliente, f.resultado.agendamentos.length, f.efeitos.opcoes.tipo, f.efeitos.falha.motivo, f.efeitos.contato_nome], ['h2', 1, 'agendamento', 'cliente|homonimo', 'Carlos Mendes']);
  assert.deepEqual(f.efeitos.pedido.ultimo, { reler: true }); // 17/12 (defeito 4): o Identificar do turno seguinte le o historico

  // nomes diferentes: continua a lista (telefone de familia), sem contato_nome; titulos iguais depois do corte ganham numero
  r = g.bvGPasso(id(), [ok([cad('f1', 'Carlos', 'Mendes'), cad('f2', 'CARLOS', 'MENDES'), cad('f3', 'Ana', 'Mendes')])], cfg).final;
  assert.deepEqual([r.resultado.varios, r.resultado.opcoes.map((o) => o.nome), r.efeitos.contato_nome, r.efeitos.pedido.contato_nome], [true, ['Carlos Mendes (1)', 'Carlos Mendes (2)', 'Ana Mendes'], undefined, undefined]);
  assert.equal(g.bvGPasso(id(), [ok([cad('v1', '', ''), cad('v2', ' ', null)])], cfg).final.resultado.varios, true); // cadastros sem nome nao sao a mesma pessoa
  const longos = g.bvgRotulosUnicos(['Maria Aparecida dos Santos Silva', 'Maria Aparecida dos Santos Souza', 'Joana Lima'], 24);
  assert.deepEqual(longos, ['Maria Aparecida dos (1)', 'Maria Aparecida dos (2)', 'Joana Lima']);
  assert.ok(longos.every((x) => x.length <= 24));
  // o toque em cada titulo vira um id (antes: dois titulos iguais e o toque ambiguo)
  const { bvToques } = require('../workflows/shared/agente.js');
  assert.deepEqual(r.efeitos.opcoes.itens.map((o) => bvToques([{ tipo: 'texto', conteudo: o.rotulo }], r.efeitos.opcoes)[0].o.id), ['1', '2', '3']);
  // escolher_cliente na lista de nomes diferentes: nunca grava o nome no contato
  const esc = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'escolher_cliente', id_opcao: '3' }), { opcoes: r.efeitos.opcoes, pedido: {} }, cfg).st, [ok([]), ok([])], cfg).final;
  assert.deepEqual([esc.efeitos.pedido.idCliente, esc.efeitos.pedido.contato_nome, esc.efeitos.contato_nome], ['f3', undefined, undefined]);

  // D5: uma vez por sessao e so quando difere do da sessao anterior (o pedido zera a cada sessao; pedido_anterior e o da sessao passada)
  const um = (pedido) => { const s = g.bvGPasso(id(), [ok([cad('u1', 'JOSÉ', 'DA COSTA')])], cfg).st; return g.bvGPasso({ ...s, ctx: { pedido, opcoes: {} } }, [ok([]), ok([])], cfg).final.efeitos; };
  assert.deepEqual([um({}).contato_nome, um({}).pedido.contato_nome], ['José Da Costa', 'José Da Costa']);
  assert.deepEqual([um({ contato_nome: 'José Da Costa' }).contato_nome, 'contato_nome' in um({ contato_nome: 'Outro' }).pedido], [undefined, false]); // ja tratado nesta sessao: nao sobrescreve
  assert.deepEqual([um({ contato_nome: '' }).contato_nome, 'contato_nome' in um({ contato_nome: '' }).pedido], [undefined, false]); // falha do Chat Master nesta sessao: so na proxima
  const igual = um({ pedido_anterior: { contato_nome: 'José Da Costa', abandonado: true } });
  assert.deepEqual([igual.contato_nome, igual.pedido.contato_nome], [undefined, 'José Da Costa']); // o mesmo da sessao anterior: nao chama, mas segue lembrado
  assert.equal(um({ pedido_anterior: { contato_nome: 'Jose Costa' } }).contato_nome, 'José Da Costa');
  assert.equal(um({ pedido_anterior: { contato_nome: '' } }).contato_nome, 'José Da Costa'); // falhou na sessao anterior: tenta de novo
  // cadastro feito agora (POST aceito): o nome gravado na Graces; no TESTE (cliente de teste, outro nome na Graces) nada
  const pc = { ...cfg, cadastroLiberado: true, redirecionar: false };
  const s1 = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'ana MCDONALD souza' }), { pedido: { cliente_sem_cadastro: true }, opcoes: {} }, pc).st, [ok([])], pc);
  f = g.bvGPasso(s1.st, [ok({ sucesso: true, idCliente: 'n9' })], pc).final;
  assert.deepEqual([f.efeitos.contato_nome, f.efeitos.pedido.contato_nome], ['Ana Mcdonald Souza', 'Ana Mcdonald Souza']);
  f = g.bvGPlano(entrada({ operacao: 'cadastrar_cliente', nome: 'Ana Souza' }), { pedido: { cliente_sem_cadastro: true }, opcoes: {} }, { ...cfg, cadastroLiberado: true, clienteTesteId: 'ct-1' }).final;
  assert.deepEqual([f.efeitos.pedido.idCliente, f.efeitos.contato_nome, f.efeitos.pedido.contato_nome], ['ct-1', undefined, undefined]);
  console.log('graces.test.js homonimos e nome do contato ok');
}

// M05: data que contradiz o dia da semana dito na rajada nao busca; devolve a data certa (hoje 10/12/2026, quinta)
{
  const agoraMs = Date.parse('2026-12-10T15:00:00Z');
  const f = (texto_cliente, data) => g.bvGPlano(entrada({ operacao: 'horarios_livres', data, texto_cliente }), ctxOp({}, {}, { agora_ms: agoraMs }), cfg).final;
  const r = f('quero na terça às 10', '2026-12-16'); // quarta
  assert.equal(r.resultado.code, 'dia_nao_bate');
  assert.match(r.resultado.orientacao, /2026-12-15/);
  assert.notEqual((f('quero na terça', '2026-12-15') || {}).resultado && f('quero na terça', '2026-12-15').resultado.code, 'dia_nao_bate');
  assert.notEqual((f('terça não dá', '2026-12-16') || {}).resultado && f('terça não dá', '2026-12-16').resultado.code, 'dia_nao_bate');
  const cod = (t, d, ctx) => (g.bvGPlano(entrada({ operacao: 'horarios_livres', data: d, texto_cliente: t, ...(ctx.i || {}) }), ctx.c, cfg).final || {}).resultado;
  const cd = (t, d) => (cod(t, d, { c: ctxOp({}, {}, { agora_ms: agoraMs }) }) || {}).code;
  for (const [t, d] of [['quero remarcar o corte de sexta pra dia 15', '2026-12-15'], ['tem horário depois de terça?', '2026-12-16'], ['é a segunda vez que peço, tem horário dia 15?', '2026-12-15']]) assert.notEqual(cd(t, d), 'dia_nao_bate', t);
  assert.notEqual(((cod('quero na terça', '2026-12-16', { c: ctxOp({}, {}, { agora_ms: agoraMs }), i: { id_opcao_agendamento: 'x' } }) || {}).code), 'dia_nao_bate'); // remarcacao: o dia dito e o de origem
  // dia ja buscado neste turno: orientacao terminal, nao manda buscar de novo
  const rb = cod('quero na terça', '2026-12-16', { c: ctxOp({}, { busca: { turno: T1, n: 0, chave: 'k' } }, { agora_ms: agoraMs }), i: { turno_id: T1 } });
  assert.equal(rb.code, 'dia_nao_bate');
  assert.doesNotMatch(rb.orientacao, /Chame horarios_livres/);
  console.log('graces.test.js dia da semana x data ok');
}

// M17: o cancelamento da linha de lembrete leva o inicio da ocorrencia (serie); sem inicio valido, cai no idAgenda
{
  const meta = { prof: 'b1' }, d = { idAgenda: 's1', horaInicio: '2026-10-22T14:00:00', data: '2026-10-29', hora: '15:00', servico: 'corte', minutos: 30 };
  assert.deepEqual(g.bvgMsgs({ acao: 'reagendar', dados: d }, meta, null).cancelar, [{ idAgenda: 's1', motivo: 'reagendada', inicio: '2026-10-22T14:00:00' }]);
  assert.deepEqual(g.bvgMsgs({ acao: 'cancelar', dados: d }, meta, null).cancelar, [{ idAgenda: 's1', motivo: 'cancelada_agente', inicio: '2026-10-22T14:00:00' }]);
  assert.deepEqual(g.bvgMsgs({ acao: 'trocar_servico', dados: { ...d, antigo: { idAgenda: 's0', horaInicio: '2026-10-29T15:00:00' } } }, meta, 'n9').cancelar, [{ idAgenda: 's0', motivo: 'cancelada_agente', inicio: '2026-10-29T15:00:00' }]);
  for (const horaInicio of [undefined, '', 'lixo']) assert.deepEqual(g.bvgMsgs({ acao: 'cancelar', dados: { ...d, horaInicio } }, meta, null).cancelar, [{ idAgenda: 's1', motivo: 'cancelada_agente' }]);
}
console.log('graces.test.js cancelamento por ocorrencia ok');

// Transferencia com a loja fechada (10/12): cabeca + cauda da config real; o eco das duas variantes e descartado por bvEquipe
{
  const { bvEquipe } = require('../workflows/shared/rajada.js');
  const CAB = 'Vou passar você para a equipe da barbearia, que resolve isso direitinho.';
  for (const amb of ['integracao', 'producao']) {
    const c = require(`../config/ambientes/${amb}.json`);
    const cf = { ...cfg, handoff: c.handoff, textos: c.textos };
    const tr = (iso) => g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: {} }, { ...cf, agoraMs: Date.parse(iso) }).final.resultado.texto;
    const aberto = tr('2026-12-08T15:00:00Z'), fechado = tr('2026-12-08T01:30:00Z'); // terca 12:00 e segunda 22:30 (SP)
    assert.equal(aberto, `${CAB} Já já alguém te responde por aqui, tá?`, amb);
    assert.equal(fechado, `${CAB} A equipe te responde assim que a loja abrir.`, amb);
    // relogio do turno (ctx.agora_ms) e feriado (convite.dias_sem_envio)
    const cx = { ...cf, handoff: { ...c.handoff, fechados: c.convite.dias_sem_envio } };
    assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: {}, agora_ms: Date.parse('2026-12-08T01:30:00Z') }, cx).final.resultado.texto, fechado, amb);
    assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento' }), { pedido: {}, agora_ms: Date.parse('2026-12-25T15:00:00Z') }, cx).final.resultado.texto, fechado, amb); // feriado
    const ev = (texto) => ({ acao: 'from_internal', fromMe: true, queueId: c.handoff.setor_id, sender: '5500000000000', mensagem: { id: 1, body: texto } });
    for (const t of [aberto, fechado]) assert.equal(bvEquipe(ev(t), c.handoff.setor_id, c.textos.encaminhar_equipe, 1), null, amb); // eco do agente
    assert.ok(bvEquipe(ev('Oi, aqui é da equipe'), c.handoff.setor_id, c.textos.encaminhar_equipe, 1), amb); // fala de gente segue
    // documento (owner, 16/12): o fluxo transfere o PDF; o texto acusa o recebimento (textos.documento) no lugar da cabeca e mantem a cauda
    const doc = (iso) => g.bvGPlano(entrada({ operacao: 'transferir_atendimento', motivo: 'documento', sinais: JSON.stringify({ origem: 'fluxo' }) }), { pedido: { idCliente: 'c1' } }, { ...cf, agoraMs: Date.parse(iso) }).final;
    const da = doc('2026-12-08T15:00:00Z'), df = doc('2026-12-08T01:30:00Z');
    assert.ok(c.textos.documento && !c.textos.documento.includes('?'), amb);
    assert.deepEqual([da.resultado.code, da.efeitos.pedido.handoff, da.efeitos.falha.motivo], ['encaminhar_equipe', true, 'encaminhar_equipe|documento'], amb);
    assert.equal(da.resultado.texto, `${c.textos.documento} Já já alguém te responde por aqui, tá?`, amb);
    assert.equal(df.resultado.texto, `${c.textos.documento} A equipe te responde assim que a loja abrir.`, amb);
    // pelo modelo, sem o sinal do fluxo, documento vale nao_resolvi: sem pedido da equipe nao transfere (barreira de 07/12)
    const dm = g.bvGPlano(entrada({ operacao: 'transferir_atendimento', motivo: 'documento' }), { pedido: { idCliente: 'c1' } }, { ...cf, agoraMs: Date.parse('2026-12-08T15:00:00Z') }).final;
    assert.deepEqual([dm.resultado.code, (dm.efeitos.pedido || {}).handoff], ['ofereca_a_equipe', undefined], amb);
    assert.equal(c.textos.documento, 'Recebi seu documento e já vou passar pra equipe conferir.', amb);
  }
  console.log('graces.test.js transferencia loja fechada ok');
}

// Numero antigo (owner, 10/12, M28): ja_cliente com a prova da fala transfere ja na primeira chamada; a prova e derivada, nunca vem de fora
{
  const pc = { ...cfg, textos: { encaminhar_equipe: 'A equipe continua por aqui.' } };
  const tr = (o, ctx) => g.bvGPlano(entrada({ operacao: 'transferir_atendimento', ...o }), { pedido: { idCliente: 'c1' }, agora_ms: Date.parse('2026-12-10T16:20:00.000Z'), ...ctx }, pc).final;
  const SIM = ['Não tenho mais aquele número', 'já sou cliente, mas não uso mais o número do cadastro', 'ja sou cliente, so uso este numero agora', 'agora só uso este',
    'n uso mais aquele chip', 'nao tenho aquele numero mais', 'mudei de número', 'troquei de celular, já sou cliente', '[áudio transcrito] eu não uso mais esse telefone não',
    'meu cadastro tá no 11 90000-0001', 'meu número antigo é (11) 90000-0001', 'cadastro no +55 11 90000 0001', 'antigo: 011 90000-0001', 'meu fixo era 11 3000-0001', 'cadastro no 1180000001',
    'Já sou cliente, mas não uso mais o número do meu cadastro', 'não uso mais o número do celular antigo', 'não tenho mais o número do chip antigo', 'não estou mais usando aquele número',
    'não estou mais com aquele número', 'não tô usando mais esse número', 'esse número eu não uso mais', 'o número que tá no cadastro eu não tenho mais', 'não tenho mais acesso ao número do cadastro',
    'perdi o número antigo', 'troquei o meu número', 'meu número mudou', 'só uso esse número aqui', 'antigo:11 90000-0001'];
  const NAO = ['Eu já sou cliente de vocês, já cortei aí várias vezes', '11 99999-8888', '(11) 9999-8888', '+55 (11) 99999-8888', 'não uso mais barba', 'não tenho mais tempo essa semana',
    'não tenho mais interesse', 'não tenho mais o número de vocês', 'não tenho mais o número do Kiel', 'não tenho mais o telefone da loja', 'não tenho mais o número dele',
    'quero marcar dia 12/12 às 10:30', 'nasci em 15/05/1990', '10/12/2026 14:30', 'meu cpf é 123.456.789-09', 'cpf 39053344700', 'o pedido 2026121045 chegou',
    'não tenho mais o whatsapp de vcs', 'não tenho mais o número de vc', 'não tenho mais o número da recepção', 'não tenho mais o telefone da minha esposa', 'não mudei de número',
    'nunca troquei de número', 'troquei de celular mas o número é o mesmo', 'mudei de linha de ônibus', 'não uso mais o whatsapp business', 'não tenho mais telefone fixo', 'só tenho esse', 'só uso essa',
    'só uso este shampoo', 'só tenho esse horário livre', 'mudei de ideia', 'troquei de barbeiro', 'mudei de endereço', '(sem texto)', undefined];
  for (const texto_cliente of SIM) {
    assert.equal(entrada({ operacao: 'transferir_atendimento', texto_cliente }).numero_antigo, true, texto_cliente);
    for (const sinais of [undefined, JSON.stringify({ corrida: true })]) {
      const f = tr({ motivo: 'ja_cliente', texto_cliente, sinais });
      assert.deepEqual([f.resultado.code, !!f.efeitos.handoff, f.efeitos.pedido.pediu_numero, f.efeitos.falha.motivo], ['encaminhar_equipe', true, null, 'encaminhar_equipe|ja_cliente|numero_antigo'], texto_cliente);
      assert.match(f.resultado.texto, /^Como você já é cliente/, texto_cliente);
    }
  }
  for (const texto_cliente of NAO) {
    assert.equal(entrada({ operacao: 'transferir_atendimento', texto_cliente }).numero_antigo, undefined, texto_cliente);
    const f = tr({ motivo: 'ja_cliente', texto_cliente });
    assert.equal(f.resultado.code, 'peca_o_numero_do_cadastro', texto_cliente);
    assert.equal(f.efeitos.pedido.pediu_numero.motivo, 'ja_cliente');
  }
  // segunda chamada (marca pediu_numero valida) com a prova na fala transfere sem o sufixo da transferencia direta
  {
    const pn = { motivo: 'ja_cliente', turno: '99999999-9999-4999-8999-999999999999', em: '2026-12-10T16:00:00.000Z' };
    const f = tr({ motivo: 'ja_cliente', texto_cliente: SIM[0], sinais: JSON.stringify({ recebida_min: '2026-12-10T16:10:00.000Z' }) }, { pedido: { idCliente: 'c1', pediu_numero: pn } });
    assert.deepEqual([f.resultado.code, f.efeitos.falha.motivo], ['encaminhar_equipe', 'encaminhar_equipe|ja_cliente']);
  }
  // so ja_cliente; as barreiras de antes seguem; so a transferencia ganha a prova; de fora e campo desconhecido
  assert.equal(tr({ motivo: 'outra_pessoa', texto_cliente: SIM[0] }).resultado.code, 'peca_o_numero_do_cadastro');
  assert.equal(g.bvGPlano(entrada({ operacao: 'transferir_atendimento', motivo: 'barbeiro_equipe', texto_cliente: SIM[0] }), { pedido: { idCliente: 'c1', cliente_sem_cadastro: true }, agora_ms: 0 }, { ...pc, cadastroLiberado: true }).final.resultado.code, 'encaminhar_equipe') // sem cadastro transfere na hora desde 10/12 (M15); a prova do numero antigo nao muda isso;
  assert.equal(entrada({ operacao: 'meus_agendamentos', texto_cliente: SIM[0] }).numero_antigo, undefined);
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'transferir_atendimento', numero_antigo: true }, cfg).resultado.code, 'campo_desconhecido');
  // fala adversa de 600 caracteres: sem custo
  const t0 = Date.now();
  for (const x of ['nao ', '11 9', '(', '9 ', '1']) entrada({ operacao: 'transferir_atendimento', texto_cliente: x.repeat(Math.ceil(600 / x.length)) });
  assert.ok(Date.now() - t0 < 200);
  console.log('graces.test.js numero antigo ok');
}

// "Só X" logo depois de marcar (PROD, 14/12, F1): Cabelo adulto + barba das 14:40 as 16:00 gravado pelo toque; "só cabelo" virou um
// corte adulto colado (14:00), com o mesmo barbeiro, e o "ok" da despedida confirmou: os dois ficaram na agenda. O servico contido nao
// e servico a mais: a busca orienta a troca e o agendar nao propoe nem grava (servico_incluso). A troca, a outra pessoa (D1/D2), o
// servico diferente, outro barbeiro e o horario separado seguem como antes.
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', D = '2026-12-15', R = 'bR', EM = '2026-12-14T16:20:12.000Z';
  const cfgS = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3, confirmaAteDias: 3 };
  const T = (n) => `${String(n).repeat(8)}-1111-4111-8111-111111111111`;
  const ent = (o) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', ...o }, cfgS); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const combo = { idAgenda: 'a9', idServico: 'sCombo', horaInicio: `${D}T14:40:00`, servico: 'Cabelo adulto + barba', fim: '16:00', idProfissional: R };
  const corte = { idAgenda: 'a8', idServico: 'sCorte', horaInicio: `${D}T14:00:00`, servico: 'corte adulto', fim: '14:40', idProfissional: R };
  const ped = (fs = [combo], x = {}) => ({ idCliente: 'c1', futuros: fs, agendamentos: fs.map((f, k) => ({ opcao_id: String(k + 1), ...f, profissional: 'Rafa', recorrente: false })), ...x });
  const of = (idServico, servico, hora, minutos = 40, idProfissional = R) => ({ tipo: 'horario', em: EM, itens: [{ id: '1', rotulo: hora, valor: { data: D, hora, idProfissional, apelido: 'Rafa', idServico, servico, preco: 90, minutos } }] });
  const agendar = (o, pd, opcoes) => { const pl = g.bvGPlano(ent({ operacao: 'agendar', turno_id: T(3), id_opcao_horario: '1', ...o }), { pedido: pd, opcoes }, cfgS); return pl.reqs ? g.bvGPasso(pl.st, pl.reqs.map(() => ok([])), cfgS).final : pl.final; };
  const barrado = (f, msg) => {
    assert.deepEqual([f.resultado.code, f.efeitos.proposta_nova, f.efeitos.falha && f.efeitos.falha.motivo], ['servico_incluso', undefined, 'graces|servico_incluso'], msg);
    assert.ok(!f.efeitos.mensagens && !f.efeitos.proposta_upd, msg); // nada gravado nem agendado para envio
  };

  // 1. o incidente: corte adulto colado antes (14:00), tocado; colado depois (16:00) e sobreposto (15:00) tambem
  let f = agendar({ toque: `1@${EM}`, texto_cliente: '14:00' }, ped(), of('sCorte', 'corte adulto', '14:00'));
  barrado(f, 'antes');
  assert.match(f.resultado.orientacao, /^o cliente já tem Cabelo adulto \+ barba às 14:40 nesse dia com o mesmo barbeiro, junto deste horário, e Cabelo adulto \+ barba já inclui corte adulto: .*nada foi proposto nem marcado/);
  assert.match(f.resultado.orientacao, /Se ele quer corte adulto no lugar de Cabelo adulto \+ barba, é trocar o serviço: chame agendar com o id_opcao_horario escolhido e substitui_id_opcao_agendamento .*mesmo horário \(14:40\) só a equipe faz; se o horário é para outra pessoa, pergunte para quem é/);
  for (const hora of ['16:00', '15:00']) barrado(agendar({}, ped(), of('sCorte', 'corte adulto', hora)), hora);
  barrado(agendar({}, ped(), of('sBarba', 'BARBA EXPRESS', '16:00')), 'barba avulsa'); // a barba tambem esta no combinado
  // 2. o mesmo servico colado: duplicidade; a orientacao e remarcar
  f = agendar({}, ped(), of('sCombo', 'Cabelo adulto + barba', '13:20', 80));
  barrado(f, 'mesmo servico');
  assert.match(f.resultado.orientacao, /e é o mesmo serviço: .*chame reagendar com o id_opcao_agendamento dele/);
  // 3. o contrario: tem o corte e o combinado vem colado depois
  barrado(agendar({}, ped([corte]), of('sCombo', 'Cabelo adulto + barba', '14:40', 80)), 'combinado depois do corte');

  // 4. seguem como antes: horario separado, outro barbeiro, servico que nao esta no combinado (incluir de verdade, ou o infantil do
  // filho), futuro sem o barbeiro (leitura antiga) e a troca pelo caminho dela
  const segue = (f0, acao, msg) => assert.equal((f0.efeitos.proposta_nova || {}).acao, acao, `${msg}: ${JSON.stringify(f0.resultado)}`);
  segue(agendar({}, ped(), of('sCorte', 'corte adulto', '18:40')), 'agendar', 'separado');
  segue(agendar({}, ped(), of('sCorte', 'corte adulto', '14:00', 40, 'bO')), 'agendar', 'outro barbeiro');
  segue(agendar({}, ped(), of('sInf', 'Corte Infantil ate 11 anos', '14:00')), 'agendar', 'infantil');
  segue(agendar({}, ped([corte]), of('sBarba', 'BARBA EXPRESS', '14:40')), 'agendar', 'barba depois do corte');
  const { idProfissional: _r, ...semBarb } = combo;
  segue(agendar({}, ped([semBarb]), of('sCorte', 'corte adulto', '14:00')), 'agendar', 'futuro sem barbeiro');
  f = agendar({ substitui_id_opcao_agendamento: '1' }, ped(), of('sCorte', 'corte adulto', '14:00'));
  segue(f, 'trocar_servico', 'troca');
  assert.match(f.resultado.resumo, /^Trocar serviço: corte adulto com Rafa em terça-feira, 15\/12 às 14:00 .*no lugar de Cabelo adulto \+ barba das 14:40$/);

  // 5. outra pessoa (D1/D2, 08/12): citada na fala do turno do agendar ou na da busca, o horario colado segue como agendamento a mais
  segue(agendar({ texto_cliente: 'esse é pro meu filho' }, ped(), of('sCorte', 'corte adulto', '14:00')), 'agendar', 'fala do turno');
  segue(agendar({ texto_cliente: 'é para outra pessoa' }, ped(), of('sCorte', 'corte adulto', '14:00')), 'agendar', 'outra pessoa');
  segue(agendar({}, ped([combo], { busca: { turno: T(2), n: 1, outra_pessoa: true } }), of('sCorte', 'corte adulto', '14:00')), 'agendar', 'fala da busca');
  barrado(agendar({}, ped([combo], { busca: { turno: T(2), n: 1 } }), of('sCorte', 'corte adulto', '14:00')), 'busca sem outra pessoa');
  // a prova vem so da fala: o modelo nao a manda; "só cabelo" e "corte adulto" nao citam ninguem
  assert.equal(g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'agendar', id_opcao_horario: '1', cita_outra_pessoa: true }, cfgS).resultado.code, 'campo_desconhecido');
  for (const t of ['Só  cabelo', 'corte adulto', '14:00', 'ok', 'era só o corte, sem a barba']) assert.equal(ent({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: t }).cita_outra_pessoa, undefined, t);
  for (const t of ['pro meu filho', 'é pra minha esposa', 'e o do meu amigo logo depois', 'eu e meu pai']) assert.equal(ent({ operacao: 'horarios_livres', data: D, texto_cliente: t }).cita_outra_pessoa, true, t);
  const t0 = Date.now(); // a prova roda em todo agendar e toda busca: fala adversa de 600 caracteres sem custo
  for (const x of ['meu ', 'pra ', 'nos dois ', 'filho e ', 'a']) ent({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: x.repeat(Math.ceil(600 / x.length)) });
  assert.ok(Date.now() - t0 < 200);

  // 6. a busca do servico contido diz que e troca, nao servico a mais (a lista segue a mesma); com outra pessoa na fala, servico a mais
  const vistos = [{ id: 's1', idServico: 'sCorte', nome: 'corte adulto', preco: 90, minutos: 40 }];
  const grade = ok({ minutos: 40, funcionamento: { horaInicio: '08:00', horaFim: '21:00' }, horarios: ['11:20', '14:00', '16:00', '18:40'] });
  const ocupR = ok({ horarios: [{ horaInicio: '14:40', horaFim: '16:00', tipo: 1 }] });
  const busca = (texto_cliente) => {
    const pl = g.bvGPlano(ent({ operacao: 'horarios_livres', turno_id: T(2), data: D, id_opcao_servico: 's1', texto_cliente }), { pedido: ped([combo], { barbeiro: { idProfissional: R, apelido: 'Rafa' }, servicos_vistos: vistos }), opcoes: {} }, cfgS);
    return g.bvGPasso(pl.st, [grade, ocupR], cfgS).final;
  };
  let ri = busca('corte adulto');
  assert.deepEqual(ri.resultado.opcoes.map((x) => x.hora), ['11:20', '14:00', '16:00', '18:40']);
  assert.match(ri.resultado.ja_tem_no_dia, /^Cabelo adulto \+ barba às 14:40, que o cliente já tem nesse dia, já inclui corte adulto: não é um serviço a mais, e não ofereça marcar os dois para ele\. Se ele quer corte adulto no lugar de Cabelo adulto \+ barba, é trocar o serviço/);
  assert.match(ri.resultado.orientacao, /^siga ja_tem_no_dia antes de qualquer outra coisa/);
  assert.ok(!/um serviço a mais:|para ficar junto do que ele já tem/.test(JSON.stringify(ri.resultado)));
  assert.equal(ri.efeitos.pedido.busca.outra_pessoa, undefined);
  ri = busca('e o corte do meu filho logo antes');
  assert.match(ri.resultado.ja_tem_no_dia, /um serviço a mais: o que já está marcado não muda/);
  assert.match(ri.resultado.orientacao, /^para ficar junto do que ele já tem, sem intervalo: 14:00 \(logo antes de Cabelo adulto \+ barba\) ou 16:00 \(logo depois de Cabelo adulto \+ barba\)/);
  assert.equal(ri.efeitos.pedido.busca.outra_pessoa, true);

  // 7. revisao (14/12): vocativo nao e outra pessoa; o parente adulto so conta com "pra/do/e" antes
  for (const t of ['valeu meu amigo', 'obrigado meu irmão', 'só cabelo meu amigo', 'beleza meu primo', 'show minha amiga', 'obrigado meu tio', 'pode ser 14h meu irmão']) {
    assert.equal(ent({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: t }).cita_outra_pessoa, undefined, t);
  }
  barrado(agendar({ texto_cliente: 'pode ser 14h meu irmão' }, ped(), of('sCorte', 'corte adulto', '14:00')), 'vocativo no agendar');
  ri = busca('corte adulto meu amigo');
  assert.match(ri.resultado.ja_tem_no_dia, /não é um serviço a mais, e não ofereça marcar os dois/);
  assert.equal(ri.efeitos.pedido.busca.outra_pessoa, undefined);
  for (const t of ['e meu irmão também', 'o do meu primo logo depois', 'não é pra mim']) assert.equal(ent({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: t }).cita_outra_pessoa, true, t);

  // 8. resposta a "para quem é?" (D1/D2): a recusa marca o turno; num turno seguinte, a resposta que nao e do titular libera a proposta
  f = agendar({ texto_cliente: 'e o Pedro também, logo depois' }, ped(), of('sCorte', 'corte adulto', '16:00'));
  barrado(f, 'nome sem parentesco');
  assert.equal(f.efeitos.pedido.incluso_avisado, T(3));
  assert.match(f.resultado.orientacao, /pergunte para quem é \(pergunta aberta, não de sim ou não\)/);
  const marcado = (x = {}) => ped([combo], { incluso_avisado: T(3), ...x });
  const resp = (texto_cliente, o = {}) => agendar({ turno_id: T(4), texto_cliente, ...o }, marcado(), of('sCorte', 'corte adulto', '16:00'));
  for (const t of ['é pro Lucas', 'pro Lucas', 'o Pedro', 'pra ele', 'não é pra mim', 'é pro outro', 'irmão', 'é do meu sócio', 'meu parceiro', 'pode marcar pro Lucas', 'sim, pro Pedro']) {
    f = resp(t);
    segue(f, 'agendar', t);
    assert.equal(f.resultado.aguardando_confirmacao, true, t); // sai o resumo, nunca a escrita direta
  }
  // corte + corte colado de dois adultos: o mesmo caminho
  barrado(agendar({ texto_cliente: 'o mesmo pro Lucas, logo depois' }, ped([corte]), of('sCorte', 'corte adulto', '14:40')), 'corte e corte');
  segue(agendar({ turno_id: T(4), texto_cliente: 'Lucas' }, ped([corte], { incluso_avisado: T(3) }), of('sCorte', 'corte adulto', '14:40')), 'agendar', 'corte e corte, resposta');
  // o titular: sim, despedida com ok, troca, "pra mim", sem fala, o toque na lista e o mesmo turno da recusa seguem barrados
  for (const t of ['ok', 'sim', 'até amanhã, obrigado Ok', 'pode', 'só cabelo', 'só cabelo, obrigado', 'quero trocar', 'tira a barba', 'é pra mim mesmo', 'sem a barba', '(sem texto)']) barrado(resp(t), t);
  barrado(resp('16:00', { toque: `1@${EM}` }), 'toque');
  barrado(agendar({ texto_cliente: 'é pro Lucas' }, marcado(), of('sCorte', 'corte adulto', '16:00')), 'mesmo turno');
  // a busca depois da recusa tambem ouve a resposta: servico a mais, e o toque seguinte (bu.outra_pessoa) libera
  const buscaMarcada = (texto_cliente) => {
    const pl = g.bvGPlano(ent({ operacao: 'horarios_livres', turno_id: T(4), data: D, id_opcao_servico: 's1', texto_cliente }), { pedido: ped([combo], { incluso_avisado: T(3), barbeiro: { idProfissional: R, apelido: 'Rafa' }, servicos_vistos: vistos }), opcoes: {} }, cfgS);
    return g.bvGPasso(pl.st, [grade, ocupR], cfgS).final;
  };
  ri = buscaMarcada('pro Lucas');
  assert.match(ri.resultado.ja_tem_no_dia, /um serviço a mais: o que já está marcado não muda/);
  assert.equal(ri.efeitos.pedido.busca.outra_pessoa, true);
  assert.match(buscaMarcada('só o corte').resultado.ja_tem_no_dia, /não é um serviço a mais/);
  // a marca nao entra de fora e some com a escrita
  assert.equal(g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'agendar', id_opcao_horario: '1', fala_titular: true }, cfgS).resultado.code, 'campo_desconhecido');
  assert.equal(g.BVG_PEDIDO_FEITO.incluso_avisado, null);
  const t1 = Date.now(); // a fala do titular roda em todo agendar e toda busca: fala adversa de 600 caracteres sem custo
  for (const x of ['pra ', 'nao ', 'so o ', 'nao e pra mim ', 'sem a ']) ent({ operacao: 'agendar', id_opcao_horario: '1', texto_cliente: x.repeat(Math.ceil(600 / x.length)) });
  assert.ok(Date.now() - t1 < 200);
  console.log('graces.test.js servico contido ok');
}

// F3 (PROD 14/12): reler_agenda, chamada so pelo fluxo (no Identificar do entregar-rajada) depois de uma pausa na conversa. Uma leitura
// da agenda do cliente ja identificado; os futuros de agora, so os agendamentos ja listados que seguem nela, e a oferta guardada intacta.
{
  const ped = { idCliente: 'c1', identificado: true, agendamentos: [{ opcao_id: '1', idAgenda: 'A', horaInicio: '2026-12-21T12:00:00' }, { opcao_id: '2', idAgenda: 'B', horaInicio: '2026-12-28T12:00:00' }] };
  const pl = g.bvGPlano(entrada({ operacao: 'reler_agenda' }), ctxOp({ tipo: 'decisao_sem_horario', itens: [] }, ped), cfg);
  assert.deepEqual(pl.reqs, [{ m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: 'c1', proximos: true, pageSize: 200 } }]);
  const ags = [{ idAgenda: 'N', idServico: 'S', horaInicio: '2026-12-21T20:20:00', horaFim: '2026-12-21T21:20:00', descricaoServico: 'corte adulto', idProfissional: 'P', profissional: 'Pedro' },
    { idAgenda: 'B', idServico: 'S2', horaInicio: '2026-12-28T12:00:00', descricaoServico: 'barba', idProfissional: 'P', profissional: 'Pedro' },
    { idAgenda: 'T', idServico: 'S', horaInicio: '2026-12-29T12:00:00', descricaoServico: 'corte adulto', idProfissional: TESTE, profissional: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' }];
  const fim = g.bvGPasso(pl.st, [ok(ags)], { ...cfg, ambiente: 'producao' }).final;
  assert.deepEqual(fim.resultado, { ok: true, futuros: [{ servico: 'corte adulto', horaInicio: '2026-12-21T20:20:00' }, { servico: 'barba', horaInicio: '2026-12-28T12:00:00' }] }); // o de teste nunca, em PROD
  assert.deepEqual(fim.efeitos.pedido.futuros.map((x) => [x.idAgenda, x.fim]), [['N', '21:20'], ['B', undefined]]);
  assert.deepEqual(fim.efeitos.pedido.agendamentos.map((x) => x.opcao_id), ['2']); // o id do que sumiu nao resolve mais
  assert.deepEqual(Object.keys(fim.efeitos), ['pedido']); // a lista que o cliente ve, a proposta e a transferencia nao mudam
  assert.ok(!JSON.stringify(fim.resultado).includes('Pedro')); // barbeiro nao vai ao modelo por aqui
  // sem cliente identificado nao ha o que reler; Graces fora: falha registrada e nada no pedido (o Cliente nao manda futuro ao modelo)
  assert.equal(g.bvGPlano(entrada({ operacao: 'reler_agenda' }), ctxOp({}, {}), cfg).final.resultado.code, 'cliente_nao_identificado');
  const ko = g.bvGPasso(pl.st, [resp(500, {})], cfg).final;
  assert.deepEqual([ko.resultado.ok, ko.efeitos.pedido, ko.efeitos.falha.operacao], [false, undefined, 'reler_agenda']);
  // serie com mais de 10 futuros: o modelo recebe os 10 primeiros e `ate` (o ultimo deles); o agendamento listado depois do teto segue vivo
  const serie = Array.from({ length: 12 }, (_, k) => ({ idAgenda: `S${k}`, idServico: 'S', horaInicio: `2027-01-${String(k + 2).padStart(2, '0')}T10:00:00`, descricaoServico: 'corte adulto', idProfissional: 'P' }));
  const pl2 = g.bvGPlano(entrada({ operacao: 'reler_agenda' }), ctxOp({}, { ...ped, agendamentos: [{ opcao_id: '9', idAgenda: 'S11', horaInicio: '2027-01-13T10:00:00' }] }), cfg);
  const fim2 = g.bvGPasso(pl2.st, [ok(serie)], cfg).final;
  assert.deepEqual([fim2.resultado.futuros.length, fim2.resultado.ate, fim2.efeitos.pedido.agendamentos.map((x) => x.opcao_id)], [10, '2027-01-11T10:00:00', ['9']]);
  console.log('graces.test.js agenda relida ok');
}

// ---- Servico sem barbeiro real agendavel (PROD 14/12: "Corte de unha" na lista de precos; "MÃO MASCULINO" entrou num pedido com o
// cabelo e a barba e travou a sequencia). listar_servicos confere quem faz cada candidato (um estagio, em paralelo) e tira o que so o
// de teste ou so o barbeiro da equipe faz; pedido pelo nome, a orientacao manda dizer que nao e marcado pelo WhatsApp e oferecer a equipe.
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
  const c = { ...cfg, humanos: [{ id: JAY, nome: 'Jayme', apelidos: ['Jaime'] }], graces: { max_consultas_estagio: 20 } };
  const sv = (id, nome) => ({ idServico: id, descricaoAgenda: nome, tempoPadrao: 40, valorPadrao: 50, ativo: true });
  const CA = sv('046519b1-e111-44b4-8779-3e64366f9d8f', 'corte adulto'), CM = sv('82a3b44e-1b9b-4a05-82cb-6a10d90fc27a', 'corte com maquina');
  const UN = sv('3a463424-b8a3-49a3-b209-784679589b37', 'Corte de unha'), MAO = sv('86c5d9a3-62f2-4f17-a970-e5ed9bfd371c', 'MÃO MASCULINO');
  const SJ = sv('aaaaaaaa-0000-4000-8000-000000000001', 'Navalhado especial');
  const so = { [UN.idServico]: [{ idProfissional: TESTE, apelido: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' }], [MAO.idServico]: [{ idProfissional: TESTE, apelido: 'ZZ TESTE INTEGRACAO - NAO AGENDAR' }],
    [SJ.idServico]: [{ idProfissional: JAY, apelido: 'jayme' }, { idProfissional: TESTE, apelido: 'ZZ' }] };
  const prof = (q) => ok(so[q.qs.idServico] || [{ idProfissional: '0a327f00-021a-457e-a236-ce7c4aea4c25', apelido: 'Kiel' }, { idProfissional: JAY, apelido: 'jayme' }]);
  const listar = (texto, catalogo, resposta = prof, cc = c) => {
    const p0 = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto }), { opcoes: {}, pedido: {} }, cc);
    const p1 = g.bvGPasso(p0.st, p0.reqs.map(() => ok(catalogo)), cc);
    assert.ok(p1.reqs, 'a lista so sai depois de conferir quem faz cada servico');
    assert.deepEqual(p1.reqs.map((q) => [q.m, q.path]), p1.reqs.map(() => ['GET', '/servicos/profissionais'])); // so leitura; o catalogo nao e lido de novo
    return { reqs: p1.reqs, f: g.bvGPasso(p1.st, p1.reqs.map(resposta), cc).final };
  };
  // 8971: "corte" trazia o Corte de unha, que so o barbeiro de teste faz
  let { reqs, f } = listar('corte', [CA, CM, UN]);
  assert.deepEqual(reqs.map((q) => q.qs.idServico), [CA.idServico, CM.idServico, UN.idServico]);
  assert.deepEqual(f.resultado.servicos.map((x) => x.nome), ['corte adulto', 'corte com maquina']);
  assert.deepEqual(f.efeitos.opcoes.itens.map((x) => x.rotulo), ['corte adulto', 'corte com maquina']);
  assert.ok(!JSON.stringify(f).includes(UN.idServico)); // nem no servicos_vistos
  assert.equal(f.efeitos.falha, undefined);
  // 426: "mão" achava so a MÃO MASCULINO, e o agente a incluia no pedido: agora nao ha servico, e a orientacao diz o que fazer
  f = listar('mão', [MAO]).f;
  assert.deepEqual([f.resultado.ok, f.resultado.total, f.resultado.servicos, f.efeitos.opcoes], [true, 0, [], undefined]);
  assert.match(f.resultado.orientacao, /^MÃO MASCULINO: a loja tem na agenda, mas não é marcado pelo WhatsApp \(não diga que encontrou nem inclua no pedido\)/);
  assert.match(f.resultado.orientacao, /falar com a equipe; se ele escolher a equipe, chame transferir_atendimento com motivo nao_resolvi/);
  assert.ok(!('servico_consultado' in f.efeitos.pedido));
  // servico que so o barbeiro da equipe faz: o agente nao o agenda nem expoe o nome dele (clausula do Jayme)
  f = listar('navalhado', [SJ, CA]).f;
  assert.deepEqual(f.resultado.servicos.map((x) => x.nome), ['corte adulto']);
  f = listar('navalhado', [SJ]).f;
  assert.match(f.resultado.orientacao, /não é marcado pelo WhatsApp/);
  assert.doesNotMatch(JSON.stringify(f), /jay|jai/i);
  // leitura de quem faz que falhou: o servico fica (fail-open; a busca de barbeiros ja diz que nao e marcado) e a falha e registrada
  f = listar('corte', [CA, UN], (q) => (q.qs.idServico === UN.idServico ? resp(503, { code: 'INDISPONIVEL' }) : prof(q))).f;
  assert.deepEqual([f.resultado.servicos.map((x) => x.nome), f.efeitos.falha.operacao], [['corte adulto', 'Corte de unha'], 'listar_servicos']);
  // todas falharam: a lista do catalogo sai como antes, sem virar erro de infraestrutura
  assert.equal(listar('corte', [CA, CM], () => resp(500, {})).f.resultado.ok, true);
  // teto: no maximo graces.max_consultas_estagio consultas, num estagio so; o que passa do teto nao e conferido e fica fora
  const muitos = Array.from({ length: 6 }, (_, k) => sv(`bbbbbbbb-0000-4000-8000-00000000000${k}`, `barba ${k}`));
  ({ reqs, f } = listar('barba', muitos, prof, { ...c, graces: { max_consultas_estagio: 4 } }));
  assert.equal(reqs.length, 4);
  assert.deepEqual(f.resultado.servicos.map((x) => x.nome), ['barba 0', 'barba 1', 'barba 2', 'barba 3']);
  // busca sem resultado nao consulta ninguem (nenhuma chamada a mais)
  const pz = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'sobrancelha' }), { opcoes: {}, pedido: {} }, c);
  assert.match(g.bvGPasso(pz.st, [ok([])], c).final.resultado.orientacao, /^nenhum serviço da loja com esse termo/);
  // a lista de barbeiros e a busca de qualquer barbeiro de um servico assim (id de uma conversa antiga) dizem o mesmo
  const ofU = { tipo: 'servico', itens: [{ id: 's1', rotulo: 'Corte de unha', valor: { idServico: UN.idServico, nome: 'Corte de unha', preco: 20, minutos: 40 } }] };
  const pb = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: 's1' }), { opcoes: ofU, pedido: {} }, c);
  const fb = g.bvGPasso(pb.st, [prof({ qs: { idServico: UN.idServico } })], c).final;
  assert.deepEqual([fb.resultado.barbeiros, fb.resultado.orientacao.startsWith('Corte de unha: a loja tem na agenda, mas não é marcado pelo WhatsApp')], [[], true]);
  const ph = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcao_servico: 's1', qualquer: true, data: '2026-12-17' }), { opcoes: ofU, pedido: {} }, c);
  assert.deepEqual(ph.reqs.map((q) => q.path), ['/servicos/profissionais']);
  assert.match(g.bvGPasso(ph.st, [prof(ph.reqs[0])], c).final.resultado.orientacao, /^Corte de unha: a loja tem na agenda, mas não é marcado pelo WhatsApp/);
  console.log('graces.test.js servico sem barbeiro real ok');
}

// ---- Servico de faixa de idade sem a idade dita (F5, PROD 14/12, contato 9000) ----
// "agendar com o Pedro pra cortar o cabelo do <nome>": listar_servicos("infantil") achou um servico so, o modelo disse que ia
// "considerar o Corte Infantil ate 11 anos" sem perguntar a idade, buscou e ofereceu horario; era o juvenil. A busca de servico de faixa
// de idade so sai com a prova do fluxo (sinais.idade_dita, bvIdadeDita); falas inventadas, equivalentes as do caso.
{
  const a = require('../workflows/shared/agente.js');
  const INF = { idServico: 'e11a4ebe-3564-4846-9ede-f1de686db806', descricaoAgenda: 'Corte Infantil ate 11 anos', tempoPadrao: 40, valorPadrao: 65, ativo: true };
  const JUV = { idServico: '9abc6d08-3d86-43cf-a4b6-fb180132af44', descricaoAgenda: 'corte juvenil 12 a 17 anos', tempoPadrao: 40, valorPadrao: 75, ativo: true };
  const ADU = { idServico: '046519b1-e111-44b4-8779-3e64366f9d8f', descricaoAgenda: 'corte adulto', tempoPadrao: 40, valorPadrao: 85, ativo: true };
  const vis = (s, id) => ({ id, idServico: s.idServico, nome: s.descricaoAgenda, preco: s.valorPadrao, minutos: s.tempoPadrao });
  const sinais = (fala, hist = []) => JSON.stringify(a.bvSinaisTurno({ itens: [], hist, opcoes: null, fala, retorno: false }));
  const msg = (direcao, conteudo, tipo = 'texto') => ({ direcao, tipo, conteudo, equipe: false });
  const PEDIDO = 'Quero agendar com o Pedro pra cortar o cabelo do Fulano por favor';
  // 1) listar_servicos("infantil"): um servico so, sem lista; a orientacao avisa da faixa de idade (o caso seguiu "siga o atendimento com ele")
  const p0 = g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'infantil' }), { opcoes: {}, pedido: { cliente_sem_cadastro: true } }, cfg);
  const l0 = conferidos(g.bvGPasso(p0.st, p0.reqs.map(() => ok([INF])), cfg)).final;
  assert.deepEqual([l0.resultado.total, l0.efeitos.opcoes, l0.efeitos.pedido.servico_consultado], [1, undefined, 's1']);
  // o corte pedido pelo nome dispensa a pergunta (R61/R66: "corte juvenil pra ele" virava pergunta da idade)
  assert.match(l0.resultado.orientacao, /faixa de idade: se o cliente não disse a idade de quem vai ser atendido nem pediu este corte pelo nome, não suponha/);
  const lA = conferidos(g.bvGPasso(g.bvGPlano(entrada({ operacao: 'listar_servicos', texto: 'adulto' }), { opcoes: {}, pedido: {} }, cfg).st, [ok([ADU])], cfg)).final;
  assert.doesNotMatch(lA.resultado.orientacao, /faixa de idade/); // servico adulto: a orientacao de sempre
  // 2) horarios_livres com o servico consultado e o pedido do caso: nada e consultado, a recusa orienta perguntar e fica o registro
  const ped = { cliente_sem_cadastro: true, servicos_vistos: [vis(INF, 's1'), vis(JUV, 's2'), vis(ADU, 's3')], servico_consultado: 's1' };
  const hl = (o, pedido = ped, opcoes = {}) => g.bvGPlano(entrada({ operacao: 'horarios_livres', qualquer: true, data: '2026-12-15', hora: '17:00', ...o }), { opcoes, pedido }, cfg);
  const recusou = (p) => !p.reqs && p.final.resultado.code === 'idade_nao_dita';
  const r1 = hl({ id_opcao_servico: 's1', sinais: sinais(PEDIDO) });
  assert.ok(recusou(r1));
  assert.match(r1.final.resultado.orientacao, /^nada foi buscado: .*Não suponha a faixa: chame listar_servicos com o texto "corte" e pergunte, com a lista, qual é o corte de quem vai ser atendido pela idade \(ou pergunte a idade\)/);
  assert.deepEqual(r1.final.efeitos.falha, { motivo: 'graces|idade_nao_dita', operacao: 'horarios_livres', code: 'idade_nao_dita', status: 0, trace: null });
  assert.equal(r1.final.efeitos.opcoes, undefined); // a oferta do cliente nao muda
  // sem sinais (fluxo antigo), pelo nome e pelo servico ja escolhido (listar_barbeiros guarda o servico sem passar aqui): recusa igual
  assert.ok(recusou(hl({ id_opcao_servico: 's1' })));
  assert.ok(recusou(hl({ id_opcao_servico: 'Corte Infantil ate 11 anos', sinais: sinais('amanhã à tarde') })));
  assert.ok(recusou(hl({ id_opcao_servico: 's2', sinais: sinais('pode ser amanhã', [msg('entrada', PEDIDO), msg('saida', 'Qual dia fica melhor?')]) })));
  assert.ok(recusou(hl({ sinais: sinais('às 17h') }, { ...ped, servico: { ...vis(INF, 's1'), opcao_id: 's1' } })));
  // a prova vem do modelo? nunca: campo desconhecido
  assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: '2026-12-15', idade_dita: true }, cfg).resultado.code, 'campo_desconhecido');
  // 3) com a idade dita na sessao (agora ou antes), a faixa escolhida pelo toque na lista, ou o numero em resposta a pergunta da idade: busca
  for (const [fala, hist] of [['ele tem 14 anos', []], ['amanhã às 17h', [msg('entrada', PEDIDO), msg('saida', 'Quantos anos ele tem?'), msg('entrada', 'tem 9 aninhos')]],
    ['14', [msg('saida', 'Qual a idade dele?')]], ['corte juvenil 12 a 17 an', []], ['corte infantil pro meu filho', []], ['ele tem dezesseis anos', []], ['é adolescente', []]]) {
    assert.ok(hl({ id_opcao_servico: 's2', sinais: sinais(fala, hist) }).reqs, fala);
  }
  // numero solto sem a pergunta da idade (a hora "15"), imagem descrita e idade so na fala do agente nao provam
  for (const [fala, hist] of [['15', [msg('saida', 'Qual horário fica melhor pra você?')]], ['amanhã', [msg('entrada', 'foto do corte infantil que ele quer', 'imagem')]],
    ['amanhã', [msg('saida', 'Temos Corte Infantil ate 11 anos e corte juvenil 12 a 17 anos')]], ['tem 2 cadeiras?', [msg('saida', 'Qual a idade dele?')]]]) {
    assert.ok(recusou(hl({ id_opcao_servico: 's1', sinais: sinais(fala, hist) })), fala);
  }
  // 4) servico adulto nao passa pela barreira; sequencia com faixa de idade tambem e recusada sem a idade (duas pessoas, D1/D2)
  assert.ok(hl({ id_opcao_servico: 's3', sinais: sinais(PEDIDO) }).reqs);
  const seq = (s) => g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['s2', 's3'], data: '2026-12-15', ...(s ? { sinais: s } : {}) }), { opcoes: {}, pedido: ped }, cfg);
  assert.ok(recusou(seq(sinais('eu e meu filho amanhã'))));
  assert.equal(seq(sinais('eu e meu filho de 13 anos amanhã')).reqs.length, 2);
  // 5) remarcacao: o servico e o do agendamento, nada a perguntar
  const agInf = { opcao_id: '1', idAgenda: 'ai', horaInicio: '2026-12-16T10:00:00', idServico: INF.idServico, servico: INF.descricaoAgenda, idProfissional: 'bp', profissional: 'Pedro' };
  assert.ok(hl({ id_opcao_agendamento: '1', qualquer: false, sinais: sinais('dá pra passar pra amanhã?') }, { ...ped, agendamentos: [agInf] }).reqs);
  // 5b) revisao F5. "criança" prova o infantil (R18 do owner: "atendem criança?" e depois "o Pedro tem?"); duracao nao e idade
  assert.ok(hl({ id_opcao_servico: 's1', sinais: sinais('O Pedro tem?', [msg('entrada', 'Bom dia, vocês atendem criança?'), msg('saida', 'Temos o Corte Infantil')]) }).reqs);
  assert.ok(recusou(hl({ id_opcao_servico: 's1', sinais: sinais(`${PEDIDO}, faz uns 2 meses que ele não corta`) })));
  // servico renomeado pela loja: o que e barrado e o toque que prova a escolha leem o mesmo vocabulario (bvServicoDeIdade)
  const pedK = { ...ped, servicos_vistos: [...ped.servicos_vistos, { id: 's4', idServico: 'k1d5', nome: 'Corte Kids', preco: 60, minutos: 30 }] };
  assert.ok(recusou(hl({ id_opcao_servico: 's4', sinais: sinais(PEDIDO) }, pedK)));
  assert.ok(hl({ id_opcao_servico: 's4', sinais: sinais('Corte Kids', [msg('entrada', PEDIDO)]) }, pedK).reqs);
  // ultimo atendimento de faixa de idade (repetir e o toque do convite de volta): a busca sem servico usa o dele, sem a pergunta
  const pedU = { idCliente: 'c1', identificado: true, servicos_vistos: ped.servicos_vistos, ultimo: { servico: { ...vis(INF, 'ult'), opcao_id: 'ult' }, barbeiro: { idProfissional: 'bp', apelido: 'Pedro' } } };
  for (const fala of ['quero marcar o corte do meu filho amanhã às 10h', 'Agendar horário']) assert.ok(hl({ qualquer: false, hora: '10:00', sinais: sinais(fala) }, pedU).reqs, fala);
  assert.ok(recusou(hl({ id_opcao_servico: 's2', sinais: sinais('e o do mais velho?') }, pedU))); // outra faixa segue barrada
  // lista de horarios em aberto do mesmo servico (ja passou pela barreira): outro dia numa conversa longa nao pergunta a idade de novo
  const ofJ = { tipo: 'horario', itens: [{ id: '1', rotulo: '14:40', valor: { data: '2026-12-15', hora: '14:40', idProfissional: 'bp', apelido: 'Pedro', idServico: JUV.idServico } }] };
  assert.ok(hl({ id_opcao_servico: 's2', sinais: sinais('tem no sábado?') }, ped, ofJ).reqs);
  assert.ok(recusou(hl({ id_opcao_servico: 's1', sinais: sinais('tem no sábado?') }, ped, ofJ))); // outro servico de faixa: barrado
  // sequencia com o barbeiro so da equipe: vai para a equipe antes da pergunta da idade (clausula petrea primeiro)
  const cJ = { ...cfg, humanos: [{ id: 'bj', nome: 'Jayme' }] };
  const seqJ = g.bvGPlano(entrada({ operacao: 'horarios_livres', id_opcoes_servicos: ['s2', 's3'], data: '2026-12-15', sinais: sinais('eu e meu filho com ele amanhã') }), { opcoes: {}, pedido: { ...ped, barbeiro: { idProfissional: 'bj', apelido: 'Jayme' } } }, cJ);
  assert.equal(seqJ.final.resultado.code, 'encaminhar_equipe');
  // 6) o cadastro pedido e o de quem escreve, nas duas orientacoes da ferramenta (o texto mora em BV_DADOS_CADASTRO)
  const ident = g.bvGPasso(g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), null, cfg).st, [ok([])], cfg).final;
  const ofH = { tipo: 'horario', itens: [{ id: '1', rotulo: '14:40', valor: { data: '2026-12-15', hora: '14:40', idProfissional: 'bp', apelido: 'Pedro', idServico: JUV.idServico, servico: JUV.descricaoAgenda, preco: 75, minutos: 40 } }] };
  const cad = g.bvGPlano(entrada({ operacao: 'agendar', id_opcao_horario: '1' }), { opcoes: ofH, pedido: { cliente_sem_cadastro: true } }, cfg).final;
  assert.equal(cad.resultado.code, 'cadastre_primeiro');
  for (const o of [ident.resultado.orientacao, cad.resultado.orientacao]) assert.ok(o.includes(a.BV_DADOS_CADASTRO), o);
  assert.match(a.BV_DADOS_CADASTRO, /todos de quem está escrevendo \(o cadastro é do titular deste número, mesmo quando o atendimento é de outra pessoa/);
  console.log('graces.test.js servico de faixa de idade sem a idade dita ok');
}

// Onda 3 de 16/12: as tres transferencias evitaveis que o codigo ainda permitia (falas inventadas; casos 289, 291 e 296 do relatorio).
{
  const ag = require('../workflows/shared/agente.js');
  const pc = { ...cfg, textos: { encaminhar_equipe: 'A equipe continua por aqui.' }, humanos: [{ id: 'jay', nome: 'Jayme', apelidos: ['Jaime'] }] };
  const tr = (o, pedido) => g.bvGPlano(g.bvGNormalizar({ ...base, operacao: 'transferir_atendimento', ...o }, pc).in, { pedido: { idCliente: 'c1', ...pedido }, agora_ms: Date.parse('2026-12-16T10:22:00.000Z') }, pc).final; // pc: com os humanos, como o Normalizar
  const passou = (f) => [f.resultado.code, !!f.efeitos.handoff, !!(f.efeitos.pedido || {}).handoff];
  const fut = [{ idAgenda: 'a9', idServico: 's1', horaInicio: '2026-12-21T10:00:00', servico: 'corte adulto', idProfissional: 'jay' }];
  // 289: o cliente do barbeiro da equipe o cita so para confirmar o horario que ja tem
  const confirma = 'Jaime bom dia, pode confirmar meu horário? deixei marcado e esqueci o dia';
  const r289 = tr({ texto_cliente: confirma }, { ultimo: { humano: 'Jayme' }, futuros: fut });
  assert.deepEqual(passou(r289), ['responda_o_agendamento', false, false]);
  assert.match(r289.resultado.orientacao, /^não transferiu: o cliente pergunta do agendamento que já tem .*sem dizer o nome do barbeiro que só a equipe agenda e sem oferecer horário com ele\. .*se ele pedir horário novo, mudar o horário ou falar com a equipe, transfira$/);
  assert.deepEqual(r289.efeitos.falha, { motivo: 'transferir_sem_sinal|barbeiro_equipe', operacao: 'transferir_atendimento', code: 'responda_o_agendamento', status: 0, trace: null }); // so codigos
  for (const f of ['Jaime, poderia confirmar meu horário, por favor?', 'Jaime, lembro que deixei marcado, mas não lembro quando', 'meu corte de segunda com o Jaime tá confirmado?', 'que horas é o meu próximo horário?', 'tinha horário marcado com o jaime, que dia era?']) {
    assert.equal(tr({ texto_cliente: f }, { futuros: fut }).resultado.code, 'responda_o_agendamento', f);
  }
  // clausula petrea: horario novo, mudanca, cancelamento ou pedido sem consulta seguem transferidos (barbeiro_humano pela fala ou pela marca)
  for (const f of ['o Jaime tem horário amanhã?', 'quero marcar com o Jaime', 'quero mudar meu horário com o Jaime', 'meu horário de sempre com o Jaime',
    'cancela meu horário com o jaime', 'jaime tem vaga sábado? no meu horário', 'Jaime bom dia']) {
    assert.deepEqual([...passou(tr({ texto_cliente: f }, { ultimo: { humano: 'Jayme' }, futuros: fut })), tr({ texto_cliente: f }, { futuros: fut }).resultado.motivo], ['encaminhar_equipe', true, true, 'barbeiro_humano'], f);
  }
  // revisao da onda 3 (lista branca): mudanca, horario novo ou hora dita junto do "meu horário" nao e consulta; cliente do barbeiro com agendamento com ele
  for (const f of ['Jaime, quero passar meu horário pra domingo', 'jaime, consigo antecipar meu horário?', 'pode empurrar meu horário pra 15h?', 'meu horário pode ser mais cedo?',
    'deixei marcado sábado, mas não vou poder ir', 'quero meu horário com o Jaime sábado', 'Jaime, dá pra fazer meu corte sábado?', 'confirma meu horário com o Jaime sábado às 10',
    'o Jaime pode me atender mais cedo no meu horário de sábado?', 'que horas é meu corte com o Jaime? dá pra passar pras 10h?',
    'Jaime, meu horário tá confirmado? tem pra domingo']) {
    assert.deepEqual([...passou(tr({ texto_cliente: f }, { ultimo: { humano: 'Jayme' }, futuros: fut })), tr({ texto_cliente: f }, { ultimo: { humano: 'Jayme' }, futuros: fut }).resultado.motivo], ['encaminhar_equipe', true, true, 'barbeiro_humano'], f);
  }
  assert.deepEqual(passou(tr({ texto_cliente: confirma }, { ultimo: { humano: 'Jayme' } })), ['encaminhar_equipe', true, true]); // sem agendamento futuro no pedido: como era
  assert.deepEqual(passou(tr({ texto_cliente: confirma }, { futuros: [{ ...fut[0], idProfissional: 'outro' }] })), ['encaminhar_equipe', true, true]); // citado pelo nome, sem agendamento com ele: transfere
  assert.equal(tr({ texto_cliente: 'que horas é o meu próximo horário?' }, { ultimo: { humano: 'Jayme' }, futuros: [{ ...fut[0], idProfissional: 'outro' }] }).resultado.code, 'responda_o_agendamento'); // sem o nome, qualquer agendamento futuro
  assert.deepEqual(passou(tr({ texto_cliente: confirma }, { ultimo: { humano: 'Jayme' }, futuros: [] })), ['encaminhar_equipe', true, true]);
  for (const k of ['pediu_equipe', 'oferta_equipe_aceita', 'laco_ativo']) assert.deepEqual(passou(tr({ texto_cliente: confirma, sinais: JSON.stringify({ [k]: true }) }, { futuros: fut })), ['encaminhar_equipe', true, true], k);
  assert.deepEqual(passou(tr({ texto_cliente: confirma, sinais: JSON.stringify({ origem: 'fluxo' }) }, { futuros: fut })), ['encaminhar_equipe', true, true]);
  assert.deepEqual(passou(tr({ texto_cliente: confirma, motivo: 'pediu_pessoa' }, { futuros: fut })), ['encaminhar_equipe', true, true]); // so o motivo do barbeiro
  assert.deepEqual(passou(tr({ texto_cliente: 'Jaime, meu horário é hoje e vou atrasar uns 10 min' }, { futuros: fut })), ['encaminhar_equipe', true, true]); // aviso de atraso nao e so consulta
  // 296: o pacote ja abatido na ultima escrita da sessao; a barba avulsa ao lado nao e motivo para a equipe
  const r296 = tr({ motivo: 'pacote', texto_cliente: '18:40 Davi 19:20 Davi' }, { pacote_abatido: true });
  assert.deepEqual(passou(r296), ['pacote_ja_abatido', false, false]);
  assert.match(r296.resultado.orientacao, /^não transferiu: o agendamento acabou de sair abatido do pacote .*Se o cliente perguntar do pacote \(sessões, saldo\) ou pedir a equipe, aí transfira$/);
  assert.deepEqual(r296.efeitos.falha, { motivo: 'transferir_sem_sinal|pacote', operacao: 'transferir_atendimento', code: 'pacote_ja_abatido', status: 0, trace: null });
  assert.equal(tr({ motivo: 'pacote' }, { pacote_abatido: true }).resultado.code, 'pacote_ja_abatido'); // sem a fala: tambem segura
  assert.match(r296.resultado.orientacao, /Responda ao que o cliente disse; se ainda não disse neste turno que está agendado, diga com os dados como vieram/); // revisao: sem repetir o agendado num turno depois
  // cancelar nao marca o pacote abatido (revisao da onda 3); agendar e remarcar do pacote marcam
  assert.deepEqual([g.bvgAbateu({ pacote: true }, 'cancelar'), g.bvgAbateu({ itens: [{ pacote: true }] }, 'cancelar_conjunto'), g.bvgAbateu({ pacote: true }, 'agendar'), g.bvgAbateu({ itens: [{}, { pacote: true }] }, 'agendar_conjunto'), g.bvgAbateu({ pacote: true }, 'reagendar'), g.bvgAbateu({}, 'agendar')], [null, null, true, true, true, null]);
  for (const f of ['esse foi o último do pacote?', 'quantas sessões ainda tenho?', 'qual meu saldo?', 'quantos créditos restam?', 'falta quantas?']) assert.deepEqual(passou(tr({ motivo: 'pacote', texto_cliente: f }, { pacote_abatido: true })), ['encaminhar_equipe', true, true], f);
  for (const k of ['pediu_equipe', 'oferta_equipe_aceita']) assert.deepEqual(passou(tr({ motivo: 'pacote', sinais: JSON.stringify({ [k]: true }) }, { pacote_abatido: true })), ['encaminhar_equipe', true, true], k);
  for (const pa of [null, undefined]) assert.deepEqual(passou(tr({ motivo: 'pacote', texto_cliente: 'ok' }, { pacote_abatido: pa })), ['encaminhar_equipe', true, true]); // sem a marca: como era
  // 291: a lista da sexta saiu duas vezes; dia, periodo ou barbeiro novo apagam o laco, e o nao_resolvi do modelo fica sem sinal
  const em = '2026-12-16T12:29:20.000Z';
  const oferta = { tipo: 'horario', em, itens: [{ id: '1', rotulo: '20:00', valor: { data: '2026-12-18', hora: '20:00', apelido: 'Davi', servico: 'corte adulto' } }, { id: '2', rotulo: '20:40', valor: { data: '2026-12-18', hora: '20:40', apelido: 'Davi', servico: 'corte adulto' } }] };
  const L = (t, lista) => ({ direcao: 'saida', tipo: 'lista', conteudo: 'Qual fica melhor pra você?', criado_em: t, lista: lista || oferta.itens.map(({ id, rotulo }) => ({ id, rotulo })) });
  const hist = [L('2026-12-16T12:00:00Z', [{ id: '1', rotulo: '18:00 Bruno' }, { id: '2', rotulo: '18:40 Caio' }]), { direcao: 'entrada', tipo: 'texto', conteudo: 'e com o Davi?', criado_em: '2026-12-16T12:28:00Z' },
    L('2026-12-16T12:29:20Z'), { direcao: 'entrada', tipo: 'texto', conteudo: 'pode ser na sexta, quais horários?', criado_em: '2026-12-16T12:31:50Z' }, L('2026-12-16T12:32:18Z')];
  const laco = (fala) => ag.bvSinaisTurno({ itens: [{ tipo: 'texto', conteudo: fala, recebida_em: '2026-12-16T12:33:26Z' }], hist, opcoes: oferta, fala, retorno: false }).laco_ativo;
  for (const f of ['E no sábado?', 'e amanhã?', 'e hoje?', 'e dia 19?', 'tem 19/12?', 'e de manhã?', 'não tem mais tarde?', 'e com o Bruno?', 'boa tarde, e o caio tem sábado?']) assert.equal(laco(f), false, f);
  for (const f of ['tem outro horário?', 'só esses?', 'à noite?', 'na sexta?', 'depois de amanhã tem?', 'e dia 18?', 'tem 18/12?', 'boa tarde, tem outro?', 'com o Davi mesmo?', 'quanto custa?']) assert.equal(laco(f), true, f);
  const sSab = ag.bvSinaisTurno({ itens: [{ tipo: 'texto', conteudo: 'E no sábado?', recebida_em: '2026-12-16T12:33:26Z' }], hist, opcoes: oferta, fala: 'E no sábado?', retorno: false });
  assert.deepEqual(passou(tr({ motivo: 'nao_resolvi', sinais: JSON.stringify(sSab) })), ['ofereca_a_equipe', false, false]);
  assert.equal(ag.bvDadoNovo('E no sábado?', { tipo: 'servico', itens: [{ id: '1', rotulo: 'corte adulto', valor: {} }] }, hist, Date.parse('2026-12-16T12:33:26Z')), false); // so diante de oferta de busca (itens com data)
  assert.equal(ag.bvTerceiraVez('Qual fica melhor pra você?', hist, oferta, false, true), true); // a terceira lista igual segue transferindo no Compor
  // R18 (18/12): troca da faixa do servico diante da lista de horarios e dado novo; a linha do contexto manda buscar de novo
  const doServ = (servico) => ({ ...oferta, itens: oferta.itens.map((x) => ({ ...x, valor: { ...x.valor, servico } })) }), CI = doServ('Corte Infantil ate 11 anos');
  const lacoCom = (fala, of) => ag.bvSinaisTurno({ itens: [{ tipo: 'texto', conteudo: fala, recebida_em: '2026-12-16T12:33:26Z' }], hist, opcoes: of, fala, retorno: false }).laco_ativo;
  for (const f of ['Na verdade o corte é pra mim, adulto', 'corte adulto', 'é pra adulto']) {
    assert.equal(lacoCom(f, CI), false, f);
    assert.ok(/troca o serviço da lista de horários atual, que é de Corte Infantil ate 11 anos/.test(ag.bvTrocaServico(f, CI)), f);
  }
  for (const f of ['e pro meu filho?', 'e pra criança?', 'tem corte infantil?', 'pra minha filha também']) assert.equal(lacoCom(f, oferta), false, f); // lista de adulto
  for (const [f, of] of [['corte adulto', oferta], ['o adulto tem?', oferta], ['e pro meu filho?', CI], ['tem outro horário?', CI], ['quanto custa?', CI]]) {
    assert.equal(ag.bvTrocaServico(f, of), '', f); // mesma faixa ou sem troca: o laco segue como era
  }
  assert.equal(lacoCom('tem outro horário?', CI), true);
  assert.equal(ag.bvTrocaServico('adulto', { tipo: 'servico', itens: [{ id: '1', rotulo: 'Corte Infantil', valor: { servico: 'Corte Infantil ate 11 anos' } }] }), ''); // so a lista de horarios
  assert.equal(ag.bvTrocaServico('adulto', null), '');
  console.log('graces.test.js onda 3 de 16/12 (transferencias evitaveis) ok');
}

// Proxima pessoa nao remarca a anterior (TESTE, 16/12, 7 de 7): duas criancas, uma de cada vez. Marcada a 1a (18:00 com o Kiel), "agora a
// outra criança, com o mesmo barbeiro, logo depois desse horário" buscava com o agendamento da 1a: a oferta saia como remarcacao dela
// (marca `rec`), o toque ia a reagendar e o sim tirava a 1a do horario, com a 2a sem marcar. Revisao de 17/12: na duvida, a proxima
// pessoa (o menos danoso); remarcacao so com mudanca dita, nao negada, que a prova forte da proxima pessoa so cede ao verbo forte.
{
  const ag = require('../workflows/shared/agente.js');
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', D = '2026-12-17', INF = 'Corte Infantil ate 11 anos', AGORA = Date.parse(`${D}T14:30:00Z`);
  const c = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3, confirmaAteDias: 3, recusaJanelaMin: 120, graces: { outro_dia_dias: 3 } };
  const k1 = { idAgenda: 'k1', idServico: 'sv-inf', servico: INF, horaInicio: `${D}T18:00:00`, idProfissional: 'kiel' };
  const PS = { pedidas: 2, marcadas: 1, feitos: ['r1'], inicios: [`${D}T18:00`] };
  const ped = (extra = {}, a = {}) => ({ idCliente: 'c1', cliente_nome: 'Ana', identificado: true, futuros: [{ ...k1, fim: '18:40', ...a }], agendamentos: [{ ...k1, opcao_id: '1', profissional: 'Kiel', ...a }],
    servicos_vistos: [{ id: 's1', idServico: 'sv-inf', nome: INF }, { id: 's2', idServico: 'sv-ad', nome: 'Cabelo adulto' }], pessoas: PS, ...extra });
  const ent = (o) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', sinais: IDADE, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const FALA = 'agora a outra criança, com o mesmo barbeiro, logo depois desse horário';
  const HS = ['12:40', '17:20', '18:40', '19:20'];
  const grade = (hs = HS) => (q) => (q.path === '/agenda/horarios' ? ok({ horarios: [] }) : ok({ minutos: 40, horarios: hs }));
  const busca = (o, pedido = ped(), hs = HS) => {
    let x = g.bvGPlano(ent({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', texto_cliente: FALA, id_opcao_servico: 's1', ...o }), { opcoes: {}, pedido, dia: {}, agora_ms: AGORA }, c);
    while (!x.final) x = g.bvGPasso(x.st, x.reqs.map(grade(hs)), c);
    return x.final;
  };
  const MARCA = { idAgenda: 'k1', inicio: `${D}T18:00` };
  const itens = (f) => ((f.efeitos.opcoes || {}).itens || []);
  const recs = (f) => itens(f).map((x) => x.valor.rec);
  const novo = (f, horas) => assert.deepEqual(itens(f).map((x) => [x.rotulo, x.valor.apelido, x.valor.rec]), horas.map((h) => [h, 'Kiel', undefined]));
  // a saida da busca com o id da 1a: proxima (oferta nova do Kiel, sem `rec`) ou remarcar (toda a oferta com a marca da 1a)
  const saida = (t, pd = ped()) => {
    const r = recs(busca({ texto_cliente: t }, pd));
    assert.ok(r.length && (r.every((x) => x === undefined) || r.every((x) => JSON.stringify(x) === JSON.stringify(MARCA))), `${t} ${JSON.stringify(r)}`);
    return r[0] ? 'remarcar' : 'proxima';
  };
  const TABELA = {
    proxima: [FALA, 'a outra também com ele', 'marca o outro na sequência', 'a outra criança passa aí logo depois', 'minha esposa passa com a outra criança em seguida',
      'depois do jogo, a outra criança', 'na verdade a outra criança, logo depois, o mesmo corte', 'vou me atrasar um pouco, mas a outra criança logo depois', 'agora a segunda criança', 'a próxima logo depois',
      'pode ser às 19h', 'e o meu irmão logo depois', 'o do meu filho logo em seguida', 'e o meu filho também, logo depois', 'agora o pequeno, depois do dele', 'e o caçula?', // sem prova: o menos danoso
      'não, mudar não', 'não, não é pra mudar, é pra outra criança', 'é pra outra, não muda nada', 'agora o menino, depois do jogo', 'sim', 'a da Maria',
      'coloca o meu irmão logo depois', 'bota o meu filho logo em seguida', 'deixa o meu irmão pra logo depois', 'e o dela? logo depois', // a sequencia dita vence a mudanca fraca
      'e o meu irmão, qual o próximo horário livre?', 'pode marcar o meu irmão no próximo horário', 'o próximo que tiver pro meu filho', 'pode ser a próxima vaga pro meu filho',
      'agora o Pedro, no próximo horário livre', 'agora a Maria, a próxima vaga com ele', 'e o João, o próximo que tiver', 'o da menina pode ser o próximo que tiver',
      'pode ser a próxima disponível pra menina?', 'agora marca o dela, mesmo barbeiro'],
    remarcar: ['altera o horário da criança pra 19h', 'atrasa o do meu filho', 'bota a da menina pras 19', 'deixa o do meu filho pra 19h', 'o do meu filho pode ser mais cedo?',
      'na verdade o do meu filho às 19h', 'em vez das 18 faz 19h pro menino', 'coloca o menino às 19h', 'quero outro horário pro meu filho', 'meu filho não pode às 18, tem mais tarde?',
      'muda a dela pras 19h', 'passa a primeira pra mais tarde', 'dá pra adiantar o dele?', 'remarca o do meu filho', 'empurra mais uma hora o da menina', 'tem mais um horário pra menina, mais tarde?',
      'joga o do meu filho mais uma hora pra frente', 'Quero remarcar o horário do meu filho', 'não pode às 18, tem mais tarde?', 'remarca a outra criança', // verbo forte vence a prova
      'joga o dela pro próximo livre', 'passa a dela pras 19h', 'não consigo, muda pra 19h', 'nao da, passa o dela pras 19'], // a negacao para na pontuacao
  };
  for (const [esperado, falas] of Object.entries(TABELA)) for (const t of falas) assert.equal(saida(t), esperado, t);

  // 1) proxima: mesmo barbeiro, a partir do fim da 1a (18:40) com a sequencia dita; o toque vai a agendar e a proposta e um agendamento novo
  let f = busca({});
  novo(f, ['18:40', '19:20']);
  assert.deepEqual([itens(f)[0].valor.idServico, f.efeitos.pedido.busca.outra_pessoa, /\|1\|/.test(f.efeitos.pedido.busca.chave)], ['sv-inf', true, false]); // a chave nao leva o agendamento
  const of = f.efeitos.opcoes, it = of.itens[0];
  assert.equal(ag.bvFerrEscolha(it), 'agendar com');
  assert.match(ag.bvEscolhaNaLista([{ tipo: 'texto', conteudo: '18:40' }], of, `${it.id}@x`).linha, /Chame agendar com id_opcao_horario 1 neste turno/);
  const pr = semPacote(g.bvGPlano(ent({ operacao: 'agendar', turno_id: T1, id_opcao_horario: it.id, texto_cliente: '18:40' }), { opcoes: of, pedido: { ...ped(), ...f.efeitos.pedido }, dia: { agendados: 1 }, agora_ms: AGORA }, c)).final;
  assert.deepEqual([pr.efeitos.proposta_nova.acao, pr.efeitos.proposta_nova.dados.hora, pr.efeitos.proposta_nova.dados.antigo], ['agendar', '18:40', undefined]);
  // o sim conta a 2a pessoa: completa, sem aviso, e o inicio dela entra na conta
  const fimW = (estado) => ({ final: { resultado: { ok: true }, efeitos: { proposta_upd: { id: 'p', estado } } } });
  const stW = (pessoas, proposta) => ({ in: { operacao: proposta.acao, turno_id: T2, sinais: {} }, ctx: { pedido: { pessoas } }, meta: { op: 'x', proposta } });
  const sim = g.bvgPessoasFalta(fimW('executada'), stW(PS, { acao: 'agendar', dados: { data: D, hora: '18:40', resumo: 'r2' } })).final;
  assert.deepEqual([sim.resultado.falta_pessoas, sim.efeitos.pedido.pessoas], [undefined, { pedidas: 2, marcadas: 2, feitos: ['r1', 'r2'], inicios: [`${D}T18:00`, `${D}T18:40`] }]);
  // o servico da proxima pessoa nunca e herdado: sem servico informado, nada e buscado, e a orientacao leva o a_partir da sequencia dita
  for (const [t, ap] of [[FALA, ' e a_partir 18:40'], ['a outra também com ele', ''], ['na verdade a outra criança, logo depois, o mesmo corte', ' e a_partir 18:40']]) {
    const p = g.bvGPlano(ent({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', texto_cliente: t }), { opcoes: {}, pedido: ped(), dia: {}, agora_ms: AGORA }, c);
    assert.deepEqual([p.reqs, p.final.resultado.code, (p.final.efeitos.pedido || {}).pessoas], [undefined, 'servico_nao_escolhido', undefined], t);
    assert.equal(p.final.resultado.orientacao, `o serviço de quem falta marcar não foi dito: pergunte qual é o dele (listar_servicos, pela idade) e chame horarios_livres de novo com o mesmo id_opcao_agendamento e o id_opcao_servico${ap}`, t);
  }
  // a resposta ("corte infantil") com o a_partir devolvido mantem a sequencia, sem `rec`, e o "Outro dia com ele" nao o leva
  novo(busca({ texto_cliente: 'corte infantil', a_partir: '18:40' }), ['18:40', '19:20']);
  f = busca({ texto_cliente: 'corte infantil', a_partir: '18:40' }, ped({ barbeiro: { idProfissional: 'kiel', apelido: 'Kiel' } }), ['12:40', '17:20']);
  assert.equal(itens(f).find((x) => x.valor.acao === 'outro_dia').valor.a_partir, null);
  // hora minima so com a sequencia dita: hora ou periodo dito vale o dito; "depois do jogo/almoço" e sem sequencia, o dia todo
  novo(busca({ texto_cliente: 'a outra criança, à tarde', periodo: 'tarde' }), ['12:40', '17:20']);
  novo(busca({ periodo: 'tarde' }), ['12:40', '17:20']);
  f = busca({ hora: '17:20' });
  assert.deepEqual([recs(f), /^o horário pedido está livre: chame agendar com id_opcao_horario /.test(f.resultado.orientacao)], [[undefined], true]);
  for (const t of ['depois do jogo, a outra criança', 'agora a outra criança, depois do almoço', 'a outra também com ele', 'agora a segunda criança']) novo(busca({ texto_cliente: t }), HS);
  for (const t of ['marca o outro na sequência', 'a próxima logo depois', 'e a outra criança logo dps']) novo(busca({ texto_cliente: t }), ['18:40', '19:20']);
  // em outro dia, sem hora minima; com outro servico em outro dia e agendamento novo (nao e servico_diferente)
  novo(busca({ data: '2026-12-18' }), HS);
  const pOutro = g.bvGPlano(ent({ operacao: 'horarios_livres', data: '2026-12-18', id_opcao_agendamento: '1', texto_cliente: 'e o outro menino, com ele', id_opcao_servico: 's2' }), { opcoes: {}, pedido: ped(), dia: {}, agora_ms: AGORA }, c);
  assert.deepEqual(pOutro.reqs.map((q) => [q.path, q.qs.idServico, q.qs.idProfissional, q.qs.data]), [['/agenda/horarios-livres', 'sv-ad', 'kiel', '2026-12-18'], ['/agenda/horarios', 'sv-ad', 'kiel', '2026-12-18']]);
  // "Outro dia com ele" nao leva a hora minima do fim da 1a ("Ver outros barbeiros", no mesmo dia, leva)
  f = busca({}, ped({ barbeiro: { idProfissional: 'kiel', apelido: 'Kiel' } }), ['12:40', '17:20']);
  assert.deepEqual(itens(f).filter((x) => x.valor.acao).map((x) => [x.rotulo, x.valor.a_partir, x.valor.ag]), [['Outro horário no dia', undefined, undefined], ['Outro dia com ele', null, null], ['Ver outros barbeiros', '18:40', null]]);

  // 2) com outro servico informado e sem mudanca dita, a proxima pessoa: o mesmo barbeiro, o servico dela
  const pMais = g.bvGPlano(ent({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', texto_cliente: 'pode ser às 19h', id_opcao_servico: 's2' }), { opcoes: {}, pedido: ped(), dia: {}, agora_ms: AGORA }, c);
  assert.deepEqual(pMais.reqs.map((q) => [q.qs.idServico, q.qs.idProfissional]), [['sv-ad', 'kiel'], ['sv-ad', 'kiel']]);
  // "muda a dela para as 19h", logo depois de marcar a 1a: remarcacao, e a hora livre manda o reagendar
  f = busca({ texto_cliente: 'muda a dela para as 19h', hora: '19:20' });
  assert.deepEqual([recs(f)[0], /chame reagendar com id_opcao_agendamento 1 /.test(f.resultado.orientacao)], [MARCA, true]);

  // 3) fora da base, como antes (remarcacao): ninguem faltando, agendamento de antes desta conversa, conta sem inicios
  for (const pd of [ped({ pessoas: { pedidas: 2, marcadas: 2, feitos: ['r1', 'r2'], inicios: [`${D}T18:00`, `${D}T18:40`] } }), ped({ pessoas: { ...PS, inicios: [`${D}T10:00`] } }), ped({ pessoas: { pedidas: 2, marcadas: 1, feitos: ['r1'] } }), ped({ pessoas: undefined })]) {
    for (const t of [FALA, 'pode ser às 19h']) assert.deepEqual(recs(busca({ texto_cliente: t }, pd))[0], MARCA, `${t} ${JSON.stringify(pd.pessoas)}`);
  }
  // a recusa do lembrete (`rec`) segue a remarcacao do recusado, mesmo com a fala da proxima pessoa
  const recusa = { idAgenda: 'k1', inicio: `${D}T18:00:00`, servico: INF, barbeiro: 'Kiel', idProfissional: 'kiel', idCliente: 'c1', em: `${D}T14:22:00Z` };
  f = busca({ id_opcao_agendamento: 'rec', id_opcao_servico: undefined }, ped({ confirmacao_recusada: recusa }));
  assert.deepEqual([recs(f)[0], itens(f).length], [MARCA, 4]);
  // clausula petrea: o agendamento de referencia com o barbeiro so da equipe encaminha antes de tudo
  for (const t of [FALA, 'pode ser às 19h']) {
    const pj = g.bvGPlano(ent({ operacao: 'horarios_livres', data: D, id_opcao_agendamento: '1', texto_cliente: t, id_opcao_servico: 's1' }), { opcoes: {}, pedido: ped({}, { idProfissional: JAY, profissional: 'Jayme' }), dia: {}, agora_ms: AGORA }, c);
    assert.deepEqual([pj.reqs, pj.final.resultado.code, pj.final.efeitos.pedido.handoff, pj.final.efeitos.falha.motivo], [undefined, 'encaminhar_equipe', true, 'encaminhar_equipe|barbeiro_humano'], t);
    assert.ok(!JSON.stringify(pj.final.resultado).includes('Jayme'));
  }
  // inicios acompanha a remarcacao (e a troca) da 1a antes da 2a; a referencia remarcada segue valendo; outro agendamento nao mexe
  const mov = (acao, dados) => g.bvgPessoasFalta(fimW('executada'), stW(PS, { acao, dados })).final.efeitos.pedido;
  assert.deepEqual(mov('reagendar', { horaInicio: `${D}T18:00:00`, data: D, hora: '19:20' }).pessoas.inicios, [`${D}T19:20`]);
  assert.deepEqual(mov('trocar_servico', { antigo: { horaInicio: `${D}T18:00:00` }, data: D, hora: '17:20' }).pessoas.inicios, [`${D}T17:20`]);
  assert.equal(mov('reagendar', { horaInicio: `${D}T10:00:00`, data: D, hora: '19:20' }), undefined);
  const k1b = { ...k1, horaInicio: `${D}T19:20:00` };
  novo(busca({}, ped({ futuros: [{ ...k1b, fim: '20:00' }], agendamentos: [{ ...k1b, opcao_id: '1', profissional: 'Kiel' }], pessoas: { ...PS, inicios: [`${D}T19:20`] } }), ['12:40', '20:00', '20:40']), ['20:00', '20:40']);
  // os derivados da fala nao entram de fora
  for (const k of ['muda_dita', 'depois_dito']) assert.equal(g.bvGNormalizar({ ...base, operacao: 'horarios_livres', data: D, [k]: true }, cfg).resultado.code, 'campo_desconhecido', k);
  for (const [t, d] of [[FALA, true], ['em seguida', true], ['na sequência dele', true], ['após o dele', true], ['logo após', true], ['e o menino logo dps', true], ['depois do horário dela', true],
    ['depois das 19', false], ['depois do almoço', false], ['logo depois do almoço', false], ['dps da escola', false], ['depois do trabalho', false], ['a outra criança', false]]) {
    assert.equal(!!entrada({ operacao: 'horarios_livres', data: D, texto_cliente: t }).depois_dito, d, t);
  }
  console.log('graces.test.js proxima pessoa nao remarca a anterior ok');
}

// ---- Barbeiro de costume por faixa (owner, 17/12/2026, D1 a D6 e os defeitos 1 a 5) ----
// O de costume e quem mais atendeu nos ultimos 5 CORTES da faixa (adulto, ou crianca e adolescente), nao nas ultimas visitas; vale para
// qualquer servico que ele faca (o proximo do ranking, se nao faz). O servico proposto e o da visita do ultimo corte.
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e';
  const SV = { CA: ['046519b1-e111-44b4-8779-3e64366f9d8f', 'corte adulto'], CA2: ['0d71f168-7bc7-46b2-b1fc-f1bee4a7c81c', 'corte adulto 2º vez'], BD: ['23f2faf7-e848-45e3-b822-ef16af69a2df', 'barba design'],
    CI: ['e11a4ebe-3564-4846-9ede-f1de686db806', 'Corte Infantil ate 11 anos'], OR: ['d3242c9e-7aed-49c3-aaab-9d0e43fa199a', 'DEPILAÇÃO DE ORELHA'], CM2: ['e47a1677-042c-4bf6-bfa7-000000000002', 'corte com maquina simples 2º vez'] };
  const NOMES = { P: 'Pedro Henrique ', K: 'Kiel', B: 'Black', R: 'Rodrigo ', J: 'jayme ', T: 'ZZ TESTE', M: 'Murilo Silva Brito' }, IDS = { P: 'bp', K: 'bk', B: 'bb', R: 'br', J: JAY, T: TESTE, M: 'bm' };
  const cj = { ...cfg, humanos: [{ id: JAY, nome: 'Jayme' }], habitual: { visitas: 5 } };
  // uma visita (dia de novembro, da mais recente para a mais antiga) com pares [servico, barbeiro]; o nome pode vir pronto no par
  const v = (d, ...ls) => ls.map(([s, b, nome]) => ({ idComanda: `k${d}`, dataAbertura: `2026-11-${String(d).padStart(2, '0')}T14:00:00`, idServico: SV[s][0], descricaoServico: nome || SV[s][1], idProfissional: IDS[b], profissional: NOMES[b] }));
  const CAT = ok(['CA', 'CA2', 'BD', 'CI', 'OR', 'CM2'].filter((k) => k !== 'CM2').map((k) => ({ idServico: SV[k][0], descricaoAgenda: SV[k][1], valorPadrao: 85, tempoPadrao: 40, ativo: true })));
  const quem = (letras) => ok(letras.split('').map((b) => ({ idProfissional: IDS[b], apelido: NOMES[b] })));
  const PED = { idCliente: 'c1', cliente_nome: 'Ana', identificado: true, cliente_sem_cadastro: false };
  // identificacao pelo historico, ate o fim: faz[idServico] = quem faz (letras; padrao: todos, o Jayme e o de teste inclusive)
  const ident = (vs, faz = {}, c = cj, pedido = {}) => {
    const log = [];
    let r = g.bvGPasso({ in: entrada({ operacao: 'identificar_cliente' }), ctx: { pedido, opcoes: {} }, meta: { op: 'identificar_cliente', etapa: 'hist', ped: PED } }, [ok(vs.flat()), ok([])], c);
    while (r.reqs) { log.push(r.reqs.length); r = g.bvGPasso(r.st, r.reqs.map((q) => (q.path === '/agenda/servicos' ? CAT : quem(faz[q.qs.idServico] || 'PKBRJT'))), c); }
    return { u: r.final.efeitos.pedido.ultimo, m: r.final.resultado.ultimo, f: r.final, log };
  };
  const ap = (x) => (x && x.barbeiro ? x.barbeiro.apelido : null);

  // D2: so cortes contam. A5 (PROD): barbas com o Rodrigo no meio nao tiram o Pedro
  let x = ident([v(20, ['CA', 'P']), v(19, ['BD', 'R']), v(18, ['BD', 'R']), v(17, ['BD', 'R']), v(16, ['CA', 'P'])]);
  assert.deepEqual([x.u.servico.nome, ap(x.u), x.u.rank], ['corte adulto', 'Pedro Henrique', ['bp']]);
  assert.deepEqual(x.m, { servico: 'corte adulto', barbeiro: 'Pedro Henrique' }); // ao modelo: so nomes
  // a janela e de 5 visitas COM corte (pula as de barba): Kiel 3, Black 2; os 3 cortes antigos do Pedro ficam fora
  x = ident([v(20, ['CA', 'K']), v(19, ['BD', 'P']), v(18, ['CA', 'K']), v(17, ['BD', 'P']), v(16, ['CA', 'B']), v(15, ['CA', 'B']), v(14, ['CA', 'K']), v(13, ['CA', 'P']), v(12, ['CA', 'P']), v(11, ['CA', 'P'])]);
  assert.deepEqual([ap(x.u), x.u.rank], ['Kiel', ['bk', 'bb']]);
  // D4 (A4): a ultima visita foi so a barba com o Rodrigo -> o servico e o do ultimo corte, com o Pedro
  x = ident([v(20, ['BD', 'R']), v(19, ['CA', 'P']), v(18, ['CA', 'P'])]);
  assert.deepEqual(x.m, { servico: 'corte adulto', barbeiro: 'Pedro Henrique' });
  // empate (1 a 1, a barba no meio nao desempata): o mais recente
  assert.equal(ap(ident([v(20, ['CA', 'B']), v(19, ['BD', 'K']), v(18, ['CA', 'P'])]).u), 'Black');
  // o barbeiro de teste nao ocupa vaga (fora do contato liberado): sem ele, Kiel 3 x Pedro 2
  assert.equal(ap(ident([v(20, ['CA', 'T']), v(19, ['CA', 'T']), v(18, ['CA', 'K']), v(17, ['CA', 'P']), v(16, ['CA', 'P']), v(15, ['CA', 'K']), v(14, ['CA', 'K'])]).u), 'Kiel');
  // L1: quem so faz barba aqui segue com as visitas adultas (como antes de 17/12)
  assert.deepEqual(ident([v(20, ['BD', 'R']), v(19, ['BD', 'R'])]).m, { servico: 'barba design', barbeiro: 'Rodrigo' });
  // quem saiu da loja (nao esta em /servicos/profissionais): o seguinte do ranking
  assert.equal(ap(ident([v(20, ['CA', 'M']), v(19, ['CA', 'M']), v(18, ['CA', 'P'])], { [SV.CA[0]]: 'PKBR' }).u), 'Pedro Henrique');
  // o Jayme nunca entra no ranking (o mais frequente, sem marcar: a ultima visita adulta foi com o Pedro)
  assert.deepEqual(ident([v(20, ['CA', 'P']), v(19, ['CA', 'J']), v(18, ['CA', 'J']), v(17, ['CA', 'J'])]).u.rank, ['bp']);

  // Defeito 2: "2a vez" e o servico base, pelo nome; o barbeiro fica. Sem base no catalogo, fica so o barbeiro
  x = ident([v(20, ['CA2', 'P'])]);
  assert.deepEqual([x.u.servico.idServico, x.m], [SV.CA[0], { servico: 'corte adulto', barbeiro: 'Pedro Henrique' }]);
  x = ident([v(20, ['CM2', 'P'])]);
  assert.deepEqual([x.u.servico, x.m, x.u.rank], [undefined, { barbeiro: 'Pedro Henrique' }, ['bp']]);
  // Defeito 1 e D4: corte + barba na visita do ultimo corte -> os nomes e o barbeiro; o corte do filho no mesmo dia fica fora (faixa)
  x = ident([v(20, ['CA', 'P'], ['BD', 'P'], ['CI', 'B']), v(19, ['CA', 'P'])]);
  assert.deepEqual(x.m, { servicos: ['corte adulto', 'barba design'], barbeiro: 'Pedro Henrique', crianca: { barbeiro: 'Black' } });
  assert.deepEqual(x.log, [3]); // um estagio de conferencia, em paralelo: catalogo, quem faz o corte e quem faz o infantil
  // S6: "2a vez" fora do padrao (indice, largura, acento) sai do nome que vai ao modelo
  x = ident([v(20, ['CA2', 'P', 'corte adulto 2ᵃ vez'], ['BD', 'P', 'barba design ２ª VÉZ'])]);
  assert.deepEqual(x.m.servicos, ['corte adulto', 'barba design']);
  assert.ok(!JSON.stringify(x.m).match(/vez/i));

  // D3: faixas separadas (A5b: o pai com o Pedro, o filho com o Black, no mesmo cadastro)
  x = ident([v(20, ['CA', 'P']), v(19, ['CI', 'B']), v(18, ['CI', 'B']), v(17, ['CA', 'P']), v(16, ['CI', 'B'])]);
  assert.deepEqual([ap(x.u), x.u.idade.rank, ap(x.u.idade), x.m.crianca], ['Pedro Henrique', ['bb'], 'Black', { barbeiro: 'Black' }]);
  // S5: o de costume das criancas e conferido na loja: quem saiu nao e proposto, e o nome e o apelido da loja, nunca o de registro
  x = ident([v(20, ['CA', 'P']), v(19, ['CI', 'M']), v(18, ['CI', 'M']), v(17, ['CI', 'B'])], { [SV.CI[0]]: 'PKBR' });
  assert.deepEqual([x.u.idade.rank, x.m.crianca, x.log], [['bm', 'bb'], { barbeiro: 'Black' }, [3]]);
  assert.ok(!JSON.stringify(x.m).includes('Murilo'));
  assert.equal(ident([v(20, ['CA', 'P']), v(19, ['CI', 'M'])], { [SV.CI[0]]: 'PKBR' }).m.crianca, undefined); // so quem saiu: sem barbeiro das criancas
  // D6: o Jayme no topo das criancas -> idade.humano, sem nome ao modelo e sem a terceira consulta
  x = ident([v(20, ['CA', 'P']), v(19, ['CI', 'J']), v(18, ['CI', 'J'])]);
  assert.deepEqual([x.u.idade.humano, x.m, x.log], ['Jayme', { servico: 'corte adulto', barbeiro: 'Pedro Henrique', crianca: { equipe: true } }, [2]]);
  // P3: cadastro so com cortes de crianca e o da propria crianca: as visitas dela fazem o papel das do titular (e a marca da equipe tambem)
  assert.deepEqual(ident([v(20, ['CI', 'B']), v(19, ['CI', 'B'])]).m.servico, 'Corte Infantil ate 11 anos');
  assert.deepEqual(ident([v(20, ['CI', 'J']), v(19, ['CI', 'B'])]).u, { humano: 'Jayme' });
  assert.deepEqual(ident([v(20, ['CI', 'B']), v(19, ['CI', 'J']), v(18, ['CI', 'J'])]).u, { humano: 'Jayme' }); // RC2: o Jayme no topo do ranking dela, fora da ultima visita

  // Defeito 5, S7, S8, P4: o historico que falha grava { reler } com o registro curto; as marcas ja lidas do mesmo cadastro ficam
  const hist500 = (pedido, meta = {}) => g.bvGPasso({ in: entrada({ operacao: 'identificar_cliente' }), ctx: { pedido, opcoes: {} }, meta: { op: 'identificar_cliente', etapa: 'hist', ped: PED, ...meta } }, [resp(500, {}), ok([])], cj).final;
  let f = hist500({});
  assert.deepEqual([f.efeitos.pedido.ultimo, f.resultado.ultimo, f.efeitos.falha.motivo, f.efeitos.falha.code, f.efeitos.falha.status], [{ reler: true }, undefined, 'graces|historico', 'HTTP_500', 500]);
  assert.ok(!JSON.stringify(f.efeitos.falha).includes('Ana'));
  f = hist500({ idCliente: 'c1', ultimo: { humano: 'Jayme', rank: [] } });
  assert.deepEqual(f.efeitos.pedido.ultimo, { reler: true, humano: 'Jayme' }); // fail-closed: o cliente do Jayme segue barrado
  assert.deepEqual(hist500({ idCliente: 'c1', ultimo: { rank: ['bp'], idade: { rank: [], humano: 'Jayme' } } }).efeitos.pedido.ultimo, { reler: true, idade: { humano: 'Jayme' } });
  assert.deepEqual(hist500({ idCliente: 'outro', ultimo: { humano: 'Jayme' } }).efeitos.pedido.ultimo, { reler: true }); // marca de outro cadastro nao vale
  // a releitura (turno seguinte) le so o historico e a agenda do cadastro do pedido, sem a busca por celular; falhando de novo, nao volta
  p = g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), { pedido: { ...PED, ultimo: { reler: true } }, opcoes: {} }, cj);
  assert.deepEqual([p.reqs.map((q) => [q.path, q.qs.idCliente]), p.st.meta.releu], [[['/agenda/historico', 'c1'], ['/agenda/agendamentos', 'c1']], true]);
  assert.deepEqual(g.bvGPasso(p.st, [resp(500, {}), ok([])], cj).final.efeitos.pedido.ultimo, null);
  assert.deepEqual(hist500({ idCliente: 'c1', ultimo: { reler: true, humano: 'Jayme' } }, { releu: true }).efeitos.pedido.ultimo, { humano: 'Jayme' });
  assert.equal(g.bvGPlano(entrada({ operacao: 'identificar_cliente' }), { pedido: { ...PED, ultimo: null }, opcoes: {} }, cj).reqs[0].path, '/agenda/clientes'); // sem a marca: como sempre

  // Busca (D1): precedencia escolhido > agendamento > de costume; o de costume em qualquer servico; ninguem do ranking faz: recusa sem "qualquer"
  const svs = [{ id: 'sa', idServico: SV.CA[0], nome: 'corte adulto' }, { id: 'sb', idServico: SV.BD[0], nome: 'barba design' }, { id: 'si', idServico: SV.CI[0], nome: 'Corte Infantil ate 11 anos' }];
  const ULT = { rank: ['bp', 'bk'], servico: { idServico: SV.CA[0], nome: 'corte adulto', opcao_id: 'ult' }, barbeiro: { idProfissional: 'bp', apelido: 'Pedro Henrique' } };
  const busca = (o, pedido = {}, c = cj) => g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-12-21', ...o }), { pedido: { ...PED, servicos_vistos: svs, ultimo: ULT, ...pedido }, opcoes: {} }, c);
  const quemBusca = (r) => r.reqs.filter((q) => q.qs.idProfissional).map((q) => q.qs.idProfissional);
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'sa' })), ['bp', 'bp']); // o do ultimo corte: sem consulta a mais
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'sa' }, { barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } })), ['bk', 'bk']); // o escolhido vence
  p = busca({ id_opcao_servico: 'sb' }); // outro servico: um estagio le quem faz; o Pedro nao faz a barba -> o Kiel, o proximo do ranking
  assert.deepEqual(p.reqs.map((q) => q.path), ['/servicos/profissionais']);
  assert.deepEqual(quemBusca(g.bvGPasso(p.st, [quem('KBR')], cj)), ['bk', 'bk']);
  r = g.bvGPasso(p.st, [quem('BR')], cj).final; // ninguem do ranking faz
  assert.deepEqual([r.resultado.code, /qualquer/.test(r.resultado.orientacao)], ['barbeiro_nao_escolhido', false]);
  // os barbeiros deste servico ja listados na conversa: sem consulta
  const listados = { servico: { idServico: SV.BD[0], nome: 'barba design', opcao_id: 'sb' }, barbeiros: [{ opcao_id: '1', idProfissional: 'bk', apelido: 'Kiel' }, { opcao_id: '2', idProfissional: 'bb', apelido: 'Black' }] };
  assert.deepEqual(quemBusca(busca({}, listados)), ['bk', 'bk']);
  assert.equal(busca({ id_opcao_servico: 'sb' }, { ultimo: { ...ULT, rank: [], barbeiro: null } }).final.resultado.orientacao, 'pergunte com qual barbeiro, mandando a lista (listar_barbeiros)');
  // R88 (TESTE, 18/12): o corte infantil da busca da crianca nao e herdado pelo pedido do proprio cliente; com a crianca na fala, segue
  const CIs = { idServico: SV.CI[0], nome: 'Corte Infantil ate 11 anos', opcao_id: 'si' };
  r = busca({ texto_cliente: 'E pra mim também, no sábado de manhã', sinais: IDADE }, { servico: CIs });
  assert.deepEqual([r.reqs, r.final.resultado.code, /\(ult\)/.test(r.final.resultado.orientacao)], [undefined, 'servico_nao_escolhido', true]);
  r = busca({ texto_cliente: 'e no sábado pro meu filho', sinais: IDADE }, { servico: CIs }); // segue para a busca (aqui sem o de costume das criancas: pede o barbeiro)
  assert.equal((r.final || { resultado: {} }).resultado.code, 'barbeiro_nao_escolhido');
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', texto_cliente: 'E pra mim também, no sábado de manhã' }, { servico: CIs })), ['bp', 'bp']);
  assert.equal(busca({ sinais: IDADE }, { servico: CIs }).final.resultado.code, 'barbeiro_nao_escolhido'); // sem a fala do turno (fora do fluxo): como antes
  // R88: o barbeiro escolhido para a crianca nao vale no pedido adulto (vale o de costume dele); na mesma faixa, segue valendo
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult' }, { servico: CIs, barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } })), ['bp', 'bp']);
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'si', sinais: IDADE }, { servico: CIs, barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } })), ['bk', 'bk']);
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'sb' }, { servico: { idServico: SV.CA[0], nome: 'corte adulto', opcao_id: 'sa' }, barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } })), ['bk', 'bk']);
  // R18 (18/12): o barbeiro que o cliente pediu pelo nome na sessao vale tambem na outra faixa; a fala vem do fluxo (sinais.falas)
  const KIEL = { servico: CIs, barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } }, falas = (...f) => JSON.stringify({ falas: f });
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: falas('Vocês atendem criança?', 'O Kiel tem?', 'corte adulto') }, KIEL)), ['bk', 'bk']);
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: falas('o kiel tem horario?') }, { ...KIEL, barbeiro: { idProfissional: 'bk', apelido: 'Kiel Souza ' } })), ['bk', 'bk']); // o primeiro nome do apelido
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: falas('O Ezequiel tem?') }, { ...KIEL, barbeiros: [{ opcao_id: '1', idProfissional: 'bk', apelido: 'Kiel', tambem_chamado: 'Ezequiel' }] })), ['bk', 'bk']);
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: falas('Quero marcar o corte do meu filho de 8 anos', 'E pra mim também') }, KIEL)), ['bp', 'bp']); // R88: sem o nome, o de costume
  // revisao 18/12 (D1): o barbeiro do horario tocado para a proxima pessoa (marca `tocado`, de pessoas.proximos) vale na outra faixa sem o nome
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: falas('Quero marcar o corte do meu filho de 8 anos', 'E pra mim também') }, { ...KIEL, barbeiro: { ...KIEL.barbeiro, tocado: true } })), ['bk', 'bk']);
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: falas('O Kielzinho tem?') }, KIEL)), ['bp', 'bp']); // palavra inteira
  assert.deepEqual(quemBusca(busca({ id_opcao_servico: 'ult', sinais: '{"falas":"O Kiel tem?"}' }, KIEL)), ['bp', 'bp']); // falas fora do formato: como sem fala

  // D6 e S1: a crianca do cadastro com a equipe -> o pedido de crianca vai para a equipe, sem consulta, em todos os caminhos
  const EQ = { ...ULT, idade: { rank: [], humano: 'Jayme' } }, enc = (r) => r.final && r.final.resultado.code === 'encaminhar_equipe' && !r.reqs;
  assert.ok(enc(busca({ id_opcao_servico: 'si', sinais: IDADE }, { ultimo: EQ })));
  assert.ok(enc(busca({ id_opcao_servico: 'sa', texto_cliente: 'quero um corte adulto pro meu filho' }, { ultimo: EQ }))); // S12: do lado conservador
  // RS3 (revisao): so crianca; o adulto citado segue com o agente
  for (const f of ['corte adulto pro meu enteado', 'é pra minha neta', 'corte do menino']) assert.ok(enc(busca({ id_opcao_servico: 'sa', texto_cliente: f }, { ultimo: EQ })), f);
  for (const f of ['corte pro meu marido amanhã', 'é pra minha esposa']) assert.ok(busca({ id_opcao_servico: 'sa', texto_cliente: f }, { ultimo: EQ }).reqs, f);
  // p6 (revisao): o filho dito num turno vale no seguinte, pela fala da sessao (sinais.falas, do fluxo) ou pela busca anterior (busca.crianca)
  assert.ok(enc(busca({ id_opcao_servico: 'sa', texto_cliente: 'pode ser amanhã às 10', sinais: JSON.stringify({ falas: ['quero um corte adulto pro meu filho', 'pode ser amanhã às 10'] }) }, { ultimo: EQ })));
  assert.ok(enc(busca({ id_opcao_servico: 'sa', texto_cliente: 'pode ser amanhã às 10' }, { ultimo: EQ, busca: { crianca: true } })));
  assert.ok(busca({ id_opcao_servico: 'sa', texto_cliente: 'pode ser amanhã às 10' }, { ultimo: EQ }).reqs);
  // RC4 (revisao): pai e filho na mesma sequencia: o ranking adulto; o das criancas so quando todos os servicos sao de idade
  const CR = { ...ULT, idade: { rank: ['bb'], barbeiro: { idProfissional: 'bb', apelido: 'Black' } } };
  assert.deepEqual(busca({ id_opcoes_servicos: ['sa', 'si'], sinais: IDADE }, { ultimo: CR }).st.meta.hab, ['bp', 'bk']);
  assert.ok(busca({ id_opcao_servico: 'sa', texto_cliente: 'quero um corte adulto' }, { ultimo: EQ }).reqs); // o titular segue com o agente
  assert.ok(busca({ id_opcao_servico: 'sa', texto_cliente: 'quero um corte adulto pro meu filho' }).reqs); // sem a marca, nada muda
  assert.ok(enc(busca({ id_opcoes_servicos: ['sa', 'si'], sinais: IDADE }, { ultimo: EQ }))); // sequencia
  const modos = { tipo: 'modo_encadeamento', itens: [{ id: '1', rotulo: 'Barbeiros diferentes', valor: 'barbeiros_diferentes' }] };
  const dif = (ultimo) => g.bvGPlano(entrada({ operacao: 'horarios_livres', data: '2026-12-21', id_opcao: '1' }), { pedido: { ...PED, ultimo, servicos: [svs[0], svs[2]] }, opcoes: modos }, cj);
  assert.ok(enc(dif(EQ))); // S1a: "Barbeiros diferentes" nao passava pelo encMesmo
  assert.ok(dif(ULT).reqs);
  // S1b: o toque num horario de Corte Infantil (oferta nascida antes da marca) nao chega ao POST, em PROD liberada; o do adulto segue
  const EM = '2026-12-17T15:00:00.000Z', pc = { ...cj, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, agendamentosMaxDia: 3, confirmaAteDias: 3 };
  const item = (id, idServico, servico) => ({ id, rotulo: '10:00', valor: { data: '2026-12-21', hora: '10:00', idProfissional: 'bk', apelido: 'Kiel', idServico, servico, preco: 65, minutos: 40 } });
  const ofH = { tipo: 'horario', em: EM, completa: true, itens: [item('1', SV.CI[0], SV.CI[1]), item('2', SV.CA[0], SV.CA[1])] };
  const toque = (id, ultimo) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'agendar', id_opcao_horario: id, toque: `${id}@${EM}` }, pc); assert.ok(n.ok); return g.bvGPlano(n.in, { pedido: { ...PED, futuros: [], ultimo }, opcoes: ofH, dia: { agendados: 0 } }, pc); };
  r = toque('1', EQ);
  assert.deepEqual([r.reqs, r.final.resultado.code, r.final.resultado.motivo], [undefined, 'encaminhar_equipe', 'barbeiro_humano']);
  assert.ok(toque('2', EQ).reqs); // o corte do titular segue
  assert.ok(toque('1', ULT).reqs); // sem a marca, o infantil segue
  // fase 2: a proposta de Corte Infantil pendente nao e escrita
  const dInf = { idCliente: 'c1', idServico: SV.CI[0], servico: SV.CI[1], idProfissional: 'bk', barbeiro: 'Kiel', data: '2026-12-21', hora: '10:00' };
  const f2c = (ultimo, dados = dInf) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'agendar', proposta_id: T1 }, pc); return g.bvGPlano(n.in, { pedido: { ...PED, ultimo }, opcoes: {}, proposta: { id: T1, acao: 'agendar', dados } }, pc); };
  assert.deepEqual([f2c(EQ).reqs, f2c(EQ).final.resultado.code], [undefined, 'barbeiro_humano']);
  assert.ok(f2c(EQ, { ...dInf, idServico: SV.CA[0], servico: SV.CA[1] }).reqs);
  assert.ok(f2c(ULT).reqs);
  // RS1 (revisao, p1.js): a oferta nasce com o historico por reler (sem a marca) para "corte adulto pro meu filho"; a marca chega na
  // releitura do turno seguinte; o toque e o sim no CORTE ADULTO nao escrevem (a busca guardou crianca). Sem ela, os dois seguem.
  const T3 = '33333333-3333-4333-8333-333333333333', n1 = (o) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', ...o }, pc); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const p1 = g.bvGPlano(n1({ operacao: 'horarios_livres', data: '2026-12-21', id_opcao_servico: 'sa', id_opcao_barbeiro: '1', texto_cliente: 'quero um corte adulto pro meu filho amanha' }),
    { pedido: { ...PED, futuros: [], servicos_vistos: svs, ultimo: { reler: true }, barbeiros: [{ opcao_id: '1', idProfissional: 'bk', apelido: 'Kiel' }] }, opcoes: {} }, pc);
  const r1 = g.bvGPasso(p1.st, p1.reqs.map(() => ok({ minutos: 40, horarios: ['10:00', '10:40'] })), pc).final;
  const of1 = { ...r1.efeitos.opcoes, em: EM }, bus1 = r1.efeitos.pedido.busca, id1 = of1.itens[0].id;
  assert.deepEqual([of1.itens[0].valor.servico, bus1.crianca], ['corte adulto', true]);
  const escritas = (r) => { const log = []; while (r.reqs) { log.push(...r.reqs); r = g.bvGPasso(r.st, r.reqs.map((q) => (q.m === 'POST' ? ok({ sucesso: true, idAgenda: 'novo' }) : q.path === '/agenda/horarios-livres' ? ok({ minutos: 40, horarios: ['10:00'] }) : ok([]))), pc); } return [r.final.resultado.code, log.filter((q) => q.m !== 'GET').length]; };
  const tq1 = (busca) => escritas(g.bvGPlano(n1({ operacao: 'agendar', turno_id: T3, id_opcao_horario: id1, toque: `${id1}@${EM}`, texto_cliente: of1.itens[0].rotulo }), { pedido: { ...PED, futuros: [], ultimo: EQ, busca }, opcoes: of1, dia: { agendados: 0 } }, pc));
  const sim1 = (busca) => escritas(g.bvGPlano(n1({ operacao: 'agendar', turno_id: T3, proposta_id: T1, texto_cliente: 'sim' }), { pedido: { ...PED, futuros: [], ultimo: EQ, busca }, opcoes: {}, proposta: { id: T1, acao: 'agendar', dados: { ...dInf, idServico: SV.CA[0], servico: SV.CA[1], valor: 65, minutos: 40 } } }, pc));
  assert.deepEqual([tq1(bus1), sim1(bus1)], [['encaminhar_equipe', 0], ['barbeiro_humano', 0]]);
  const semFilho = { ...bus1, crianca: undefined };
  assert.ok(tq1(semFilho)[1] > 0 && sim1(semFilho)[1] > 0, JSON.stringify([tq1(semFilho), sim1(semFilho)]));
  // r1 (reconferencia): troca de servico confirmada pelo reagendar, com o filho dito so no turno do sim e sem busca.crianca: nada escreve
  const troca = (fala) => { let s = g.bvGPlano(n1({ operacao: 'reagendar', turno_id: T3, proposta_id: T1, texto_cliente: fala }), { pedido: { ...PED, futuros: [], ultimo: EQ, busca: {} }, opcoes: {},
    proposta: { id: T1, acao: 'trocar_servico', dados: { ...dInf, idServico: SV.CA[0], servico: SV.CA[1], valor: 65, minutos: 40, antigo: { idAgenda: 'g1', horaInicio: '2026-12-21T09:00:00', servico: 'barba design', recorrente: false } } } }, pc);
    const agR = [{ idAgenda: 'g1', horaInicio: '2026-12-21T09:00:00', horaFim: '2026-12-21T09:40:00', idServico: SV.BD[0], descricaoServico: 'barba design', idProfissional: 'bk', profissional: 'Kiel', idCliente: 'c1' }], log = [];
    while (s.reqs) { log.push(...s.reqs); s = g.bvGPasso(s.st, s.reqs.map((q) => (q.m !== 'GET' ? ok({ sucesso: true, idAgenda: 'n' }) : q.path === '/agenda/horarios-livres' ? ok({ minutos: 40, horarios: ['10:00'] }) : q.path === '/agenda/agendamentos' ? ok(agR) : ok([]))), pc); }
    return [s.final.resultado.code, log.filter((q) => q.m !== 'GET').map((q) => q.m)]; };
  assert.deepEqual(troca('sim, é pro meu filho'), ['barbeiro_humano', []]);
  assert.ok(troca('sim').length && troca('sim')[1].includes('POST'), JSON.stringify(troca('sim'))); // sem o filho, a troca grava

  // listar_barbeiros (D1): o de costume da faixa primeiro, marcado, mesmo no fim da fila; a crianca da equipe nao tem de costume (S12)
  const lb = (id, ultimo, faz) => { const pl = g.bvGPlano(entrada({ operacao: 'listar_barbeiros', id_opcao_servico: id }), { pedido: { ...PED, servicos_vistos: svs, ultimo }, opcoes: {}, rodizio: { bp: '2026-12-17T10:00:00Z' } }, cj); return g.bvGPasso(pl.st, [quem(faz)], cj).final.resultado.barbeiros; };
  assert.deepEqual(lb('sa', ULT, 'KBPRJ').slice(0, 2), [{ id: '1', nome: 'Pedro Henrique', de_costume: true }, { id: '2', nome: 'Kiel' }]);
  assert.ok(!lb('si', { ...ULT, idade: { rank: ['bb'], humano: 'Jayme' } }, 'KBPR').some((b) => b.de_costume));
  assert.deepEqual(lb('si', { ...ULT, idade: { rank: ['bb'], barbeiro: { idProfissional: 'bb', apelido: 'Black' } } }, 'KBPR')[0], { id: '1', nome: 'Black', de_costume: true });

  // Sequencia (D1): o de costume e consultado primeiro, sozinho, e nao e "indicado" (a fila nao anda por ele)
  p = busca({ id_opcoes_servicos: ['sa', 'sb'] });
  let s = g.bvGPasso(p.st, [quem('KBPR'), quem('KBPR')], cj);
  assert.deepEqual(quemBusca(s), ['bp', 'bp', 'bp']);
  s = g.bvGPasso(s.st, [ok({ minutos: 40, horarios: ['10:00'] }), ok({ minutos: 40, horarios: ['10:40'] }), ok([])], cj).final;
  assert.deepEqual(s.efeitos.opcoes.itens[0].valor.itens.map((y) => [y.apelido, !!y.indicado]), [['Pedro Henrique', false], ['Pedro Henrique', false]]);

  // Formato de antes de 17/12 ({ servico, barbeiro }, sessao viva no deploy): o barbeiro gravado vale como ranking (D1 ja vale)
  const velho = { servico: { idServico: SV.CA[0], nome: 'corte adulto', opcao_id: 'ult' }, barbeiro: { idProfissional: 'bk', apelido: 'Kiel' } };
  p = busca({ id_opcao_servico: 'sb' }, { ultimo: velho });
  assert.deepEqual(quemBusca(g.bvGPasso(p.st, [quem('KBR')], cj)), ['bk', 'bk']);

  // Corte (D2) pelo nome, contra o catalogo da loja (graces-api/06-dados-da-loja.md): "corte" ou "cabelo", menos "unha"
  const loja = ['APLICAÇÃO', 'barba design', 'Barba Design 2º vez', 'BARBA EXPRESS', 'Barba Express 2º vez', 'Barba lisa', 'Barboterapia', 'Cabelo adulto + barba', 'Cabelo máquina + barba', 'Camuflagem', 'Camuflagem Barba', 'Coloração',
    'corte adulto', 'corte adulto 2º vez', 'corte com maquina', 'Corte de unha', 'Corte Infantil 2º vez', 'Corte Infantil ate 11 anos', 'corte juvenil 12 a 17 anos', 'Corte Juvenil 2º vez', 'CORTE MAQUINA SIMPLES (1 PENTE)',
    'Depilação', 'DEPILAÇÃO DE NARIZ', 'DEPILAÇÃO DE ORELHA', 'ESCOVA', 'ESFOLIAÇÃO', 'MÃO MASCULINO', 'Pezinho', 'PÉ MASCULINO', 'relaxamento', 'Selagem', 'Ttratamento e Hidratação'];
  assert.deepEqual(loja.filter(require('../workflows/shared/agente.js').bvEhCorte), loja.filter((n) => /corte|cabelo/i.test(n) && !/unha/i.test(n)));
  assert.equal(g.bvgReqsCliente('c1', cj)[0].qs.pageSize, 100); // 5 cortes em ate 94 linhas (frente B)
  console.log('graces.test.js barbeiro de costume por faixa ok');
}

// ---- D5 (owner, 17/12/2026): o de costume sem horario no pedido; a lista dos outros leva "Outro dia com <ele>" ----
// O item nunca e horario (nem pela oferta guardada, nem com a prova do toque) e nao entra na sequencia.
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', P = 'bp', K = 'bk', S2 = '23f2faf7-e848-45e3-b822-ef16af69a2df', T2 = '44444444-4444-4444-8444-444444444444';
  const c5 = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3, confirmaAteDias: 3, graces: { outro_dia_dias: 6, max_consultas_estagio: 20, max_estagios: 16 } };
  const ent5 = (o) => { const n = g.bvGNormalizar({ ...base, ambiente: 'producao', ...o }, c5); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const vistos = [{ id: 's1', idServico: S2, nome: 'barba design' }, { id: 's2', idServico: '046519b1-e111-44b4-8779-3e64366f9d8f', nome: 'corte adulto' }];
  const ped = { idCliente: 'c1', identificado: true, futuros: [], servicos_vistos: vistos,
    ultimo: { rank: [P, JAY], servico: { idServico: 'x', nome: 'corte adulto', opcao_id: 'ult' }, barbeiro: { idProfissional: P, apelido: 'Pedro Henrique' } } };
  // a loja: Kiel tem 10:00 e 10:40; o Pedro, so em 23/12 (ou nunca); o Jayme e o de teste fazem tudo e nunca podem ser consultados
  const loja = (pedro = ['15:00']) => (q) => (q.path === '/servicos/profissionais' ? ok([{ idProfissional: K, apelido: 'Kiel' }, { idProfissional: JAY, apelido: 'jayme' }, { idProfissional: TESTE, apelido: 'ZZ TESTE' }, { idProfissional: P, apelido: 'Pedro Henrique' }])
    : q.path === '/agenda/horarios-livres' ? ok({ minutos: 40, horarios: q.qs.idProfissional === P ? (q.qs.data === '2026-12-23' ? pedro : []) : ['10:00', '10:40'] }) : ok([]));
  const rodar = (p, l = loja()) => { const log = []; let r = p; while (r.reqs) { log.push(...r.reqs); r = g.bvGPasso(r.st, r.reqs.map(l), c5); } return { f: r.final, log }; };
  const consultados = (log) => [...new Set(log.filter((q) => q.qs && q.qs.idProfissional).map((q) => q.qs.idProfissional))];

  // 1. o item aparece por ultimo, com o primeiro nome do de costume; a orientacao o cita; quem faz o servico e lido uma vez so (P12a)
  let x = rodar(g.bvGPlano(ent5({ operacao: 'horarios_livres', data: '2026-12-19', id_opcao_servico: 's1' }), { pedido: ped, opcoes: {} }, c5));
  const of = { ...x.f.efeitos.opcoes, em: '2026-12-17T12:00:00.000Z' }, item = of.itens[2];
  assert.deepEqual(of.itens.map((y) => y.rotulo), ['10:00 Kiel', '10:40 Kiel', 'Outro dia com Pedro']);
  assert.deepEqual([item.valor, x.f.resultado.opcoes[2]], [{ acao: 'outro_dia', data: '2026-12-19', ag: null, periodo: null, a_partir: null }, { id: '3', rotulo: 'Outro dia com Pedro' }]);
  assert.match(x.f.resultado.orientacao, /^Pedro Henrique, o barbeiro de costume do cliente, não tem horário nesse dia: diga isso ao cliente e que os horários da lista são de outros barbeiros; o item "Outro dia com Pedro" da lista busca os próximos dias dele/);
  assert.deepEqual([x.log.filter((q) => q.path === '/servicos/profissionais').length, consultados(x.log)], [1, [P, K]]);
  const ped2 = { ...ped, ...x.f.efeitos.pedido };

  // 2. o id do item (turno seguinte) busca os proximos dias com o de costume, sozinho, e devolve o primeiro com horario
  const outroDia = (l) => rodar(g.bvGPlano(ent5({ operacao: 'horarios_livres', id_opcao: item.id, data: '2026-12-19', turno_id: T2 }), { pedido: ped2, opcoes: of }, c5), l);
  x = outroDia();
  assert.deepEqual([x.f.resultado.data, x.f.resultado.opcoes.map((y) => [y.hora, y.barbeiro]), consultados(x.log)], ['2026-12-23', [['15:00', 'Pedro Henrique']], [P]]);
  x = outroDia(loja([])); // nada nos proximos dias: a pergunta e aberta; os horarios da lista dos outros nao viram decisao
  assert.deepEqual([x.f.resultado.total, x.f.resultado.opcoes, x.f.efeitos.opcoes], [0, undefined, {}]);

  // 3. agendar no item nunca chega a escrita: oferta atual, prova do toque, oferta guardada (S2, depois de meus_agendamentos)
  const agendar = (opcoes, pedido, o = {}) => rodar(g.bvGPlano(ent5({ operacao: 'agendar', id_opcao_horario: item.id, turno_id: T2, ...o }), { pedido, opcoes, dia: { agendados: 0 } }, c5));
  for (const [opcoes, pedido, o] of [[of, ped2, {}], [of, ped2, { toque: `${item.id}@${of.em}` }], [{ tipo: 'agendamento', itens: [] }, { ...ped2, horarios_oferta: of }, {}]]) {
    x = agendar(opcoes, pedido, o);
    assert.deepEqual([x.f.resultado.code, x.log.filter((q) => q.m !== 'GET')], ['opcao_desconhecida', []], JSON.stringify(o));
  }
  assert.ok(agendar(of, ped2, { id_opcao_horario: '1', toque: `1@${of.em}` }).log.some((q) => q.m === 'POST')); // um horario tocado de verdade segue gravando

  // 4. o de costume que e o Jayme ou o de teste (estado forjado ou antigo) nunca e consultado nem vira item
  for (const b of [{ idProfissional: JAY, apelido: 'jayme' }, { idProfissional: TESTE, apelido: 'ZZ TESTE' }]) {
    for (const ultimo of [{ rank: [b.idProfissional] }, { servico: { idServico: S2, nome: 'barba design', opcao_id: 'ult' }, barbeiro: b }]) {
      const r = g.bvGPlano(ent5({ operacao: 'horarios_livres', data: '2026-12-19', id_opcao_servico: 's1' }), { pedido: { ...ped, ultimo }, opcoes: {} }, c5);
      x = r.reqs ? rodar(r) : { f: r.final, log: [] };
      assert.ok(!JSON.stringify(x.f).includes('Outro dia com') && !consultados(x.log).includes(b.idProfissional), JSON.stringify(ultimo));
    }
  }

  // 4b. RP2: servico a mais no dia de um agendamento (o barbeiro do agendamento sem horario, doAg) nao e o de costume: sem o item
  const agP = { opcao_id: 'a1', idAgenda: 'g1', idServico: vistos[1].idServico, servico: 'corte adulto', horaInicio: '2026-12-19T16:00:00', idProfissional: P, profissional: 'Pedro Henrique' };
  x = rodar(g.bvGPlano(ent5({ operacao: 'horarios_livres', data: '2026-12-19', id_opcao_servico: 's1', id_opcao_agendamento: 'a1' }), { pedido: { ...ped, agendamentos: [agP] }, opcoes: {} }, c5));
  assert.deepEqual([x.f.efeitos.opcoes.itens.map((y) => y.rotulo), consultados(x.log)], [['10:00 Kiel', '10:40 Kiel'], [P, K]]);
  assert.match(x.f.resultado.orientacao, /^Pedro Henrique, o barbeiro do agendamento, não tem horário nesse dia: diga isso ao cliente e que os horários da lista são de outros barbeiros;(?! o item)/);

  // 5. sequencia: o item nao entra; sem os horarios do de costume na lista, so a orientacao manda perguntar o dia (nada de busca de dias)
  x = rodar(g.bvGPlano(ent5({ operacao: 'horarios_livres', data: '2026-12-19', id_opcoes_servicos: ['s1', 's2'] }), { pedido: ped, opcoes: {} }, c5));
  assert.deepEqual([x.f.efeitos.opcoes.tipo, x.f.efeitos.opcoes.itens.some((y) => y.valor.acao)], ['sequencia', false]);
  assert.match(x.f.resultado.orientacao, /os horários da lista são de outros barbeiros; se ele preferir outro dia com Pedro Henrique, pergunte o dia\./);
  assert.ok(!x.log.some((q) => q.qs && q.qs.data && q.qs.data !== '2026-12-19'));
  // horario tocado no turno (sinais.escolha) no item de acao da oferta anterior nao e horario escolhido
  assert.equal(g.bvgEscolhaDoTurno({ sinais: { escolha: `${item.id}@${of.em}` } }, { opcoes: of }, '2026-12-19'), null);
  console.log('graces.test.js outro dia com o de costume ok');
}

// ---- D3 (owner, 18/12/2026): duas pessoas "ao mesmo tempo" = o mesmo inicio com barbeiros diferentes, num resumo e um sim ----
// Caso real (contato 3788): pai corte adulto, cliente corte com maquina, "às 19", "pode ser com dois diferentes, mas tem que ser ao mesmo
// tempo"; a lista anterior ja mostrava Kiel e Black livres as 18:00 e as 18:40. Atras de graces.simultaneo (TESTE ligada, PROD desligada).
{
  const JAY = 'b623cd84-6068-4a57-9ce6-2f7d9a37a11e', P = 'bp', K = 'bk', B = 'bb', R = 'br', MAQ = 'aaaa0001-0000-4000-8000-000000000001', ADU = 'aaaa0002-0000-4000-8000-000000000002';
  const cS = { ...cfg, ambiente: 'producao', redirecionar: false, escritaLiberada: true, testeLiberado: false, humanos: [{ id: JAY, nome: 'Jayme' }], agendamentosMaxDia: 3, confirmaAteDias: 3, simultaneo: true, graces: { outro_dia_dias: 6, max_consultas_estagio: 20, max_estagios: 16 } };
  const entS = (o, c = cS) => { const n = g.bvGNormalizar({ ...base, ambiente: c.ambiente, ...o }, c); assert.ok(n.ok, JSON.stringify(n)); return n.in; };
  const vistos = [{ id: 's1', idServico: ADU, nome: 'corte adulto', preco: 85 }, { id: 's2', idServico: MAQ, nome: 'corte com maquina', preco: 70 }];
  const ped = { idCliente: 'c1', identificado: true, futuros: [], servicos_vistos: vistos, pessoas: { pedidas: 2, marcadas: 0 }, // a conta que a escrita guarda
    ultimo: { rank: [P], servico: { idServico: MAQ, nome: 'corte com maquina', opcao_id: 'ult' }, barbeiro: { idProfissional: P, apelido: 'Pedro Henrique' } } };
  const FALAS = ['Oi tudo bem? Queria marcar dois cortes hoje às 19', 'Sim Para o meu pai', 'corte adulto', 'Eu quero dois cortes hoje às 19 Pode ser com dois diferentes Mais tem que ser ao mesmo tempo'];
  const sinais = (falas = FALAS) => JSON.stringify({ falas });
  // a loja de 18/12 (hipotese da frente B, coerente com as listas reais): Pedro sem horario; Kiel 18:00-19:20; Black 18:00-20:40; Rodrigo 20:00
  const GR = { [P]: [], [K]: ['18:00', '18:40'], [B]: ['18:00', '18:40', '19:20', '20:00'], [R]: ['20:00'], [JAY]: ['18:00', '18:40', '19:20'], [TESTE]: ['18:00', '18:40'] };
  const loja = (gr = GR) => (q) => (q.path === '/servicos/profissionais' ? ok([K, JAY, B, TESTE, R, P].map((id) => ({ idProfissional: id, apelido: { [K]: 'Kiel', [JAY]: 'jayme', [B]: 'Black', [TESTE]: 'ZZ TESTE', [R]: 'Rodrigo', [P]: 'Pedro Henrique' }[id] })))
    : q.path === '/agenda/horarios-livres' ? ok({ minutos: 40, horarios: gr[q.qs.idProfissional] || [] }) : ok([]));
  const rodar = (p, l = loja(), c = cS) => { const log = []; let r = p; while (r.reqs) { log.push(...r.reqs); r = g.bvGPasso(r.st, r.reqs.map(l), c); } return { f: r.final, log }; };
  const busca = (o = {}, pedido = ped, c = cS) => g.bvGPlano(entS({ operacao: 'horarios_livres', data: '2026-12-18', hora: '19:00', id_opcoes_servicos: ['s2', 's1'], sinais: sinais(), ...o }, c), { pedido, opcoes: {} }, c);

  // 1. gatilho: a fala mais recente que fala do arranjo decide; negada, "junto" no singular e "barbeiros diferentes" sozinho nao ligam
  for (const fs of [[FALAS[3]], ['Pode ser com dois barbeiros diferentes, mas tem que ser juntos, ao mesmo tempo'], ['os dois juntos às 19'], ['pode ser no mesmo horário, cada um com um barbeiro'], ['dá pra ser na mesma hora?'], ['ao mesmo tempo', 'pode ser'], ['simultâneo']]) assert.equal(g.bvgJuntos(fs), true, fs.join(' | '));
  for (const fs of [['não precisa ser ao mesmo tempo'], [FALAS[3], 'Então pode ser em horários diferentes mas começando às 19?'], ['pode ser um depois do outro'], ['os dois com o mesmo barbeiro'],
    ['ele vai junto'], ['marca o meu junto com o dele'], ['pode ser com barbeiros diferentes'], ['ao mesmo tempo ou um depois do outro, tanto faz'], ['dois horários seguidos'], [], undefined]) assert.equal(g.bvgJuntos(fs), false, String(fs));
  // recuo (revisao 18/12): a fala mais recente que nega o juntos ou pede a sequencia desliga, e a antiga nao religa
  for (const r of ['ah, não precisa ser ao mesmo tempo', 'não precisa ser juntos, pode ser seguido', 'um após o outro', 'seguido', 'um de cada vez', 'em seguida', 'não precisa ser simultâneo',
    'primeiro eu e depois ele', 'nem precisa ser junto']) assert.equal(g.bvgJuntos(['eu e meu filho, ao mesmo tempo', r]), false, r);
  for (const r of ['queremos cortar simultaneamente', 'ao msm tempo', 'os dois no mesmo horário, pode ser seguido de barba depois pra mim']) assert.equal(g.bvgJuntos(['eu e meu filho', r]), true, r);
  // reconferencia (18/12): o "nao" de outra oracao, "depois das N" e "não precisa ser com o mesmo barbeiro" nao desligam; "de sempre" nao liga
  for (const r of ['eu e meu pai ao mesmo tempo, o primeiro horário que tiver depois das 18', 'eu e meu pai ao mesmo tempo, não importa o barbeiro', 'juntos, não separados',
    'os dois ao mesmo tempo, não precisa ser com o mesmo barbeiro', 'dá pra cortarmos juntos, mas não precisa ser com o mesmo barbeiro']) assert.equal(g.bvgJuntos(['eu e meu filho', r]), true, r);
  assert.equal(g.bvgJuntos(['pra mim e meu pai, com o mesmo barbeiro de sempre, no mesmo horário de sempre']), false);
  // "juntos" fora do arranjo das pessoas: cabelo e barba, pagamento, preco, remarcacao (a fala nao conta; a anterior segue valendo)
  for (const r of ['posso pagar os dois juntos no pix?', 'pra mim cabelo e barba juntos, pro meu filho corte infantil', 'ao mesmo tempo eu queria saber o preço',
    'pode fazer cabelo e barba no mesmo horário?', 'remarca pro sábado no mesmo horário']) assert.deepEqual([g.bvgJuntos([r]), g.bvgJuntos(['eu e meu filho, juntos', r])], [false, true], r);
  assert.equal(entS({ operacao: 'horarios_livres', data: '2026-12-18', sinais: sinais() }).juntos, true); // derivado na normalizacao, das falas do fluxo
  assert.equal(g.bvGNormalizar({ ...base, ambiente: 'producao', operacao: 'horarios_livres', data: '2026-12-18', juntos: true }, cS).resultado.code, 'campo_desconhecido'); // nunca do modelo

  // 2. busca: modo de barbeiros diferentes com o mesmo inicio; o Jayme e o de teste nunca sao consultados
  let x = rodar(busca());
  assert.deepEqual(x.f.efeitos.opcoes.itens.map((y) => y.rotulo), ['18:00 Kiel e Black', '18:40 Kiel e Black', '20:00 Black e Rodrigo']);
  assert.ok(x.f.efeitos.opcoes.itens.every((y) => g.bvgJunto(y.valor.itens) && new Set(y.valor.itens.map((z) => z.idProfissional)).size === 2));
  assert.deepEqual(x.f.efeitos.opcoes.itens[1].valor.itens.map((z) => [z.servico, z.apelido, z.hora]), [['corte com maquina', 'Kiel', '18:40'], ['corte adulto', 'Black', '18:40']]);
  assert.ok(!x.log.some((q) => [JAY, TESTE].includes(q.qs && q.qs.idProfissional)));
  assert.deepEqual([x.f.resultado.simultaneo, x.f.resultado.barbeiros_diferentes, x.f.efeitos.pedido.modo_encadeamento], [true, undefined, 'simultaneo']);
  assert.match(x.f.resultado.orientacao, /os 2 começam juntos, cada um com um barbeiro/);
  assert.ok(x.log.length <= 2 + 2 * 2 * 4, x.log.length); // 2 leituras de quem faz + grade e ocupacao de ate 4 barbeiros por servico
  // "começando às 19" (PR 1, bvgDepoisDas) chega como a_partir: so o 20:00
  assert.deepEqual(rodar(busca({ hora: undefined, a_partir: '19:00' })).f.efeitos.opcoes.itens.map((y) => y.rotulo), ['20:00 Black e Rodrigo']);
  // o de costume livre fica com o 1o servico (o de quem escreve) e nao e indicado; o outro e da fila
  const comPedro = rodar(busca(), loja({ ...GR, [P]: ['18:40'] })).f.efeitos.opcoes.itens.find((y) => y.valor.itens[0].hora === '18:40').valor.itens;
  assert.deepEqual(comPedro.map((z) => [z.apelido, !!z.indicado]), [['Pedro Henrique', false], ['Kiel', true]]);
  // volta atras: o 1o servico com Kiel ou Black, o 2o so com Kiel -> 1o Black, 2o Kiel
  const gs = (ids) => ids.map((id) => ({ b: { id }, minutos: 40, cabe: () => true }));
  assert.deepEqual(g.bvgCasaJuntos([gs(['K', 'B']), gs(['K'])], '18:00').map((y) => y.b.id), ['B', 'K']);
  assert.equal(g.bvgCasaJuntos([gs(['K']), gs(['K'])], '18:00'), null);
  // um barbeiro so livre: nenhum inicio; as alternativas vao em lista
  x = rodar(busca(), loja({ [K]: ['18:00', '18:40'] }));
  assert.deepEqual([x.f.resultado.total, x.f.efeitos.opcoes.tipo, x.f.efeitos.pedido.modo_encadeamento], [0, 'modo_encadeamento', 'simultaneo']);
  assert.match(x.f.resultado.orientacao, /^nenhum horário nesse dia em que os 2 comecem juntos, cada um com um barbeiro\./);
  // titulo cabe em 24: primeiros nomes; tres longos, so a conta
  assert.deepEqual([g.bvgRotuloBarbeiros('18:40', ['Pedro Henrique', 'Rodrigo'], 24), g.bvgRotuloBarbeiros('18:40', ['Pedro Henrique', 'Black', 'Rodrigo'], 24), g.bvgRotuloBarbeiros('18:40', ['Kiel', 'Black', 'Pedro'], 24)],
    ['18:40 Pedro e Rodrigo', '18:40 3 barbeiros', '18:40 Kiel+Black+Pedro']);

  // 3. fora do gatilho segue a sequencia com o mesmo barbeiro (enc_prof): sem pessoas, mais servicos que pessoas, a fala que desliga
  const etapa = (p) => (p.st && p.st.meta.etapa) || p.final.resultado.code;
  assert.equal(etapa(busca({}, { ...ped, pessoas: undefined })), 'dif_prof'); // as falas do 3788 provam as 2 pessoas sozinhas (bvgPessoasSessao)
  assert.equal(etapa(busca({ sinais: sinais(['quero cabelo e barba juntos às 19']) }, { ...ped, pessoas: undefined })), 'enc_prof'); // uma pessoa
  assert.equal(etapa(busca({ id_opcoes_servicos: ['s2', 's1', 's1'] })), 'enc_prof');
  assert.equal(etapa(busca({ sinais: sinais([...FALAS, 'Então pode ser em horários diferentes mas começando às 19?']) })), 'enc_prof');
  assert.equal(etapa(busca()), 'dif_prof');
  // R99 (TESTE 18/12, 2 de 3): com a sequencia dos 2 servicos oferecida, o "juntos" e o modelo buscando um servico so -> a lista simultanea
  const sq = rodar(busca({ sinais: sinais(FALAS.slice(0, 3)) })).f.efeitos, c99 = { pedido: { ...ped, ...sq.pedido }, opcoes: sq.opcoes };
  assert.deepEqual([sq.opcoes.tipo, sq.pedido.servicos.map((z) => z.nome)], ['sequencia', ['corte com maquina', 'corte adulto']]);
  const um = (falas, data = '2026-12-18') => g.bvGPlano(entS({ operacao: 'horarios_livres', data, hora: '19:00', id_opcao_servico: 's2', sinais: sinais(falas) }), c99, cS);
  x = rodar(um(FALAS));
  assert.deepEqual([x.f.resultado.simultaneo, x.f.efeitos.opcoes.itens.map((y) => y.rotulo)], [true, ['18:00 Kiel e Black', '18:40 Kiel e Black', '20:00 Black e Rodrigo']]);
  // R99 (TESTE 18/12, 4 de 6): o modelo reenviou a lista em sequencia, sem buscar, e o toque gravou direto um barbeiro so. Com o "juntos"
  // na sessao e a chave ligada, o toque nessa lista vai ao resumo e ao sim; sem o juntos ou com a chave desligada, grava direto como antes
  const ofS = { ...c99.opcoes, em: '2026-12-18T17:30:00.000Z' }, it1 = ofS.itens[0];
  const toq = (falas, c = cS) => rodar(g.bvGPlano(entS({ operacao: 'agendar', id_opcao_horario: it1.id, toque: `${it1.id}@${ofS.em}`, sinais: sinais(falas), turno_id: '55555555-5555-4555-8555-555555555555' }, c), { pedido: c99.pedido, opcoes: ofS }, c), loja(), c);
  const tJ = toq(FALAS);
  assert.deepEqual([tJ.f.resultado.aguardando_confirmacao, tJ.f.efeitos.proposta_nova.acao, tJ.log.some((q) => q.m === 'POST')], [true, 'agendar_conjunto', false]);
  for (const t of [toq(FALAS.slice(0, 3)), toq(FALAS, { ...cS, simultaneo: false })]) assert.deepEqual([!!t.f.resultado.aguardando_confirmacao, t.log.filter((q) => q.m === 'POST').length], [false, 2]);
  // sem o juntos, em outro dia ou com a chave desligada, um servico segue um servico
  // revisao 18/12: o juntos vale so na fala do turno; quem desiste de uma pessoa sem palavra de recuo busca um servico
  for (const p of [um([...FALAS, 'meu pai desistiu, vê só o meu às 19']), um([...FALAS, 'deixa o do meu pai pra depois, vê o meu primeiro']), um(FALAS.slice(0, 3)), um(FALAS, '2026-12-19'), g.bvGPlano(entS({ operacao: 'horarios_livres', data: '2026-12-18', hora: '19:00', id_opcao_servico: 's2', sinais: sinais() }, { ...cS, simultaneo: false }), { pedido: { ...c99.pedido, juntos_avisado: true }, opcoes: c99.opcoes }, { ...cS, simultaneo: false })]) {
    assert.ok(p.reqs && !p.st.meta.enc && !p.st.meta.juntos, JSON.stringify(p.st && p.st.meta));
    assert.deepEqual([...new Set(p.reqs.map((q) => q.qs && q.qs.idServico).filter(Boolean))], [MAQ]); // so o servico da chamada
  }
  // chave desligada (PROD ate a sonda D18): uma vez por sessao, nada e buscado e o modelo diz a verdade; depois, a sequencia de hoje
  const cOff = { ...cS, simultaneo: false };
  const off = busca({}, ped, cOff).final;
  assert.deepEqual([off.resultado.total, off.efeitos.pedido.juntos_avisado], [0, true]);
  assert.match(off.resultado.orientacao, /ainda não é marcado por aqui; nada foi buscado/);
  assert.equal(etapa(busca({}, { ...ped, juntos_avisado: true }, cOff)), 'enc_prof');
  // a idade vem antes do aviso (revisao 18/12): sem ela, a pergunta da idade sai primeiro e o aviso fica para a busca seguinte
  const INF = 'aaaa0003-0000-4000-8000-000000000003', comInf = { ...ped, servicos_vistos: [...vistos, { id: 's3', idServico: INF, nome: 'Corte Infantil', preco: 60 }] };
  assert.equal(busca({ id_opcoes_servicos: ['s1', 's3'] }, comInf, cOff).final.resultado.code, 'idade_nao_dita');
  // faixa de cada um (17/12): a crianca fica com o de costume dela, tambem com o filho primeiro; o pai, com o dele
  const fx = { ...comInf, ultimo: { ...ped.ultimo, rank: [P], idade: { rank: [K], barbeiro: { idProfissional: K, apelido: 'Kiel' } } } }, gx = { [P]: ['18:00'], [K]: ['18:00'], [B]: ['18:00'] };
  for (const ids of [['s3', 's1'], ['s1', 's3']]) {
    const it = rodar(busca({ id_opcoes_servicos: ids, sinais: JSON.stringify({ falas: ['eu e meu filho, ao mesmo tempo'], idade_dita: true }) }, fx), loja(gx)).f.efeitos.opcoes.itens[0].valor.itens;
    assert.deepEqual(it.map((z) => [z.servico, z.apelido, !!z.indicado]).sort(), [['Corte Infantil', 'Kiel', false], ['corte adulto', 'Pedro Henrique', false]], ids.join());
  }
  // barreiras de sempre: o cliente do barbeiro que so a equipe agenda vai para a equipe antes de buscar
  assert.equal(busca({}, { ...ped, ultimo: { ...ped.ultimo, humano: 'Jayme' } }).final.resultado.code, 'encaminhar_equipe');

  // 4. escrita: o item vira agendar_conjunto, sempre com resumo e sim (tambem com o toque, D3-b), barbeiros distintos e o mesmo inicio
  x = rodar(busca());
  const of = { ...x.f.efeitos.opcoes, em: '2026-12-18T17:28:00.000Z' }, pedB = { ...ped, ...x.f.efeitos.pedido };
  const ag = rodar(g.bvGPlano(entS({ operacao: 'agendar', id_opcao_horario: '2', toque: `2@${of.em}`, turno_id: '44444444-4444-4444-8444-444444444444' }), { pedido: pedB, opcoes: of }, cS)).f;
  assert.equal(ag.resultado.aguardando_confirmacao, true);
  assert.equal(ag.resultado.resumo, 'corte com maquina com Kiel (R$ 70,00) + corte adulto com Black (R$ 85,00), ao mesmo tempo, em sexta-feira, 18/12 às 18:40');
  const dJ = ag.efeitos.proposta_nova.dados;
  assert.deepEqual([ag.efeitos.proposta_nova.acao, dJ.itens.map((z) => [z.idProfissional, z.hora])], ['agendar_conjunto', [[K, '18:40'], [B, '18:40']]]);
  // fase 2 em PROD: revalida cada item no barbeiro dele; dois POSTs, um por item, o 2o so depois do 1o
  const f2S = (c = cS, pedido = { idCliente: 'c1', pessoas: { pedidas: 2, marcadas: 0 } }) => g.bvGPlano(entS({ operacao: 'agendar', proposta_id: PID, sinais: sinais() }, c), { pedido, proposta: { id: PID, acao: 'agendar_conjunto', dados: dJ } }, c);
  const pS = f2S();
  assert.deepEqual(pS.reqs.map((q) => [q.path, q.qs.idProfissional]), [['/agenda/horarios-livres', K], ['/agenda/horarios-livres', B], ['/agenda/horarios', K], ['/agenda/horarios', B]]);
  const w1 = g.bvGPasso(pS.st, [ok({ minutos: 40, horarios: ['18:40'] }), ok({ minutos: 40, horarios: ['18:40'] }), ok([]), ok([])], cS);
  assert.deepEqual([w1.reqs[0].body.idProfissional, w1.reqs[0].body.horaInicio], [K, '18:40']);
  const w2 = g.bvGPasso(w1.st, [ok({ sucesso: true, idAgenda: 'a1' })], cS);
  assert.deepEqual([w2.reqs[0].body.idProfissional, w2.reqs[0].body.horaInicio], [B, '18:40']);
  let fim = g.bvGPasso(w2.st, [ok({ sucesso: true, idAgenda: 'a2' })], cS).final;
  assert.equal(fim.efeitos.proposta_upd.estado, 'executada');
  assert.match(fim.resultado.feito, /^Agendado: corte com maquina com Kiel .* ao mesmo tempo, em sexta-feira, 18\/12 às 18:40$/);
  assert.deepEqual([fim.efeitos.pedido.pessoas.marcadas, fim.resultado.falta_pessoas], [2, undefined]); // as duas pessoas de uma vez
  // o 2o recusado depois do 1o gravado (A15, se a Graces nao aceitar dois no mesmo cadastro): o 1o fica, nada e recriado nem cancelado
  fim = g.bvGPasso(w2.st, [ok({ sucesso: false, mensagem: 'Cliente já possui agendamento neste horário' })], cS).final;
  assert.deepEqual([fim.efeitos.proposta_upd.estado, fim.resultado.criados, fim.efeitos.falha.motivo], ['parcial', [{ servico: 'corte com maquina', hora: '18:40' }], 'conjunto_parcial']);
  assert.match(fim.resultado.orientacao, /^conjunto parcial ao mesmo tempo: a agenda não aceitou dois horários juntos .* logo em seguida \(horarios_livres do serviço que faltou, com a_partir 19:20\) ou se prefere a equipe$/);
  assert.equal(fim.efeitos.pedido.pessoas.marcadas, 1);
  assert.match(fim.resultado.falta_pessoas, /falta 1/);
  // a mesma recusa em ProblemDetails (409, detail) vai ao mesmo ramo
  fim = g.bvGPasso(w2.st, [{ status: 409, body: { code: 'CONFLITO', detail: 'Cliente já possui agendamento neste horário' } }], cS).final;
  assert.match(fim.resultado.orientacao, /logo em seguida \(horarios_livres do serviço que faltou, com a_partir 19:20\)/);
  // outra recusa (o horario do barbeiro foi tomado): outro barbeiro no mesmo inicio, ou a equipe
  fim = g.bvGPasso(w2.st, [ok({ sucesso: false, mensagem: 'Horário indisponível' })], cS).final;
  assert.match(fim.resultado.orientacao, /^conjunto parcial ao mesmo tempo: .* outro barbeiro às 18:40 para o que faltou .* ou se prefere a equipe$/);
  // TESTE (redirecionar_escrita): as duas escritas vao ao unico barbeiro de teste, no mesmo inicio; a Graces recusaria a 2a. Por isso o
  // roteiro da suite para no resumo (pendentes: 1) e a escrita real e provada pela sonda D18 (ou por um 2o barbeiro de teste)
  assert.ok(f2S({ ...cfg, simultaneo: true }).reqs.every((q) => q.qs.idProfissional === TESTE));
  console.log('graces.test.js D3 ao mesmo tempo ok');
}
