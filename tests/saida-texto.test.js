// Saida do texto (val2012, frente 4): texto degenerado, turnos que se cruzam, cumprimento duplo e a linha do dia da lista.
// Casos reais de PROD (18-20/12) pelo id interno do contato; nenhum nome ou telefone de cliente.
const assert = require('node:assert/strict');
const a = require('../workflows/shared/agente.js');
const cfg = { saida: { max_mensagens: 4, max_chars_mensagem: 700 }, lista: { max_itens: 10, max_titulo: 24 }, digitando: { ms_por_char: 40, min_ms: 800, max_ms: 4000 } };
const SEGURO = 'Opa, tive um probleminha aqui agora. Pode me mandar de novo daqui a pouquinho?';
const txt = (s) => s.map((m) => m.texto);

// Item 23 (941, 19/12): cirilico no fim da confirmacao. Sai a frase degenerada; o resto fica como veio.
{
  const m941 = a.bvCompor('Prontinho! Seu cabelo + barba ficou agendado para domingo, 20/12, às 10:00, por R$ 130,00. nos министир', null, cfg);
  assert.equal(a.bvTemOutroAlfabeto(m941), true);
  assert.deepEqual(txt(a.bvSemOutroAlfabeto(m941, null, SEGURO)), ['Prontinho! Seu cabelo + barba ficou agendado para domingo, 20/12, às 10:00, por R$ 130,00.']);
  // sem resposta util (so a interjeicao, ou nada): o texto seguro, uma mensagem so
  for (const t of ['Prontinho! министир министир.', 'министир 天気 Ω.', 'Perfeito! 好的']) {
    assert.deepEqual(a.bvSemOutroAlfabeto(a.bvCompor(t, null, cfg), null, SEGURO), [{ n: 1, tipo: 'texto', texto: SEGURO }], t);
  }
  // lista que perde todo o texto fecha na pergunta de sempre; a lista fica
  const of = { tipo: 'horario', itens: [{ id: '1', rotulo: '10:00 Kiel', valor: { data: '2026-12-20', hora: '10:00' } }] };
  const l = a.bvSemOutroAlfabeto([{ n: 1, tipo: 'texto', texto: 'Tenho este. министир' }, { n: 2, tipo: 'lista', texto: 'министир?', opcoes: [{ id: '1', rotulo: '10:00 Kiel' }] }], of, SEGURO);
  assert.deepEqual(l.map((m) => [m.n, m.tipo, m.texto]), [[1, 'texto', 'Tenho este.'], [2, 'lista', 'Qual fica melhor pra você?']]);
  // portugues com acento, ª/º, µ, apostrofo modificador e emoji passam intactos (nada muda, nem a referencia)
  const limpo = [{ n: 1, tipo: 'texto', texto: 'Olá! Seu corte é às 15h, 2ª opção, nº 3 😊 ʼok µ' }];
  assert.equal(a.bvTemOutroAlfabeto(limpo), false);
  assert.equal(a.bvSemOutroAlfabeto(limpo, null, SEGURO), limpo);
  assert.deepEqual(a.bvSemOutroAlfabeto([], null, SEGURO), []);
  // a palavra sai, nao a frase (revisao de 21/12, I6): a confirmacao sem ponto antes do lixo fica
  assert.deepEqual(txt(a.bvSemOutroAlfabeto(a.bvCompor('Prontinho, seu corte ficou agendado para sábado às 15h nos министир', null, cfg), null, SEGURO)), ['Prontinho, seu corte ficou agendado para sábado às 15h nos']);
  assert.deepEqual(txt(a.bvSemOutroAlfabeto(a.bvCompor('Seu horário está marcado para поне 14h, até lá!', null, cfg), null, SEGURO)), ['Seu horário está marcado para 14h, até lá!']);
  // o texto seco da escrita, que o Compor da como seguro quando o turno gravou
  assert.equal(a.bvFeitoSeco('cancelar', 'Cancelar corte adulto em segunda-feira, 21/12 às 14:00'), 'Cancelado: corte adulto em segunda-feira, 21/12 às 14:00');
  assert.equal(a.bvFeitoSeco('agendar', 'Corte com Kiel em sábado, 26/12 às 15:00'), 'Agendado: Corte com Kiel em sábado, 26/12 às 15:00');
  assert.deepEqual([a.bvFeitoSeco('confirmar', 'x'), a.bvFeitoSeco('cancelar', '')], ['', '']);
  console.log('saida-texto.test.js texto degenerado ok');
}

// Item 22 (D14: 3785, 944, 943, 3769, 11373): a resposta do turno que o cliente ultrapassou nao sai, se o turno nao mexeu em nada
{
  const lista = [{ n: 1, tipo: 'lista', texto: 'Para amanhã tenho estes. Qual fica melhor pra você?', opcoes: [{ id: '1', rotulo: '10:00 Kiel' }] }];
  const resp = { direcao: 'saida', tipo: 'texto', conteudo: 'Oi! Como posso ajudar?', criado_em: '2026-12-19T12:00:00Z' };
  const cli = { direcao: 'entrada', tipo: 'texto', conteudo: 'quero cortar amanhã', criado_em: '2026-12-19T12:00:30Z' };
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, [cli, resp]), true);
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, []), true); // primeiro turno da sessao (o "Oi" do 3769)
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, [resp, { ...resp, equipe: true }]), true); // a fala da equipe nao conta
  // sem fala nova, ou o turno mexeu (proposta, escrita, transferencia): sai como hoje
  assert.equal(a.bvSuperada(lista, { cliente_depois: false, mexeu: false }, [resp]), false);
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: true }, [resp]), false);
  assert.equal(a.bvSuperada(lista, null, [resp]), false);
  assert.equal(a.bvSuperada([], { cliente_depois: true, mexeu: false }, [resp]), false);
  // texto que avisa escrita ou cadastro sai sempre, mesmo sem proposta registrada (confirmar_presenca, cadastro)
  for (const t of ['Presença confirmada! Te esperamos.', 'Pronto, cadastro feito! Qual horário prefere?', 'Seu corte está agendado.', 'Tudo certo, cancelei.']) {
    assert.equal(a.bvSuperada([{ n: 1, tipo: 'texto', texto: t }], { cliente_depois: true, mexeu: false }, [resp]), false, t);
  }
  // uma vez seguida so: a ultima fala ja era do cliente sem resposta (turno anterior superado ou calado)
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, [resp, cli]), false);
  // a fala que chegou depois deste turno e ja estava no historico (suite R131, 21/12: gravada antes do Ler contexto) nao e "a ultima
  // fala sem resposta": e justamente a que supera esta resposta
  const itens = [{ recebida_em: '2026-12-19T12:00:40.000Z' }], depois = { ...cli, criado_em: '2026-12-19T12:00:42.000Z' };
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, [resp, depois], itens), true);
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, [depois], itens), true); // primeiro turno da sessao
  assert.equal(a.bvSuperada(lista, { cliente_depois: true, mexeu: false }, [resp, cli, depois], itens), false); // a de antes do turno segue valendo
  // a mesma lista duas vezes (944, 943, 11346, 367): na corrida, a lista com os mesmos titulos da que acabou de sair nao sai de novo;
  // o texto fica (e sai, como antes, se repetir o enviado). Oferta nova (outros horarios) sai como hoje.
  const ops = [{ id: '1', rotulo: '14:00 Kiel' }, { id: '2', rotulo: '14:40 Kiel' }];
  const hl = [{ direcao: 'entrada', tipo: 'texto', conteudo: 'tem amanhã à tarde?', criado_em: '2026-12-19T12:00:00Z' },
    { direcao: 'saida', tipo: 'lista', conteudo: 'Para amanhã à tarde tenho estes. Qual fica melhor pra você?', criado_em: '2026-12-19T12:00:20Z', lista: ops }];
  const novas = [{ recebida_em: '2026-12-19T12:00:15.000Z' }]; // chegou antes de a lista ser gravada
  const outra = (texto) => [{ n: 1, tipo: 'lista', texto, opcoes: ops }];
  assert.deepEqual(a.bvSemRepetir(outra('Com o Kiel amanhã tenho estes horários. Qual você prefere?'), novas, hl, false), [{ n: 1, tipo: 'texto', texto: 'Com o Kiel amanhã tenho estes horários. Qual você prefere?' }]);
  assert.deepEqual(a.bvSemRepetir(outra('Para amanhã à tarde tenho estes! Qual fica melhor pra você?'), novas, hl, false), []);
  assert.equal(a.bvSemRepetir(outra('Tenho estes.'), novas, hl, true)[0].tipo, 'lista'); // oferta nova
  assert.equal(a.bvSemRepetir([{ n: 1, tipo: 'lista', texto: 'Tenho estes.', opcoes: [ops[0]] }], novas, hl, false)[0].tipo, 'lista'); // outra lista
  assert.equal(a.bvSemRepetir(outra('Tenho estes.'), [{ recebida_em: '2026-12-19T12:01:00Z' }], hl, false)[0].tipo, 'lista'); // sem corrida
  console.log('saida-texto.test.js turnos que se cruzam ok');
}

// D19/A7 (10688, 970, 9648, 367): cumprimento duplo e "Bom dia 😊" no meio da conversa
{
  const um = (t, nova) => a.bvSaudar([{ n: 1, tipo: 'texto', texto: t }], nova)[0].texto;
  assert.equal(um('Oláá! Tudo bem? Posso te ajudar com o horário?', true), 'Oláá! Tudo bem? Posso te ajudar com o horário?');
  assert.equal(um('Salve! Bora marcar?', true), 'Salve! Bora marcar?');
  assert.equal(um('Por nada! Qualquer coisa é só chamar.', true), 'Por nada! Qualquer coisa é só chamar.'); // resposta ao obrigado
  assert.equal(um('De nada, até mais!', true), 'De nada, até mais!');
  assert.equal(um('Te esperamos! Até já.', true), 'Te esperamos! Até já.');
  assert.equal(um('Você prefere remarcar?', true), 'Oi! Você prefere remarcar?'); // K1 segue
  assert.equal(um('Perfeito! Para qual dia?', true), 'Oi! Perfeito! Para qual dia?'); // numa conversa nova e o unico cumprimento
  assert.equal(um('Imaginação é tudo.', true), 'Oi! Imaginação é tudo.');
  assert.equal(um('Bom dia 😊 Para amanhã tenho estes horários.', false), 'Para amanhã tenho estes horários.');
  assert.equal(um('Oi, Paulo! 😊 Temos estes.', false), 'Temos estes.'); // sem o emoji solto na abertura
  assert.equal(um('Oláá, tudo certo por aí.', false), 'Tudo certo por aí.');
  assert.equal(um('Bom dia 😊', false), 'Bom dia 😊'); // so o cumprimento: fica
  assert.equal(um('Fala que eu vejo.', false), 'Fala que eu vejo.'); // "Fala" sem pontuacao nem emoji: nao e cumprimento
  // o cumprimento do cliente tambem: "Salve" e "Oláá" sozinhos esperam a janela maior (bvSoSaudacao, texto.js)
  assert.equal(a.bvSoSaudacao('Salve'), true);
  assert.equal(a.bvSoSaudacao('Oláá'), true);
  assert.equal(a.bvSoSaudacao('Salve, quero cortar amanhã'), false);
  console.log('saida-texto.test.js cumprimento ok');
}

// D20 (3836, 3767, 10748, 11201): a linha "Horários de ... para DIA" nao sai quando o texto ja diz hoje ou amanha do dia da lista
{
  const agora = Date.parse('2026-12-19T15:00:00Z'); // sabado 12:00 em SP
  const c = { ...cfg, agora_ms: agora };
  const of = (data, servico = 'corte adulto') => ({ tipo: 'horario', itens: [{ id: '1', rotulo: '10:00 Black', valor: { data, hora: '10:00', servico } }] });
  const todo = (t, o) => txt(a.bvCompor(t, o, c, true)).join(' ');
  assert.equal(todo('O Black tem estes horários hoje:', of('2026-12-19')), 'O Black tem estes horários hoje. Qual fica melhor pra você?');
  assert.equal(todo('Para amanhã tenho estes horários.', of('2026-12-20')), 'Para amanhã tenho estes horários. Qual fica melhor pra você?');
  // "amanhã" com a lista de outro dia, ou sem dia no texto: a linha segue
  assert.match(todo('Para amanhã tenho estes horários.', of('2026-12-22')), /Horários de corte adulto para terça-feira, 22\/12\. Qual fica melhor/);
  assert.match(todo('Tenho estes horários.', of('2026-12-19')), /Horários de corte adulto para sábado, 19\/12\./);
  // nome da Graces todo em maiusculas sai em minusculas na linha
  assert.match(todo('Tenho estes horários.', of('2026-12-22', 'CORTE MAQUINA SIMPLES (1 PENTE)')), /Horários de corte maquina simples \(1 pente\) para terça-feira, 22\/12\./);
  console.log('saida-texto.test.js linha do dia ok');
}

// Item 19 (2481, D9; pedido da F2): a pergunta de horario repetida nao leva de volta a lista de decisao ("Outro horário no dia / Outro
// dia / Ver outros barbeiros"): ela nao responde "qual horário?" e alimentava o laco. Outra lista (horarios, barbeiro) volta como antes.
{
  const dec = { tipo: 'decisao_sem_horario', itens: [{ id: '1', rotulo: 'Outro horário no dia', valor: { acao: 'outro_horario' } }, { id: '2', rotulo: 'Outro dia com ele', valor: { acao: 'outro_dia', data: '2026-12-21' } }] };
  const tipos = (t, o) => a.bvCompor(t, o, cfg, false, false, true).map((m) => m.tipo);
  assert.deepEqual(tipos('Qual horário você prefere?', dec), ['texto']);
  assert.deepEqual(tipos('Para qual dia você quer?', dec), ['texto']);
  assert.deepEqual(tipos('O que você prefere?', dec), ['lista']); // a pergunta da decisao: a lista dela volta
  assert.deepEqual(a.bvCompor('Qual horário você prefere?', dec, cfg, true).map((m) => m.tipo), ['lista']); // oferta nova: sai
  const hor = { tipo: 'horario', itens: [{ id: '1', rotulo: '12:00 Kiel', valor: { data: '2026-12-21', hora: '12:00' } }] };
  assert.deepEqual(tipos('Qual horário você prefere?', hor), ['lista']);
  console.log('saida-texto.test.js decisao fora da pergunta de horario ok');
}
