// Logica pura das ferramentas da Graces (sem rede). contracts/ferramentas-graces.md. Incluida DEPOIS de shared/agente.js
// nos Code nodes de bv-graces ({{BV:INCLUDE:...}}). Protocolo: bvGPlano -> chamadas HTTP -> bvGPasso (em laco, ate graces.max_estagios).
// Regras duras em codigo: FR-007 (duas fases), FR-012 (barbeiro de teste), FR-020 (idCliente so do pedido/telefone),
// TESTE: escrita sempre redirecionada ao barbeiro de teste (research Decision 10). PROD: agenda real com graces.escrita_liberada.
if (typeof module !== 'undefined' && typeof bvFiltrarBarbeiros === 'undefined') Object.assign(globalThis, require('./agente.js'));
if (typeof module !== 'undefined' && typeof bvMProgramar === 'undefined') Object.assign(globalThis, require('./mensagens.js'));

const BVG_CAMPOS = ['operacao', 'contato_id', 'telefone', 'turno_id', 'ambiente', 'texto', 'id_opcao', 'id_opcao_servico',
  'id_opcao_barbeiro', 'qualquer', 'data', 'id_opcao_horario', 'id_opcao_agendamento', 'substitui_id_opcao_agendamento',
  'proposta_id', 'nome', 'id_opcoes_servicos', 'id_opcoes_agendamentos', 'periodo', 'hora', 'a_partir', 'texto_cliente', 'nascimento', 'como_conheceu', 'motivo', 'toque', 'sinais'];
// reler_agenda nao e ferramenta do modelo: so o no Identificar do entregar-rajada a chama (F3, agenda relida depois de uma pausa)
const BVG_OPS = ['identificar_cliente', 'cadastrar_cliente', 'escolher_cliente', 'listar_servicos', 'listar_barbeiros',
  'horarios_livres', 'meus_agendamentos', 'agendar', 'reagendar', 'cancelar', 'funcionamento', 'transferir_atendimento', 'reler_agenda'];
// Motivos de transferir_atendimento (owner, 2026-11-16): a equipe atende nesta mesma conversa, entao em vez de mandar o cliente
// para e-mail ou Instagram o agente transfere. Valor desconhecido vira nao_resolvi; ausente vale barbeiro_equipe (clausula do Jayme).
// O valor e a frase que abre o texto de encaminhamento (texto pronto: o modelo so repete).
const BVG_MOTIVOS = {
  barbeiro_equipe: '',
  ja_cliente: 'Como você já é cliente, seu cadastro deve estar com outro número. ',
  outra_pessoa: '',
  pacote: 'A equipe confere o seu pacote por aqui. ',
  pediu_pessoa: '',
  atraso: 'Entendi! Quem confirma isso é a equipe. ',
  nao_resolvi: '',
  duas_pessoas: 'A equipe marca os horários juntos por aqui. ', // so com sinal do fluxo (D1, owner 08/12: por padrao o agente marca); texto fixo, sem dado do cliente
  documento: '', // so pelo fluxo (Preparar, owner 16/12): o texto e textos.documento no lugar do encaminhar_equipe (bvgTextoEquipe)
};
const BVG_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BVG_OPC = /^[A-Za-z0-9_-]{1,12}$/;
// agendar aceita tambem `reagendar`: o agendar no horario de uma busca de remarcacao grava a proposta de remarcar (bvgFase1) e, no
// sim, o modelo pode repetir a mesma ferramenta; a fase 2 decide tudo pela acao da proposta, que e o resumo que o cliente confirmou.
// cancelar aceita tambem `reagendar` e `trocar_servico` (28/11), pelo mesmo motivo: cancelar um agendamento com um agendar aguardando o
// sim grava a proposta de remarcar ou de trocar (bvgHorarioPendente). O sim a elas e o sim generico (sim_geral, bvgFase2). E reagendar
// aceita `trocar_servico`: a linha "Confirmação pendente" do contexto manda chamar "a ferramenta desta ação", e trocar_servico nao e
// nome de ferramenta; com proposta_expirada o modelo refazia a fase 1 do cancelar e a lista de cancelamento saia em resposta a um sim.
// Um mapa so: bvGNormalizar devolve `acoes` e o no Contexto do bv-graces reivindica por `$json.in.acoes`.
const BVG_ACOES = { agendar: 'agendar,trocar_servico,agendar_conjunto,reagendar', reagendar: 'reagendar,trocar_servico', cancelar: 'cancelar,cancelar_conjunto,reagendar,trocar_servico' };

// Periodo pedido pelo cliente (BVG_PERIODOS) e "mais tarde" (bvgMaisTarde): em shared/agente.js desde 16/12 (o laco do Preparar os le).
// O que o cliente pediu de horario (periodo e hora minima), pelo inicio: a mesma regra na busca de um servico e na sequencia.
const bvgNoPedido = (meta) => { const f = meta.periodo && BVG_PERIODOS[meta.periodo]; return (hh) => (!f || (hh >= f[0] && hh < f[1])) && (!meta.aPartir || hh >= meta.aPartir); };
const bvgQuando = (meta, temNoDia, fim = 'nesse dia') => (temNoDia && meta.aPartir ? `a partir das ${meta.aPartir} ${fim}` : temNoDia && meta.periodo ? `de ${meta.periodo} ${fim}` : fim);
// Hora aproximada dita pelo cliente (owner, 2026-10-28): so inicios ate horarios.margem_min (60) dela; sem nenhum, os 2 mais proximos de cada lado.
const bvgMargemMin = (cfg) => Number((cfg.horarios || {}).margem_min) || 60;
const bvgAvisoPerto = (hora) => `não há horário perto das ${hora}; a lista traz os mais próximos: diga isso com as suas palavras ("às ${hora} não tem"), sem falar em minutos nem em "início"`;
function bvgPertoDaHora(itens, hora, cfg, h = (x) => x.hora) { // itens em ordem de hora
  if (!hora) return { itens, aproximada: false };
  const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const dif = (x) => min(h(x)) - min(hora);
  const perto = itens.filter((x) => Math.abs(dif(x)) <= bvgMargemMin(cfg));
  if (perto.length || !itens.length) return { itens: perto, aproximada: false };
  return { itens: [...itens.filter((x) => dif(x) < 0).slice(-2), ...itens.filter((x) => dif(x) > 0).slice(0, 2)], aproximada: true };
}
const bvgRecusa = (code, orientacao) => ({ ok: false, code, orientacao });
const bvgFim = (resultado, efeitos = {}) => ({ final: { resultado, efeitos } });
const bvgOpcaoInvalida = () => bvgRecusa('opcao_desconhecida', 'opção não oferecida: mande a lista de novo (no máximo duas vezes; depois ofereça passar para a equipe)');

// Entrada: recusa campo desconhecido e valida formato (bordo de confianca). Devolve {ok:true, in} ou {ok:false, resultado}.
// "Depois das 18h" (17/11): o modelo manda hora=18:00, que quer dizer "perto das 18h". Um campo proprio na ferramenta (a_partir) fazia
// a chamada ao modelo travar ou ser recusada pela OpenAI (R18 em 19/11: 4 de 12 conversas, contra 0 de 13 sem o campo). A decisao e
// do codigo: se o texto do cliente no turno diz "depois das", "a partir das" ou "apos as" a mesma hora, ela vira hora minima.
// PROD, 14/12: "das 12h30 em diante" ficava como hora aproximada (so os inicios perto dela); "em diante" e "pra frente" tambem contam.
// PROD 18/12, contato 3788: "começando às 19" ficava 19:00 +-60 min e a lista trouxe 18:00; "começando/começar/começa às N" tambem contam.
function bvgDepoisDas(texto, hora) {
  const h = Number(String(hora).slice(0, 2));
  return [...String(texto || '').matchAll(/(?:depois|a\s+partir|ap[oó]s|come[cç](?:ando|ar|a|o))\s+(?:d[aeo]s?\s+|[aà]s?\s+)?(\d{1,2})(?!\d)|(?<!\d)(\d{1,2})(?:[:h]\d{2})?\s*(?:h(?:oras?|rs?)?\s*)?(?:em\s+diante|pr[ao]\s+frente|para\s+frente)/gi)]
    .some((m) => Number(m[1] || m[2]) % 12 === h % 12);
}
// "e outro", "e mais um", "também": o sim que pede um horario a mais (774, 19/12)
const BVG_E_OUTRO = /(?:^|[^a-z])(?:(?:e|mais)\s+(?:(?:um|uma)\s+)?outr[oa]s?|e\s+mais\s+uma?|tambem)(?:$|[^a-z])/;
// As horas do relogio ditas num texto ja normalizado (BV_HHMM; a data "12/03" e "25h" nao contam), em HH:MM
const bvgHorasNaFala = (t) => [...new Set([...t.matchAll(BV_HHMM)].filter((m) => +m[1] < 24 && +(m[2] || 0) < 60).map((m) => bvHHMM(m[1], m[2])))];
// A hora curta ("12", "9h", "12h30", "17 horas"; PROD 19/12, 2481): o leitor do campo hora/a_partir da chamada (bvGNormalizar) e, na
// fala, da hora com a preposicao antes ou a unidade depois (BVG_HORA_EXTENSO).
const BVG_UNIDADE_HORA = '(?:h|hs|hrs?|horas?)';
const BVG_HORA_CURTA = `(\\d{1,2})(?:\\s*[:h]\\s*(\\d{2}))?\\s*${BVG_UNIDADE_HORA}?`;
// A fala diz uma hora: "13:20", "13h", "às 13", "das duas e quarenta", "meio-dia"; tambem "pras 17", "lá pelas 5", "umas 17" e "17 horas"
// (rodada 2 da mesma hora, 21/12). shortcut: "mais cedo" e "o seguinte" nao contam (nao sao hora); a recusa do toque guardado segura uma
// vez e o id tocado depois dela sai pelo resumo (bvgToqueVale).
const BVG_HORA_EXTENSO = new RegExp(`(?:^|[^a-z])(?:(?:as|das|pr?as|pelas|umas)\\s+(?:${BVG_HORA_CURTA}(?![\\d/])|uma|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)|\\d{1,2}\\s*${BVG_UNIDADE_HORA}|meio\\W?dia)(?:$|[^a-z])`);
const bvgHoraNaFala = (texto) => { const { t } = bvFala(texto); return bvgHorasNaFala(t).length > 0 || BVG_HORA_EXTENSO.test(t); };

// O sim do cliente (BV_SIM, bvDisseSim, bvFala) mora em shared/agente.js desde 07/12, junto com a bvFala que o Preparar le nos sinais
// do turno (bvSinaisTurno). A fase 2 (proposta_id) so segue se a fala do cliente no turno tem um sim (bvgConfirmou).
// Cancelamento negado: as negacoes (bvNegaVerbo, em shared/agente.js) e as palavras de quem mantem ou espera. "desist" aqui e
// "desisti de cancelar"; a desistencia do horario e a bvgDesistiu (shared/agente.js). A mesma regra nega a troca (BVG_NAO_TROCA).
const bvgNaoVerbo = (rad, se) => new RegExp(`${bvNegaVerbo(rad, se)}|desist|deixa|espera|mante[mr]|mantenh`);
const BVG_NAO_CANCELA = new RegExp(`${BVG_NEGA_CANC.source}|desist|deixa|espera|mante[mr]|mantenh`);
// Pergunta SOBRE cancelar ("como faço pra cancelar?", "até quando posso cancelar?", "posso cancelar depois se precisar?") nao e pedido;
// o pedido em forma de pergunta ("pode cancelar?", "cancela pra mim?") nao tem interrogativo nem "depois" colado no verbo.
const BVG_PERGUNTA_CANCELAR = new RegExp(`(?:(?:^|[^a-z])(?:como|quando|por que|porque|pra que|para que|o que)(?=$|[^a-z])|${BVG_RAD_CANC}[a-z]*\\s+depois).*\\?[^a-z0-9]*$`);
// soDito (so no cancelar): o sim generico nao vale, so o cancelamento dito ("cancela", "desmarca", o toque em "Cancelar mesmo"). E o que
// a fase 2 exige da proposta que nasceu com a lista "Remarcar / Cancelar mesmo" (bvgFase2, cliente_nao_disse_cancelar).
function bvgConfirmou(texto, operacao, soDito) {
  const sim = bvDisseSim(texto), { t } = bvFala(texto);
  if (operacao !== 'cancelar') return sim;
  // Cancelar: "cancela"/"desmarca" dito vale mesmo ao lado de "não quero remarcar" (a pergunta e "remarcar ou cancelar?", e ha quem
  // digite em vez de tocar); cancelamento negado ou desistencia nao vale.
  if (BVG_NAO_CANCELA.test(t)) return false;
  if (BVG_CANCELA.test(t)) return !BVG_PERGUNTA_CANCELAR.test(t);
  // sim generico (so a pergunta direta o aceita): quem manda marcar, remarcar ou agendar nao esta dizendo sim ao cancelamento
  // ("marca pra segunda então", "agenda outro pra mim" passavam por "marca" e "agenda" estarem na lista do sim, 27/11). So o verbo:
  // "sim, o agendamento de sábado" e "sim, o horário marcado" respondem a pergunta direta.
  return !soDito && sim && !BVG_PEDE_MARCAR.test(t);
}
// Fala que cita cancelar sem um sim ANTES disso (PROD, 25/11: "o do dia 03/12 pode cancelar" passava por "pode" e "ok, cancela esse"
// por "ok", como sim a um agendamento novo; e, diante do resumo "Remarcar de 03/12 para 28/11", "pode cancelar mesmo", "só cancela
// por favor" e "quero só cancelar" executavam a remarcacao). A oracao do cancelar e o verbo com ate duas palavras antes dele, ou com
// a palavra que o antecede com virgula ("ok, cancela"); vale a primeira da fala. O sim so conta se vier antes dela: "sim, e pode
// cancelar o de quinta", "pode marcar, qualquer coisa eu cancelo", "sim, tem taxa de cancelamento?". Sem ele, nenhuma ferramenta
// reivindica proposta que nao e de cancelar (bvGNormalizar): a proposta segue pendente e a fase 2 devolve a pergunta fechada.
// E a ultima volta desta regra por frase (owner, 28/11): o que ela nao alcanca esta em docs/melhorias-atendimento.md, "Limites".
const BVG_ORACAO_CANC = new RegExp(`(?:(?:[a-z]+\\s+){0,2}|[a-z]+,\\s*)${BVG_RAD_CANC}[a-z]*`);
function bvgCancelarSemSimAntes(texto) {
  const { t } = bvFala(texto), k = t.search(BVG_ORACAO_CANC);
  return k >= 0 && !BV_SIM.test(t.slice(0, k));
}

// A regra do sim, num lugar so (P8a, 08/12): "esta fala confirma esta proposta?". tipo: 'cancelar_dito' (proposta de cancelar da lista
// "Remarcar / Cancelar mesmo": so o cancelamento dito), 'cancelar' (a da pergunta direta, sim_basta: o sim basta) e 'outra' (agendar,
// sequencia, troca e remarcar: o sim sem cancelar antes dele). A fase 2 das ferramentas agendar e reagendar chega ao mesmo 'outra' por
// duas barreiras do bvGNormalizar (bvgConfirmou e sim_no_cancelar); a trava confira_a_proposta e o bvgFase2 do cancelar leem daqui.
const BVG_TIPOS_SIM = ['cancelar_dito', 'cancelar', 'outra'];
function bvgFalaConfirma(texto, tipo) {
  if (tipo === 'cancelar_dito') return bvgConfirmou(texto, 'cancelar', true);
  if (tipo === 'cancelar') return bvgConfirmou(texto, 'cancelar');
  return bvgConfirmou(texto, 'agendar') && !bvgCancelarSemSimAntes(texto);
}
// Qual tipo vale para a proposta pendente (so a de cancelar da pergunta direta aceita o sim generico)
const bvgChaveConfirma = (prop) => (/^cancelar/.test((prop || {}).acao) ? (((prop.dados || {}).sim_basta) ? 'cancelar' : 'cancelar_dito') : 'outra');

// Sinais do turno (bvSinaisTurno, shared/agente.js): vem do fluxo (Ferramenta transferir_atendimento e Transferir por limite, que
// acrescenta origem: 'fluxo'), nunca do modelo. JSON invalido, ausente ou que nao e objeto vale {}.
const bvgSinais = (s) => { try { const o = typeof s === 'string' ? JSON.parse(s) : s; return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } };
function bvGNormalizar(raw, cfg) {
  const r = raw && typeof raw === 'object' ? raw : {};
  if (Object.keys(r).some((k) => !BVG_CAMPOS.includes(k))) return { ok: false, resultado: bvgRecusa('campo_desconhecido', 'pedido inválido') };
  const v = {};
  for (const k of BVG_CAMPOS) {
    const x = r[k];
    if (x === undefined || x === null || x === '') continue;
    v[k] = typeof x === 'string' ? x.trim() : x;
  }
  v.qualquer = v.qualquer === true || v.qualquer === 'true';
  v.sinais = bvgSinais(v.sinais);
  if (v.motivo !== undefined) v.motivo = Object.prototype.hasOwnProperty.call(BVG_MOTIVOS, String(v.motivo)) ? String(v.motivo) : 'nao_resolvi';
  if (v.motivo === 'documento' && v.sinais.origem !== 'fluxo') v.motivo = 'nao_resolvi'; // so o fluxo manda documento (o PDF); pelo modelo vale a barreira do sinal (07/12)
  // Nascimento: o modelo as vezes repete o formato do cliente (DD/MM/AAAA) ou escreve "nao informado"; converte ou trata como ausente
  if (typeof v.nascimento === 'string') {
    const m = v.nascimento.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) v.nascimento = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    else if (!/\d/.test(v.nascimento)) delete v.nascimento;
  }
  const ruim = (c) => ({ ok: false, resultado: bvgRecusa('entrada_invalida', `campo ${c} inválido`) });
  if (!BVG_OPS.includes(v.operacao)) return ruim('operacao');
  if (!/^\d{1,18}$/.test(String(v.contato_id))) return ruim('contato_id');
  if (!/^\+?\d{10,15}$/.test(String(v.telefone))) return ruim('telefone');
  if (!BVG_UUID.test(String(v.turno_id))) return ruim('turno_id');
  if (v.ambiente !== cfg.ambiente) return { ok: false, resultado: bvgRecusa('ambiente_incorreto', 'configuração inválida') };
  if (v.data !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(v.data) || Number.isNaN(Date.parse(v.data)))) return ruim('data');
  if (v.proposta_id !== undefined && !BVG_UUID.test(v.proposta_id)) return ruim('proposta_id');
  if (v.periodo !== undefined && !BVG_PERIODOS[v.periodo]) return ruim('periodo');
  // "12", "9h", "12h30" (PROD 19/12, 2481): a hora sem os minutos voltava como campo inválido e a mesma pergunta saía de novo
  for (const k of ['hora', 'a_partir']) { const m = v[k] !== undefined && new RegExp(`^${BVG_HORA_CURTA}$`, 'i').exec(String(v[k])); if (m) v[k] = bvHHMM(m[1], m[2]); }
  if (v.hora !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.hora)) return ruim('hora');
  if (v.a_partir !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.a_partir)) return ruim('a_partir');
  // texto_cliente vem do fluxo (as mensagens do cliente no turno), nunca do modelo; serve para a hora minima e para o dia dito (bvDiaDito, derivado)
  // Hora minima dita (bvgDepoisDas) ou "mais tarde" (da hora do modelo ou do inicio do periodo): a busca vai ate o fechamento, entao o
  // periodo sai (PROD, 14/12: "mais tarde" seguia com tarde, 12:00 a 18:00, e a noite ficava de fora). Manha + "mais tarde" = o dia todo.
  if (v.operacao === 'horarios_livres' && v.a_partir === undefined) {
    const ap = v.hora !== undefined && bvgDepoisDas(v.texto_cliente, v.hora) ? v.hora
      : bvgMaisTarde(v.texto_cliente) ? v.hora || (v.periodo && BVG_PERIODOS[v.periodo][0]) : undefined;
    if (ap) { if (ap > '00:00') v.a_partir = ap; delete v.hora; delete v.periodo; }
  }
  if (v.proposta_id !== undefined && v.texto_cliente !== undefined && !bvgConfirmou(v.texto_cliente, v.operacao)) {
    return { ok: false, resultado: bvgRecusa('cliente_nao_confirmou', 'a mensagem do cliente não confirma: nada foi feito na agenda. Responda ao que ele disse em uma frase e pergunte de novo se pode confirmar') };
  }
  // acoes: as acoes de proposta que esta ferramenta reivindica na fase 2 (o Contexto do bv-graces le daqui; derivado, nao entra de fora)
  if (v.proposta_id !== undefined) v.acoes = BVG_ACOES[v.operacao] || '';
  // confirma: o que a fala confirmaria, por tipo de proposta (bvgFalaConfirma); derivado da fala, nao entra de fora. A transferencia o le
  // (trava confira_a_proposta, C6, 07/12) e a fase 2 do cancelar tambem (so o cancelamento dito executa a proposta da lista)
  if (v.texto_cliente !== undefined && (v.operacao === 'transferir_atendimento' || (v.operacao === 'cancelar' && v.proposta_id !== undefined))) {
    v.confirma = Object.fromEntries(BVG_TIPOS_SIM.map((k) => [k, bvgFalaConfirma(v.texto_cliente, k)]));
  }
  // sim_geral: a fala e um sim a um resumo de remarcar ou de trocar (a regra dessas propostas, a mesma do reagendar). So a fase 2 do
  // cancelar a le, quando a proposta reivindicada nao e de cancelar (bvgFase2); derivado da fala, nao entra de fora
  if (v.operacao === 'cancelar' && v.proposta_id !== undefined && v.texto_cliente !== undefined && bvgConfirmou(v.texto_cliente, 'reagendar')) v.sim_geral = true;
  // sim_no_cancelar: a fala cita cancelar e o sim, se existe, nao vem antes (bvgCancelarSemSimAntes). A ferramenta so reivindica
  // proposta de cancelar; a de agendar, de sequencia, de remarcar e de trocar seguem pendentes, e a recusa (pergunta fechada) sai no
  // bvgFase2. A proposta de cancelar segue com a regra dela (o cancelamento dito, confirma.cancelar_dito).
  if (v.proposta_id !== undefined && bvgCancelarSemSimAntes(v.texto_cliente)) {
    v.sim_no_cancelar = true;
    v.acoes = v.acoes.split(',').filter((a) => /^cancelar/.test(a)).join(',');
  }
  if (bvgCabeloEBarba(v.texto_cliente)) v.cabelo_barba = true; // derivado da fala: nao esta em BVG_CAMPOS, nao entra de fora
  if (v.operacao === 'listar_servicos' && bvgFalaConfirma(v.texto_cliente, 'outra')) v.disse_sim = true; // o sim a pergunta de repetir (bvgAceitouRepetir); derivado da fala
  if (v.operacao === 'transferir_atendimento' && v.texto_cliente !== undefined) {
    if (bvgCitaDuasPessoas(v.texto_cliente)) v.cita_duas_pessoas = true; // prova do duas_pessoas; derivado da fala, nao entra de fora
    if (bvgSoConsulta(v.texto_cliente)) v.so_consulta = true; // pergunta do agendamento que ja existe (289); derivado da fala
    if (bvMSoAgradeceu([v.texto_cliente], true)) v.so_confirma = true; // so confirma, agradece ou diz que vai (278); derivado da fala
    if (bvgCitaPacote(v.texto_cliente)) v.cita_pacote = true; // a fala fala do pacote (296); derivado da fala
    if (bvBarbeiroHumano({ nome: v.texto_cliente }, cfg.humanos)) v.cita_barbeiro_humano = true; // prova do motivo barbeiro_humano (M14); derivado da fala
    if (bvgNumeroAntigo(v.texto_cliente, v.telefone)) v.numero_antigo = true; // prova do ja_cliente com numero antigo; derivado da fala, nao entra de fora
    if (bvgCitaCrianca([v.texto_cliente])) v.crianca_no_turno = true; // item 16 (val2012): a crianca na fala deste turno, nao na sessao; derivado da fala
  }
  if (v.operacao === 'horarios_livres' && v.texto_cliente !== undefined) { // derivados da fala (bvDiaDito; os dois ultimos para bvgProximaPessoa); nao estao em BVG_CAMPOS
    const d = bvDiaDito(v.texto_cliente), { t } = bvFala(v.texto_cliente);
    if (d !== null) v.dia_dito = d;
    if (bvgMudaDita(t)) v.muda_dita = true;
    if (BVG_SEQ_AG.test(t)) v.depois_dito = true;
    // clausula do Jayme (revisao I3, 20/12): "tem horario pro Jayme?" e pedido dele, em qualquer forma; so confirmar o que ja tem, nao
    if (bvBarbeiroHumano({ nome: v.texto_cliente }, cfg.humanos) && !bvgSoConsulta(v.texto_cliente)) v.cita_barbeiro_humano = true;
    const q = bvgTrocaQualif(v.sinais.falas);
    if (q.length) v.troca_qualif = q; // a troca de servico pedida (bvgTrocaDe)
  }
  if (v.operacao === 'agendar' || v.operacao === 'horarios_livres') { // derivados da fala; nao entram de fora
    if (bvgCitaOutraPessoa(v.texto_cliente)) v.cita_outra_pessoa = true;
    if (bvgFalaTitular(v.texto_cliente)) v.fala_titular = true;
    if (v.texto_cliente !== undefined && !bvgCitaCrianca([v.texto_cliente])) v.turno_sem_crianca = true; // R88: so a fala deste turno
    if (v.operacao === 'agendar' && v.texto_cliente !== undefined) { const q = bvQualifPedidos(bvFala(v.texto_cliente).t); if (q.length) v.qualif_pedidos = q; } // troca_nao_e_remarcar
    if (v.operacao === 'agendar' && bvgHoraNaFala(v.texto_cliente)) v.hora_dita = true; // o toque guardado no cadastro nao vale contra ela (bvgToqueVale)
    if (v.operacao === 'agendar' && v.proposta_id === undefined && !/\?/.test(String(v.texto_cliente)) && bvgFalaConfirma(v.texto_cliente, 'outra') && BVG_E_OUTRO.test(bvFala(v.texto_cliente).t)) v.sim_e_outro = true; // 774: o sim a pendente vem antes; "ok, e outro dia?" e pergunta
  }
  // em toda operacao: a barreira da fase 2 vale tambem no reagendar e no cancelar que confirmam uma proposta (troca de servico)
  if (bvgCitaCrianca([v.texto_cliente, ...(Array.isArray(v.sinais.falas) ? v.sinais.falas : [])])) v.cita_crianca = true;
  // R113: crianca com idade de crianca na sessao, a prova fraca (bvCriancaDeIdade: portao e pergunta do resumo) e a forte (bvCriancaProvada:
  // so ela recusa o sim, rodada 4) da sequencia de adultos
  const fsCrianca = [v.texto_cliente, ...(Array.isArray(v.sinais.falas) ? v.sinais.falas : [])].map((f) => bvFala(f).t);
  if (bvCriancaDeIdade(fsCrianca)) v.crianca_idade = true;
  if (bvCriancaProvada(fsCrianca)) v.crianca_forte = true;
  if (v.operacao === 'meus_agendamentos' && v.texto_cliente !== undefined) { const h = bvgHoraSemDia(v.texto_cliente); if (h) v.hora_sem_dia = h; } // derivado da fala; nao esta em BVG_CAMPOS
  // item 20 (bvgEmCima); derivado da fala, nao entra de fora. Com o lembrete em cima da hora (sinais.lembrete_em_cima, do Preparar; owner,
  // 21/12) a recusa curta ("Não vou poder") tambem vale, amarrada a hora dele: a mesma regra do Preparar, com a mesma entrada
  if (v.operacao === 'cancelar' && v.proposta_id === undefined && v.texto_cliente !== undefined) { const d = bvgDesistiu(v.texto_cliente, v.sinais.lembrete_em_cima); if (d) v.desistiu = d; }
  delete v.texto_cliente;
  // Suite R18 (2026-11-16): depois de ver horarios o modelo nao tem mais o id do servico e manda o NOME; recusar fazia o
  // agente desistir ("a consulta nao aceitou o servico"). O nome vira servico_nome e e casado com o que foi ofertado/escolhido.
  if (v.id_opcao_servico !== undefined && !BVG_OPC.test(String(v.id_opcao_servico))) { v.servico_nome = String(v.id_opcao_servico).slice(0, 80); delete v.id_opcao_servico; }
  for (const k of ['id_opcao', 'id_opcao_servico', 'id_opcao_barbeiro', 'id_opcao_horario', 'id_opcao_agendamento', 'substitui_id_opcao_agendamento']) {
    if (v[k] !== undefined && !BVG_OPC.test(String(v[k]))) return ruim(k);
  }
  if (v.texto !== undefined && String(v.texto).length > 80) return ruim('texto');
  if (v.como_conheceu !== undefined && String(v.como_conheceu).length > 80) return ruim('como_conheceu');
  if (v.nascimento !== undefined && !bvgNascimentoOk(v.nascimento)) return ruim('nascimento');
  if (v.nome !== undefined && (String(v.nome).length < 2 || String(v.nome).length > 80)) return ruim('nome');
  for (const k of ['id_opcoes_servicos', 'id_opcoes_agendamentos']) { // o modelo pode mandar "1,2" ou '["1","2"]': aceita e converte; lista vazia = ausente
    if (typeof v[k] === 'string') { try { const j = JSON.parse(v[k]); v[k] = Array.isArray(j) ? j : v[k]; } catch (e) { /* nao e JSON */ } }
    if (typeof v[k] === 'string') v[k] = v[k].split(/[\s,;]+/).filter(Boolean);
    if (Array.isArray(v[k]) && v[k].length === 0) delete v[k];
  }
  for (const k of ['id_opcoes_servicos', 'id_opcoes_agendamentos']) { // FR-008: lista de 2..max_servicos ids curtos
    if (v[k] !== undefined && !(Array.isArray(v[k]) && v[k].length >= 2 && v[k].length <= ((cfg.encadeamento || {}).max_servicos || 3) && v[k].every((x) => BVG_OPC.test(String(x))))) return ruim(k);
  }
  v.contato_id = String(v.contato_id);
  const falta = {
    escolher_cliente: !v.id_opcao,
    horarios_livres: !v.data, // sem barbeiro: usa o escolhido no pedido (bvgPlano)
    cadastrar_cliente: !v.nome,
    agendar: !(v.id_opcao_horario || v.proposta_id),
    reagendar: !(v.proposta_id || v.id_opcao_horario), // sem o agendamento: vale o da recusa de presenca em pauta (bvgFase1)
    cancelar: !(v.proposta_id || v.id_opcao_agendamento || v.id_opcoes_agendamentos),
  }[v.operacao];
  return falta ? { ok: false, resultado: bvgRecusa('faltam_dados', 'faltam dados para esta ferramenta') } : { ok: true, in: v };
}

// Resolve id_opcao_* so contra o que foi ofertado a este contato (oferta corrente ou escolhas guardadas no pedido).
function bvgResolver(id, tipo, ctx) {
  if (id === undefined) return null;
  const o = ctx.opcoes;
  // item de acao ("Outro dia com <ele>", D5, 17/12) numa oferta de horarios nunca e horario: agendar nele da opcao_desconhecida (S2)
  const val = (r) => (!r.ok ? undefined : tipo === 'horario' && (r.item.valor || {}).acao ? null : r.item.valor);
  if (o && o.tipo === tipo) { const v = val(bvResolverOpcao(id, o)); if (v !== undefined) return v; }
  const p = ctx.pedido;
  if (tipo === 'servico' && p.servico && String(p.servico.opcao_id) === String(id)) return p.servico;
  if (tipo === 'servico' && p.ultimo && p.ultimo.servico && String(p.ultimo.servico.opcao_id) === String(id)) return p.ultimo.servico; // 'ult': ultimo atendimento
  if (tipo === 'servico') { // de uma lista anterior da conversa (sem o id da opcao dentro do servico)
    const v = (Array.isArray(p.servicos_vistos) ? p.servicos_vistos : []).find((x) => x && String(x.id) === String(id));
    if (!v) return null;
    const { id: _id, ...sv } = v;
    return sv;
  }
  if (tipo === 'barbeiro') return (p.barbeiros || []).find((b) => String(b.opcao_id) === String(id)) || (p.qualquer_opcao && String(p.qualquer_opcao) === String(id) ? { qualquer: true } : null); // o item "Qualquer barbeiro" segue valendo depois que a oferta muda
  if (tipo === 'agendamento') return (String(id) === 'rec' ? bvgRecusado(ctx) : null) || (p.agendamentos || []).find((a) => String(a.opcao_id) === String(id)) || null; // horarios_livres troca a oferta: a escolha do agendamento fica no pedido
  if (p.horarios_oferta && p.horarios_oferta.tipo === tipo) return val(bvResolverOpcao(id, p.horarios_oferta)) || null; // meus_agendamentos troca a oferta: os horarios mostrados ficam no pedido (C7, 2026-10-25)
  return null;
}

// Ids de servico valem para a conversa inteira (PROD, 23/11: com duas listas de servicos, o "1" da de cortes era tambem o "1" da de
// depilacoes; o agente pediu corte + duas depilacoes pelos ids e a sequencia saiu com tres depilacoes, agendada). O servico ja
// ofertado guarda o id; o novo ganha o seguinte. Fica em pedido.servicos_vistos (zera na sessao nova, com o pedido). O id leva "s"
// na frente ("s1", "s2"): nao e a posicao na lista, e um "2" digitado pelo cliente nunca resolve como servico. Depende de as
// ferramentas de um turno rodarem em serie (medido em 19/11): duas listagens ao mesmo tempo repetiriam ids.
function bvgIdsDeServico(vistos, itens) {
  const lista = (Array.isArray(vistos) ? vistos : []).filter((x) => x && /^s\d+$/.test(String(x.id)) && x.idServico);
  let prox = lista.reduce((m, x) => Math.max(m, Number(String(x.id).slice(1))), 0);
  const novos = itens.map((it) => {
    const k = lista.findIndex((x) => x.idServico === it.valor.idServico);
    const id = k >= 0 ? String(lista[k].id) : `s${++prox}`;
    if (k >= 0) lista[k] = { id, ...it.valor }; else lista.push({ id, ...it.valor }); // preco e duracao do registro acompanham a ultima leitura
    return { ...it, id };
  });
  return { itens: novos, lista };
}

// Busca de servico (atendimentos de 2026-11-15): a Graces filtra por trecho do nome, e "cabelo" so achava os combos com barba
// ("Cabelo adulto + barba"); quem pedia so o corte recebia as opcoes de R$ 150 e ia embora. Cabelo/cortar sem barba busca os
// cortes (so os de cabelo: "Corte de unha" sai); cabelo (ou corte) com barba busca os combos.
const bvgEhCombinado = (nome) => { const n = bvgNomeNorm(nome); return /\bbarbas?\b/.test(n) && /\b(?:cabelos?|cortes?)\b/.test(n); };
const bvgBuscaOsDois = (t) => bvgEhCombinado(bvgNomeNorm(t).replace(/\bcortar\b/g, 'corte')); // a busca junta cabelo (ou cortar) e barba
// Qualificador generico (PROD, 15/12, 3817 e 8426): "corte masculino" ia cru e nao achava nada, e "masculino" achava MAO e PE MASCULINO.
// So o corte com ele (ou ele sozinho) busca os cortes; infantil, juvenil, adulto, maquina, degrade e afins sao nome de servico e ficam.
const BVG_GENERICOS = '(?:masculino|social|normal|simples|tradicional)';
const BVG_CORTE_GENERICO = new RegExp(`^(?:(?:um|o|de|cortes?) )*${BVG_GENERICOS}(?: ${BVG_GENERICOS})*$`);
// PROD 19/12 (11116): "corte masculino adulto" ia cru e nao achava nada. Com um generico, o "adulto" e o corte adulto (nome de servico);
// infantil e juvenil nunca entram por aqui (a idade so com a idade dita, bvgSemIdade).
const BVG_CORTE_ADULTO = new RegExp(`^(?=.*\\b${BVG_GENERICOS}\\b)(?:(?:um|o|de|cortes?|${BVG_GENERICOS}) )*adult[oa]s?(?: ${BVG_GENERICOS})*$`);
const bvgSoCabelo = (t) => { const n = bvgNomeNorm(t); return (/\b(cabelos?|cortar)\b/.test(n) && !/\bbarbas?\b/.test(n)) || BVG_CORTE_GENERICO.test(n.replace(/[^a-z0-9]+/g, ' ').trim()); };
function bvgTermosServico(t) {
  if (bvgBuscaOsDois(t)) return ['cabelo'];
  if (BVG_CORTE_ADULTO.test(bvgNomeNorm(t).replace(/[^a-z0-9]+/g, ' ').trim())) return ['corte adulto'];
  return bvgSoCabelo(t) ? ['corte'] : [t];
}

// Cabelo e barba na mesma visita (owner, 2026-11-24): o atendimento ocupa dois horarios seguidos, e quem marca os dois e o servico
// combinado ("Cabelo adulto + barba", 80 min: a grade da Graces so traz inicio com os 80 min livres; 269 inicios de 4 barbeiros
// conferidos em 24/11, nenhum furado). O modelo mandava a lista geral (18 de 18 conversas no TESTE), e quem tocava em "corte adulto"
// ficava com um horario so. Decide o codigo, pela fala do cliente no turno (texto_cliente): so os dois ligados por "e", "mais",
// "com", "+", "/", "&" ou virgula. Nao sao os dois: "cortar a barba", "corte de barba", "cabelo, sem barba", "hoje e barba" (o
// verbo "e" vira "eh" antes de perder o acento), servico de outra pessoa ("corte do meu filho e barba"), bigode e os avulsos
// ditos pelo nome ("corte adulto e barba express": o cliente escolheu).
const BVG_CAB = BV_CAB; // agente.js, com bvEhCorte (o criterio de corte do barbeiro de costume, D2)
const BVG_CABELO_E_BARBA = [
  new RegExp(`\\b${BVG_CAB}\\b[^.!?;]{0,40}?(?:\\b(?:e|mais|com)\\b|[+,/&])\\s*(?:(?:fazer|tambem|a|as|da|minha|uma)\\s+){0,3}barbas?\\b`),
  new RegExp(`\\bbarbas?\\s*(?:\\b(?:e|mais)\\b|[+,/&])\\s*(?:(?:fazer|cortar|tambem|o|a|os|um|uma|meu|no|na)\\s+){0,3}${BVG_CAB}\\b`)];
// Outra pessoa citada na fala ("corte do meu filho", "pro meu pai"): o servico nao e so de quem escreve
// BVG_GENTE (o vocabulario das pessoas) e bvgCitaCrianca vivem em agente.js: a troca de servico da oferta (bvTrocaServico) os le
const BVG_OUTRA_PESSOA = new RegExp(`\\b${BVG_GENTE}\\b|\\b(?:pr[oa]|para|do|da)\\s+(?:[oa]\\s+)?(?:meu\\s+|minha\\s+)?(?:pai|irma[os]?|amig[oa]s?)\\b`);
// Avulsos ditos pelo nome (o cliente escolheu): nao sao os dois; tambem distinguem servico na regra do historico (BVG_QUALIF_SERVICO)
const BVG_NOMEADOS = 'infantil|juvenil|bigode|cavanhaque|express|design|lisa';
const BVG_NAO_E_OS_DOIS = new RegExp(`\\b(?:sem|nao|nem)\\s+(?:(?:a|fazer|quero|precisa|vou)\\s+){0,2}barbas?\\b|\\bbarbas?\\s+nao\\b(?=\\s*(?:[,.!?;]|$))|\\bso\\s+(?:o\\s+)?(?:cabelo|corte)\\b(?!\\s*(?:de\\s+cabelo\\s*)?(?:(?:e|mais|com)\\b|[+,/&]))|\\b(?:${BVG_NOMEADOS})\\b|${BVG_OUTRA_PESSOA.source}`);
// Duas pessoas ou mais no mesmo pedido (D1/D2, owner 08/12: o agente marca todas no cadastro de quem escreve). Prova do fluxo, em duas
// camadas: a base (outra pessoa de BVG_OUTRA_PESSOA + quem escreve) e a estendida, que so alimenta esta prova (BVG_OUTRA_PESSOA fica
// como era para nao mexer no cabelo e barba). So a outra pessoa nao basta: "pro meu filho de 10 anos" e o dependente no cadastro do
// titular (R6, owner 16/11). Quem escreve: "pra mim e", "eu e", "pros dois", "do pai e corte do filho".
// "eu e", "pra mim e": quem escreve junto (sem o "os dois", que tambem diz "os dois servicos")
const BVG_TITULAR_EU = '\\bmim\\s+(?:e|tambem)\\b|\\be\\s+(?:pr[ao]\\s+|para\\s+)?mim\\b|\\beu\\s+e\\b|\\be\\s+eu\\b(?=\\s*(?:[,.!?;:]|$|tambem\\b))';
const BVG_TITULAR_JUNTO = new RegExp(`${BVG_TITULAR_EU}|\\b(?:os|pros|para\\s+os|dos|nos)\\s+dois\\b|\\b(?:pai|mae)\\s+e\\s+(?:d?[oa]\\s+)?filh|\\b(?:d|pr)[oa]\\s+(?:pai|mae)\\b[^.!?;]{0,60}\\b(?:d|pr)[oa]s?\\s+filh|\\b(?:d|pr)[oa]s?\\s+filh[oa]s?\\b[^.!?;]{0,60}\\b(?:d|pr)[oa]\\s+(?:pai|mae)\\b`);
// Vocabulario de parentes da camada estendida: UMA lista (singular na base, plural so depois de preposicao). BVG_OUTRA_PESSOA fica como era
// (compoe o cabelo e barba); o teste de paridade garante que tudo o que ela cita esta aqui.
const BVG_PAR_BASE = 'filh[oa]|sobrinh[oa]|net[oa]|entead[oa]|marido|esposa|esposo|mulher|namorad[oa]|pai|mae|irma[os]?|amig[oa]|prim[oa]|cunhad[oa]|tio|tia|avo|genro|nora';
const BVG_PAR_PLURAL = 'filh[oa]s|sobrinh[oa]s|net[oa]s|entead[oa]s|pais|irma[os]s?|amig[oa]s|prim[oa]s|cunhad[oa]s|tios|tias|avos'; // "criancas" so como "meninas/meninos": fora (pergunta de loja)
const BVG_PAR = `(?:${BVG_PAR_BASE})`;
// Com numero antes, "criancas" e pedido (PROD 15/12: "2 crianças"); sem numero segue fora ("tem corte para crianças?")
const BVG_GENTE_N = `${BVG_PAR_PLURAL}|criancas|meninos|meninas`;
const BVG_ART = '(?:(?:meu|minha|o|a|pr[oa]|para|d[oa])\\s+)';
// colega que tambem corta (subconjunto de BVG_PAR_BASE): "o amigo dele" e a segunda pessoa; "o pai dele" e acompanhante
const BVG_PAR_COLEGA = 'amig[oa]|amiguinh[oa]|colega|prim[oa]|priminh[oa]|irma[os]?|irmaozinh[oa]|irmazinh[oa]';
const BVG_LEVA = 'leva|levo|traz|vai|vao|vem|veem';
const BVG_NUM_EXT = 'dois|tres|quatro|cinco|seis';
const BVG_NUM = `[2-9]|${BVG_NUM_EXT}`;
const BVG_NOS_N = `nos\\s+(?:${BVG_NUM}|duas)`;
const BVG_DUAS_ESTENDIDA = [
  // plural so depois de "pra/para/de" ("pros filhos", "corte dos meus filhos"): "meus filhos adoraram" e "tem corte para criancas?" ficam de fora
  new RegExp(`\\b(?:pr[oa]s?|para|d[oa]s?)\\s+(?:(?:os|as|meus|minhas|dois|duas|[2-9])\\s+){0,2}(?:${BVG_PAR_PLURAL})\\b`),
  new RegExp(`(?<!\\b(?:tenho|tem|temos|tinha)\\s+(?:meus\\s+)?)\\b(?:dois|duas|tres|quatro|[2-9])\\s+(?:${BVG_GENTE_N})\\b`), // "meus dois filhos" ("tenho dois filhos" nao e pedido)
  // par ligado por "e", "mais" ou "+", sem o acompanhante que leva ("meu filho e o pai dele vao la", "pro meu filho e minha esposa leva ele")
  new RegExp(`\\b${BVG_ART}{0,2}${BVG_PAR}\\s*(?:\\b(?:e|mais)\\b|\\+)\\s*${BVG_ART}{0,3}(?:(?:uma?\\s+)?(?:${BVG_PAR_COLEGA})\\b(?!\\s+(?:del[ea]\\s+)?(?:${BVG_LEVA}))|${BVG_PAR}\\b(?!\\s+(?:dele|dela|${BVG_LEVA})))`),
  // "nos N" (sem acento, pode ser a contracao): depois de pra/para e o pronome; sozinho, so sem plural logo a seguir ("nos dois horarios"); verbo em -mos, "as/mais/depois/antes/juntos" liberam. "nós N" com acento: BVG_NOS_ACENTO
  new RegExp(`\\b(?:pr[ao]|para)\\s+${BVG_NOS_N}\\b|\\b${BVG_NOS_N}\\b(?!\\s+(?!(?:as|mais|depois|antes|juntos|[a-z]+(?<!proxi|ulti|mes|pri)mos)\\b)[a-z]+s\\b)`),
  // "pras 3" e a hora: so "pros N" e "para os N"
  new RegExp(`\\b(?:${BVG_NUM}|duas)\\s+(?:cadeiras|pessoas)\\b|\\b(?:pros|para\\s+os)\\s+(?:${BVG_NUM})(?=\\s*(?:[,.!?;:]|$))|\\bsomos\\s+(?:${BVG_NUM})\\b|\\b(?:para|pra)\\s+(?:${BVG_NUM_EXT})(?=\\s*(?:[,.!?;:]|$))`),
  /\bfilh[oa]\s+de\s+\d+(?:\s+anos?)?\s+e\s+(?:o|a)\s+de\s+\d+/]; // "meu filho de 8 e o de 12"
const BVG_PARENTE_ESTENDIDO = new RegExp(`\\b(?:meu|minha)\\s+${BVG_PAR}\\b`); // so junto de quem escreve
// "nós" com acento e sempre o pronome (o acento some em bvgNomeNorm, por isso a prova olha o texto cru)
const BVG_NOS_ACENTO = /(?:^|[^\p{L}])nós\s+(?:[2-9]|dois|duas|tres|três|quatro|cinco|seis)(?![\p{L}\d])/u;
const bvgCitaDuasPessoas = (t) => {
  if (BVG_NOS_ACENTO.test(String(t || '').slice(0, 600).toLowerCase().normalize('NFC'))) return true;
  const n = bvgNomeNorm(String(t || '').slice(0, 600));
  return (BVG_OUTRA_PESSOA.test(n) && BVG_TITULAR_JUNTO.test(n)) || BVG_DUAS_ESTENDIDA.some((re) => re.test(n)) || (BVG_PARENTE_ESTENDIDO.test(n) && new RegExp(BVG_TITULAR_EU).test(n));
};
// Quantas pessoas a fala pede (G-a, PROD 15/12): 0 sem a prova acima; com ela, o maior numero dito de gente ("2 crianças", "meus dois
// filhos", "pros 3", "nós três", "somos 3", "3 cadeiras"), mais quem escreve quando o numero e so dos outros ("eu e meus 2 filhos" = 3);
// sem numero, 2. Soma de dois grupos ligados (PROD 13/12, contato 8731: "2 crianças e 1 adulto" contava 2, o maior numero): 3.
const BVG_N_OUTROS = new RegExp(`\\b(${BVG_NUM}|duas)\\s+(?:${BVG_GENTE_N})\\b`, 'g');
const BVG_N_TODOS = new RegExp(`\\b(?:pros|para\\s+os|nos|somos)\\s+(${BVG_NUM}|duas)\\b|\\b(${BVG_NUM}|duas)\\s+(?:cadeiras|pessoas)\\b`, 'g');
const BVG_N_GRUPO = `(${BVG_NUM}|duas|1|um|uma)\\s+(?:${BVG_GENTE_N}|crianca|filh[oa]|adult[oa]s?)`;
const BVG_N_SOMA = new RegExp(`\\b${BVG_N_GRUPO}\\s*(?:,|\\+|\\be\\b|\\bmais\\b)\\s*${BVG_N_GRUPO}\\b`, 'g');
const bvgNumGente = (x) => ({ um: 1, uma: 1, ...BV_NUM_EXTENSO })[x] || Number(x);
const bvgPessoas = (t) => {
  if (!bvgCitaDuasPessoas(t)) return 0;
  const n = bvgNomeNorm(String(t || '').slice(0, 600)), maior = (re) => Math.max(0, ...[...n.matchAll(re)].map((m) => bvgNumGente(m[1] || m[2])));
  const outros = maior(BVG_N_OUTROS), soma = Math.max(0, ...[...n.matchAll(BVG_N_SOMA)].map((m) => bvgNumGente(m[1]) + bvgNumGente(m[2])));
  return Math.max(2, soma, maior(BVG_N_TODOS), outros + (outros && new RegExp(BVG_TITULAR_EU).test(n) ? 1 : 0));
};
// D2 (owner, 18/12; PROD 18/12, contatos 3788 e 3832): "dois cortes" numa fala e outra pessoa citada em qualquer fala da sessao ("Para o
// meu pai") valem N pessoas; a conta por fala nao juntava as duas. Sem outra pessoa na sessao nao prova (o agente pergunta para quem, e a
// resposta que a cita prova). Fica de fora o que ja existe ou sai do pacote ("tenho/faltam/os dois cortes"), cancelar e remarcar, e
// "N servicos" (cabelo e barba de uma pessoa); horario, agendamento e vaga nao contam com cabelo e barba na sessao, de quem for (dois
// horarios seguidos de uma pessoa so, BVG_CABELO_E_BARBA). "São 2" com crianca ou outra pessoa na sessao tambem conta (PROD 10/12, contato
// 3851: "Criança São 2 <nome> e <nome>"); a hora ("são 2 horas", "são 2 e meia", "são 2 da tarde") nao. Dois nomes proprios sem numero
// (contato 280) seguem fora. Revisao (18/12): "N cortes" so prova com quem escreve ou uma 2a pessoa dita em alguma fala ("pra mim",
// "comigo", "outro pro", "mais alguém", BVG_TITULAR_EU) ou com o "sim" que cita a pessoa, logo depois da fala do numero que nao a
// cita (a resposta a "para você e mais alguém?"; um "sim" a outra pergunta nao prova): "dois horários pro meu filho" (dois dias dele)
// e "me manda dois horários pra eu escolher" sao de uma pessoa. Vale o ultimo numero dito ("na verdade três cortes").
// shortcut: "duas barbas" + "pro meu irmão" fica 0; o agente pergunta e a resposta prova.
const BVG_SAO_N = new RegExp(`\\bsao\\s+(${BVG_NUM}|duas)\\b(?!\\s*(?:h\\b|hs\\b|horas?\\b|e\\s+(?:meia|\\d)|[:\\d]|d[ae]\\s+(?:manha|tarde|noite)|reais|minutos?|mes(?:es)?|semanas?|dias?|anos?|vezes|hrs?))`);
const BVG_N_SERVICO = new RegExp(`(?<!\\b(?:tenho|tem|temos|tinha|falta|faltam|resta|restam|sobram|fiz|os|as|nos|dos|esses|essas|meus|minhas|seus|ultimos|proximos)\\s+)\\b(${BVG_NUM}|duas)\\s+(cortes|barbas|horarios|agendamentos|vagas)\\b`);
const BVG_N_NAO_NOVO = /\b(?:cancel|desmarc|remarc|reagend|pacote|plano)/;
const BVG_MAIS_ALGUEM = /\bmais\s+alguem\b/; // "outra pessoa" ja e do bvgCitaOutraPessoa (BVG_PRA_PESSOA)
const BVG_N_LADOS = new RegExp(`${BVG_TITULAR_EU}|\\b(?:pr[ao]|para)\\s+mim\\b|\\bcomigo\\b|\\boutr[oa]\\s+(?:pr[ao]|para)\\b|${BVG_MAIS_ALGUEM.source}`);
// O numero dito por ultimo na sessao (falas ja em bvgNomeNorm): ms, um por fala; m, o ultimo; deGente: nao e cabelo e barba de um so
const bvgNDaSessao = (fs) => {
  const ms = fs.map((f) => !BVG_N_NAO_NOVO.test(f) && (BVG_N_SERVICO.exec(f) || BVG_SAO_N.exec(f))), m = ms.filter(Boolean).pop();
  return { ms, m, deGente: !!m && (/^(?:cortes|barbas)$/.test(m[2]) || !fs.some((f) => BVG_CABELO_E_BARBA.some((re) => re.test(f)))) };
};
const bvgPessoasSessao = (falas) => {
  const cru = (Array.isArray(falas) ? falas : []).map((f) => String(f || '').slice(0, 600)), fs = cru.map(bvgNomeNorm), { ms, m, deGente } = bvgNDaSessao(fs);
  const lados = !!m && (!m[2] || fs.some((f, k) => BVG_N_LADOS.test(f) || (k > 0 && !!ms[k - 1] && /^(?:(?:e\s+)?s+i+m+|isso|s)\b/.test(f) && bvgCitaOutraPessoa(cru[k]) && !bvgCitaOutraPessoa(cru[k - 1]))));
  const outra = lados && cru.some((f, k) => bvgCitaOutraPessoa(f) || BVG_MAIS_ALGUEM.test(fs[k])) && deGente;
  return Math.max(0, outra ? bvgNumGente(m[1]) : 0, ...cru.map(bvgPessoas));
};
// "Dois horários com o Rodrigo" (PROD 19/12, 774): N horarios ou cortes sem pessoa que prove N pessoas (bvgPessoasSessao 0). Podem ser
// dois dias dele: a ferramenta manda perguntar uma vez para quem e o outro (bvgPessoasFalta). Nao contam: "pra eu escolher" e "me manda
// N horarios" (opcoes), "pra mim" e "comigo" (ja disse para quem) e outra pessoa citada ("dois horarios pro meu filho, sabado e domingo":
// uma pessoa so, como em bvgPessoasSessao). -> N ou 0
const bvgNSemPessoa = (falas) => {
  const cru = (Array.isArray(falas) ? falas : []).map((f) => String(f || '').slice(0, 600)), fs = cru.map(bvgNomeNorm), { m, deGente } = bvgNDaSessao(fs);
  if (!m || !m[2] || !deGente || cru.some(bvgCitaOutraPessoa)) return 0;
  return fs.some((f) => /\b(?:pra|para)\s+(?:eu\s+escolher|mim)\b|\bcomigo\b|\b(?:me\s+)?(?:mand|mostr|pass|envi)[ae]\b/.test(f)) ? 0 : bvgNumGente(m[1]);
};
// A fala cita outra pessoa (F1, 14/12): o horario e de outra pessoa, nao do titular; so libera o servico contido (bvgIncluso, D1/D2).
// O parente adulto so conta com "pra/do/e" antes: "valeu meu amigo", "obrigado meu irmão" sao vocativo (revisao F1, 14/12).
const BVG_PRA_PESSOA = new RegExp(`\\b(?:pr[oa]s?|para|d[oa]s?|e)\\s+(?:[oa]s?\\s+)?(?:meu|minha|meus|minhas)\\s+(?:${BVG_PAR_BASE}|${BVG_PAR_PLURAL})\\b|\\boutra\\s+pessoa\\b|\\bnao\\s+eh?\\s+(?:pr[ao]|para)\\s+mim\\b`);
const bvgCitaOutraPessoa = (t) => { const n = bvgNomeNorm(String(t || '').slice(0, 600)); return bvgCitaDuasPessoas(t) || BVG_OUTRA_PESSOA.test(n) || BVG_PRA_PESSOA.test(n); };
// Troca de servico pedida (TESTE 21/12, R112: "trocar o corte adulto pelo corte com máquina", e a busca do novo depois da lista de
// servicos saiu como servico a mais): os qualificadores (BV_QUALIF) da ultima das 3 ultimas falas da sessao com "troca" ou "no lugar",
// sem outra pessoa, negacao ou hipotese ("não quero trocar", "se eu trocar"; a regra do cancelar), pergunta de preco, nem troca de
// horario, dia ou barbeiro. Ela e as falas depois dela nao podem manter o agendamento nem pedir servico a mais ("esquece", "deixa o
// adulto", "mantém", "também"; revisao da rodada 4: o sim apagaria o que ele mandou manter). [] sem pedido.
const BVG_TROCA = /(?:^|[^a-z])(?:troc[a-z]*|no lugar)(?:$|[^a-z])/, BVG_NAO_TROCA = bvgNaoVerbo('troc', 'troc(?:ar|o)');
const BVG_FICA = /(?:^|[^a-z])(?:tambem|a mais|junto|alem|mant(?:em|er|enha)|deixa|esquece|desist[a-z]*)(?:$|[^a-z])/;
const BVG_TROCA_OUTRA = /(?:^|[^a-z])troc[a-z]*\s+(?:(?:o|a|de|do|da|meu|minha)\s+){0,2}(?:horario|hora|dia|data|barbeiro)|(?:^|[^a-z])(?:quanto|barat[oa]|valor|preco)(?:$|[^a-z])/;
const bvgTrocaQualif = (falas) => {
  const ts = (Array.isArray(falas) ? falas.slice(-3) : []).map((f) => bvFala(f).t);
  const k = ts.map((t) => BVG_TROCA.test(t) && !BVG_NAO_TROCA.test(t) && !BVG_TROCA_OUTRA.test(t) && !bvgCitaOutraPessoa(t)).lastIndexOf(true);
  return k < 0 || ts.slice(k).some((t) => BVG_FICA.test(t) || BVG_NAO_TROCA.test(t)) ? [] : bvQualifPedidos(ts[k]); // a negacao depois da troca tambem desfaz (B5-1)
};
// O agendamento que a troca pedida tira (marca `troca` da oferta): o da busca (`a`, id_opcao_agendamento com o servico novo) ou o unico
// futuro do dia buscado (sem nenhum nele, de todos) em que a fala pede o que o servico novo tem e ele nao. Nunca servico de idade, de
// pacote ou com barbeiro so da equipe. -> marca ou null
function bvgTrocaDe(ctx, cfg, s, qs, a, data) {
  const tem = (x, q) => bvNormalizarDescricao(String(x || '')).toLowerCase().includes(q);
  const ok = (f) => !!f && !!f.idAgenda && f.idServico !== s.idServico && qs.some((q) => tem(s.nome, q) && !tem(f.servico, q)) && !bvServicoDeIdade(f.servico)
    && !bvgEhPacote(ctx, f.idAgenda, f) && !bvBarbeiroHumano({ idProfissional: f.idProfissional, apelido: f.profissional }, cfg.humanos);
  if (!cfg.remarcarNoAgendar || !s || !Array.isArray(qs) || !qs.length || bvServicoDeIdade(s.nome)) return null; // chave desligada: sem marca
  if (a) return ok(a) ? bvgMarcaRec(a) : null;
  const fs = (Array.isArray(ctx.pedido.futuros) ? ctx.pedido.futuros : []).filter(ok), dia = fs.filter((f) => String(f.horaInicio).slice(0, 10) === data);
  const c = dia.length ? dia : fs;
  return c.length === 1 ? bvgMarcaRec(c[0]) : null;
}
// Fala que nao responde "para quem é?" (revisao F1, 14/12): sem fala, o sim, a troca ("só cabelo", "sem a barba", "troca") ou o proprio
// cliente ("pra mim", "eu mesmo"), sem "pra/do" + alguem ("pode marcar pro Lucas" responde). Ver bvgRespondeuQuem.
const BVG_PRA_ALGUEM = /\b(?:pr[oa]|para|d[oa])\s+(?:(?:[oa]|meu|minha)\s+)?(?!(?:[oa]|meu|minha|mim|eu|mesm[oa]|agora|hoje|amanha|depois|cedo|tarde|manha|noite|semana|proxim[oa]|segunda|terca|quarta|quinta|sexta|sabado|domingo|dia|hora|horario|corte|cabelo|barba|servico|jeito)\b)[a-z]{3,}/;
const BVG_FALA_PROPRIA = /\btroc|\bno\s+lugar\b|\bso\s+(?:[oa]\s+)?(?:cabelo|corte|barba)\b|\b(?:sem|tira|tirar|tire|nao|nem)\s+(?:(?:a|da|fazer|quero|precisa|vou)\s+){0,2}barbas?\b|(?<!\bnao\s+(?:eh?\s+)?)\b(?:pr[ao]|para)\s+mim\b|\beu\s+mesm[oa]\b|(?<!\bnao\s+)\bsou\s+eu\b/;
const bvgFalaTitular = (t) => { const n = bvgNomeNorm(String(t || '').slice(0, 600).replace('(sem texto)', '')); return !/[a-z]/.test(n) || (!BVG_PRA_ALGUEM.test(n) && (bvgFalaConfirma(t, 'outra') || BVG_FALA_PROPRIA.test(n))); };
// Prova do numero antigo (owner, 10/12): a fala traz um telefone com DDD diferente do deste WhatsApp, ou diz que nao usa mais o numero do cadastro
// (ou que so usa este). So o booleano sai daqui: o numero dito nunca e guardado nem buscado na Graces (FR-020). Fala de terceiro (loja, barbeiro) nao vale.
const BVG_FONE = '(?:numero|celular|telefone|fone|chip|linha|whats(?:app)?|zap)';
const BVG_NUM_ART = '(?:(?:o|a|esse|essa|este|esta|aquele|aquela|meu|minha)\\s+){0,2}';
const BVG_NUM_FONE = /(?<![\d/,])(?<!\d:)(?:\+?55[\s.-]{0,3})?\(?0?([1-9]{2})\)?[\s.-]{0,3}(9[\s.-]?\d{4}|[2-9]\d{3})[\s.-]?(\d{4})(?![\d/:])/g;
// depois do objeto: de terceiro ("de vcs", "da loja", "dele", "da minha esposa") e variantes que nao sao o numero ("fixo", "business") nao valem; "do (meu) cadastro" e "do celular antigo" valem
const BVG_NUM_FIM = `\\b(?!\\s+(?:fixo|business|dele|dela|deles|delas)\\b)(?!\\s+d[aeo]s?\\s+(?!(?:(?:meu|minha)\\s+)?(?:cadastro|${BVG_FONE.slice(3, -1)})\\b)\\w)`;
const BVG_NUM_NEG = '(?:nao|n|nn|naum)';
const BVG_NUM_USO = `(?:uso|tenho|utilizo|(?:estou|to|tou)\\s+(?:mais\\s+)?(?:usando|com))`;
const BVG_NUM_DECL = [
  new RegExp(`\\b${BVG_NUM_NEG}\\s+${BVG_NUM_USO}\\s+(?:mais\\s+)?(?:acesso\\s+(?:a|ao)\\s+)?${BVG_NUM_ART}${BVG_FONE}(?:\\s+mais\\b)?${BVG_NUM_FIM}`),
  // objeto antes do verbo: "esse numero eu nao uso mais", "o numero que ta no cadastro eu nao tenho mais"
  new RegExp(`\\b${BVG_NUM_ART}${BVG_FONE}\\b(?:(?!voces|vcs|\\bvc\\b|loja|barbearia|dele|dela)[^.!?;]){0,30}?\\b${BVG_NUM_NEG}\\s+${BVG_NUM_USO}\\s+mais\\b`),
  new RegExp(`\\b(?:so|agora\\s+so)\\s+(?:uso|tenho|utilizo)\\s+(?:este|esse|esta|essa)(?:\\s+${BVG_FONE}(?:\\s+(?:agora|mesmo|hoje|atualmente|aqui))?|\\s+(?:agora|hoje|atualmente|aqui))(?=\\s*(?:[,.!?;:]|$))`),
  new RegExp(`\\bagora\\s+so\\s+(?:uso|tenho|utilizo)\\s+(?:este|esse|esta|essa)\\b`),
  new RegExp(`(?<!\\b(?:nao|nunca|n)\\s+)\\b(?:mudei|troquei|perdi)\\s+(?:de\\s+|d?o\\s+|meu\\s+)*(?:o\\s+)?(?:numero|celular|telefone|fone|chip|zap|whats(?:app)?)\\b${BVG_NUM_FIM}`),
  /\bmeu\s+(?:numero|celular|telefone|chip)\s+mudou\b/,
  new RegExp(`\\b(?:perdi|nao\\s+tenho\\s+mais)\\s+${BVG_NUM_ART}${BVG_FONE}\\s+antigo\\b`)];
const BVG_NUM_MESMO = /\bo\s+mesmo\b|\bmesmo\s+(?:numero|celular|chip|whats)|\bcontinua\b/; // "troquei de celular mas o numero e o mesmo"
const bvgNumeroAntigo = (texto, telefone) => {
  const { t } = bvFala(texto);
  if (!BVG_NUM_MESMO.test(t) && BVG_NUM_DECL.some((re) => re.test(t))) return true;
  const meu = bvMCelular(telefone);
  return [...t.matchAll(BVG_NUM_FONE)].some((m) => bvMCom9(m[1] + bvMDig(m[2]) + m[3]) !== meu);
};
// Pergunta sobre o agendamento que ja existe (PROD 16/12, 289: "Jayme bom dia, poderia confirmar meu horário? Lembro que deixei marcado"
// foi transferido como pedido de horario com ele). Lista branca, nao negra (revisao da onda 3: "quero passar meu horário pra domingo"
// virava consulta): a fala cita o proprio horario (BVG_CONSULTA) E pergunta pelo que ja existe (BVG_PERGUNTA_EXISTE), sem nenhuma palavra
// de pedido, mudanca, cancelamento, atraso ou hora dita (BVG_PEDE_HORARIO). Na duvida, nao e consulta e a transferencia segue como era.
const BVG_CONSULTA = /(?:^|[^a-z])(?:(?:meu|minha)\s+(?:proxim[oa]\s+)?(?:horario|agendamento|hora|reserva|corte)|(?:deixei|tenho|tinha|ta|esta|estou|ficou|fiquei)\s+(?:[a-z]+\s+){0,2}(?:marcad|agendad)[oa]s?)(?:$|[^a-z])/;
const BVG_PERGUNTA_EXISTE = /(?:^|[^a-z])(?:confirm[a-z]*|que (?:dia|horas?)|qual (?:dia|horario|hora)|quando (?:e|era|ficou)|esqueci|lembr[a-z]*|(?:ta|esta|ficou|continua) (?:confirmad|marcad|agendad|mantid|de pe))/;
const BVG_PEDE_HORARIO = new RegExp('(?:^|[^a-z])(?:marcar|marca|marque|agendar|agende|remarc[a-z]*|reagend[a-z]*|mud[a-z]*|troc[a-z]*|adiant[a-z]*|desmarc[a-z]*|cancel[a-z]*|encaix[a-z]*|vagas?|disponib[a-z]*|disponivel|cortar|outr[oa]|nov[oa]|sempre|atras[a-z]*'
  + '|pode ser|quer[oa]?|queria|consig[a-z]*|consegu[a-z]*|pass[a-z]*|jog[a-z]*|antecip[a-z]*|empurr[a-z]*|mais (?:cedo|tarde)|antes|depois|inclu[a-z]*|coloc[a-z]*|acrescent[a-z]*|junto|nao vou|nao posso|poder ir|cheg[a-z]*|caminho|levar|tem|teria)(?:$|[^a-z])'
  + '|(?:^|[^a-z])(?:tem|teria|ha|existe)\\s+(?:[a-z]+\\s+){0,2}horarios?(?:$|[^a-z])|\\d{1,2}\\s*(?:h|:\\d{2})|(?:^|[^a-z])as\\s+\\d');
// Proxima pessoa do pedido (bvgProximaPessoa, revisao de 17/12): na duvida, agendamento novo (a 1a fica no horario e o resumo avisa
// "já tem às 18:00"); remarcacao (`rec`, com o sim) so com mudanca dita, forte ou fraca, nao negada ("não", "nem" ate 3 palavras antes,
// sem passar de pontuacao, ou "não" logo depois). A fraca cede a prova forte da proxima pessoa (outro(a), segundo(a), proximo(a) + pessoa;
// "o outro"/"a outra" sozinhos, nunca de dia, horario, barbeiro, servico, semana ou vaga) e a sequencia dita (BVG_SEQ_AG); a forte, a
// nenhuma. Texto de bvFala (minusculo, sem acento).
// Os verbos repetem os do BVG_PEDE_HORARIO de proposito: o 289 fica byte a byte igual ao 64c7f0d.
const BVG_PROX_PROVA = new RegExp(`(?:^|[^a-z])(?:(?:outr|segund|proxim)[oa]s?\\s+(?:${BVG_GENTE}|pessoas?|irma[os]?|garot[oa]s?)(?![a-z])`
  + '|(?:[oa]|[dn][oa]|pr[oa]|pel[oa])\\s+outr[oa](?![a-z])(?!\\s+(?:dias?|horarios?|horas?|barbeiros?|profissional|servicos?|cortes?|semanas?|vagas?|vez|mes|data|periodo|turno|opcao|agendamentos?|marcacao|reserva|segunda|terca|quarta|quinta|sexta|sabado|domingo|feira|fim)(?![a-z])))');
const BVG_MUDA_FORTE = /(?:^|[^a-z])(?:remarc|reagend|mud|troc|desmarc|cancel|alter(?!nativ)|adi[aeo](?!nt)|antecip)[a-z]*/g;
// Outra hora pedida ("mais cedo", "mais tarde", "outro horário"): mudanca fraca e, na remarcacao, a recusa da mesma hora (bvgMesmaHora)
const BVG_OUTRA_HORA = 'mais\\s+(?:cedo|tarde)|outr[oa]\\s+horario';
const BVG_MUDA_FRACA = new RegExp(`(?:^|[^a-z])(?:pass[a-z]*|jog(?:a|ar|ue)|empurr[a-z]*|bot[a-z]*|coloc[a-z]*|deix[a-z]*|atras[a-z]*|adiant[a-z]*|${BVG_OUTRA_HORA}|outr[oa]\\s+dia|em\\s+vez|no\\s+lugar|na\\s+verdade|nao\\s+pode|[oa]\\s+primeir[oa])(?![a-z])`, 'g');
const bvgNaoNegado = (re, t) => [...t.matchAll(re)].some((m) => {
  const antes = t.slice(0, m.index + /^[^a-z]*/.exec(m[0])[0].length).split(/[,.;!?]/).pop().match(/[a-z0-9]+/g) || [], depois = t.slice(m.index + m[0].length).match(/[a-z0-9]+/) || [];
  return !antes.slice(-3).some((w) => w === 'nao' || w === 'nem') && depois[0] !== 'nao'; // o "nao" de "nao pode" e do sinal: nao o anula
});
const bvgMudaDita = (t) => bvgNaoNegado(BVG_MUDA_FORTE, t) || (!BVG_PROX_PROVA.test(t) && !BVG_SEQ_AG.test(t) && bvgNaoNegado(BVG_MUDA_FRACA, t));
// "logo depois", "dps", "em seguida", "na sequência", "logo após", "depois dele/dela/desse/dessa/do horário dela": a sequencia do
// agendamento, a hora minima da proxima pessoa. "Depois do almoço/da escola/do trabalho" nao e (nem "logo depois do almoço").
const BVG_SEQ_AG = /(?:^|[^a-z])(?:logo\s+(?:depois|dps|apos)(?!\s+d[aeo]s?\s)|(?:logo\s+)?(?:depois|dps|apos)\s+(?:(?:d(?:ess|est|aquel)[ea]s?|disso|disto)|(?:(?:d[oa]s?|[oa]s?)\s+)?(?:del[ea]s?|horario|corte|primeir[oa]|outr[oa]|ultim[oa]|irma[o]?|filh[oa]|menin[oa]|crianca))|(?:logo\s+)?em\s+seguida|na\s+sequencia)(?![a-z])/;
const bvgSoConsulta = (texto) => { const { t } = bvFala(texto); return BVG_CONSULTA.test(t) && BVG_PERGUNTA_EXISTE.test(t) && !BVG_PEDE_HORARIO.test(t); };
// A fala fala do pacote ("foi o último do pacote?", "quantas sessões tenho?", "qual meu saldo?"): a transferencia pelo pacote segue (296, abaixo)
const bvgCitaPacote = (texto) => /(?:^|[^a-z])(?:pacotes?|sess(?:ao|oes)|plano|combo|saldo|creditos?|resta|restam|falta|faltam)(?:$|[^a-z])/.test(bvFala(texto).t);
const bvgCabeloEBarba = (t) => {
  const n = bvgNomeNorm(String(t || '').slice(0, 600).replace(/(^|\s)(?:é|é)(?=\s|$)/gi, '$1eh'));
  return !BVG_NAO_E_OS_DOIS.test(n) && BVG_CABELO_E_BARBA.some((re) => re.test(n));
};
// Lista de servicos so com os combinados: uma vez (se a oferta atual ja e essa, o cliente viu e quer outra coisa), so quando a busca
// do modelo e de cabelo/barba ou geral ("sobrancelha" segue como pedida) e so para quem nao tem agendamento futuro (com um ja
// marcado, "barba e cabelo" pode ser incluir o que falta: vale o horario colado do servico a mais).
const BVG_BUSCA_DOS_DOIS = new RegExp(`\\b(?:${BVG_CAB}|barbas?)\\b`); // "maquina" tambem: "máquina e barba" virava busca por "maquina" (TESTE, 24/11)
function bvgListarOsDois(i, ctx, t, cfg) {
  const of = ctx.opcoes && ctx.opcoes.tipo === 'servico' && Array.isArray(ctx.opcoes.itens) ? ctx.opcoes.itens : [];
  // quem tem pacote (pedido.dois_pacote, da listagem anterior) segue no mesmo caminho quando o modelo lista "cabelo e barba" de novo
  // num turno sem a fala (TESTE, 24/11: depois de "barba design" ele listava outra vez e saiam os combinados)
  return (!!i.cabelo_barba || (!!ctx.pedido.dois_pacote && bvgBuscaOsDois(t))) && !(Array.isArray(ctx.pedido.futuros) && ctx.pedido.futuros.length) && !(of.length && of.every((x) => bvgEhCombinado(x.rotulo)) && ctx.pedido.dois_turno !== i.turno_id) // "uma vez" e por turno: duas buscas no mesmo turno (TESTE, 24/11) nao desfazem a lista
    && (!t || BVG_BUSCA_DOS_DOIS.test(bvgNomeNorm(t)))
    // I3 (revisao H1, 22/12): com a pergunta de repetir em aberto, "sim, barba e cabelo" e o sim; a busca pelo nome de um servico da visita segue
    && !(cfg.repetirDescrito && bvgRepetirAberto(i, ctx) && bvgNomeDaVisita(ctx.pedido.ultimo, t));
}
// Servico descrito com as palavras do cliente (owner, 22/12; PROD 18 a 22/12, 7 sessoes; contato 325: quem faz corte com maquina e BARBA
// EXPRESS com o Rodrigo disse "barba e cabelo", recebeu a lista dos combinados e marcou outro servico, mais caro, com outro barbeiro). A
// ultima fala da sessao que cita servico (sinais.falas, do fluxo; nunca o modelo) o descreve de forma generica e compativel com a visita do
// ultimo corte (pedido.ultimo): nada e listado e a ferramenta manda propor repetir a visita com o de costume (bvRegraRepetir, bvRegraUltimo:
// o texto da linha do contexto). Compativel: o mesmo tipo (cabelo, barba ou os dois; os dois pela regra de bvgCabeloEBarba) e nenhuma
// palavra que distingue servico fora dos nomes da visita ("só a barba" de quem fez corte e barba, "pigmentação", "degradê e barba" de quem
// fez maquina seguem como antes). Tambem como antes: chave desligada (graces.repetir_descrito), lista de servicos na tela, agendamento futuro
// (pode ser servico a mais, como em bvgListarOsDois), crianca, duas pessoas, o barbeiro que so a equipe agenda citado e a busca pelo nome
// de um servico da visita (o sim ja dado). Uma vez por sessao (pedido.repetir_visto): o "nao" recebe a lista de sempre.
// Palavras que distinguem um servico: as da troca de servico (BV_QUALIF_PALAVRAS; a barba e tipo, sai no filtro) e as dos nomes do catalogo.
const BVG_QUALIF_SERVICO = new RegExp(`(?:^|[^a-z])(${BV_QUALIF_PALAVRAS}|${BVG_NOMEADOS}|aplica[a-z]*|barboterapia|camuflag[a-z]*|colora[a-z]*`
  + '|unhas?|depila[a-z]*|nariz|orelhas?|escova|esfolia[a-z]*|pezinho|relaxa[a-z]*|selag[a-z]*|hidrata[a-z]*|tratamento|reflexos?|progressiva|alisa[a-z]*)(?=$|[^a-z])', 'g');
const BVG_CAB_G = new RegExp(`(?:^|[^a-z])(${BVG_CAB})(?=$|[^a-z])`, 'g'), BVG_BARBA_G = /(?:^|[^a-z])(barbas?)(?=$|[^a-z])/g;
const bvgQualifServico = (t) => bvQualifDitos(t, BVG_QUALIF_SERVICO).filter((q) => q !== 'barba');
// O tipo de um nome do catalogo ('cabelo', 'barba', 'barba+cabelo'; '' = outro ou de faixa de idade) e o de uma visita (todos os nomes)
const bvgTipoNome = (nome) => (bvServicoDeIdade(nome) ? '' : bvgEhCombinado(nome) ? 'barba+cabelo' : bvgTipoDosDois(nome) || '');
const bvgTipoVisita = (nomes) => { const ts = nomes.map(bvgTipoNome); return ts.length && ts.every(Boolean) ? [...new Set(ts.join('+').split('+'))].sort().join('+') : ''; };
// O servico que uma fala cita: null sem palavra de servico (a negada tambem cita: "não quero barba"); tipo '' quando nao da para dizer
// (os dois fora da regra de bvgCabeloEBarba, ou servico de outra pessoa); qs: as palavras que distinguem, ditas sem negar.
function bvgServicoDaFala(f) {
  const { t } = bvFala(f), tem = (re) => [...t.matchAll(re)].length > 0;
  if (!tem(BVG_CAB_G) && !tem(BVG_BARBA_G) && !tem(BVG_QUALIF_SERVICO)) return null;
  const cab = bvQualifDitos(t, BVG_CAB_G).length > 0, bar = bvQualifDitos(t, BVG_BARBA_G).length > 0;
  const tipo = bvgCitaOutraPessoa(f) ? '' : bvgCabeloEBarba(f) ? 'barba+cabelo' : cab !== bar ? (cab ? 'cabelo' : 'barba') : '';
  return { tipo, qs: bvgQualifServico(t) };
}
// Os nomes da visita do ultimo corte (pedido.ultimo) e se o termo da busca e um deles (o sim a repetir busca cada um pelo nome)
const bvgNomesVisita = (u) => { const x = u || {}; return Array.isArray(x.servicos) ? x.servicos : x.servico && x.servico.nome ? [x.servico.nome] : []; };
const bvgNomeDaVisita = (u, t) => !!t && bvgNomesVisita(u).some((x) => bvgNomeNorm(x) === bvgNomeNorm(t));
// A pergunta de repetir ja saiu nesta sessao: pela ferramenta (pedido.repetir_visto, o turno que a pediu) ou pela linha do contexto
// (sinais.repetir_perguntado, do fluxo). No turno que a pediu ela ainda nao saiu (R146 no TESTE, 22/12: o modelo divide "barba e cabelo"
// em duas listar_servicos no mesmo turno; a 1a recusava e marcava, a 2a dava a pergunta por feita e listava os combinados): a mesma recusa
const bvgRepetirAberto = (i, ctx) => (!!ctx.pedido.repetir_visto && ctx.pedido.repetir_visto !== i.turno_id) || !!(i.sinais || {}).repetir_perguntado;
// Revisao H1 (22/12), o que desliga a regra numa fala da sessao (na duvida, a lista de sempre):
// - C1: pergunta de catalogo, do que existe ("quais tipos de corte", "me manda a lista", "vocês fazem barba?"); a de horario nao e;
// - I1: mudanca do servico: os verbos de BVG_MUDA_FORTE (mudar, trocar, alterar...), nao negados (bvgNaoNegado), e o que e novo ou
//   diferente ("outro corte", "corte diferente", "algo novo"; "de novo" e repetir).
const BVG_PERGUNTA_CATALOGO = /(?:^|[^a-z])(?:(?:qual|quais|que)\s+(?:[a-z]+\s+){0,3}(?:tipos?|opc(?:ao|oes)|servicos?|cortes?|barbas?|estilos?|modelos?)|tipos?\s+de|opc(?:ao|oes)|lista|cardapio|catalogo|(?:voces|vcs|vc|voce)\s+(?:fazem|faz|trabalham))(?![a-z])/;
const BVG_SERVICO_NOVO = /(?:^|[^a-z])(?<!(?:^|[^a-z])de\s)(?:(?:outr|nov)[oa]s?\s+(?:tipo|estilo|modelo|corte|visual|servico|cabelo|barba|coisa)s?|(?:corte|estilo|visual|cabelo)\s+nov[oa]|diferentes?|algo\s+(?:novo|diferente))(?![a-z])/;
const bvgOutroPedido = (f) => { const { t } = bvFala(f); return BVG_PERGUNTA_CATALOGO.test(t) || BVG_SERVICO_NOVO.test(t) || bvgNaoNegado(BVG_MUDA_FORTE, t); };
// I4: outro barbeiro dito na sessao, que nao o que a pergunta cita (quem): da lista da sessao (bvgBarbeiroDito, com o nome de registro)
// ou, sem ela, "com o X" e "o X tem" com X que nao e o citado nem palavra comum; "qualquer barbeiro" e "tanto faz" tambem (R19).
// shortcut: o nome sem artigo e fora da lista da sessao ("Kiel tem?") escapa; a orientacao manda citar o que ele pediu. Ampliar com os
// apelidos do bvgPassoUltimo se aparecer em PROD.
const BVG_BARBEIRO_DITO = /(?:^|[^a-z])(?:com\s+(?:o|a)\s+([a-z]+)|(?:o|a)\s+([a-z]+)\s+(?:tem|teria|atende|consegue|pode)(?![a-z]))/g;
const BVG_QUALQUER_BARBEIRO = /(?:^|[^a-z])(?:qualquer\s+(?:barbeiro|um|profissional)|tanto\s+faz\s+(?:o\s+barbeiro|quem))(?![a-z])/;
const BVG_COMUNS = /^(?:mesm[oa]|de|do|da|que|meu|minha|barbeir[oa]|barbearia|agenda|horarios?|hora|dia|data|vaga|semana|loja|gente|senhor[a]?|pessoal|feriado)$/;
const bvgComum = (w) => BVG_COMUNS.test(w) || !!bvgServicoDaFala(w) || BV_PERIODO_FALA.test(w) || bvDiaDito(w) !== null;
function bvgOutroBarbeiro(ctx, sn, quem) {
  const fs = Array.isArray((sn || {}).falas) ? sn.falas : [], meu = quem ? bvgNomeNorm(quem.apelido).split(/\s+/) : [];
  if ((ctx.pedido.barbeiros || []).some((b) => (!quem || b.idProfissional !== quem.idProfissional) && bvgBarbeiroDito(b, ctx, sn))) return true;
  return fs.some((f) => { const { t } = bvFala(f); return BVG_QUALQUER_BARBEIRO.test(t) || [...t.matchAll(BVG_BARBEIRO_DITO)].some((m) => { const w = m[1] || m[2]; return !meu.includes(w) && !bvgComum(w); }); });
}
function bvgRepetirDescrito(i, ctx, t, cfg) {
  const u = ctx.pedido.ultimo || {}, sn = i.sinais || {}, fs = Array.isArray(sn.falas) ? sn.falas : [], nomes = bvgNomesVisita(u);
  // I4: o barbeiro escolhido na sessao (pedido.barbeiro, o que a busca usa) e o citado; sem ele, o de costume
  const pb = ctx.pedido.barbeiro && ctx.pedido.barbeiro.idProfissional ? ctx.pedido.barbeiro : null, quem = pb || u.barbeiro || null;
  if (!cfg.repetirDescrito || !nomes.length || u.humano || bvgRepetirAberto(i, ctx) || ctx.opcoes.tipo === 'servico' || (ctx.pedido.futuros || []).length || i.cita_crianca
    || bvgPreco(i) || i.cita_outra_pessoa || fs.some(bvgCitaOutraPessoa) || bvgNSemPessoa(fs) > 0 // C1 e I5
    || Math.max(Number((ctx.pedido.pessoas || {}).pedidas) || 0, bvgPessoasSessao(fs)) > 1 || bvBarbeiroHumano({ nome: fs.join(' ') }, cfg.humanos)
    || fs.some(bvgOutroPedido) || bvgOutroBarbeiro(ctx, sn, quem)) return null;
  const f = fs.map(bvgServicoDaFala).filter(Boolean).pop(), tipo = bvgTipoVisita(nomes);
  if (!f || !tipo || f.tipo !== tipo || bvOutroQualif([...f.qs, ...bvgQualifServico(bvFala(t).t)], nomes)) return null;
  const b = String((quem || {}).apelido || '').trim(), costume = !!quem && !!u.barbeiro && quem.idProfissional === u.barbeiro.idProfissional;
  const com = b ? ' ' + (costume ? bvComCostume(b) : `com o ${b}`) : '', ss = bvgNomesTexto(nomes);
  return bvgFim(bvgRecusa('repetir_ultimo', `nada foi listado: o que o cliente pediu, com as palavras dele, é o que ele fez no último atendimento (${ss}; dado): `
    // o combinado como ultimo (owner, 22/12; PROD 1045 e 4423 escolheram outro combinado na lista): a pergunta, nunca a afirmacao com a
    // busca na hora, em que o toque gravaria sem resumo um combinado que ele nao confirmou; o corte de um servico so segue a linha do contexto
    + (!u.servico ? bvRegraRepetir(ss, com) : bvgEhCombinado(ss) ? bvRegraRepetir(ss, com, BVG_BUSCA_ULTIMO) : bvRegraUltimo(ss, b, com)) + (b ? ` Se ele pediu outro barbeiro pelo nome, vale o que ele pediu, não o ${b}.` : '')),
  { pedido: { repetir_visto: i.turno_id }, ...(ctx.pedido.repetir_visto === i.turno_id ? {} : { falha: { motivo: 'graces|repetir_descrito', operacao: 'listar_servicos', code: 'repetir_ultimo', status: 0, trace: null } }) }); // um registro por turno
}
// Rodada 3 (R146 no TESTE, 22/12): o sim a pergunta de repetir ("Sim, barba e cabelo", "Sim") com a busca do modelo por "cabelo e barba"
// ou geral saia nos combinados, pelo listar_servicos direto ou pela recusa dos dois do horarios_livres (BVG_SO_UM manda listar "cabelo e
// barba"): os dois caminhos convergem aqui. A pergunta e a ultima saida do agente (sinais.repetir_pendente, do fluxo) e a fala e o sim
// (disse_sim, a regra do sim): nada e listado e a orientacao manda buscar os servicos da visita. Outro servico pedido e o nao, como antes.
const BVG_BUSCA_ULTIMO = 'chame horarios_livres sem id_opcao_servico (o serviço é o do último atendimento)';
const bvgNomesTexto = (nomes) => nomes.map(bvNomeMinusc).join(' e ');
function bvgAceitouRepetir(i, ctx, t, cfg) {
  const u = ctx.pedido.ultimo || {}, nomes = bvgNomesVisita(u);
  if (!cfg.repetirDescrito || !nomes.length || u.humano || !(i.sinais || {}).repetir_pendente || !i.disse_sim || bvgNomeDaVisita(u, t)
    || bvOutroQualif(bvgQualifServico(bvFala(t).t), nomes)) return null;
  return bvgFim(bvgRecusa('repetir_aceito', `nada foi listado: o cliente aceitou repetir ${bvgNomesTexto(nomes)} (dado). Sem lista de serviços, ${u.servico ? BVG_BUSCA_ULTIMO : BV_BUSCA_REPETIR}.`),
    { falha: { motivo: 'graces|repetir_aceito', operacao: 'listar_servicos', code: 'repetir_aceito', status: 0, trace: null } });
}
// Cliente com pacote (24/11: 65 de 288 clientes com agendamento em duas semanas tinham pacote em aberto, todos de servico avulso e
// nenhum do combinado; lista de pacotes conferida pelo owner): cabelo e barba saem pelo servico do pacote e o outro, em sequencia
// (id_opcoes_servicos), que tambem ocupa dois horarios seguidos e abate a sessao. So servicos de adulto: pacote infantil ou
// juvenil no cadastro e do filho. Leitura do pacote com falha = sem pacote (segue pelos combinados).
const bvgTipoDosDois = (nome) => { const n = bvgNomeNorm(nome); return bvgEhCombinado(n) || /\b(?:unhas?|infantil|juvenil|camuflagem)\b/.test(n) ? null : /\bbarbas?\b/.test(n) ? 'barba' : /\b(?:cabelos?|cortes?|maquina)\b/.test(n) ? 'cabelo' : null; };
// `todos` = catalogo ja filtrado e ordenado. Devolve null sem pacote de cabelo ou de barba. fixo[tipo] = o servico do pacote quando
// ha um so desse tipo; escolher = o que o cliente ainda decide: o tipo sem pacote (os avulsos dele) ou com mais de um servico no
// pacote (so os do pacote). A secao e lida por bvgSecoes, o mesmo leitor da proposta (os dois nao podem discordar).
function bvgDoPacote(todos, resp) {
  const dele = todos.filter((s) => bvgTipoDosDois(s.nome) && bvgSecoes(resp, s.idServico, '').length);
  if (!dele.length) return null;
  const tipos = ['cabelo', 'barba'].map((t) => ({ tipo: t, ds: dele.filter((s) => bvgTipoDosDois(s.nome) === t) }));
  const escolher = tipos.map(({ tipo, ds }) => ({ tipo, opcoes: ds.length === 1 ? [] : ds.length ? ds : todos.filter((s) => bvgTipoDosDois(s.nome) === tipo) })).filter((x) => x.opcoes.length);
  return { dele, ids: new Set(dele.map((s) => s.idServico)), fixo: Object.fromEntries(tipos.map(({ tipo, ds }) => [tipo, ds.length === 1 ? ds[0] : null])), escolher };
}
// Busca ou proposta de um servico avulso no turno em que ele pediu os dois: recusa uma vez por turno (pedido.dois_avisado; se o
// modelo insistir e porque o cliente quer mesmo um so, e a marca errada custa uma chamada, nunca um laco). Com agendamento de outro
// servico no dia, e servico a mais e segue.
const BVG_SO_UM = 'o cliente falou em cabelo e barba e este serviço é só um dos dois: nada foi consultado. Os dois juntos ocupam dois horários seguidos: chame listar_servicos com o texto "cabelo e barba" e siga a orientação que ela devolver (serviço combinado, ou os dois avulsos em sequência para quem tem pacote). Se ele quer mesmo só este serviço, chame de novo';
function bvgSoUmDosDois(i, ctx, sv, data) {
  if (!i.cabelo_barba || bvgEhCombinado(sv.nome) || ctx.pedido.dois_avisado === i.turno_id || bvgNoDia(ctx.pedido, data, sv.idServico).length) return null;
  return bvgFim(bvgRecusa('pediu_dois_servicos', BVG_SO_UM), { pedido: { dois_avisado: i.turno_id } });
}
// Servico de faixa de idade sem a idade dita (PROD, 14/12, 9000: o modelo supos o Corte Infantil para o corte de alguem citado so pelo
// nome; era o juvenil). A prova e do fluxo (sinais.idade_dita, bvIdadeDita), nunca do modelo; a remarcacao nao passa aqui (o servico
// e o do agendamento). Nada e consultado: a recusa custa uma rodada do modelo, nunca uma chamada a Graces. Isentos: o servico do
// ultimo atendimento (repetir e convite de volta; quem nao fala do dependente a linha do contexto ja manda perguntar) e o da lista de
// horarios em aberto (ja passou por aqui; a fala da idade pode ter saido das mensagens do contexto numa conversa longa).
const BVG_IDADE = 'nada foi buscado: este serviço é de uma faixa de idade e o cliente não disse a idade de quem vai ser atendido nem escolheu o serviço na lista. Não suponha a faixa: chame listar_servicos com o texto "corte" e pergunte, com a lista, qual é o corte de quem vai ser atendido pela idade (ou pergunte a idade); com a resposta, chame horarios_livres de novo';
const bvgSemIdade = (ss, i, ctx) => {
  if ((i.sinais || {}).idade_dita) return null;
  const ja = [((ctx.pedido.ultimo || {}).servico || {}).idServico, ...(ctx.opcoes.tipo === 'horario' ? (ctx.opcoes.itens || []).map((x) => (x.valor || {}).idServico) : [])].filter(Boolean);
  return ss.some((x) => bvServicoDeIdade(x.nome) && !ja.includes(x.idServico))
    ? bvgFim(bvgRecusa('idade_nao_dita', BVG_IDADE), { falha: { motivo: 'graces|idade_nao_dita', operacao: 'horarios_livres', code: 'idade_nao_dita', status: 0, trace: null } }) : null;
};

// Servico da chamada: pelo id ofertado; pelo nome (so entre o ofertado, o escolhido, o do ultimo atendimento e os ja listados na conversa,
// servicos_vistos: a busca de um servico so nao vira oferta); ou o ja escolhido.
// Devolve null quando o id ou o nome nao casam com nada (nunca troca de servico em silencio).
function bvgServicoDe(i, ctx, ult) {
  if (i.id_opcao_servico) { const s = bvgResolver(i.id_opcao_servico, 'servico', ctx); if (s) return { ...s, opcao_id: s.opcao_id || i.id_opcao_servico }; }
  const u = ult && ult.servico;
  // titulo de uma palavra ("Pezinho", "Selagem") tem cara de id: se nao resolveu como id, vale como nome; nunca cai no servico ja escolhido
  const dado = i.servico_nome || i.id_opcao_servico;
  if (!dado) return ctx.pedido.servico || u || null;
  const of = ctx.opcoes && ctx.opcoes.tipo === 'servico' && Array.isArray(ctx.opcoes.itens) ? ctx.opcoes.itens.map((x) => ({ ...x.valor, opcao_id: x.id, rotulo: x.rotulo })) : [];
  const n = bvgNomeNorm(dado);
  const vistos = (Array.isArray(ctx.pedido.servicos_vistos) ? ctx.pedido.servicos_vistos : []).filter(Boolean).map(({ id, ...sv }) => ({ ...sv, opcao_id: id }));
  const todos = [...of, ctx.pedido.servico, u, ...vistos].filter(Boolean);
  // o titulo do item da lista e cortado ("CORTE MAQUINA SIMPLES (1") e e esse texto que volta quando o cliente toca: vale como o
  // nome, mas so sem nome exato e com um unico item da lista com esse titulo (dois nomes com o mesmo comeco: a lista volta)
  const cortados = of.filter((x) => x.rotulo && bvgNomeNorm(x.rotulo) === n);
  const achou = todos.find((x) => bvgNomeNorm(x.nome) === n) || (cortados.length === 1 ? cortados[0] : null);
  if (!achou) return null;
  const { rotulo, ...sv } = achou;
  return sv;
}

// Barbeiro da busca: o da opcao informada ou, sem ela, o que ja vale na conversa (`padrao`). Opcao que nao resolve = null.
const bvgBarbeiroDe = (i, ctx, padrao) => (i.id_opcao_barbeiro ? bvgResolver(i.id_opcao_barbeiro, 'barbeiro', ctx) : padrao) || null;

const bvgNaoOferecido = () => bvgRecusa('servico_nao_oferecido', 'esse serviço não é oferecido por aqui; ofereça o serviço regular, sem falar em desconto');

function bvgEscritaPermitida(cfg) {
  // PROD: agenda real com graces.escrita_liberada (owner, 2026-11-15); sem ela, so contato de teste no barbeiro de teste (2026-10-22)
  if (cfg.ambiente === 'producao' ? !(cfg.escritaLiberada || cfg.testeLiberado) : !cfg.redirecionar) {
    return bvgRecusa('escrita_desabilitada', 'agendar por aqui ainda não está liberado; chame a equipe da loja');
  }
  return null;
}

// Cancelar fase 1 (R7): remarcar ou cancelar vai como opcoes; o agendamento escolhido segue no pedido (bvgResolver).
// ags: os agendamentos da decisao. humano (G-d, 16/12): todos do barbeiro que so a equipe agenda; o toque em "Remarcar" transfere no fluxo (bvRemarcarDaEquipe).
const bvgDecisaoCanc = (resultado, efeitos, cfg, ags) => {
  const of = bvMontarOferta('decisao_cancelamento', [{ rotulo: 'Remarcar', valor: 'remarcar' }, { rotulo: 'Cancelar mesmo', valor: 'cancelar' }], cfg);
  of.humano = ags.every((a) => !!bvBarbeiroHumano({ idProfissional: a.idProfissional, apelido: a.profissional }, cfg.humanos));
  return bvgFim({ ...resultado, opcoes: of.itens.map((x) => ({ id: x.id, rotulo: x.rotulo })), orientacao: 'diga qual é o agendamento e pergunte, no texto, se ele prefere remarcar ou cancelar mesmo (as duas opções vão em lista junto; nunca pergunte só se pode cancelar); Remarcar: pergunte o dia e o horário que ele prefere e só então horarios_livres com id_opcao_agendamento; Cancelar mesmo: o toque é a confirmação, chame cancelar só com o proposta_id' }, { ...efeitos, opcoes: of });
};
// Cancelar fase 1 sem a lista: quem ja ouviu "remarcar ou cancelar?" (recusou a presenca deste agendamento, ou respondeu a lista sem
// dizer cancelar) recebe so a pergunta do cancelamento. E a unica proposta de cancelar em que um sim generico basta (sim_basta).
const bvgCancDireto = (acao, dados, resumo, pacote) => bvgFim({ ok: true, aguardando_confirmacao: true, resumo, ...(pacote ? { pacote: BVG_ORIENT_PACOTE } : {}), orientacao: 'ele já ouviu a oferta de remarcar: peça só a confirmação do cancelamento, em uma frase; com o sim, chame cancelar só com o proposta_id' },
  { opcoes: {}, proposta_nova: { acao, dados: { ...dados, sim_basta: true }, resumo } });
// pedido.decisao_vista: agendamentos da proposta recusada por cliente_nao_disse_cancelar (id + inicio). Sem ela a fase 1 devolveria a
// lista de decisao outra vez, e um "sim" a lista nunca terminaria.
const bvgDecisaoVista = (ctx, x) => (Array.isArray(ctx.pedido.decisao_vista) ? ctx.pedido.decisao_vista : []).some((m) => bvgMesmaMarca(m, x));
const bvgDia = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
// Horario fixo semanal (PROD, 12/12: "tenho um horário às 13:20, preciso que seja mais tarde" num sabado da serie; a lista dos 10
// sabados saiu duas vezes e o cliente foi para a equipe). A hora dita sem dia e a ocorrencia mais proxima da serie; decide o codigo,
// porque o modelo errou o "mais proximo" na suite de 16/11. Dia, semana, mes, "todos", "sempre", "fixo" ou "horarios" na fala: a lista
// segue como antes. "hoje" vale so se a ocorrencia mais proxima for de hoje. O resumo e o sim da remarcacao continuam valendo.
const BVG_DIA_NA_FALA = /\d\/\d|(?:^|[^a-z])(?:dia \d|amanha|semanas?|domingos?|segundas?|tercas?|quartas?|quintas?|sextas?|sabados?|todos|todas|sempre|fix[oa]s?|series?|horarios|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:$|[^a-z])/;
function bvgHoraSemDia(texto) {
  const t = bvNormalizarDescricao(String(texto || '')).toLowerCase();
  if (BVG_DIA_NA_FALA.test(t)) return null;
  const horas = bvgHorasNaFala(t);
  return horas.length ? { horas, hoje: /(?:^|[^a-z])hoje(?:$|[^a-z])/.test(t) } : null;
}
// A ocorrencia mais proxima quando todos os agendamentos na hora dita sao um horario fixo (mesmo dia da semana, hora, servico e barbeiro)
function bvgSerieDita(ags, dito, agoraMs) {
  if (!dito) return null;
  const ini = (a) => String(a.horaInicio);
  const hs = ags.filter((a) => dito.horas.includes(ini(a).slice(11, 16)) && (!Number.isFinite(agoraMs) || bvgFuturo(a, agoraMs))).sort((a, b) => ini(a).localeCompare(ini(b)));
  const chave = (a) => [new Date(`${ini(a).slice(0, 10)}T12:00:00Z`).getUTCDay(), ini(a).slice(11, 16), a.idServico, a.idProfissional].join('|');
  if (hs.length < 2 || !hs.every((a) => chave(a) === chave(hs[0]))) return null;
  if (dito.hoje && !(Number.isFinite(agoraMs) && ini(hs[0]).slice(0, 10) === bvHojeSP(agoraMs))) return null;
  return hs[0];
}
const bvgDiaSem =(d) => bvDiaSemana(String(d)); // "sexta-feira, 20/11": o resumo leva o dia da semana pronto
// Busca de horarios do turno (pedido.busca). `chave` identifica a busca: a mesma busca repetida (retentativa do agente) roda de novo.
const bvgChaveBusca = (i) => [i.data, i.id_opcao_barbeiro, i.qualquer ? 1 : '', i.id_opcao_servico || i.servico_nome, (i.id_opcoes_servicos || []).join(','), i.id_opcao,
  i.id_opcao_agendamento, i.periodo, i.hora, i.a_partir, i.dias].map((x) => (x === undefined || x === null ? '' : String(x))).join('|').slice(0, 200);
// outra_pessoa: a fala do turno da busca cita outra pessoa (cita_outra_pessoa); libera o servico contido no agendar (bvgIncluso)
const bvgBusca = (i, n, extra = {}) => ({ turno: i.turno_id, n, livre: null, hora: false, outros: false, chave: bvgChaveBusca(i), ...(i.cita_outra_pessoa ? { outra_pessoa: true } : {}), ...(i.cita_crianca ? { crianca: true } : {}), ...extra });
// Agendamentos que o agente enxerga: em PROD o barbeiro de teste so aparece para contato de teste.
const bvgAgsVisiveis = (lista, cfg) => (Array.isArray(lista) ? lista : []).filter((a) => a && a.idAgenda && (cfg.ambiente !== 'producao' || cfg.testeLiberado || (a.idProfissional !== cfg.testeId && !/\bteste\b/i.test(String(a.profissional || '')))));
// Agendamentos futuros do cliente no pedido (revisao de 17/11): o modelo os ve no contexto e a fase 1 avisa de duplicidade.
// Lidos na identificacao e em meus_agendamentos; cada escrita desta conversa os atualiza (bvgFuturos).
// `fim` (HH:MM) e `idProfissional` servem para achar o horario colado (bvgColado); o nome do barbeiro fica de fora: nunca chega ao modelo por aqui.
const bvgFut = (a) => ({ idAgenda: a.idAgenda, idServico: a.idServico, horaInicio: String(a.horaInicio), servico: a.descricaoServico || a.servico || '', ...(a.pacote ? { pacote: true } : {}),
  ...(/T\d{2}:\d{2}/.test(String(a.horaFim || '')) ? { fim: String(a.horaFim).slice(11, 16) } : {}), ...(a.idProfissional ? { idProfissional: a.idProfissional } : {}), ...(a.recorrente ? { recorrente: true } : {}) });
// Os futuros de uma leitura da agenda do cliente (identificacao e agenda relida) e o que deles vai ao modelo: ids, fim e barbeiro ficam so no pedido
const bvgFutLidos = (body, cfg) => bvgAgsVisiveis(body, cfg).slice(0, 10).map(bvgFut);
const bvgAoModelo = (fut) => fut.map(({ servico, horaInicio }) => ({ servico: bvSemSegundaVez(servico), horaInicio }));
// Agendamento cuja presenca o cliente recusou (PROD, 27/11). A recusa guardava so o id da agenda, que nenhuma ferramenta aceita: para
// remarcar, o modelo tinha de chamar meus_agendamentos e escolher entre os horarios marcados do cliente. Agora pedido.confirmacao_recusada
// leva { idAgenda, inicio, servico, barbeiro, idProfissional, idCliente } (no Registrar do bv-confirmacao, da linha do lembrete) e o
// agendamento sai do que a conversa ja leu da agenda (os listados ou os futuros da identificacao), sem nova consulta: a mesma ocorrencia
// (serie recorrente repete o idAgenda) ou, serie que aparece com outro id no dia (PROD, 17/11), o mesmo inicio. Vale como a opcao `rec`
// (bvgResolver) e como padrao de horarios_livres e reagendar, enquanto a recusa valer (bvMRecusa, a mesma regra da linha do contexto).
// null (as ferramentas mandam listar com meus_agendamentos): recusa vencida ou antiga (sem inicio); lembrete de outro cadastro do mesmo
// telefone; agendamento que a conversa nao leu (o de teste em PROD nao entra nos futuros); barbeiro diferente do do lembrete (achado
// pelo inicio era outro agendamento, ou a equipe trocou o barbeiro: o resumo diria um nome e a escrita iria a outro); outro agendamento
// do cliente no mesmo dia (a recusa do lembrete vale para os dois e nao da para saber de qual ele fala).
function bvgRecusado(ctx) {
  const p = ctx.pedido || {}, r = bvMRecusa(p, ctx.agoraMs, ctx.recusaMin);
  if (!r || !r.idAgenda || !r.inicio || (r.idCliente && String(r.idCliente) !== String(p.idCliente))) return null;
  const ini = (x) => String(x.horaInicio).slice(0, 16);
  const lidos = [...(p.agendamentos || []), ...(p.futuros || [])].filter((a) => a && a.horaInicio);
  const a = bvMOcorrenciaOuInicio(lidos, r.idAgenda, r.inicio, (x) => x.idProfissional === r.idProfissional);
  if (!a || !a.idAgenda || !a.idServico || !a.idProfissional || a.idProfissional !== r.idProfissional) return null;
  const profissional = String(a.profissional || r.barbeiro || '').trim();
  if (!profissional || lidos.some((x) => ini(x) !== ini(a) && ini(x).slice(0, 10) === ini(a).slice(0, 10))) return null;
  return { idAgenda: a.idAgenda, horaInicio: a.horaInicio, idServico: a.idServico, servico: a.servico || 'agendamento', idProfissional: a.idProfissional, profissional, recorrente: !!a.recorrente, ...(a.pacote ? { pacote: true } : {}) };
}
// `x` ({ idAgenda, horaInicio }) e o agendamento da recusa de presenca? Uma definicao so (o ramo curto do cancelar e o fim da recusa
// depois da escrita): o mesmo id e o mesmo inicio, ou o que bvgRecusado achou (a ocorrencia com outro id). Recusa antiga (sem inicio): so o id.
function bvgEhRecusado(ctx, x) {
  const r = (ctx.pedido || {}).confirmacao_recusada;
  if (!r || !x || !x.idAgenda) return false;
  if (!r.inicio) return String(r.idAgenda) === String(x.idAgenda);
  if (String(x.horaInicio).slice(0, 16) !== String(r.inicio).slice(0, 16)) return false;
  return String(r.idAgenda) === String(x.idAgenda) || String((bvgRecusado(ctx) || {}).idAgenda) === String(x.idAgenda);
}
// Escrita feita no agendamento recusado (remarcado, cancelado ou trocado): a recusa sai do pedido (a linha "nao vai poder comparecer"
// seguia no contexto). Recusa antiga (sem inicio) fica como era.
// O que a escrita feita (simples ou em conjunto) zera no pedido; o que difere fica local em cada uma. servico_consultado e a linha de
// contexto da consulta: o merge raso a mantinha ate o fim da sessao e o toque gravaria sem resumo uma instrucao velha (08/12).
const BVG_PEDIDO_FEITO = { servico: null, barbeiros: null, qualquer_opcao: null, horario: null, agendamentos: null, horarios_oferta: null, servico_consultado: null, pediu_numero: null, remarcar_dia_visto: null, incluso_avisado: null, mesma_hora_vista: null };
// A escrita feita abateu do pacote (296, 16/12): a transferencia pelo pacote espera a fala sobre ele. Toda escrita feita reescreve a marca.
const bvgAbateu = (d, acao) => (d && !/^cancelar/.test(String(acao)) && (d.pacote || (Array.isArray(d.itens) && d.itens.some((x) => x && x.pacote))) ? true : null); // cancelar nao abate
const bvgFechaRecusa = (ctx, alvos) => (((ctx && ctx.pedido) || {}).confirmacao_recusada && ctx.pedido.confirmacao_recusada.inicio && alvos.some((x) => bvgEhRecusado(ctx, x)) ? { confirmacao_recusada: null } : {});
// Marca `rec` do horario ofertado numa busca de remarcacao: o agendamento DA BUSCA, em toda busca de remarcacao (pelo `rec` ou pelo id
// da lista). Com a recusa em pauta, o horario buscado para outro agendamento (outra ocorrencia da serie, um avulso, a recusa anterior)
// nao remarca o recusado (bvgFase1). So no estado da conversa, nunca no que vai ao modelo.
const bvgMarcaRec = (x) => ({ idAgenda: x.idAgenda, inicio: String(x.horaInicio).slice(0, 16) });
const bvgMesmaMarca = (m, x) => !!m && !!x && String(m.idAgenda) === String(x.idAgenda) && String(m.inicio) === String(x.horaInicio).slice(0, 16);
// Sem saber qual agendamento: nada e feito e o modelo lista (com a recusa em pauta que nao resolve, a linha do contexto promete o `rec`).
const bvgSemAgendamento = (fim) => bvgRecusa('agendamento_nao_informado', `não dá para saber de qual agendamento o cliente fala e nada foi feito: chame meus_agendamentos (com mais de um, pergunte qual, mandando a lista) e chame esta ferramenta de novo com o id_opcao_agendamento${fim}`);
// Agendamento feito por pacote: cancelar pela API nao devolve a sessao (medido em 23/11 e conferido pelo owner no sistema: ela fica
// "Agendado" no pacote do cliente e so a equipe a libera). O agente nunca manda o DELETE nesse agendamento: remarcar mantem a sessao
// e segue com ele; quem quer mesmo cancelar, ou trocar o servico, vai para a equipe. A decisao e sempre pela agenda lida NA HORA, na
// fase 2 (a proposta pode ter nascido do lembrete, ou antes desta versao, sem marca nenhuma); a marca que acompanha a opcao e os
// agendamentos da conversa so serve para avisar o modelo na fase 1. Na duvida (leitura falhou, agendamento sumiu, cliente
// desconhecido), nada e apagado.
const bvgEhPacote = (ctx, idAgenda, d) => !!(d && d.pacote) || [...((ctx.pedido || {}).agendamentos || []), ...((ctx.pedido || {}).futuros || [])].some((a) => a && idAgenda && String(a.idAgenda) === String(idAgenda) && a.pacote);
const BVG_TXT_PACOTE = {
  cancelar: 'Como esse horário é do seu pacote, quem cancela é a equipe, para a sessão voltar para o seu pacote. ',
  cancelar_conjunto: 'Tem horário do seu pacote aí, então quem cancela é a equipe, para a sessão voltar para o seu pacote. ',
  trocar_servico: 'Como esse horário é do seu pacote, quem troca o serviço é a equipe, para você não perder a sessão do pacote. ',
};
// Fim da fase 2 que passa a conversa para a equipe em vez de apagar (motivo `pacote`, ou outro quando nao deu para conferir).
function bvgParaEquipe(p, cfg, motivo) {
  const e = bvgEncaminhar(motivo, p.acao === 'trocar_servico' ? 'agendar' : 'cancelar', cfg);
  return bvgFim({ ...e.final.resultado, texto: (motivo === 'pacote' ? BVG_TXT_PACOTE[p.acao] || '' : '') + (e.final.resultado.texto || '') },
    { ...e.final.efeitos, proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: motivo === 'pacote' ? 'pacote_equipe' : 'encaminhar_equipe' } } });
}
// Confere na agenda do cliente (lida agora) os agendamentos que a proposta quer apagar. -> { fim } quando nada deve ser apagado.
function bvgConfereApagar(p, alvos, resp, cfg, termina) {
  const lista = resp && resp.status >= 200 && resp.status < 300 && Array.isArray(resp.body) ? resp.body : null;
  if (!lista) return { fim: termina('falhou', { ok: false, code: 'nao_conferido', orientacao: 'não deu para conferir o agendamento na agenda agora e nada foi apagado: peça desculpas em uma frase e ofereça tentar de novo ou passar para a equipe' }, resp ? { falha: bvGErro(resp, 'meus_agendamentos').falha } : {}) };
  const dele = (x) => lista.filter((a) => a && x && x.idAgenda && String(a.idAgenda) === String(x.idAgenda));
  const naoAchou = () => ({ fim: termina('falhou', { ok: false, code: 'agendamento_nao_encontrado', orientacao: 'esse agendamento não está mais na agenda do cliente (pode já ter sido cancelado ou alterado) e nada foi apagado: chame meus_agendamentos e confira com ele; se ele confirmar que o horário existe (pode estar em outro cadastro), pergunte se ele quer que você passe para a equipe e, se ele aceitar, chame transferir_atendimento com motivo nao_resolvi' }, { opcoes: {} }) });
  if (alvos.some((x) => !dele(x).length)) return naoAchou();
  // qualquer ocorrencia do alvo com servicoPacote, em qualquer formato, basta (serie recorrente vem expandida em varias linhas)
  if (lista.some((a) => a && (a.pacote || a.servicoPacote) && alvos.some((x) => String(x.idAgenda) === String(a.idAgenda)))) return { fim: bvgParaEquipe(p, cfg, 'pacote') };
  // O cliente confirmou um agendamento num dia e numa hora: a ocorrencia (id + inicio) tem de estar na agenda. So pelo id, a serie
  // recorrente (o mesmo id em todas as ocorrencias) e o agendamento que a equipe mudou de horario passavam (27/11).
  if (alvos.some((x) => !bvMOcorrencia(lista, x.idAgenda, x.horaInicio))) return naoAchou();
  return {};
}
// DELETE de um agendamento ja conferido: um montador so, sempre com ?data= do dia da ocorrencia. Em serie, so a ocorrencia sai; em
// agendamento comum a Graces ignora a data (medido em 27/11 com o barbeiro de teste: 200 e apaga, ate com a data de outro dia), e por
// isso quem garante a ocorrencia exata e a conferencia acima. Sem decidir "e serie?": a serie que a leitura mostra com uma ocorrencia
// so e sem `recorrente` saia sem a data.
const bvgDel = (x) => ({ m: 'DELETE', path: `/agenda/${x.idAgenda}`, qs: { data: String(x.horaInicio).slice(0, 10) } });
const BVG_ORIENT_PACOTE = 'agendamento do pacote do cliente: remarcar mantém a sessão do pacote e você faz normalmente; se ele escolher cancelar mesmo, chame cancelar com o proposta_id como sempre, que a ferramenta passa para a equipe (só ela cancela devolvendo a sessão)';
function bvgFuturos(ped, acao, d, novoId) {
  const fs = Array.isArray(ped && ped.futuros) ? ped.futuros : [];
  const novo = (x, id) => ({ idAgenda: id || null, idServico: x.idServico, horaInicio: `${x.data}T${x.hora}:00`, servico: x.servico,
    ...(Number(x.minutos) > 0 ? { fim: bvgSomaMin(x.hora, x.minutos) } : {}), ...(x.idProfissional ? { idProfissional: x.idProfissional } : {}) });
  // so a ocorrencia (id + inicio) sai: a serie repete o idAgenda e os outros dias dela continuam marcados (27/11)
  const sem = (x) => fs.filter((a) => !bvgMesmaMarca(bvgMarcaRec(x), a));
  if (acao === 'agendar') return [...fs, novo(d, novoId)];
  if (acao === 'trocar_servico') return [...sem(d.antigo || {}), novo(d, novoId)];
  // a ocorrencia destacada (novoId) no inicio antigo tambem sai: com a lista velha (id da serie) os futuros ja podem trazer o id dela
  if (acao === 'reagendar') return [...sem(d).filter((a) => !(novoId && bvgMesmaMarca(bvgMarcaRec({ idAgenda: novoId, horaInicio: d.horaInicio }), a))), { ...novo(d, novoId || d.idAgenda), ...(d.pacote || fs.some((a) => String(a.idAgenda) === String(d.idAgenda) && a.pacote) ? { pacote: true } : {}) }];
  if (acao === 'cancelar') return sem(d);
  return fs;
}
// Duplicidade (revisao de 17/11): novo agendamento no mesmo dia ou do mesmo servico de um que o cliente ja tem sai com aviso.
// Qualquer agendamento futuro (owner, 28/11; em 18/11 a regra tinha ficado so no mesmo dia ou mesmo servico): PROD, 25/11, corte
// infantil no sabado com o corte adulto da sexta de pe saiu sem aviso e os dois ficaram na agenda. Sem um no mesmo dia nem do mesmo
// servico, vale qualquer futuro. A orientacao diz o caminho da troca que o codigo sabe (um horario so: mesmo
// servico remarca, outro servico troca); se o modelo chamar cancelar mesmo assim, a fase 1 converte (bvgHorarioPendente).
// Agendamento gravado nesta sessao para outra pessoa do pedido, com alguem ainda por marcar (pedido.pessoas): nao e duplicidade dele
// (PROD 18/12, contato 3788: o do pai saiu com "Você já tem esse horário" logo depois do "Pronto" do filho)
const bvgDeOutraPessoa = (ped, f) => { const ps = ped.pessoas || {}; return Number(ps.pedidas) > Number(ps.marcadas) && Array.isArray(ps.inicios) && ps.inicios.includes(String(f.horaInicio).slice(0, 16)); };
function bvgJaTem(ped, itens) {
  const dist = (f) => Math.abs(Date.parse(String(f.horaInicio).slice(0, 10)) - Date.parse(itens[0].data));
  // em cada degrau vale o mais proximo do dia pedido (serie semanal de corte e um corte a mais: cita o sabado vizinho, nao o primeiro
  // da serie); empate ou data invalida ficam na ordem recebida
  const fs = (Array.isArray(ped.futuros) ? ped.futuros : []).filter((f) => f && f.horaInicio && !bvgDeOutraPessoa(ped, f)).sort((x, y) => (dist(x) - dist(y)) || 0);
  const a = fs.find((f) => itens.some((x) => String(f.horaInicio).slice(0, 10) === x.data)) || fs.find((f) => f.idServico && itens.some((x) => f.idServico === x.idServico)) || fs[0];
  if (!a) return {};
  const troca = itens.length > 1 ? 'use meus_agendamentos e reagendar' : `não chame cancelar: chame ${itens[0].idServico === a.idServico ? 'reagendar com o id_opcao_agendamento dele e este id_opcao_horario' : 'agendar com este id_opcao_horario e substitui_id_opcao_agendamento com o id dele'} (o id vem de meus_agendamentos)`;
  // pergunta de sim ou nao (suite, 18/11): "e mais um ou e para trocar?" deixava o "pode confirmar" do cliente sem resposta possivel
  // o agendamento pelo nome (PROD 18/12, 3788: o modelo copiou "você já tem esse horário" logo depois de confirmar outro)
  const jt = `${a.servico || 'agendamento'} em ${bvgDiaSem(a.horaInicio)} às ${String(a.horaInicio).slice(11, 16)}`;
  return { ja_tem: jt, orientacao: `o cliente já tem ${jt}: mande o resumo normalmente, diga em uma frase que ele já tem ${jt} marcado (cite esse dia e essa hora, nunca "esse horário") e pergunte só se pode confirmar mais este (o sim dele confirma; não fale em confirmar os dois: o outro já está marcado); se ele disser que é para trocar aquele, ou para cancelar aquele, ${troca}` };
}
// Incluir servico (PROD, 23/11: pediu para incluir cabelo e saiu so com barba, com outro barbeiro): agendamentos de OUTRO servico que o
// cliente ja tem no dia da busca. O mesmo servico no dia e remarcacao ou duplicidade (bvgJaTem), nao servico a mais.
const bvgNoDia = (ped, data, idServico) => (Array.isArray(ped.futuros) ? ped.futuros : []).filter((f) => f && f.idServico !== idServico && String(f.horaInicio).slice(0, 10) === data)
  .map((f) => ({ ...f, hora: String(f.horaInicio).slice(11, 16) }));
// Agendamento de `ancs` em que o inicio `hh` encosta: comeca quando ele termina, ou termina quando ele comeca. So marca horario que a
// grade ja ofereceu, nunca cria um (futuros desatualizados nao geram oferta errada).
const bvgColado = (ancs, hh, minutos) => ancs.find((f) => f.fim === hh || bvgSomaMin(hh, minutos) === f.hora) || null;
// Servico contido (PROD, 14/12: "só cabelo" logo depois de marcar Cabelo adulto + barba virou um corte a mais, colado, com o mesmo
// barbeiro e confirmado): o mesmo servico, ou o combinado e um avulso de adulto dele (bvgTipoDosDois). a e b: { idServico, servico }.
const bvgContem = (a, b) => (!!a.idServico && a.idServico === b.idServico) || (bvgEhCombinado(a.servico) && !!bvgTipoDosDois(b.servico));
// O futuro que o horario `h` duplicaria (barreira do agendar): mesmo dia e mesmo barbeiro, colado ou sobreposto, e um servico contem o
// outro. Futuro sem o barbeiro (leitura antiga) nao conta: na duvida nao barra.
// shortcut: futuro sem fim (horaFim sem data, que a Graces nao manda hoje) so barra o novo que comeca ate o inicio dele e chega nele;
// se aparecer futuro sem fim, somar os minutos do servico.
// o da outra pessoa do pedido gravado nesta sessao nao conta (bvgDeOutraPessoa, 18/12: o mesmo corte colado, com o mesmo barbeiro, e dela)
const bvgIncluso = (ped, h) => (Array.isArray(ped.futuros) ? ped.futuros : []).find((f) => f && f.idProfissional && f.idProfissional === h.idProfissional && !bvgDeOutraPessoa(ped, f)
  && String(f.horaInicio).slice(0, 10) === h.data && h.hora <= (f.fim || String(f.horaInicio).slice(11, 16))
  && bvgSomaMin(h.hora, Number(h.minutos) || 0) >= String(f.horaInicio).slice(11, 16) && (bvgContem(f, h) || bvgContem(h, f))) || null;
// Resposta a "para quem é?" (revisao F1, 14/12): a recusa servico_incluso manda perguntar e marca o turno (pedido.incluso_avisado). Num
// turno seguinte, a fala que nao e do titular (bvgFalaTitular) nem toque na lista vale como outra pessoa: "o Pedro", "irmão", "pra ele".
// Errar aqui devolve o resumo com o aviso ja_tem (o de antes); barrar a resposta prendia a D1/D2 num laco. A escrita apaga a marca.
const bvgRespondeuQuem = (i, ctx) => (i.operacao === 'agendar' || i.operacao === 'horarios_livres') && !!ctx.pedido.incluso_avisado
  && ctx.pedido.incluso_avisado !== i.turno_id && !i.fala_titular && !bvgToqueAtual(i, ctx);
// O caminho da troca para o servico contido: um texto so, para a busca (ja_tem_no_dia) e para a barreira do agendar
const bvgOrientTroca = (novo, tem, hh) => `Se ele quer ${novo} no lugar de ${tem}, é trocar o serviço: chame agendar com o id_opcao_horario escolhido e substitui_id_opcao_agendamento com o id desse agendamento (o id vem de meus_agendamentos), e o resumo da troca pede o sim; trocar mantendo o mesmo horário (${hh}) só a equipe faz`;
const BVG_ORIENT_OUTRA_PESSOA = 'se o horário é para outra pessoa, pergunte para quem é (pergunta aberta, não de sim ou não) e, com a resposta dele, chame agendar com o id_opcao_horario escolhido';
// Fila da vez (owner, 2026-11-26): a Graces devolve os barbeiros sempre na mesma ordem e o primeiro levava quase tudo (simulacao com a
// agenda real: 54 de 55 horarios do Kiel; PROD de 25 e 26/11: 83% das ofertas sem barbeiro escolhido). Quando QUEM indica e o sistema,
// vem primeiro quem esta ha mais tempo sem receber um agendamento indicado pelo agente; quem recebe vai para o fim. `rod` =
// ctx.rodizio ({ idProfissional: instante ISO da ultima proposta executada e indicada }, do Contexto); null = desligado (ordem da
// Graces). A lista chega ja filtrada (bvFiltrarBarbeiros): o Jayme e o de teste nao entram aqui. Sem registro vem antes, na ordem
// recebida; empate tambem (ordenacao estavel). Sem estado: duas conversas ao mesmo tempo nao disputam nada.
const bvgId = (b) => String((b && (b.idProfissional || b.id)) || '');
function bvgFila(bs, rod) {
  if (!rod || typeof rod !== 'object') return bs;
  const t = (b) => { const v = Date.parse(rod[bvgId(b)]); return Number.isNaN(v) ? -1 : v; };
  return bs.map((b, k) => [t(b), k, b]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
}
// Barbeiros de uma lista, sempre nesta ordem: o filtro (Jayme, teste) ANTES da fila. `chave` ('id' ou 'idProfissional') = a lista e a
// resposta crua de /servicos/profissionais e vira { [chave], apelido, nome }; sem ela, a lista ja vem montada.
const bvgBarbeiros = (lista, cfg, rod, chave) => bvgFila(bvFiltrarBarbeiros(chave ? (Array.isArray(lista) ? lista : []).map((b) => ({ [chave]: b.idProfissional, apelido: String(b.apelido || '').trim(), nome: b.nomeCompleto })) : lista, cfg.testeId, cfg.testeLiberado, cfg.humanos), rod);
// Servico sem barbeiro real agendavel (PROD 14/12: "Corte de unha" na lista de precos e "MÃO MASCULINO" numa sequencia que nenhum
// barbeiro fazia; 4 dos 34 servicos ativos so tinham o barbeiro de teste, e 23 de 198 listas de servico em duas semanas traziam um
// deles). A Graces so diz quem faz um servico por servico (/servicos/profissionais): o listar_servicos confere os candidatos num
// estagio so, em paralelo (ate graces.max_consultas_estagio; 20 em paralelo levaram 70-180 ms em 14/12), pelo filtro da lista de
// barbeiros (bvgBarbeiros: sem o de teste e sem o da equipe, que o agente nao agenda nem expoe). O que passa do teto nao e conferido e
// fica fora (a lista mostra 10). O catalogo ja lido volta no estagio seguinte (r0s), sem nova leitura.
function bvgConferirServicos(st, todos, resps0, cfg) {
  const conf = todos.slice(0, (cfg.graces || {}).max_consultas_estagio || 20).map((s) => ({ idServico: s.idServico, nome: s.nome }));
  return { reqs: conf.map((s) => ({ m: 'GET', path: '/servicos/profissionais', qs: { idServico: s.idServico } })), st: { ...st, meta: { ...st.meta, etapa: 'servico_prof', conf, r0s: resps0 } } };
}
// A mesma orientacao na lista de servicos, na de barbeiros e na busca de horarios (sem citar barbeiro: o da equipe nao e exposto).
const bvgSemBarbeiroReal = (nomes) => `${nomes.filter(Boolean).slice(0, 5).join(', ') || 'Este serviço'}: a loja tem na agenda, mas não é marcado pelo WhatsApp (não diga que encontrou nem inclua no pedido). Diga isso ao cliente, sem trocar por outro serviço e sem citar barbeiro, e pergunte se ele quer seguir com os outros serviços do pedido, se houver, ou falar com a equipe; se ele escolher a equipe, chame transferir_atendimento com motivo nao_resolvi`;
// Um barbeiro por horario, em roda: `cand(hh)` = candidatos ({ b, ... }) do horario, `fila` = barbeiros na ordem da fila (null =
// desligado: o primeiro candidato vence, como antes). Cada hora vai ao candidato mais a frente na fila LOCAL, que passa para o fim
// dela. `fixo(hh)` (o barbeiro do agendamento colado) ganha o horario e nao mexe na fila local. Devolve Map hora -> candidato.
function bvgRepartir(horas, cand, fila, fixo = () => null) {
  const q = fila ? fila.map(bvgId) : null, out = new Map();
  horas.forEach((hh) => {
    const cs = cand(hh), f = fixo(hh);
    if (f) return out.set(hh, f);
    if (!cs.length) return null;
    if (!q) return out.set(hh, cs[0]);
    const c = cs.reduce((m, x) => (q.indexOf(bvgId(x.b)) < q.indexOf(bvgId(m.b)) ? x : m));
    q.push(q.splice(q.indexOf(bvgId(c.b)), 1)[0]);
    return out.set(hh, c);
  });
  return out;
}
// Texto final da escrita (revisao de 17/11): o modelo montava a confirmacao de memoria e trocava o dia ou o horario.
function bvgFeito(p) {
  const feito = bvFeitoSeco(p.acao, (p.dados || {}).resumo);
  // 25/11 (PROD): depois do cancelamento o modelo perguntou "confirmo o horário de sábado?" e respondeu "recebi sua confirmação" sem
  // nada na agenda. A escrita limpa a oferta e nao sobra proposta pendente: marcar exige buscar de novo.
  // 20/12 (owner, item 20; D18): depois de "Cancelar mesmo" a pergunta "quer que eu veja outro horário?" repetia a oferta recusada
  const outro = /^cancelar/.test(p.acao) ? '; depois, numa frase só e sem pergunta, diga que ele pode remarcar quando quiser, é só chamar por aqui. Nenhum horário ficou reservado nem aguardando confirmação nesta conversa: não pergunte se confirma um horário visto antes e não diga que algum está confirmado; se ele quiser marcar, chame horarios_livres de novo' : '';
  // 04/12: o toque na lista agenda sem resumo, entao o valor (ou o abatimento do pacote) chega ao cliente por esta mensagem (o valor so com o pedido de preco, 20/12)
  const agendou = /^agendar/.test(p.acao);
  return feito ? { feito, orientacao: `diga ao cliente que está ${agendou ? 'agendado, numa mensagem só' : 'feito'}, com o seu jeito caloroso de falar e exatamente estes dados (serviço, barbeiro, dia da semana, data${agendou ? ', horário e, se vierem, o valor ou "abatido do seu pacote", como vieram' : ' e horário'}); não copie esta linha seca, e não mude nem recalcule nada${agendou ? '; não pergunte se pode confirmar (já está gravado) e não termine com pergunta' : ''}${outro}` } : {};
}
const bvgReais = (v) => (v == null ? '' : ` (R$ ${Number(v).toFixed(2).replace('.', ',')})`);
// Pacote do cliente (item 12, owner 2026-11-23). GET /agenda/pacotes com idServico devolve as secoes em aberto ja na ordem de
// consumo da Graces: vale a primeira. O id da secao so sai dessa leitura (nunca do modelo nem da proposta guardada): a fase 1 so
// marca `pacote` no item, para o resumo, e a fase 2 rele a secao na hora de gravar.
const BVG_PACOTE_FORA = 'não deu para conferir o pacote do cliente agora e nada foi marcado: peça desculpas em uma frase e chame agendar de novo com a mesma opção de horário para refazer o resumo';
const BVG_SEM_SECAO = 'o pacote do cliente não tem mais sessão livre para esse serviço: avise e pergunte se ele quer marcar pelo valor avulso (se ele perguntar quanto fica, informe o valor: listar_servicos o traz quando ele pergunta); se quiser, chame agendar de novo com a mesma opção de horário para mandar o novo resumo; se preferir, ofereça a equipe';
// Preco so para quem pediu (owner, 20/12): o valor em reais vai ao modelo (lista de servicos, resumo e o feito, que repete o resumo) so
// com o sinal do fluxo (sinais.preco: o cliente perguntou o preco na sessao); sem ele, nada. "Abatido do seu pacote" nao e valor e sai sempre.
const bvgPreco = (i) => (((i || {}).sinais) || {}).preco === true;
const bvgValor = (x, preco) => (x.pacote ? ' (abatido do seu pacote)' : preco ? bvgReais(x.valor) : '');
const bvgServicosDe = (itens) => [...new Set(itens.map((x) => x.idServico))];
// Agenda futura do cliente na fase 2: a mesma leitura (pagina maxima da API) para conferir antes de escrever e para verificar depois de
// escrita sem resposta. Com a pagina padrao (50) na verificacao, o agendamento fora dela contava como cancelado, ou como nao criado.
const bvgReqAgenda = (idCliente) => ({ m: 'GET', path: '/agenda/agendamentos', qs: { idCliente, proximos: true, pageSize: 200 } });
const bvgReqPacote = (idCliente, idServico) => ({ m: 'GET', path: '/agenda/pacotes', qs: idServico ? { idCliente, idServico } : { idCliente } }); // sem servico: todos os pacotes do cliente
const bvgPacoteLido = (r) => !!r && r.status === 200 && Array.isArray(r.body);
// Secoes que servem para o servico `sv` no dia `data` (AAAA-MM-DD). Defesa sobre o que a Graces devolve (revisoes de 23/11): so
// secao do proprio servico (o filtro da consulta nao e tomado como garantia: o POST agenda "o servico da secao"), so pacote que
// nao vence antes do dia (o POST recusa e o cliente ficaria preso no mesmo resumo) e sem id repetido.
// `sv` null (so null: undefined continua nao casando com nada, como antes): secoes de qualquer servico (convite de volta).
const bvgSecoes = (r, sv, data) => [...new Set((bvgPacoteLido(r) ? r.body : [])
  .filter((x) => x && Array.isArray(x.secoes) && (x.dataValidade == null || String(x.dataValidade).slice(0, 10) >= String(data)))
  .flatMap((x) => x.secoes.filter((y) => y && (sv === null || String(y.idProdutoServico || '').toLowerCase() === String(sv).toLowerCase())))
  .map((y) => String(y.idClienteItemPacote || '')).filter((y) => BVG_UUID.test(y)))];
// resps alinhado a svs (um GET por servico distinto) -> { idServico: [secoes na ordem de consumo] }
const bvgSecoesPor = (svs, resps, data) => Object.fromEntries(svs.map((sv, j) => [sv, bvgSecoes(resps[j], sv, data)]));
// Convite de volta (owner, 2026-11-27): lembrete a quem esta ha quase um mes sem cortar. Os candidatos saem do nosso banco (o
// bv-mensagens reivindica um por rodada); a verdade vem da Graces so para ele, na hora do envio, em duas etapas.
// 1a etapa, o cadastro pelo celular -> { idCliente } ou { motivo }: sem cadastro, ou com mais de um (nao da para saber quem e), nao recebe.
function bvgConviteCliente(r) {
  if (!r || r.status !== 200 || !Array.isArray(r.body)) return { motivo: 'graces_falhou' };
  const ids = [...new Set(r.body.map((c) => String((c && c.idCliente) || '')).filter((x) => BVG_UUID.test(x)))];
  return ids.length === 1 ? { idCliente: ids[0] } : { motivo: ids.length ? 'varios_cadastros' : 'sem_cadastro' };
}
// 2a etapa, as tres leituras do cliente, nesta ordem: historico, proximos agendamentos e pacotes.
const bvgConviteReqs = (idCliente) => [{ m: 'GET', path: '/agenda/historico', qs: { idCliente, pageSize: 20 } },
  { m: 'GET', path: '/agenda/agendamentos', qs: { idCliente, proximos: true, pageSize: 5 } }, bvgReqPacote(idCliente)];
// rs: as tres respostas, na ordem de bvgConviteReqs; c: { dias_min, dias_max }; hoje: AAAA-MM-DD (Sao Paulo).
// -> { enviar: true, dias, sessoes } ou { enviar: false, motivo }. A ultima visita e a MAIOR dataAbertura do historico (a ordem das
// linhas nunca foi medida). Quem tem horario marcado, voltou depois (visita mais nova que a da nossa base) ou nao vem ha bem mais
// de um mes (o agendamento da base foi falta) nao recebe. Pacote que nao deu para ler: envia sem a frase do pacote (sessoes 0).
function bvgConvite(rs, c, hoje) {
  const [h, f, p] = Array.isArray(rs) ? rs : [];
  if (!bvgPacoteLido(h) || !bvgPacoteLido(f)) return { enviar: false, motivo: 'graces_falhou' };
  if (f.body.some((a) => a && a.idAgenda)) return { enviar: false, motivo: 'tem_horario' };
  const ult = h.body.map((x) => String((x && x.dataAbertura) || '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().pop();
  if (!ult) return { enviar: false, motivo: 'sem_visita' };
  const dias = Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${ult}T00:00:00Z`)) / 86400000);
  if (!(dias >= Number(c && c.dias_min))) return { enviar: false, motivo: 'voltou' };
  if (dias > Number(c.dias_max) + 2) return { enviar: false, motivo: 'visita_antiga' };
  return { enviar: true, dias, sessoes: bvgSecoes(p, null, hoje).length };
}
// Corpo do POST /agenda: exatamente um entre idServico (avulso) e idClienteItemPacote (secao do pacote).
const bvgCorpoAgendar = (idCliente, x, prof, idIntegracao, secao) => ({ idCliente, ...(secao ? { idClienteItemPacote: secao } : { idServico: x.idServico }), idProfissional: prof, data: x.data, horaInicio: x.hora, idIntegracao });
// Busca do cadastro pelo celular deste WhatsApp, com o nono digito (bvMCelular, shared/mensagens.js). `c` troca o numero buscado.
const bvgReqCelular = (t, c = bvMCelular(t)) => ({ m: 'GET', path: '/agenda/clientes', qs: { celular: c } });
const bvgNomeNorm = (t) => bvNormalizarDescricao(t).toLowerCase().replace(/\s+/g, ' ').trim();
// Cadastro proprio (owner, 2026-11-14): a loja pesquisa pelo sobrenome no portal, entao nome = 1a palavra e sobrenome = o resto,
// em campos separados (a Graces grava sobrenomeCliente como enviado; medido em 2026-11-14). Palavra toda minuscula ou toda
// maiuscula ganha so a inicial maiuscula; particulas (da, de, dos...) ficam minusculas; o resto fica como o cliente escreveu.
const BVG_PARTICULAS = new Set(['da', 'das', 'de', 'do', 'dos', 'e', 'di', 'du', 'del', 'la']);
function bvgNomeSobrenome(t) {
  const ps = String(t == null ? '' : t).replace(/[^\p{L}\p{M}' -]/gu, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).map((w, k) => {
    const lw = w.toLocaleLowerCase('pt-BR');
    if (k > 0 && BVG_PARTICULAS.has(lw)) return lw;
    return w === lw || w === w.toLocaleUpperCase('pt-BR') ? lw.charAt(0).toLocaleUpperCase('pt-BR') + lw.slice(1) : w;
  });
  if (ps.length < 2 || ps.slice(1).every((w) => BVG_PARTICULAS.has(w))) return null;
  return { nome: ps[0], sobrenome: ps.slice(1).join(' ') };
}
// Data real (2026-02-30 nao passa), de 1900 ate hoje.
function bvgNascimentoOk(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d))) return false;
  const t = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d && d >= '1900-01-01' && t.getTime() <= Date.now();
}
// Genero do cadastro: o owner pediu sempre masculino; a Graces aceita 'M' e devolve 500 para 'Masculino' (medido em 2026-11-14).
const BVG_GENERO = 'M';
const bvgSomaMin = (hh, m) => { const t = Number(hh.slice(0, 2)) * 60 + Number(hh.slice(3, 5)) + Number(m); return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
// Inicios reais (owner, 2026-10-28, ajuste 2): a grade da Graces anda de 40 em 40 min desde a abertura e perde a brecha que a
// loja abre fora dela (atendimento das 09:30 as 10:50 lancado no portal; medido em 2026-10-28). Junta a grade com os fins das
// ocupacoes (GET /agenda/horarios: agendamentos e bloqueios, inclusive a jornada do barbeiro) e so mantem o que cabe inteiro no
// livre. Sem ocupacoes validas (resposta nao 200) ou sem grade, vale so a grade: nunca supoe livre.
// shortcut: nada antes do 1o inicio da grade (e o piso da antecedencia de hoje), e grade vazia = sem encaixe; upgrade: piso pela configuracao da loja.
function bvgLivre(grade, ocupResp) {
  const hs = (grade && Array.isArray(grade.horarios) ? grade.horarios : []).filter((h) => /^\d{2}:\d{2}$/.test(h)).sort();
  const minutos = Number(grade && grade.minutos);
  const fecha = grade && grade.funcionamento ? String(grade.funcionamento.horaFim) : '';
  const ocup = ocupResp && ocupResp.status === 200 && ocupResp.body && Array.isArray(ocupResp.body.horarios) ? ocupResp.body.horarios : null;
  const oc = (ocup || []).filter((o) => o && /^\d{2}:\d{2}$/.test(o.horaInicio) && /^\d{2}:\d{2}$/.test(o.horaFim));
  const base = !!ocup && hs.length > 0 && minutos > 0 && /^\d{2}:\d{2}$/.test(fecha);
  const cabe = (t) => { const fim = bvgSomaMin(t, minutos); return base ? t >= hs[0] && fim > t && fim <= fecha && oc.every((o) => fim <= o.horaInicio || t >= o.horaFim) : hs.includes(t); };
  return { minutos, cabe, inicios: base ? [...new Set([...hs, ...oc.map((o) => o.horaFim).filter(cabe)])].sort() : hs };
}
// "Outro dia com ele" (owner, 10/12): quantos dias seguintes a busca olha de uma vez (2 GETs por dia, dentro de max_consultas_estagio); 0 = desligado.
const bvgDiasAdiante = (cfg) => { const g = cfg.graces || {}; return Math.max(0, Math.min(Number(g.outro_dia_dias) || 0, Math.floor((g.max_consultas_estagio || 20) / 2))); };
// as n datas depois de `base`, nunca antes de hoje
function bvgProximosDias(base, n, agoraMs) {
  const soma = (d, k) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10); };
  const hoje = Number.isFinite(agoraMs) ? bvHojeSP(agoraMs) : '', ini = soma(base, 1) > hoje ? soma(base, 1) : hoje;
  return Array.from({ length: n }, (_, k) => soma(ini, k));
}
const bvgReqsLivre = (pares) => [...pares.map((q) => ({ m: 'GET', path: '/agenda/horarios-livres', qs: q })), ...pares.map((q) => ({ m: 'GET', path: '/agenda/horarios', qs: q }))];
// Encaminhar a equipe (research Decision 6): pedido.handoff=true ANTES da transferencia (fail-closed); a chamada
// updateAPI {ticketId, queueId} fica no Code node (ticketId do estado da conversa, nunca do modelo) apos a sonda S5.
// A oferta zera (PROD, 07/12: o texto da transferencia saiu com a lista dos agendamentos lida no mesmo turno, "Ver opcoes").
// pediu_numero: a transferencia encerra o pedido do numero do cadastro; qualquer volta da equipe (atendeu, devolveu, encerrou ou o
// retorno do vigia) recomeca do pedido (C2, revisao da F1, 07/12)
// Texto da transferencia: cabeca comum (a agulha do eco em bvEquipe) + cauda conforme a loja esteja aberta (handoff.funcionamento, sem chamada a Graces)
const bvgTextoEquipe = (cfg, abre) => { const t = cfg.textos || {}; return [abre || t.encaminhar_equipe, bvMLojaAberta(Number.isFinite(cfg.agoraMs) ? cfg.agoraMs : Date.now(), cfg.handoff && cfg.handoff.funcionamento, cfg.handoff && cfg.handoff.fechados) ? t.encaminhar_aberta : t.encaminhar_fechada].filter(Boolean).join(' ') || undefined; };
// registro: o motivo so do falhas_agente, quando a mesma transferencia precisa ser contada a parte (o handoff segue com `motivo`)
const bvgEncaminhar = (motivo, operacao, cfg, registro = motivo) => bvgFim(
  { ok: false, code: 'encaminhar_equipe', motivo, orientacao: 'a conversa foi transferida para a equipe, que continua por aqui: responda com o texto de encaminhamento (texto), sem dar nomes, detalhes nem outro contato', texto: bvgTextoEquipe(cfg) },
  { opcoes: {}, pedido: { handoff: true, pediu_numero: null }, handoff: { queueId: (cfg.handoff && cfg.handoff.setor_id) || 78 } /* setor do config (TESTE 78, PROD 106) */, falha: { motivo: `encaminhar_equipe|${registro}`, operacao, code: 'encaminhar_equipe', status: 0, trace: null } });
// Cliente do barbeiro que so a equipe agenda (pedido.ultimo.humano, gravado por identificar_cliente): agendamento NOVO e com a
// equipe (owner, 03/12), inclusive trocar o servico. Remarcar e cancelar o que ja existe seguem as barreiras proprias.
// idade (owner, 17/12, D6): o pedido e de crianca ou adolescente e o corte das criancas do cadastro e com ele (pedido.ultimo.idade.humano).
const bvgDaEquipe = (ctx, idade = false) => { const u = ctx.pedido.ultimo || {}; return !!u.humano || (!!idade && !!(u.idade || {}).humano); };

// ctx.rodizio: o do Contexto quando a chave esta ligada (valor que nao e objeto vale vazio: todos sem registro); null = desligado.
const bvgRodizio = (ctx0, cfg) => (cfg.rodizio && cfg.rodizio.ligado ? (ctx0 && ctx0.rodizio && typeof ctx0.rodizio === 'object' && !Array.isArray(ctx0.rodizio) ? ctx0.rodizio : {}) : null);
// Turno de retorno do atendimento humano (owner, 2026-11-25): o vigia marca o turno em pedido.retorno. A conversa acabou de voltar
// da equipe, entao nada a devolve neste turno (senao: transfere -> 60 min parada -> retorno -> transfere, com aviso a equipe a cada
// volta). Um ponto so, na saida do plano e do passo: sai o efeito da transferencia (e a oferta zerada com ela: a conversa segue com o
// agente, que precisa da lista em pauta), ficam os demais (proposta_upd).
const BVG_SEM_EQUIPE = 'neste turno não dá para passar a conversa para a equipe: diga em uma frase que por aqui você não consegue resolver isso, sem dizer nome de barbeiro e sem prometer retorno da equipe, e ofereça o que você faz (ver, marcar, remarcar ou cancelar horário)';
// Cliente que so a equipe agenda (bvgDaEquipe): o que ele pediu e justamente o que o agente nao faz, entao a oferta de "marcar" sai.
// A frase pedida ao modelo nao pode cair na barreira de saida do turno de retorno (bvPrometeEquipe e nome do barbeiro, no Compor).
const BVG_SEM_EQUIPE_DELE = 'neste turno não dá para passar a conversa para a equipe. O agendamento novo deste cliente é feito pela equipe, que ainda não respondeu (não diga isso a ele): diga em uma frase que por aqui você não consegue marcar um horário novo para ele, sem dizer nome de barbeiro, e ofereça só o que dá para fazer por aqui (ver, remarcar ou cancelar um horário que ele já tem, ou tirar dúvidas). Não ofereça marcar nem buscar horário, não prometa que a equipe ou alguém vai responder e não diga que o pedido ficou ou está com a equipe';
function bvgSemRetransferir(r, pedido, turnoId) {
  const e = r && r.final && r.final.efeitos;
  if (!e || !e.handoff || !turnoId || !pedido || pedido.retorno !== turnoId) return r;
  const { handoff, falha, pedido: ped, opcoes, ...resto } = e;
  const { handoff: marca, ...pedSem } = ped || {};
  return bvgFim(bvgRecusa('equipe_neste_turno', bvgDaEquipe({ pedido }) && r.final.resultado.motivo === 'barbeiro_humano' ? BVG_SEM_EQUIPE_DELE : BVG_SEM_EQUIPE), { ...resto, pedido: pedSem,
    falha: { motivo: `retorno_sem_transferir|${r.final.resultado.motivo || ''}`, operacao: falha && falha.operacao, code: 'equipe_neste_turno', status: 0, trace: null } });
}
// agoraMs: o relogio do turno (ctx0.agora_ms) tambem decide o texto da transferencia (bvgTextoEquipe); sem ele, Date.now()
function bvGPlano(i, ctx0, cfg) { const ms = Number((ctx0 || {}).agora_ms), c = ms > 0 ? { ...cfg, agoraMs: ms } : cfg; return bvgAvisoPendente(bvgSemRetransferir(bvgPlanoUm(i, ctx0, c), ctx0 && ctx0.pedido, i && i.turno_id), ctx0, i && i.operacao); }
function bvgPlanoUm(i, ctx0, cfg) {
  const ctx = { pedido: (ctx0 && ctx0.pedido) || {}, opcoes: (ctx0 && ctx0.opcoes) || {}, proposta: ctx0 && ctx0.proposta, info: ctx0 && ctx0.info, pendente: ctx0 && ctx0.pendente, dia: (ctx0 && ctx0.dia) || {}, rodizio: bvgRodizio(ctx0, cfg),
    agoraMs: Number(ctx0 && ctx0.agora_ms), recusaMin: cfg.recusaJanelaMin }; // relogio (a recusa de presenca, bvgRecusado, e a renovacao da proposta vencida, bvgRenovar) e a janela da recusa
  const st = { in: i, ctx, meta: { op: i.operacao } };
  const chamar = (reqs, meta = {}) => ({ reqs, st: { ...st, meta: { ...st.meta, ...meta } } });
  const idCliente = ctx.pedido.idCliente;
  if (bvgRespondeuQuem(i, ctx)) i.cita_outra_pessoa = true; // vale para a busca (bvgBusca, ja_tem_no_dia) e para a barreira do agendar
  if ((ctx.pedido.busca || {}).crianca) i.cita_crianca = true; // as barreiras da crianca da equipe (busca, fase 1 e fase 2) leem so isto
  if (ctx.pedido.handoff) return bvgFim(bvgRecusa('handoff_ativo', 'conversa transferida para a equipe; não responda mais'));
  switch (i.operacao) {
    case 'identificar_cliente':
      // historico nao lido nesta sessao (falha, ou a identificacao de meus_agendamentos): rele so ele, sem perder o cadastro escolhido
      if (idCliente && (ctx.pedido.ultimo || {}).reler) return chamar(bvgReqsCliente(idCliente, cfg), { etapa: 'hist', releu: true, ped: { idCliente, cliente_sem_cadastro: false, cliente_nome: ctx.pedido.cliente_nome || '', identificado: true } });
      return chamar([bvgReqCelular(i.telefone)]);
    case 'cadastrar_cliente': {
      if (!cfg.cadastroLiberado) return bvgFim(bvgRecusa('cadastro_desabilitado', 'não consigo cadastrar agora; chame a equipe da loja'));
      if (!ctx.pedido.cliente_sem_cadastro) return bvgFim(bvgRecusa('identifique_primeiro', 'identifique o cliente pelo telefone antes de cadastrar'));
      const ns = bvgNomeSobrenome(i.nome);
      if (!ns) return bvgFim(bvgRecusa('nome_incompleto', 'peça o nome completo, com nome e sobrenome'));
      const cad = { ns, como: i.como_conheceu || null };
      // TESTE (redirecionar_escrita): cadastro e irreversivel, entao nada vai a Graces; a conversa segue como o cliente de teste.
      if (cfg.redirecionar) return cfg.clienteTesteId ? bvgCadastrado(cad, cfg.clienteTesteId, i.turno_id) : bvgFim(bvgRecusa('cadastro_desabilitado', 'não consigo cadastrar agora; chame a equipe da loja'));
      // O cadastro grava DDI 55 fixo: numero sem o 55 (estrangeiro) vai para a equipe (D11). O telefone e so digitos aqui, entao o
      // contato <id>@lid (15 digitos, inclusive o que comeca com 55) tambem cai nesta barreira: so 55 + 10 ou 11 digitos cadastra.
      if (!/^55\d{10,11}$/.test(bvMDig(i.telefone))) return bvgEncaminhar('ddi_fora_do_brasil', 'cadastrar_cliente', cfg);
      const body = { nomeCliente: ns.nome, sobrenomeCliente: ns.sobrenome, ddiCelular: '55', celular: bvMCelular(i.telefone), genero: BVG_GENERO };
      if (i.nascimento) body.dataNascimento = i.nascimento;
      // Antes do POST, busca o mesmo nome completo com outro celular (nunca cadastra duplicado/mescla).
      return chamar([{ m: 'GET', path: '/agenda/clientes', qs: { busca: `${ns.nome} ${ns.sobrenome}` } }], { etapa: 'busca_nome', post: { m: 'POST', path: '/agenda/clientes', body }, cad });
    }
    case 'escolher_cliente': {
      const c = bvgResolver(i.id_opcao, 'cliente', ctx);
      if (!c) return bvgFim(bvgOpcaoInvalida());
      return chamar(bvgReqsCliente(c.idCliente, cfg), { etapa: 'hist', ped: { idCliente: c.idCliente, cliente_sem_cadastro: false, cliente_nome: c.primeiroNome, identificado: true } });
    }
    case 'listar_servicos':
    {
      // FR-005: pedido pelo nome "2a vez" busca o regular, sem desconto.
      const t = i.texto ? bvSemSegundaVez(i.texto).replace(/\s+/g, ' ').trim() : '';
      const dois = bvgListarOsDois(i, ctx, t, cfg);
      const busca = bvgTermosServico(t); // a busca do modelo segue junto (loja sem combinado: vale a lista dela); termo curto ja traz o catalogo todo
      // Com cadastro, le tambem os pacotes do cliente (uma chamada, em paralelo) e o catalogo todo: quem tem pacote de corte ou de
      // barba nao vai para o combinado, que e outro servico e nao abate a sessao (bvgDoPacote).
      const pac = dois && !!idCliente;
      // servico descrito igual a visita do ultimo corte (bvgRepetirDescrito): nada e lido; com o pacote a ler, ele decide depois da leitura
      const rep = bvgRepetirDescrito(i, ctx, t, cfg) || bvgAceitouRepetir(i, ctx, t, cfg);
      if (rep && !pac) return rep;
      const termos = pac ? [''] : dois && busca.every((x) => x.length >= 3) ? [...new Set(['cabelo', ...busca])] : busca;
      const reqs = termos.map((x) => ({ m: 'GET', path: '/agenda/servicos', qs: x.length >= 3 ? { texto: x } : {} }));
      return chamar(pac ? [...reqs, bvgReqPacote(idCliente)] : reqs, { limpou2v: !!i.texto && t !== i.texto, soCabelo: !dois && bvgSoCabelo(t), dois, pac, vistos: ctx.pedido.servicos_vistos || [], ...(rep ? { repetir: rep.final } : {}) });
    }
    case 'listar_barbeiros': {
      const s = bvgServicoDe(i, ctx, ctx.pedido.ultimo);
      if (!s) return bvgFim(i.id_opcao_servico || i.servico_nome ? bvgOpcaoInvalida() : bvgRecusa('servico_nao_escolhido', 'escolha o serviço antes (listar_servicos)'));
      return chamar([{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: s.idServico } }], { servico: s, escolhido: ctx.pedido.barbeiro || null, costume: bvgCostumeDe(ctx.pedido.ultimo, bvServicoDeIdade(s.nome)) });
    }
    case 'horarios_livres': {
      // Toque comprovado nesta oferta (suite R1, 12/12: 1 de 12 execucoes): o modelo buscou de novo antes do agendar, a busca gravou outra
      // oferta (outro `em`), a prova deixou de valer e o toque virou resumo. Com o toque, nada e buscado: a escolha dele segue.
      // Item de sequencia tocado sem a prova do toque (PROD 17/12 e 18/12, contatos 994 e 3788): a busca nova de um servico trocava a oferta
      // e o agendar saia de um servico so, sem a outra pessoa. O item vai inteiro ao agendar (agendar_conjunto). So com o toque por ultimo
      // no turno e sem dado novo na fala (sinais.escolha_seq, do fluxo): "18:00 Kiel" e depois "tem amanhã com o Black?" busca (revisao 18/12)
      const escSeq = ctx.opcoes.tipo === 'sequencia' && !!ctx.opcoes.em && String((i.sinais || {}).escolha_seq || '').endsWith(`@${ctx.opcoes.em}`) ? i.sinais.escolha_seq : '';
      if (bvgToqueAtual(i, ctx) || escSeq) {
        const pr = bvgToqueAtual(i, ctx), id = String(pr ? i.toque : escSeq).slice(0, -ctx.opcoes.em.length - 1), o = (ctx.opcoes.itens || []).find((x) => String(x.id) === id);
        return bvgFim(bvgRecusa('ja_tocou', `o cliente já escolheu o horário${o ? ` "${o.rotulo}"` : ''} da lista (id ${id}) e nada foi buscado de novo: siga com a escolha dele neste turno, id_opcao_horario ${id}, ${pr ? 'como diz a linha do toque' : 'com agendar (os serviços da sequência vão juntos num resumo só)'}`),
          { falha: { motivo: 'graces|toque_sem_busca', operacao: 'horarios_livres', code: 'ja_tocou', status: 0, trace: null } });
      }
      // "Outro dia com ele" (owner, 10/12): o id do item refaz a busca que falhou (servico, barbeiro e periodo do item, nunca do modelo)
      // nos proximos dias de uma vez (i.dias, derivado, fora de BVG_CAMPOS); com outra data vale a busca comum dessa data (a decisao e
      // pela data, nao pelo dia dito: "sexta, ou o primeiro dia que tiver" traz dia dito e a mesma data do item).
      // Antes de dia_nao_bate: o id nao e modo de encadeamento.
      // "Ver outros barbeiros" (PROD, 14/12, contato 1050) pelo mesmo caminho: qualquer barbeiro, no dia e na faixa do item. Sem isto o id
      // caia no modo de encadeamento (opcao_desconhecida: "mande a lista de novo") e a mesma lista saiu tres vezes. Outra data: so o qualquer.
      const od = i.id_opcao ? bvgResolver(i.id_opcao, 'decisao_sem_horario', ctx) || (ctx.opcoes.tipo === 'horario' ? ((r) => (r.ok && r.item.valor.acao ? r.item.valor : null))(bvResolverOpcao(i.id_opcao, ctx.opcoes)) : null) : null;
      // "Outro horário no dia" (PROD 19/12, 2481: "Qual horário?", "12", a mesma pergunta e a lista de decisao de novo): o id busca o mesmo
      // dia sem o periodo e a hora minima que o esvaziaram, com o servico e o barbeiro da busca que falhou; a hora dita pelo cliente vale.
      // Outra data: a busca comum dela, como o "Outro dia" (o id nao e modo de encadeamento).
      if (od && od.data && od.acao === 'outro_horario') delete i.id_opcao;
      if (od && od.data && od.acao === 'outro_horario' && (!i.data || i.data === od.data)) {
        for (const k of ['id_opcao_servico', 'servico_nome', 'id_opcoes_servicos', 'id_opcao_barbeiro', 'periodo', 'a_partir', 'id_opcao_agendamento']) delete i[k];
        Object.assign(i, { data: od.data, ...(od.qualquer ? { qualquer: true } : {}), ...(od.ag ? { id_opcao_agendamento: od.ag } : {}) });
      }
      if (od && od.data && (od.acao === 'outro_dia' || od.acao === 'outros_barbeiros')) {
        const outros = od.acao === 'outros_barbeiros';
        delete i.id_opcao;
        if (!i.data || i.data === od.data) {
          for (const k of ['id_opcao_servico', 'servico_nome', 'id_opcoes_servicos', 'id_opcao_barbeiro', 'hora', 'periodo', 'a_partir', 'id_opcao_agendamento']) delete i[k];
          Object.assign(i, { qualquer: outros, data: od.data, ...(outros ? {} : { dias: bvgDiasAdiante(cfg) }), ...(od.periodo ? { periodo: od.periodo } : {}), ...(od.a_partir ? { a_partir: od.a_partir } : {}), ...(od.hora ? { hora: od.hora } : {}), ...(od.ag ? { id_opcao_agendamento: od.ag } : {}) });
        } else if (outros) { i.qualquer = true; delete i.id_opcao_barbeiro; }
      }
      // Dia dito x data (M05): se o cliente disse um dia da semana e a data nao e esse dia, nada e buscado; a data certa e a do codigo.
      // Nao vale para remarcacao (id de agendamento ou recusa em pauta): o dia dito costuma ser o do agendamento de origem.
      const dito = Number.isFinite(ctx.agoraMs) && i.data && i.dia_dito !== undefined && !i.id_opcao_agendamento && !bvgRecusado(ctx) ? i.dia_dito : null;
      if (dito !== null && new Date(`${i.data}T12:00:00Z`).getUTCDay() !== dito) {
        const h = new Date(`${bvHojeSP(ctx.agoraMs)}T12:00:00Z`);
        h.setUTCDate(h.getUTCDate() + ((dito - h.getUTCDay() + 7) % 7));
        const certa = h.toISOString().slice(0, 10);
        const efeitos = { falha: { motivo: 'graces|dia_nao_bate', operacao: 'horarios_livres', code: 'dia_nao_bate', status: 0, trace: null } };
        // o dia dito ja foi buscado neste turno: nao manda buscar de novo (lacre de busca repetida), manda falar do resultado
        if ((ctx.pedido.busca || {}).turno === i.turno_id) return bvgFim(bvgRecusa('dia_nao_bate', 'o dia que o cliente pediu já foi consultado neste turno: fale desse resultado e pergunte se ele quer outro dia; não busque de novo'), efeitos);
        return bvgFim(bvgRecusa('dia_nao_bate', `nada foi buscado: ${i.data} é ${bvDiaSemana(i.data)} e o cliente disse ${bvDiaSemana(certa).split(',')[0]}; o próximo é ${certa} (${bvDiaSemana(certa)}). Chame horarios_livres de novo com data ${certa}`), efeitos);
      }
      // o item "Qualquer barbeiro" da lista de barbeiros vale como qualquer=true (antes da chave da busca: a retentativa tem de bater)
      if (i.id_opcao_barbeiro && (bvgResolver(i.id_opcao_barbeiro, 'barbeiro', ctx) || {}).qualquer) { i.qualquer = true; delete i.id_opcao_barbeiro; }
      // Uma lista de horarios por turno (R37, 19/11: seis buscas num passo, uma por dia; ficava guardada a lista da ultima e o texto
      // falava de todos os dias). Vale a primeira busca do turno que achou horario; outra busca nao roda, e o modelo so tem uma lista
      // para descrever: a que o cliente recebe. As chamadas de um passo rodam em serie (medido), entao o contexto ja traz a anterior.
      // Servico informado diferente do do agendamento (PROD, 23/11): o servico era ignorado em silencio e a busca saia do servico antigo.
      // E busca do servico novo (incluir ou trocar), nao remarcacao; sem barbeiro escolhido vale o do agendamento. Antes da chave da busca.
      // Cabelo e barba de quem tem pacote: a busca de UM servico, na resposta a lista do que faltava escolher, vira a sequencia do
      // servico do pacote com o escolhido (revisao de 24/11: no turno da escolha a fala e so "barba design" e nada segurava a busca
      // so da barba). So enquanto a oferta e a lista de servicos ou de barbeiros: depois dela, quem pede um so e atendido. A de
      // barbeiros entra porque quem pede um barbeiro passa por listar_barbeiros, que troca a oferta e guarda um servico so no pedido
      // (revisao de 24/11: "com o Pedro" saia a busca so da barba); por isso o servico vale pelo id, pelo nome ou o ja escolhido.
      const dpc = ctx.pedido.dois_pacote;
      if (dpc && ['servico', 'barbeiro'].includes(ctx.opcoes.tipo) && !i.id_opcoes_servicos && !i.id_opcao && !i.id_opcao_agendamento) {
        const sv = bvgServicoDe(i, ctx, null), t = sv && sv.opcao_id && bvgTipoDosDois(sv.nome), par = t && dpc[t === 'cabelo' ? 'barba' : 'cabelo'];
        if (par && String(par) !== String(sv.opcao_id)) {
          i.id_opcoes_servicos = t === 'cabelo' ? [String(sv.opcao_id), String(par)] : [String(par), String(sv.opcao_id)];
          delete i.id_opcao_servico; delete i.servico_nome; // barbeiro, qualquer e periodo que o modelo mandou seguem valendo na sequencia
        }
      }
      // Recusa de presenca em pauta (PROD, 27/11): a busca sem servico e sem agendamento informados e a remarcacao do agendamento
      // recusado (servico e barbeiro dele; as barreiras abaixo valem como para o id informado). So quando a conversa nao escolheu outro
      // servico: quem recusou o corte e esta marcando barba continua na busca da barba. Recusa em pauta que nao resolve (bvgRecusado
      // null) e nenhum servico escolhido: recusa e manda listar, em vez de buscar calado o servico de costume. Antes da chave da busca.
      const pedida = i.id_opcao_agendamento === 'rec'; // `rec` informado que nao resolve recusa sempre, com ou sem servico informado
      if (pedida || (!i.id_opcao_agendamento && !i.id_opcoes_servicos && !i.id_opcao && !i.id_opcao_servico && !i.servico_nome)) {
        const rc = bvgRecusado(ctx), sv = ctx.pedido.servico;
        if (rc && (pedida || !sv || sv.idServico === rc.idServico)) i.id_opcao_agendamento = 'rec';
        else if (!rc && (pedida || (!sv && (bvMRecusa(ctx.pedido, ctx.agoraMs, ctx.recusaMin) || {}).inicio))) return bvgFim(bvgSemAgendamento('; se ele quer um agendamento novo, e não remarcar, chame de novo com o id_opcao_servico e sem id_opcao_agendamento'));
      }
      // Proxima pessoa do pedido (bvgProximaPessoa) tambem nao e remarcacao, em qualquer dia: o agendamento so da o barbeiro e, com a
      // sequencia dele dita (BVG_SEQ_AG), no mesmo dia e sem hora nem periodo, a hora minima (o fim dele; a_partir_ref: "Outro dia com
      // ele" nao a leva). O servico dela nunca e herdado: sem ele, a orientacao leva o a_partir ja calculado para a chamada seguinte.
      let bAg = null;
      if (i.id_opcao_agendamento && !i.id_opcoes_servicos && !i.id_opcao) {
        const a = bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx), sv = (i.id_opcao_servico || i.servico_nome) && bvgServicoDe(i, ctx, ctx.pedido.ultimo);
        const prox = bvgProximaPessoa(i, ctx, a);
        if (a && (prox || (sv && sv.idServico !== a.idServico))) {
          // clausula petrea: o agendamento e com barbeiro so da equipe (vale sem os futuros e em qualquer dia; na remarcacao ja encaminhava)
          if (bvBarbeiroHumano({ idProfissional: a.idProfissional, apelido: a.profissional }, cfg.humanos)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
          // a troca pedida do servico deste agendamento marca a oferta (em qualquer dia): o agendar dela sai como troca (bvgRemarcaNoAgendar)
          const tm = !prox && !i.cita_outra_pessoa && i.troca_qualif ? bvgTrocaDe(ctx, cfg, sv, i.troca_qualif, a) : null;
          if (tm) i.troca = tm; // derivado, fora de BVG_CAMPOS
          // outro dia nao e servico a mais: remarcacao com um id de servico velho virava busca do outro servico e um agendamento novo
          if (!prox && !tm && String(a.horaInicio).slice(0, 10) !== i.data) return bvgFim(bvgRecusa('servico_diferente', 'o serviço informado não é o do agendamento e o dia é outro: para remarcar o agendamento, chame de novo só com id_opcao_agendamento (sem id_opcao_servico); para um agendamento novo desse serviço, chame sem id_opcao_agendamento'));
          bAg = bvFiltrarBarbeiros([{ idProfissional: a.idProfissional, apelido: String(a.profissional || '').trim() }], cfg.testeId, cfg.testeLiberado, cfg.humanos)[0] || null;
          if (prox) i.cita_outra_pessoa = true; // a busca guarda outra_pessoa: o agendar nao barra o mesmo servico colado (bvgIncluso)
          if (prox && String(a.horaInicio).slice(0, 10) === i.data) {
            const fim = ((Array.isArray(ctx.pedido.futuros) ? ctx.pedido.futuros : []).find((f) => bvgMesmaMarca(bvgMarcaRec(a), f)) || {}).fim || String(a.horaInicio).slice(11, 16);
            if (i.depois_dito && !i.hora && !i.periodo && !i.a_partir) i.a_partir = fim;
            if (i.a_partir === fim) i.a_partir_ref = true; // tambem o devolvido pela orientacao abaixo
          }
          if (prox && !i.id_opcao_servico && !i.servico_nome) return bvgFim(bvgRecusa('servico_nao_escolhido', `o serviço de quem falta marcar não foi dito: pergunte qual é o dele (listar_servicos, pela idade) e chame horarios_livres de novo com o mesmo id_opcao_agendamento e o id_opcao_servico${i.a_partir_ref ? ` e a_partir ${i.a_partir}` : ''}`));
          delete i.id_opcao_agendamento;
        }
      }
      // Depois da recusa de presenca e do servico a mais (acima), antes de qualquer busca: nada e consultado na agenda para ele. So
      // segue a remarcacao de um agendamento que existe: o id tem de resolver (campo preenchido que nao resolve abria a busca de horario
      // novo), sem sequencia e sem modo de encadeamento.
      if (bvgDaEquipe(ctx) && (i.id_opcoes_servicos || i.id_opcao || !bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx))) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
      if (i.cita_barbeiro_humano) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg, 'barbeiro_humano_fala'); // o cliente pediu o Jayme neste turno: nada e buscado (I3); registro proprio conta os falsos ("nao quero com o Jayme", cliente Jaime)
      const bu0 = ctx.pedido.busca;
      // so enquanto a oferta guardada ainda e a lista de horarios (meus_agendamentos ou listar_barbeiros no meio trocam a oferta)
      // Sequencia que nao atendeu o pedido (bvgSeqsDoPedido: outros) nao trava a busca seguinte: "de manha, qualquer dia" e buscado dia
      // a dia no mesmo turno, e o dia sem nada de manha (que antes dava total 0) barrava o dia seguinte.
      if (bu0 && bu0.turno === i.turno_id && bu0.n > 0 && ['horario', 'sequencia'].includes(ctx.opcoes.tipo) && bu0.chave !== bvgChaveBusca(i) && !(bu0.fora && ctx.opcoes.tipo === 'sequencia')) {
        const v0 = ((ctx.opcoes.itens || [])[0] || {}).valor || {};
        const dia0 = v0.data || ((v0.itens || [])[0] || {}).data;
        // "segunda ou terça" (PROD 19/12, 589, B10): so a segunda saia e o cliente nao sabia que a terca nem foi olhada
        const outroDia = dia0 && i.data && i.data !== dia0 ? ` A busca de ${bvgDiaSem(i.data)} não foi feita: diga numa frase que esta lista é de ${bvgDiaSem(dia0)} e que, se ele preferir ${bvgDiaSem(i.data)}, você vê na próxima mensagem.` : '';
        // o resumo da mesma hora saiu neste turno (bvgMesmaHora): o cliente recebe o resumo, sem a lista (revisao, M1)
        const pm = ctx.pendente && ctx.pendente.mesmo_turno && (ctx.pendente.dados || {}).mesma_hora ? ctx.pendente.dados.resumo : '';
        return bvgFim(bvgRecusa('lista_ja_definida', pm ? `neste turno já saiu o resumo da remarcação na mesma hora do agendamento ("${pm}"), que o cliente vai receber sem lista, e nada foi buscado de novo: mande esse resumo e peça a confirmação; se ele quiser outro dia ou horário, busque na próxima mensagem dele`
          : `a lista de horários deste turno já está montada${dia0 ? ` (${bvgDiaSem(dia0)})` : ''} e é a que o cliente vai receber: fale só dela e pergunte qual horário ele prefere. Não cite horário de outro dia, período ou barbeiro; se ele quiser outro, diga que pode ver e busque na próxima mensagem dele.${outroDia}`),
          { falha: { motivo: 'graces|busca_repetida', operacao: 'horarios_livres', code: 'lista_ja_definida', status: 0, trace: null } });
      }
      // Sequencia (owner, 24/11: "cabelo e barba de manha com o Pedro" trazia o dia inteiro de todos os barbeiros): periodo e barbeiro
      // escolhido valem como na busca de um servico. esc = o barbeiro que o cliente escolheu (opcao informada ou o da conversa; nunca
      // o habitual); qualquer=true busca todos. Barbeiro so da equipe: encaminha (clausula petrea). Nao vale para barbeiros diferentes.
      const encPlano = (etapa, ss, esc = null, hab = null) => chamar(ss.map((x) => ({ m: 'GET', path: '/servicos/profissionais', qs: { idServico: x.idServico } })), { enc: true, etapa, servicos: ss, data: i.data, periodo: i.periodo, hora: i.hora, aPartir: i.a_partir, esc, hab });
      const encMesmo = (ss, idade = false) => {
        const b = i.qualquer ? null : bvgBarbeiroDe(i, ctx, ctx.pedido.barbeiro);
        if (bvBarbeiroHumano(b, cfg.humanos)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
        const crianca = ss.some((x) => bvServicoDeIdade(x.nome));
        if (bvgDaEquipe(ctx, crianca || !!i.cita_crianca)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg); // D6 (17/12)
        const semIdade = idade && bvgSemIdade(ss, i, ctx); // depois do barbeiro so da equipe (clausula petrea): ele vai para a equipe antes
        if (semIdade) return semIdade;
        // a oferta guardada aqui e a de servicos: "mande a lista de novo" (opcao_desconhecida) nao diz qual lista
        if (!i.qualquer && (i.id_opcao_barbeiro || b) && !bvFiltrarBarbeiros([b], cfg.testeId, cfg.testeLiberado, cfg.humanos).length) return bvgFim(bvgRecusa('barbeiro_nao_listado', 'o barbeiro informado não veio da lista de barbeiros e nada foi consultado: chame listar_barbeiros com id_opcao_servico de um dos serviços e repita esta busca com o id_opcao_barbeiro da lista; se o cliente não pediu barbeiro, busque sem barbeiro'));
        return encPlano('enc_prof', ss, b && { idProfissional: b.idProfissional, apelido: b.apelido }, b || i.qualquer ? null : bvgCostumeDe(ctx.pedido.ultimo, ss.every((x) => bvServicoDeIdade(x.nome)))); // pai e filho: o adulto
      };
      if (i.id_opcao) { // FR-012: resposta do cliente a modo_encadeamento (barbeiros diferentes | separados); nunca escolhida pelo modelo
        const modo = bvgResolver(i.id_opcao, 'modo_encadeamento', ctx);
        const ss = ctx.pedido.servicos;
        if (!modo || !Array.isArray(ss) || !ss.length) return bvgFim(bvgOpcaoInvalida());
        // "Outro dia": sem data nova, pergunta o dia; com a data, busca a mesma sequencia nesse dia (os servicos estao no pedido: a oferta
        // guardada ja nao e a de servicos, e id_opcoes_servicos nao resolveria)
        if (modo === 'outro_dia') {
          if (!i.data || i.data === ctx.pedido.seq_dia) return bvgFim({ ok: true, orientacao: 'pergunte qual outro dia ele prefere; com a resposta, chame horarios_livres com este mesmo id_opcao e a data nova' });
          return encMesmo(ss);
        }
        if (modo === 'separados') {
          return bvgFim({ ok: true, modo: 'separados', servicos: ss.map((x) => ({ id: x.opcao_id, nome: x.nome })), orientacao: `agende um serviço por vez: comece por ${ss[0].nome} (listar_barbeiros com id_opcao_servico ${ss[0].opcao_id}) e, depois de agendado, siga para o próximo` }, { opcoes: {}, pedido: { modo_encadeamento: 'separados', servico: ss[0] } });
        }
        if (bvgDaEquipe(ctx, ss.some((x) => bvServicoDeIdade(x.nome)) || !!i.cita_crianca)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg); // D6 (17/12)
        return encPlano('dif_prof', ss);
      }
      if (i.id_opcoes_servicos) {
        // cada servico da sequencia guarda o id pelo qual foi pedido: "agendar separado" devolve esses ids ao modelo (pela posicao, 1..n,
        // eles nao resolviam e o fluxo nunca passava do primeiro servico)
        let ss = i.id_opcoes_servicos.map((x) => { const r = bvgResolver(x, 'servico', ctx); return r && { ...r, opcao_id: r.opcao_id || String(x) }; });
        // depois de "nenhuma sequência cabe" a oferta guardada e a decisao (Outro dia / Agendar separado) e os ids de servico nao resolvem
        // mais: a mesma quantidade de servicos, pedida de novo, e a sequencia que esta no pedido
        if (ss.some((x) => !x) && ctx.opcoes.tipo === 'modo_encadeamento' && Array.isArray(ctx.pedido.servicos) && ctx.pedido.servicos.length === i.id_opcoes_servicos.length) ss = ctx.pedido.servicos;
        if (ss.some((x) => !x)) return bvgFim(bvgOpcaoInvalida());
        if (ss.some((x) => bvSegundaVez(x.nome))) return bvgFim(bvgNaoOferecido());
        return encMesmo(ss, true);
      }
      const ag = i.id_opcao_agendamento ? bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx) : null;
      if (ag) i.rec = bvgMarcaRec(ag); // derivado aqui, nao entra de fora (BVG_CAMPOS): toda busca de remarcacao marca a oferta com o agendamento dela
      // Clausula petrea: remarcar agendamento que e com barbeiro so da equipe encaminha, tambem com qualquer=true ou outro barbeiro
      // informado (27/11: com o agendamento recusado sendo dele, essas buscas ofertavam horarios de outros barbeiros como remarcacao)
      if (ag && bvBarbeiroHumano({ idProfissional: ag.idProfissional, apelido: ag.profissional }, cfg.humanos)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
      // Remarcar para um dia em que o cliente ja tem o mesmo servico (PROD, 08/12: o agente disse que o horario dele mesmo "nao estava
      // disponivel"): pergunta uma vez, sem buscar. Outra ocorrencia achada pelo inicio (bvgMesmaMarca), nao pelo id: a serie repete o
      // idAgenda. A marca e uma por dia de destino (pedido.remarcar_dia_visto) e some depois de qualquer escrita (limpaCom).
      const jaTem = (d) => ag && (Array.isArray(ctx.pedido.futuros) ? ctx.pedido.futuros : []).find((f) => f && f.idServico === ag.idServico && String(f.horaInicio).slice(0, 10) === d && !bvgMesmaMarca(bvgMarcaRec(ag), f));
      const jaNoDia = !i.dias && i.data && !String(ctx.pedido.remarcar_dia_visto || '').includes(i.data) && jaTem(i.data);
      if (jaNoDia) return bvgFim({ ok: true, ja_tem_no_dia: true, orientacao: `nada foi buscado: nesse dia o cliente já tem ${jaNoDia.servico || 'o mesmo serviço'} às ${String(jaNoDia.horaInicio).slice(11, 16)}, que não é o que ele quer remarcar. Pergunte uma vez, em texto e sem citar barbeiro, se ele quer manter esse e remarcar o outro para o mesmo dia ou se prefere outro dia; com a resposta, chame horarios_livres de novo com os mesmos parâmetros` }, { pedido: { remarcar_dia_visto: [ctx.pedido.remarcar_dia_visto, i.data].filter(Boolean).join(',') } });
      const ult = ctx.pedido.ultimo || {};
      const s = ag ? { idServico: ag.idServico, nome: ag.servico, opcao_id: 'ag' } : bvgServicoDe(i, ctx, ult);
      if (!s) return bvgFim(i.id_opcao_servico || i.servico_nome ? bvgOpcaoInvalida() : bvgRecusa('servico_nao_escolhido', 'escolha o serviço antes (listar_servicos)'));
      // R88 (TESTE, 18/12, 7 de 8): sem o servico dito, o pedido do proprio cliente ("e pra mim também") herdava o corte infantil da busca
      // da crianca, com o barbeiro dela, e o toque o marcaria. Servico de faixa herdado so vale com a crianca na fala do turno.
      if (!ag && !i.id_opcao_servico && !i.servico_nome && i.turno_sem_crianca && bvServicoDeIdade(s.nome)) {
        return bvgFim(bvgRecusa('servico_nao_escolhido', `nada foi buscado: o serviço anterior (${s.nome}) é de criança ou adolescente e esta mensagem não fala dela. Chame de novo com id_opcao_servico do serviço de quem vai cortar: para o próprio cliente, o corte dele do contexto (ult); para a criança, o corte dela`));
      }
      const soUm = ag ? null : bvgSoUmDosDois(i, ctx, s, i.data);
      if (soUm) return soUm;
      // Clausula petrea: servico a mais no dia de um agendamento com barbeiro so da equipe e cliente dele; quem atende e a equipe.
      const comHumano = (d) => !ag && bvgNoDia(ctx.pedido, d, s.idServico).some((f) => bvBarbeiroHumano({ idProfissional: f.idProfissional }, cfg.humanos));
      if (comHumano(i.data)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
      const idadeS = bvServicoDeIdade(s.nome);
      // D6 (17/12): o corte de crianca do cadastro e com a equipe; "corte adulto pro meu filho" tambem (S12, bvgCitaCrianca)
      if (!ag && bvgDaEquipe(ctx, idadeS || !!i.cita_crianca)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
      const semIdade = ag ? null : bvgSemIdade([s], i, ctx); // depois das barreiras da equipe (clausula petrea): quem e da equipe vai para ela antes
      if (semIdade) return semIdade;
      if (!ag && !i.troca && !i.cita_outra_pessoa && i.troca_qualif) { const tm = bvgTrocaDe(ctx, cfg, s, i.troca_qualif, null, i.data); if (tm) i.troca = tm; }
      // Proximos dias: so os que as barreiras por dia deixam passar; os mesmos predicados da busca de um dia. Sem nenhum, nada e consultado.
      const datas = i.dias ? bvgProximosDias(i.data, i.dias, ctx.agoraMs).filter((d) => !jaTem(d) && !comHumano(d)) : [i.data];
      if (i.dias && !datas.length) return bvgFim({ ok: true, total: 0, orientacao: 'nada foi buscado nos próximos dias; pergunte qual outro dia ele prefere' });
      const reqsDatas = (b) => bvgReqsLivre(datas.map((d) => ({ idServico: s.idServico, idProfissional: b.idProfissional, data: d })));
      const diasMeta = i.dias ? { dias: datas } : {};
      // Remarcar mantem o barbeiro (atendimentos de 2026-11-15): a busca ia a todos os barbeiros e a proposta trocava o barbeiro em
      // silencio (quase sempre para o primeiro da lista). Vale o barbeiro do agendamento, ou o que o cliente escolheu para esta
      // remarcacao; outros barbeiros so com qualquer=true. Barbeiro so da equipe: encaminha. O de teste (TESTE) segue para a uniao.
      // A mesma hora (bvgMesmaHora) e sempre com o barbeiro do agendamento; so quando ele e o de teste (o agendamento semeado no TESTE, que
      // nao pode ser ofertado) ela e procurada entre os barbeiros do servico (revisao, I5). Com qualquer barbeiro dito, nao vale
      const mh = ag && !i.id_opcao_barbeiro && !i.qualquer ? bvgMesmaHora(i, ctx, cfg, ag) : null, mhMeta = mh ? { mesmaHora: mh } : {};
      if (ag && !i.id_opcao_barbeiro && !i.qualquer) {
        const esc = ctx.pedido.barbeiro && ctx.pedido.barbeiro_ag === ag.idAgenda ? ctx.pedido.barbeiro : null;
        const b = esc || { idProfissional: ag.idProfissional, apelido: String(ag.profissional || '').trim() };
        if (bvBarbeiroHumano(b, cfg.humanos)) return bvgEncaminhar('barbeiro_humano', 'horarios_livres', cfg);
        if (bvFiltrarBarbeiros([b], cfg.testeId, cfg.testeLiberado, cfg.humanos).length) {
          return chamar(reqsDatas(b), { servico: s, barbeiros: [b], qualquer: false, data: i.data, periodo: i.periodo, hora: i.hora, aPartir: i.a_partir, agId: ag.idAgenda, ...diasMeta, ...mhMeta });
        }
      }
      // Reagendar com qualquer barbeiro: barbeiros do servico do agendamento neste passo (poupa duas rodadas do modelo, R8).
      // agQualquer: a lista NAO e do barbeiro do agendamento (cliente aceitou outro, ou o do agendamento nao pode ser ofertado)
      if (ag && !i.id_opcao_barbeiro) return chamar([{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: s.idServico } }], { etapa: 'ag_prof', servico: s, qualquer: true, data: i.data, periodo: i.periodo, hora: i.hora, aPartir: i.a_partir, agQualquer: true, ...(ag.idProfissional === cfg.testeId ? mhMeta : {}) });
      // FR-002/FR-012: defesa extra, o barbeiro de teste nunca entra na uniao nem se vier no pedido.
      // Memoria (teste do owner, 2026-10-22): sem id_opcao_barbeiro, vale o barbeiro que o cliente ja escolheu na sessao
      // "Qualquer barbeiro" sem a lista de barbeiros deste servico (ex.: servico do ultimo atendimento): busca os barbeiros neste passo
      const listados = (ctx.pedido.barbeiros || []).length && ctx.pedido.servico && ctx.pedido.servico.idServico === s.idServico;
      if (i.qualquer && !i.id_opcao_barbeiro && !listados) return chamar([{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: s.idServico } }], { etapa: 'ag_prof', servico: s, qualquer: true, data: i.data, periodo: i.periodo, hora: i.hora, aPartir: i.a_partir });
      // Barbeiro de costume (owner, 17/12, D1 e D3): vale para qualquer servico que ele faca, pelo ranking da faixa do servico; o primeiro
      // do ranking que faz. O do ultimo corte ja foi conferido na identificacao; os listados deste servico tambem; senao, um estagio le quem faz.
      // R88 (TESTE, 18/12): o barbeiro escolhido na sessao vale na faixa do servico em que foi escolhido; o do filho nao passa ao pedido do pai.
      // R18 (18/12): o que o cliente pediu pelo nome vale tambem na outra faixa ("O Pedro tem?" para a crianca, depois "na verdade e pra mim")
      const pb = ctx.pedido.barbeiro, outraFaixa = !!pb && !!ctx.pedido.servico && !!bvServicoDeIdade(ctx.pedido.servico.nome) !== !!idadeS;
      // o horario tocado para a proxima pessoa (pessoas.proximos, marca `tocado`) leva o barbeiro dele tambem na outra faixa (revisao 18/12)
      const escFaixa = pb && (!outraFaixa || pb.tocado || bvgBarbeiroDito(pb, ctx, i.sinais)) ? pb : null;
      const livre = !escFaixa && !bAg && !i.qualquer && !i.id_opcao_barbeiro, rk = livre ? bvgCostumeDe(ult, idadeS) : [];
      const hab = !livre ? null : ult.barbeiro && ult.servico && ult.servico.idServico === s.idServico ? ult.barbeiro : !rk.length ? null
        : listados ? rk.map((id) => ctx.pedido.barbeiros.find((b) => b.idProfissional === id)).find(Boolean) || null : undefined;
      if (hab === undefined) return chamar([{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: s.idServico } }], { etapa: 'ag_prof', servico: s, hab: rk, data: i.data, periodo: i.periodo, hora: i.hora, aPartir: i.a_partir, ...diasMeta });
      const padrao = escFaixa || bAg || hab;
      if (!i.qualquer && !i.id_opcao_barbeiro && !padrao) return bvgFim(bvgRecusa('barbeiro_nao_escolhido', BVG_SEM_BARBEIRO));
      const bs = bvgBarbeiros(i.qualquer ? (ctx.pedido.barbeiros || []) : [bvgBarbeiroDe(i, ctx, padrao)].filter(Boolean), cfg, ctx.rodizio); // a fila vale antes do corte de 10
      if (!bs.length) return bvgFim(i.qualquer ? bvgRecusa('barbeiros_nao_listados', 'chame listar_barbeiros antes') : bvgOpcaoInvalida());
      const reqs = i.dias ? reqsDatas(bs[0]) : bvgReqsLivre(bs.slice(0, 10).map((b) => ({ idServico: s.idServico, idProfissional: b.idProfissional, data: i.data })));
      // habitual: o barbeiro veio do historico (os mais frequentes), nao de uma escolha nesta conversa (sem horario com ele, o passo mostra os outros)
      const habitual = !i.qualquer && !i.id_opcao_barbeiro && !escFaixa && !!padrao;
      return chamar(reqs, { servico: s, barbeiros: bs.slice(0, 10), qualquer: !!i.qualquer, data: i.data, periodo: i.periodo, hora: i.hora, aPartir: i.a_partir, habitual, agId: ag ? ag.idAgenda : null, doAg: !!bAg && padrao === bAg, ...diasMeta });
    }
    case 'transferir_atendimento': // barbeiro so da equipe (clausula petrea, owner 2026-11-14): a equipe continua o agendamento
      // owner 10/12: sem cadastro tambem transfere na hora, sem pedir dado (a equipe cadastra)
      // Barreira da D2 (owner, 08/12): outra_pessoa com a prova de duas pessoas ou mais (cita_duas_pessoas, do fluxo) e duas_pessoas: todas no
      // cadastro de quem escreve, sem pedir o numero de ninguem (a precedencia nao fica so no prompt)
      // Ja pediu o numero neste motivo (turno anterior): o cliente respondeu ("nao da"), a prova nao desfaz a transferencia prometida
      const mot = i.motivo === 'outra_pessoa' && i.cita_duas_pessoas && !((ctx.pedido.pediu_numero || {}).motivo === 'outra_pessoa') ? 'duas_pessoas' : (i.motivo || 'barbeiro_equipe');
      const sn = i.sinais || {}, pend = ctx.pendente, canc = /^cancelar/.test((pend || {}).acao); // sinais do turno (bvSinaisTurno), vindos do fluxo; nunca do modelo
      // Sim a um resumo pendente junto com o pedido que precisa da equipe (PROD 07/12, 173886: "sim" + "altera o de 22/12"; o modelo
      // transferiu sem executar o sim e a proposta morreu pendente, porque depois da transferencia toda ferramenta recusa). A transferencia
      // espera a proposta, uma vez por turno: se a execucao nao andar, a segunda chamada do turno transfere. O ramo do laco e do limite
      // (origem fluxo) nao passa pelo modelo e segue direto; o sim que cruzou com a resposta (corrida) nao era ao resumo, nem o que
      // responde a oferta da equipe (oferta_equipe_aceita). O sim da regra da fase 2 e condicao necessaria, nao suficiente ("antes de
      // confirmar, quero falar com um atendente" passa nele): a recusa nao afirma a confirmacao, e o modelo julga se a mensagem aceita o
      // resumo, como no fluxo normal; se nao aceita, a segunda chamada transfere (revisao independente da F1, 07/12)
      if (sn.origem !== 'fluxo' && !sn.corrida && !sn.oferta_equipe_aceita && pend && !pend.mesmo_turno && (i.confirma || {})[bvgChaveConfirma(pend)] && ctx.pedido.transferir_depois !== i.turno_id) {
        const ferr = canc ? 'cancelar' : pend.acao === 'reagendar' ? 'reagendar' : 'agendar';
        return bvgFim(bvgRecusa('confira_a_proposta', `ainda não transferiu: há uma confirmação pendente (linha "Confirmação pendente" do contexto) e a mensagem do cliente pode ser o sim a ela. Se a mensagem aceita o resumo, chame primeiro ${ferr} só com o proposta_id dessa linha e depois esta ferramenta de novo, com o mesmo motivo; na resposta, diga primeiro o que foi feito e depois ${mot === 'duas_pessoas' ? 'siga a orientação dela (as pessoas são marcadas por aqui)' : 'o texto da transferência'}. Se ela não aceita o resumo (dúvida, preço, quer falar com alguém antes de confirmar, ou o sim responde a outra pergunta), não chame ${ferr}: chame esta ferramenta de novo agora, com o mesmo motivo, que ${mot === 'duas_pessoas' ? 'orienta a marcar por aqui' : 'ela transfere'} e a confirmação fica pendente`),
          { pedido: { transferir_depois: i.turno_id }, falha: { motivo: `transferir_depois_da_proposta|${mot}`, operacao: 'transferir_atendimento', code: 'confira_a_proposta', status: 0, trace: null } });
      }
      // Excecao (owner, 10/12): ja_cliente com a prova em codigo da fala (numero antigo dito, ou numero do cadastro que ele nao usa mais) transfere ja na primeira chamada.
      // Cadastro em outro numero (owner, 2026-11-16): antes de transferir, pedir o contato pelo numero do cadastro; a transferencia
      // so vale num turno seguinte, depois da resposta do cliente (o modelo as vezes transferia direto: suite R24). A marca guarda o
      // motivo e a hora do pedido (PROD 07/12: a marca da manha, de outro motivo, transferiu na primeira chamada da tarde, 174158; e a
      // mensagem que cruzou com a resposta contou como resposta, 175681): a segunda chamada so transfere com o mesmo motivo e com o
      // turno todo chegado depois do pedido, sem corrida. A marca em texto (anterior a esta versao) vale como pedido sem resposta.
      const comSinal = sn.origem === 'fluxo' || sn.laco_ativo || sn.oferta_equipe_aceita || sn.pediu_equipe;
      const pn = ctx.pedido.pediu_numero && typeof ctx.pedido.pediu_numero === 'object' ? ctx.pedido.pediu_numero : {};
      const segundaChamada = pn.motivo === mot && pn.turno !== i.turno_id && Date.parse(sn.recebida_min) > Date.parse(pn.em) && !sn.corrida;
      // Item 16 (val2012, 11030 e 1958): filho, filha ou crianca de quem escreve, citado na fala do turno (nao na sessao: "agora pro meu pai" pede o
      // numero dele), nao e "outra pessoa": o pedido so dele segue no cadastro do titular (07/12) e duas pessoas sao marcadas por aqui (08/12). Sem
      // pedir numero; quem pediu a equipe, ja ouviu o pedido do numero (transferencia prometida) ou cita o barbeiro que so a equipe agenda segue como antes
      if (!comSinal && mot === 'outra_pessoa' && !i.cita_barbeiro_humano && pn.motivo !== mot && i.crianca_no_turno) {
        return bvgFim(bvgRecusa('marque_por_este_numero', 'não transferiu: filho, filha ou criança de quem escreve é marcado neste cadastro, sem pedir o número de ninguém, mesmo que já corte na loja. Siga o atendimento e pergunte numa mensagem só o que faltar (serviço e idade de quem vai ser atendido, barbeiro, dia)'),
          { falha: { motivo: `transferir_sem_sinal|${mot}`, operacao: 'transferir_atendimento', code: 'marque_por_este_numero', status: 0, trace: null } });
      }
      if ((mot === 'ja_cliente' || mot === 'outra_pessoa') && !(mot === 'ja_cliente' && i.numero_antigo) && !segundaChamada) {
        // a ferramenta entrega o texto pronto: quando o modelo pedia o numero por conta propria, ela nao ficava sabendo (suite R24)
        const pedir = mot === 'ja_cliente'
          ? 'Como você já é cliente, seu cadastro deve estar com outro número. Você consegue me chamar pelo número que está no cadastro? Se não for possível, me avisa que eu passo para a equipe continuar por aqui.'
          : 'Para marcar para outra pessoa adulta, o melhor é ela mesma chamar a gente pelo número que está no cadastro dela, assim fica tudo certinho no nome dela. Se preferir, é só me falar que eu passo para a equipe, e ela resolve por aqui mesmo.';
        return bvgFim({ ok: false, code: 'peca_o_numero_do_cadastro', texto: pedir, orientacao: 'ainda não transferiu: responda só com o texto (texto); se o cliente responder que não é possível ou que prefere a equipe, chame esta ferramenta de novo com o mesmo motivo, que então ela transfere' },
          { pedido: { pediu_numero: { turno: i.turno_id, motivo: mot, em: Number.isFinite(ctx.agoraMs) ? new Date(ctx.agoraMs).toISOString() : null } } });
      }
      // nao_resolvi so transfere com sinal (PROD 07/12, 175724: o modelo transferiu sozinho pela regra "Sem laço" do prompt, com o cliente
      // tocando na lista): a linha do laco ativa, a oferta da equipe aceita, a fala que cita a equipe ou o ramo do laco e do limite.
      // duas_pessoas (D1, owner 08/12: o agente marca as duas pessoas ou mais, no cadastro de quem escreve) tem o mesmo sinal: a prova da fala
      // (cita_duas_pessoas) so orienta a marcar, nunca transfere; o recuo de 07/12 veio de uma regra do prompt, nao da ferramenta
      if (!comSinal && mot === 'duas_pessoas') {
        // nunca afirma cadastro que nao conferiu: "do titular" so com cliente identificado; sem cadastro, o de quem escreve e feito na hora de marcar
        const cad = ctx.pedido.idCliente ? 'do titular deste número' : ctx.pedido.cliente_sem_cadastro ? 'de quem escreve (este número ainda não tem cadastro: o cadastro é o de quem escreve, feito na hora de marcar)' : 'deste número';
        return bvgFim(bvgRecusa('marque_por_este_numero', `não transferiu: ${i.cita_duas_pessoas ? 'duas pessoas ou mais no mesmo pedido são marcadas por aqui' : 'o pedido pode ser só de quem está no cadastro e do dependente, ou de duas pessoas ou mais: tudo é marcado por aqui'}, ${i.cita_duas_pessoas ? 'todas ' : ''}no cadastro ${cad}, sem pedir o número de ninguém. Pergunte numa mensagem só o que faltar (${i.cita_duas_pessoas ? 'serviço de cada um, barbeiro' : 'serviço de quem vai ser atendido, barbeiro'}). Mesmo barbeiro: horarios_livres com id_opcoes_servicos (os serviços em sequência) e um resumo só; barbeiros diferentes ou horários separados: um agendamento de cada vez, e o aviso de que já tem horário no dia, no segundo, é esperado. Dia ou período já dito: busque, sem perguntar o horário em texto. Limites: até 3 serviços numa sequência e 3 agendamentos por dia no contato; a partir da quarta pessoa, marque até o limite e diga que a equipe continua o resto. Não chame esta ferramenta de novo com este motivo antes de uma resposta nova do cliente; se ele pedir a equipe, ou aceitar passar para ela, transfira`),
          { falha: { motivo: `transferir_sem_sinal|${mot}`, operacao: 'transferir_atendimento', code: 'marque_por_este_numero', status: 0, trace: null } });
      }
      if (!comSinal && mot === 'nao_resolvi') {
        return bvgFim(bvgRecusa('ofereca_a_equipe', 'não transferiu: o cliente não pediu a equipe nem aceitou passar para ela. Se ele está escolhendo ou respondendo, siga o atendimento; se você não consegue resolver, pergunte se ele quer que você passe para a equipe e só transfira se ele aceitar. Se o motivo é outro da ferramenta (barbeiro que só a equipe agenda: barbeiro_equipe), chame de novo com ele'),
          { falha: { motivo: `transferir_sem_sinal|${mot}`, operacao: 'transferir_atendimento', code: 'ofereca_a_equipe', status: 0, trace: null } });
      }
      // 289 (PROD 16/12): o cliente chamou o barbeiro que so a equipe agenda pelo nome so para confirmar o horario que ja tinha, e o modelo
      // transferiu (esperou 132 min). Pergunta sobre o agendamento que existe (so_consulta, da fala) nao e pedido de horario com ele: com
      // agendamento futuro no pedido e sem sinal, a resposta e o dia e a hora. Horario novo, mudanca ou a equipe seguem transferidos (clausula petrea).
      // Citado pelo nome, o agendamento perguntado tem de ser com ele (revisao da onda 3): sem futuro com o barbeiro da equipe, transfere.
      // 278 (PROD 19/12, val2012 item 7): o "Ok" ao lembrete do horario com ele virou transferencia, e ninguem respondeu. So confirmar, agradecer
      // ou dizer que vai (so_confirma, da fala) nao e pedido: sem pergunta do agente em aberto (sinais.perguntou, do fluxo), a resposta e curta.
      const futs = (Array.isArray(ctx.pedido.futuros) ? ctx.pedido.futuros : []).filter((f) => f && (!i.cita_barbeiro_humano || bvBarbeiroHumano({ idProfissional: f.idProfissional }, cfg.humanos)));
      // revisao (B1): todas as falas da sessao (sinais.falas, do fluxo) so confirmam ou agradecem; o pedido de um turno anterior, ou sem as falas, transfere
      const soConfirma = i.so_confirma && !sn.perguntou && bvMSoAgradeceu(Array.isArray(sn.falas) ? sn.falas : [], true);
      if (!comSinal && mot === 'barbeiro_equipe' && (i.so_consulta || soConfirma) && futs.length) {
        return bvgFim(bvgRecusa('responda_o_agendamento', `não transferiu: ${i.so_consulta ? 'o cliente pergunta do agendamento que já tem (confirmar, dia, hora), e citar o barbeiro pelo nome não é pedido de horário novo com ele. Responda com o dia, a hora e o serviço do agendamento dele (linha "Agendamentos futuros" do contexto; se não estiver lá, chame meus_agendamentos)' : 'o cliente só confirmou, agradeceu ou disse que vai ao agendamento que já tem (a resposta a um lembrete, por exemplo), e isso não é pedido de horário. Responda em uma frase curta, no tom de "combinado, te esperamos", com o dia e a hora do agendamento dele se ajudar (linha "Agendamentos futuros" do contexto), sem perguntar como pode ajudar'}, sem dizer o nome do barbeiro que só a equipe agenda e sem oferecer horário com ele. Não chame esta ferramenta de novo com este motivo antes de uma resposta nova do cliente; se ele pedir horário novo, mudar o horário ou falar com a equipe, transfira`),
          { falha: { motivo: `transferir_sem_sinal|${mot}`, operacao: 'transferir_atendimento', code: 'responda_o_agendamento', status: 0, trace: null } });
      }
      // 296 (PROD 16/12): a sequencia com o corte abatido do pacote e a barba avulsa (R$) foi gravada e transferida "pelo pacote"; o modelo
      // leu o valor em reais da barba como pacote que a agenda nao mostrou. Com a ultima escrita da sessao abatida do pacote
      // (pedido.pacote_abatido), o motivo pacote so transfere com sinal ou com a fala do cliente sobre o pacote (cita_pacote: saldo, sessoes).
      if (!comSinal && mot === 'pacote' && ctx.pedido.pacote_abatido && !i.cita_pacote) {
        return bvgFim(bvgRecusa('pacote_ja_abatido', 'não transferiu: o agendamento acabou de sair abatido do pacote do cliente ("abatido do seu pacote"); um valor em reais ao lado é de outro serviço, avulso, e não é problema do pacote. Responda ao que o cliente disse; se ainda não disse neste turno que está agendado, diga com os dados como vieram, sem falar da equipe. Se o cliente perguntar do pacote (sessões, saldo) ou pedir a equipe, aí transfira'),
          { falha: { motivo: `transferir_sem_sinal|${mot}`, operacao: 'transferir_atendimento', code: 'pacote_ja_abatido', status: 0, trace: null } });
      }
      // M14 (10/12): o motivo barbeiro_humano decide no vigia (a conversa fica na fila humana, sem prazo); so o codigo o prova (cliente do
      // barbeiro da equipe ou fala que o cita). Pela palavra do modelo o motivo fica barbeiro_equipe e o vigia trata como os outros.
      // O fluxo (origem fluxo, ramo Limite?) so manda barbeiro_equipe com a prova dele: o "Remarcar" de agendamento do barbeiro (bvRemarcarDaEquipe).
      const enc = bvgEncaminhar(mot === 'barbeiro_equipe' && (bvgDaEquipe(ctx, true) || i.cita_barbeiro_humano || sn.origem === 'fluxo') ? 'barbeiro_humano' : mot, 'transferir_atendimento', cfg);
      enc.final.resultado.texto = mot === 'documento' ? bvgTextoEquipe(cfg, (cfg.textos || {}).documento) : BVG_MOTIVOS[mot] + (enc.final.resultado.texto || '');
      if (mot === 'ja_cliente' && i.numero_antigo && !segundaChamada) enc.final.efeitos.falha.motivo += '|numero_antigo'; // distingue a transferencia direta da de segunda chamada
      // o pedido resumido vai na resposta ao cliente (a equipe le a conversa), nunca no registro
      if (mot === 'duas_pessoas') enc.final.resultado.orientacao = 'a conversa foi transferida para a equipe, que continua por aqui: responda com uma frase que resume o pedido (o serviço de cada pessoa e o dia e o horário que o cliente disse, sem nome de barbeiro e sem perguntar o que falta) e depois o texto de encaminhamento (texto), sem outro contato';
      return enc;
    case 'funcionamento': { // owner, 16/12: o horario da loja e o fixo de handoff.funcionamento ('1' = segunda), sem chamada a Graces
      const f = (cfg.handoff && cfg.handoff.funcionamento) || {};
      const hs = ['1', '2', '3', '4', '5', '6', '7'].filter((d) => Array.isArray(f[d]) && f[d].length === 2)
        .map((d) => { const s = BV_SEMANA[Number(d) % 7]; return { dia: s[0].toUpperCase() + s.slice(1), abre: String(f[d][0]), fecha: String(f[d][1]) }; });
      return bvgFim({ ok: true, horarios: hs, orientacao: hs.length ? 'este é o horário de funcionamento da loja; não limita a marcação (os horários para marcar vêm de horarios_livres). Pergunta só sobre o horário da loja (abre, fecha, está aberto agora): responda com ele, sem falar de agenda de barbeiro. Dia fora da lista: diga que não tem essa informação e ofereça passar para a equipe' : 'sem horário de funcionamento; ofereça passar para a equipe' });
    }
    case 'meus_agendamentos':
      // Sem cliente na sessao: identifica pelo telefone neste passo (poupa uma rodada do modelo, R8)
      if (!idCliente && !ctx.pedido.cliente_sem_cadastro) return chamar([bvgReqCelular(i.telefone)], { etapa: 'ident' });
      if (!idCliente) return bvgFim(bvgRecusa('cliente_nao_identificado', 'identifique o cliente primeiro'));
      return chamar([{ m: 'GET', path: '/agenda/agendamentos', qs: { idCliente, proximos: true } }]);
    case 'reler_agenda': // so leitura, uma chamada, do cliente ja identificado: sem cliente nao ha o que reler (o fluxo nem chama)
      return idCliente ? chamar([bvgReqAgenda(idCliente)]) : bvgFim(bvgRecusa('cliente_nao_identificado', 'identifique o cliente primeiro'));
    default:
      return i.proposta_id ? bvgFase2(i, ctx, cfg, chamar) : bvgFase1(i, ctx, cfg, chamar);
  }
}

// O que a chamada de escrita toca: horario, sequencia, agendamentos e o horario da proposta pendente (hp, bvgHorarioPendente, que nao vem de id nenhum).
const bvgItensDaChamada = (i, ctx, hp) => {
  const sq = i.id_opcao_horario ? bvgResolver(i.id_opcao_horario, 'sequencia', ctx) : null;
  return [i.id_opcao_horario && bvgResolver(i.id_opcao_horario, 'horario', ctx), i.id_opcao_agendamento && bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx),
    i.substitui_id_opcao_agendamento && bvgResolver(i.substitui_id_opcao_agendamento, 'agendamento', ctx), i.troca_ag, hp, ...((sq && sq.itens) || [])].filter(Boolean);
};
// Clausula petrea: horario, sequencia ou agendamento existente com barbeiro so da equipe (defesa: ele nunca e ofertado).
function bvgTocaHumano(i, ctx, cfg, hp) {
  return bvgItensDaChamada(i, ctx, hp).some((x) => !!bvBarbeiroHumano({ idProfissional: x.idProfissional, apelido: x.apelido || x.profissional || x.barbeiro }, cfg.humanos));
}

// Toque comprovado (owner, 04/12): o toque no horario da lista e a ultima etapa do agendamento e grava sem resumo. A prova vem do
// fluxo (Preparar do entregar-rajada, bvToqueDireto), nunca do modelo: o id pedido e o tocado e a oferta e a que o cliente viu (`em`).
// So com os futuros lidos na conversa, sem agendamento dele na janela da confirmacao (bvgNaJanela) e uma tentativa por turno
// (pedido.direta, bvgFimDireta). Os futuros do pedido podem estar velhos, cortados (so os 10 primeiros) ou vazios por falha de leitura:
// quem garante a janela e a agenda do cliente relida na hora de gravar (semOutro). data: o dia do agendamento novo.
// Cliente sem cadastro (owner, 07/12): o fluxo guarda a prova do toque em pedido.toque_cadastro (Concluir turno do entregar-rajada); ela
// vale para o agendar depois do cadastro, na mesma opcao e oferta.
const bvgProvaToque = (t, i, ctx) => !!t && !!ctx.opcoes.em && t === `${i.id_opcao_horario}@${ctx.opcoes.em}` && ['horario', 'sequencia'].includes(ctx.opcoes.tipo);
// Turno de retorno (08/12): a prova guardada e de antes da equipe; so vale a do turno (i.toque, que o Preparar ja zera no retorno).
// Toque da oferta atual em OUTRO horario que o id pedido (M02, 10/12): o modelo trocou o id; nada e proposto nem gravado com ele.
// Toque na oferta atual neste turno (prova do fluxo com o `em` da oferta guardada), em qualquer opcao: base do toque_outro_horario e do
// ja_tocou (horarios_livres nao busca de novo).
const bvgToqueAtual = (i, ctx, t = i.toque) => !!t && !!ctx.opcoes.em && ['horario', 'sequencia'].includes(ctx.opcoes.tipo) && String(t).endsWith(`@${ctx.opcoes.em}`);
// PROD 19/12 (10900): depois do cadastro o modelo mandou o id vizinho e o resumo saiu com outro horario; a recusa so lia o toque do turno.
// O guardado antes do cadastro vale so no turno do cadastro (cadastro_turno), fora do retorno, sem hora dita na fala (quem diz outra
// hora mudou de ideia) e ate a recusa dele sair no turno (toque_outro): depois dela, nem o id tocado grava direto, sai o resumo com o sim
// (revisao de 21/12: a fala "o das duas e quarenta" nao tem digito, e o id tocado gravava sem o sim o que o cliente recusou).
const bvgToqueVale = (i, ctx) => { const p = ctx.pedido; return i.toque || (!i.hora_dita && p.cadastro_turno === i.turno_id && p.retorno !== i.turno_id && p.toque_outro !== i.turno_id && p.toque_cadastro) || ''; };
const bvgToqueOutro = (i, ctx) => { const t = bvgToqueVale(i, ctx); return bvgToqueAtual(i, ctx, t) && !bvgProvaToque(t, i, ctx); };
const bvgTocou = (i, ctx, cfg, data) => bvgProvaToque(bvgToqueVale(i, ctx), i, ctx)
  && Array.isArray(ctx.pedido.futuros) && !bvgNaJanela(ctx.pedido.futuros, data, cfg) && ctx.pedido.direta !== i.turno_id && !bvgSeqSemQuem(i, ctx);
// Sequencia com o mesmo servico repetido e nao e de uma pessoa so (TESTE 21/12, R113: "dois horários de corte", a lista de "corte adulto
// + corte adulto" e o toque gravou os dois; o outro era do filho de 9 anos, corte infantil). Sem as pessoas provadas (pessoas.pedidas ou
// a fala da sessao), o toque vai ao resumo, que pergunta para quem e o outro antes do sim (bvgParaQuem).
// Rodada 2 (owner, 22/12): o modelo que ignora a linha do bvTrocaServico trazia outra sequencia so de adultos, e o toque gravava os dois,
// um deles para a crianca. Com a crianca de idade de crianca na sessao (crianca_idade) e a sequencia so de adultos com dois cortes ou mais
// (bvSeqDeAdultos; "cabelo e barba" de uma pessoa so grava no toque, revisao I1), vai ao resumo, que pergunta para quem e o outro corte
// (bvgCriancaNoResumo), e o sim cai no outro_e_crianca com a mesma condicao.
const bvgSeqRepete = (itens) => Array.isArray(itens) && new Set(itens.map((x) => x && x.idServico)).size < itens.length;
const bvgSeqSemQuem = (i, ctx) => {
  const sq = ctx.opcoes.tipo === 'sequencia' && i.id_opcao_horario ? bvgResolver(i.id_opcao_horario, 'sequencia', ctx) : null;
  return !!sq && ((bvgSeqRepete(sq.itens) && Math.max(Number((ctx.pedido.pessoas || {}).pedidas) || 0, bvgPessoasSessao((i.sinais || {}).falas)) < 2)
    || bvgCriancaNaSeq(i, sq.itens));
};
// O resumo e a recusa do sim da sequencia de adultos com a crianca citada (revisao I2): a busca num texto so. forte: so a prova forte
// (crianca_forte) recusa o sim (revisao I3: "Boa tarde meninos" com dois adultos travava no sim); a fraca leva ao resumo, que pergunta
const BVG_CRIANCA_BUSCA = 'busque de novo (horarios_livres) com o serviço de cada pessoa, o da criança pela idade dela';
const bvgCriancaNaSeq = (i, itens, forte = false) => !!(forte ? i.crianca_forte : i.crianca_idade) && Array.isArray(itens) && bvSeqDeAdultos(itens.map((x) => x && x.servico));
// O resumo da sequencia de adultos com a crianca citada leva a pergunta, mesmo com o para_quem ja perguntado (o "sim" sozinho nao grava)
function bvgCriancaNoResumo(r, st) {
  const f = r && r.final, n = f && f.efeitos && f.efeitos.proposta_nova;
  if (!n || n.estado || n.acao !== 'agendar_conjunto' || !f.resultado.aguardando_confirmacao || !bvgCriancaNaSeq(st.in || {}, (n.dados || {}).itens)) return r;
  return bvgFim({ ...f.resultado, crianca: `o cliente citou uma criança nesta conversa e este resumo só tem serviço de adulto: na mesma mensagem do resumo, pergunte para quem é o outro corte: sendo de criança, ${BVG_CRIANCA_BUSCA}; se ele disser que os dois são adultos, siga com este resumo` }, f.efeitos);
}
// Janela da confirmacao (owner, 05/12; reve a de 28/11 so para o toque): o toque nao grava direto quando o cliente ja tem agendamento
// no dia do novo ou nos N dias seguintes (graces.confirma_ate_dias, 3); fora dela grava, sem aviso (quem tem serie semanal nunca
// agendaria direto com "qualquer futuro"). Uma funcao so, para os futuros da conversa (fase 1) e para a agenda relida (semOutro).
// lista: agendamentos com horaInicio; data: AAAA-MM-DD. Datas sem offset, no fuso de Sao Paulo: a conta e de dias de calendario.
// Na duvida conta como dentro: data que nao se le, ou a chave ausente (ai vale do dia do novo em diante).
const bvgNaJanela = (lista, data, cfg) => {
  const dia = (x) => Date.parse(`${String(x).slice(0, 10)}T00:00:00Z`) / 86400000, n = Number(cfg.confirmaAteDias);
  return lista.some((a) => { const k = dia(a && a.horaInicio) - dia(data); return !(k < 0 || k > n); });
};
// Proposta de agendar: antes do resumo, um estagio so de leitura dos pacotes do cliente (um GET por servico distinto).
// tocou: bvgTocou. Sem ele sai o resumo; o aviso de duplicidade (ja_tem, qualquer agendamento futuro) segue como era.
const bvgProporPacote = (chamar, acao, dados, jaTem, tocou) => {
  const svs = bvgServicosDe(dados.itens || [dados]);
  return chamar(svs.map((sv) => bvgReqPacote(dados.idCliente, sv)), { etapa: 'pacote', prop: { acao, dados, jaTem, svs, direta: !!tocou } });
};
// Fim da escrita direta. A proposta nao existe no banco: o estado final vai em proposta_nova (o Persistir a grava ja encerrada e o
// Substituir pendente encerra a pendente antiga) e pedido.direta marca a tentativa deste turno.
function bvgFimDireta(r, st) {
  const { proposta_upd: u, ...e } = (r.final && r.final.efeitos) || {}, p = st.meta.proposta;
  if (!st.meta.direta || !u) return r;
  return bvgFim(r.final.resultado, { ...e, pedido: { ...e.pedido, direta: st.in.turno_id }, proposta_nova: { acao: p.acao, dados: p.dados, estado: u.estado, resultado: u.resultado } });
}
// Resumo e proposta com o que a Graces respondeu. Leitura de pacote com falha = sem pacote: o resumo sai pelo valor avulso, como
// era antes do item 12, e a falha fica registrada.
function bvgPropor(prop, resps) {
  const { acao, dados, jaTem, svs, preco } = prop; // preco: bvgPreco da entrada do turno (nao fica guardado na proposta)
  const livres = bvgSecoesPor(svs, resps, (dados.itens || [dados])[0].data);
  const marca = (x) => ((livres[x.idServico] || []).shift() ? { ...x, pacote: true } : x);
  const ruim = svs.map((_, j) => resps[j] || { status: 0 }).find((r) => !bvgPacoteLido(r));
  let d;
  if (acao === 'agendar_conjunto') { // FR-008: um POST por servico, em sequencia, confirmados num unico resumo
    const itens = dados.itens.map(marca);
    const mesmo = itens.every((x) => x.idProfissional === itens[0].idProfissional);
    const resumo = mesmo ? `${itens.map((x) => `${x.servico} às ${x.hora}${bvgValor(x, preco)}`).join(' + ')} com ${itens[0].barbeiro} em ${bvgDiaSem(itens[0].data)}`
      : `${itens.map((x) => `${x.servico} às ${x.hora} com ${x.barbeiro}${bvgValor(x, preco)}`).join(' + ')} em ${bvgDiaSem(itens[0].data)}`;
    d = { ...dados, itens, resumo };
  } else {
    const x = marca(dados);
    // A troca apaga o antigo: o resumo diz o que sai (a orientacao de "servico a mais" so existe no turno da busca; no toque o
    // modelo pode mandar a substituicao, e o cliente que queria incluir so ve a perda aqui)
    const a = acao === 'trocar_servico' && x.antigo && x.antigo.servico ? x.antigo : null;
    const ini = a ? String(a.horaInicio || '') : '';
    const sai = a ? `, no lugar de ${a.servico} ${ini.slice(0, 10) === x.data ? 'das' : `de ${bvgDia(ini)} às`} ${ini.slice(11, 16)}` : '';
    d = { ...x, resumo: `${acao === 'trocar_servico' ? 'Trocar serviço: ' : ''}${x.servico} com ${x.barbeiro} em ${bvgDiaSem(x.data)} às ${x.hora}${bvgValor(x, preco)}${sai}` };
  }
  const pacote = (d.itens || [d]).some((x) => x.pacote) ? { pacote: 'sai do pacote do cliente: mande o resumo como veio, sem acrescentar valor ao que sai do pacote, e não transfira para a equipe por causa do pacote' } : {};
  return bvgFim({ ok: true, aguardando_confirmacao: true, resumo: d.resumo, ...pacote, ...jaTem },
    { ...(ruim ? { falha: bvGErro(ruim, 'pacotes').falha } : {}), proposta_nova: { acao, dados: d, resumo: d.resumo } });
}

// Cancelar outro agendamento com um agendar aguardando o sim (PROD, 25/11). O cliente tinha corte em 03/12, pediu 28/11 e recebeu o
// resumo "voce ja tem um corte em 03/12, posso confirmar mais este?"; respondeu "o do dia 03/12 pode cancelar". O modelo chamou
// cancelar: a proposta de agendar virou `substituida` (uma pendente por contato), o "Cancelar mesmo" apagou o de 03/12 e o de 28/11
// nunca foi criado. Agora esse cancelar vira a remarcacao do agendamento para o horario que aguardava o sim (mesmo servico: um PUT) ou
// a troca (outro servico: o novo entra e o antigo sai), num resumo que diz as duas pontas; nada e escrito sem o sim a ele.
// ctx.pendente = { acao, dados, mesmo_turno } da proposta pendente do contato, na validade (Contexto do bv-graces). A do mesmo turno
// tambem vale ("marca sábado 9h20 e cancela o do dia 03/12" numa mensagem so: agendar fase 1 e cancelar no mesmo turno deixavam a
// agenda vazia do mesmo jeito); o resultado continua sendo so um resumo, e a fase 2 so executa num turno posterior.
// -> o horario dela, no formato do horario ofertado, ou null (segue o cancelar de sempre). Na duvida nao converte: outra acao
// (sequencia, remarcar, trocar, cancelar), varios agendamentos, agendamento que nao resolve, proposta de outro cadastro do telefone,
// o mesmo inicio (nao ha "de ... para ..."), proposta pelo pacote para o mesmo servico de um agendamento avulso (remarcar manteria o
// avulso, e o resumo anterior dizia "abatido do pacote"), outro servico no lugar de agendamento do pacote (a troca fica com a equipe e
// o cliente pediu cancelar: segue o cancelar, que ja avisa do pacote) e busca de horario neste turno com a proposta de turno
// ANTERIOR (a busca e mais nova que a proposta: o cliente esta vendo outra coisa; a proposta do proprio turno nasceu da busca dele).
function bvgHorarioPendente(i, ctx) {
  const p = ctx.pendente, d = (p && p.dados) || {}, bu = ctx.pedido.busca;
  if (i.operacao !== 'cancelar' || !i.id_opcao_agendamento || i.id_opcoes_agendamentos || !p || p.acao !== 'agendar' || (!p.mesmo_turno && bu && bu.turno === i.turno_id)) return null;
  const ag = bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx);
  if (!ag || !ag.idAgenda || !ag.idServico || !ag.horaInicio || !d.idCliente || String(d.idCliente) !== String(ctx.pedido.idCliente)) return null;
  if (!d.idServico || !d.servico || !d.idProfissional || !d.barbeiro || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.data)) || !/^\d{2}:\d{2}$/.test(String(d.hora))) return null;
  const troca = d.idServico !== ag.idServico, doPacote = bvgEhPacote(ctx, ag.idAgenda, ag);
  if (String(ag.horaInicio).slice(0, 16) === `${d.data}T${d.hora}` || (troca ? doPacote : d.pacote && !doPacote)) return null;
  return { troca, data: d.data, hora: d.hora, idProfissional: d.idProfissional, apelido: d.barbeiro, idServico: d.idServico, servico: d.servico, preco: d.valor, minutos: d.minutos,
    ...(d.indicado ? { indicado: true } : {}), ...(d.pacote ? { pacote: true } : {}) };
}
// Segunda chamada de cancelar no mesmo turno, para o agendamento que ja tem neste turno a proposta de remarcar ou de trocar (a
// convertida acima, ou uma remarcacao comum): a proposta de cancelar a substituia, a lista "Remarcar / Cancelar mesmo" saia no lugar
// do resumo e o toque apagava o horario sem criar o novo. Devolve o mesmo resumo, sem proposta nova e sem lista. Quem quer so
// cancelar diz isso na mensagem seguinte, e ai a proposta ja e de turno anterior: sai a lista de sempre.
function bvgJaPropostoNoTurno(i, ctx) {
  const p = ctx.pendente, d = (p && p.dados) || {};
  if (i.operacao !== 'cancelar' || !i.id_opcao_agendamento || i.id_opcoes_agendamentos || !p || !p.mesmo_turno || !['reagendar', 'trocar_servico'].includes(p.acao) || !d.resumo) return null;
  const ag = bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx);
  if (!ag || !bvgMesmaMarca(bvgMarcaRec(ag), p.acao === 'trocar_servico' ? d.antigo : d)) return null;
  return bvgFim({ ok: true, aguardando_confirmacao: true, resumo: d.resumo, orientacao: 'este agendamento já tem, neste turno, este resumo aguardando o sim, e ele já tira o agendamento do horário atual: nada foi cancelado e nenhuma lista sai. Mande o resumo como veio e pergunte se pode confirmar, com o proposta_id que a chamada anterior devolveu; não chame cancelar de novo neste turno' });
}
// O modelo chamou cancelar e recebeu outra proposta: sem esta linha ele nao sabe o que saiu, com que ferramenta confirmar nem como
// cancelar de verdade. `ferr` = a ferramenta da proposta (a fase 2 aceita tambem o cancelar: BVG_ACOES).
const bvgOrientPendente = (ferr) => `o cliente tinha um agendamento aguardando o sim e pediu para cancelar este outro: em vez do cancelamento, saiu ${ferr === 'reagendar' ? 'a remarcação deste agendamento para o horário que aguardava o sim' : 'a troca, com o horário que aguardava o sim no lugar deste agendamento'} (ele não fica sem horário). Nada foi cancelado nem marcado ainda: mande o resumo como veio, que diz o que sai e o que entra, e pergunte se pode confirmar, sem lista. Com o sim, chame ${ferr} só com o proposta_id. Se ele disser que quer só cancelar, sem ficar com o horário novo, chame cancelar de novo com o id_opcao_agendamento`;
// O inverso do caso acima (PROD, 13/12): com a lista "Remarcar / Cancelar mesmo" dos dois cortes infantis de domingo aberta, o cliente
// pediu "marca para os três na terça" e tocou no horário do adulto. O toque gravou direto, o Substituir pendente encerrou o cancelamento
// (toda proposta nova, resumo ou gravação direta, encerra a pendente do contato) e nada disse que as crianças seguiam no domingo. A
// ocorrência da pendente de cancelar, remarcar ou trocar que a proposta nova não toca segue na agenda como estava, e o resultado diz
// isso ao modelo. Pendente de agendar fica de fora: o resumo novo já diz o que vale. Um ponto só, na saída do plano e do passo.
const bvgOcorrencias = (acao, d) => ((!d ? [] : acao === 'cancelar_conjunto' ? d.itens : acao === 'trocar_servico' ? [d.antigo] : /^(cancelar|reagendar)$/.test(acao) ? [d] : []) || []).filter((x) => x && x.idAgenda && x.horaInicio);
function bvgAvisoPendente(r, ctx, op) {
  const e = r && r.final && r.final.efeitos, n = e && e.proposta_nova, p = ctx && ctx.pendente;
  if (!n || !p) return r;
  const novas = bvgOcorrencias(n.acao, n.dados);
  const ficam = bvgOcorrencias(p.acao, p.dados).filter((x) => !novas.some((y) => bvgMesmaMarca(bvgMarcaRec(x), y)));
  if (!ficam.length) return r;
  const um = ficam.length === 1, quais = ficam.map((x) => `${x.servico || 'agendamento'} em ${bvgDiaSem(x.horaInicio)} às ${String(x.horaInicio).slice(11, 16)}`).join(' e ');
  // PROD 19/12 (1037, 355): o modelo copiava estas palavras ("a confirmação anterior foi descartada; nada foi feito nela") para o cliente
  const aviso = `a confirmação que estava pendente (${p.acao === 'reagendar' ? 'remarcar' : p.acao === 'trocar_servico' ? 'trocar o serviço' : 'cancelar'}) deixou de valer e nada foi feito nela: ${quais} ${um ? 'continua marcado como estava' : 'continuam marcados como estavam'}. Na resposta, depois do que esta ferramenta devolveu, diga isso ao cliente numa frase sem pergunta, com palavras simples (por exemplo: "${quais} ${um ? 'continua marcado' : 'continuam marcados'}"), sem falar em confirmação, pendência ou descarte e sem dizer que ${um ? 'foi remarcado ou cancelado' : 'foram remarcados ou cancelados'}; remarcar ou cancelar ${um ? 'esse agendamento' : 'esses agendamentos'} fica para a próxima mensagem dele`;
  return bvgFim({ ...r.final.resultado, pendente_descartada: aviso }, e.falha ? e : { ...e, falha: { motivo: 'graces|pendente_descartada', operacao: op, code: 'pendente_descartada', status: 0, trace: null } });
}

// Gente por marcar: a do pedido e a dita na sessao ("são 2 cortes" no mesmo turno ainda nao esta no pedido; revisao de 21/12)
const bvgFaltaGente = (i, ped) => { const ps = ped.pessoas || {}; return Math.max(Number(ps.pedidas) || 0, bvgPessoasSessao((i.sinais || {}).falas)) > (Number(ps.marcadas) || 0); };
// Agendar que e remarcacao (PROD 19/12, 1037 e 355: o agendar saiu como agendamento novo, o antigo ficou e o cliente teve dois horarios
// ate a equipe apagar um). Um dos dois sinais basta (graces.remarcar_no_agendar):
// - busca: o horario e de uma busca de remarcacao (marca `rec`) de um agendamento listado na conversa, sem recusa de presenca em pauta
//   (com ela so o recusado converte, na conversao da recusa; o horario buscado para outro agendamento segue como era, 27/11);
// - cancelar: um cancelar aguardando o sim (a lista "Remarcar / Cancelar mesmo"), o inverso do bvgHorarioPendente (28/11);
// - troca: o horario e de uma busca do servico novo com a troca pedida (marca `troca`, bvgTrocaDe; TESTE 21/12, R112): troca o
//   servico do agendamento marcado, em qualquer horario e barbeiro (o PUT nao troca servico: grava o novo e apaga o antigo no sim).
// Mesmo servico remarca; outro servico da mesma faixa troca. Na duvida nao converte: outra pessoa na fala ou na busca, gente por marcar
// no pedido ou na sessao, cancelar_conjunto, agendamento nao listado, o mesmo inicio, servico de idade e pacote na troca (sem a troca
// pedida). Nada e cancelado antes do sim: sai o resumo, que diz o que sai e o que entra. -> { id ou ag, troca, motivo } ou null
// (ag: o futuro do dia quando o agendamento nao foi listado na conversa; vai a i.troca_ag e passa pelas mesmas barreiras)
function bvgRemarcaNoAgendar(i, ctx) {
  const h = bvgResolver(i.id_opcao_horario, 'horario', ctx), ped = ctx.pedido;
  if (!h || !h.idServico || i.cita_outra_pessoa || (ped.busca || {}).outra_pessoa) return null;
  const listado = (m) => (Array.isArray(ped.agendamentos) ? ped.agendamentos : []).find((a) => a && a.opcao_id != null && bvgMesmaMarca(m, a));
  const falta = bvgFaltaGente(i, ped);
  if (h.troca) {
    const a = !falta && (listado(h.troca) || (Array.isArray(ped.futuros) ? ped.futuros : []).find((f) => f && bvgMesmaMarca(h.troca, f)));
    return a && a.idServico !== h.idServico ? { ...(a.opcao_id != null ? { id: String(a.opcao_id) } : { ag: a }), troca: true, motivo: 'troca' } : null;
  }
  const rc = bvgRecusado(ctx);
  if (h.rec && !rc) {
    const a = listado(h.rec);
    return a && a.idServico === h.idServico ? { id: String(a.opcao_id), troca: false, motivo: 'busca' } : null;
  }
  const p = ctx.pendente, d = (p && p.dados) || {};
  if (!p || p.acao !== 'cancelar' || !d.idAgenda || !d.horaInicio || falta) return null;
  // com recusa de presenca de outro agendamento, o horario buscado para o do cancelar (marca `rec` dele) ainda converte (revisao de 21/12)
  const m = bvgMarcaRec(d), a = rc && bvgMesmaMarca(m, rc) ? { ...rc, opcao_id: 'rec' } : listado(m);
  if (!a || !a.idServico || !a.idProfissional || (h.rec && !bvgMesmaMarca(h.rec, d)) || String(a.horaInicio).slice(0, 16) === `${h.data}T${h.hora}`) return null;
  const troca = a.idServico !== h.idServico;
  // troca so entre servicos de adulto: infantil e juvenil podem ser outra crianca (revisao de 21/12)
  if (troca && (bvServicoDeIdade(a.servico) || bvServicoDeIdade(h.servico) || d.pacote || bvgEhPacote(ctx, a.idAgenda, a))) return null;
  return { id: String(a.opcao_id), troca, motivo: 'cancelar' };
}
// O modelo chamou agendar e saiu outra acao: sem esta linha ele nao sabe o que saiu, como confirmar nem como pedir um agendamento a mais
const BVG_CONVERTIDO = { recusa: 'do agendamento cuja presença o cliente recusou', busca: 'do agendamento para o qual estes horários foram buscados',
  cancelar: 'do agendamento que o cliente tinha pedido para cancelar (nada foi cancelado nem marcado ainda; não fale em cancelamento pendente nem descartado)',
  troca: 'do agendamento cujo serviço o cliente pediu para trocar (nada muda nele antes do sim; não diga que ele continua marcado)' };
const bvgOrientConvertido = (de, troca) => `saiu como ${troca ? 'troca de serviço' : 'remarcação'} ${BVG_CONVERTIDO[de]}, não como agendamento novo: mande o resumo${troca ? ', que diz o que sai e o que entra,' : ''} e peça a confirmação; com o sim, chame ${troca ? 'agendar' : 'reagendar (ou agendar)'} só com o proposta_id. Se ele quer um agendamento a mais, e não remarcar, busque de novo com horarios_livres informando o id_opcao_servico`;

// Fase 1: so cria a proposta pendente com o resumo; nada e escrito na Graces (FR-006).
function bvgFase1(i, ctx, cfg, chamar) {
  // TESTE, 27/11 (1 de 7 rodadas): depois da busca de remarcacao do agendamento recusado, o modelo chamou `agendar` no horario escolhido
  // e saiu a proposta de um agendamento NOVO, com o recusado de pe. Horario de uma busca dessas (marca `rec` no horario) com `agendar`
  // sem substituicao e a remarcacao: a chamada segue como `reagendar` (as mesmas barreiras, a mesma proposta; o teto de agendamentos do
  // dia nao conta). Busca de outro servico nao leva a marca; recusa que venceu, segue agendar. A marca tem de ser do agendamento que a
  // recusa em pauta resolve AGORA: horario buscado para outro agendamento nao remarca este, nem pelo `agendar` nem pelo `reagendar`
  // so com o horario (27/11: a busca pelo id da lista saia sem marca e a proposta ia para o recusado, nao para o escolhido).
  // reagendar no horario do servico novo da troca pedida, do agendamento dela (marca `troca`): e a troca (R112; o "trocar" do cliente)
  const h0 = cfg.remarcarNoAgendar && i.operacao === 'reagendar' && i.id_opcao_horario && i.id_opcao_agendamento ? bvgResolver(i.id_opcao_horario, 'horario', ctx) : null;
  const a0 = h0 && h0.troca ? bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx) : null;
  const trocaR = !!a0 && bvgMesmaMarca(h0.troca, a0) && a0.idServico !== h0.idServico;
  if (trocaR) { i.operacao = 'agendar'; i.substitui_id_opcao_agendamento = i.id_opcao_agendamento; delete i.id_opcao_agendamento; }
  const novo = i.operacao === 'agendar' && !i.substitui_id_opcao_agendamento; // o modelo pediu agendamento novo (toque_outro_horario vale para ele)
  const rc = (i.operacao === 'agendar' || i.operacao === 'reagendar') && i.id_opcao_horario ? bvgRecusado(ctx) : null;
  const marca = rc ? (bvgResolver(i.id_opcao_horario, 'horario', ctx) || {}).rec : null;
  const convertido = novo && bvgMesmaMarca(marca, rc);
  const cv = novo && !convertido && cfg.remarcarNoAgendar ? bvgRemarcaNoAgendar(i, ctx) : null; // a busca de remarcacao ou o cancelar pendente
  if (convertido || (cv && !cv.troca)) i.operacao = 'reagendar';
  if (cv && cv.ag) i.troca_ag = cv.ag; // derivado, fora de BVG_CAMPOS: o antigo da troca sem o id da lista (bvgItensDaChamada o confere)
  else if (cv) i[cv.troca ? 'substitui_id_opcao_agendamento' : 'id_opcao_agendamento'] = cv.id;
  const conv = convertido ? 'recusa' : cv ? cv.motivo : trocaR ? 'troca' : null;
  // Remarcar sem dizer qual agendamento (ou pelo `rec`): o da recusa de presenca em pauta. Na primeira linha, antes de toda barreira
  // (bvgTocaHumano le i.id_opcao_agendamento: aplicado depois, o agendamento com barbeiro so da equipe seria remarcado para outro barbeiro).
  if (i.operacao === 'reagendar' && (!i.id_opcao_agendamento || i.id_opcao_agendamento === 'rec')) {
    if (rc && (!marca || bvgMesmaMarca(marca, rc))) i.id_opcao_agendamento = 'rec';
    else delete i.id_opcao_agendamento;
  }
  // Cancelar com um agendar aguardando o sim (bvgHorarioPendente): a chamada segue como reagendar (mesmo servico) ou como agendar com
  // substituicao (outro servico), com o horario da proposta pendente. Aqui, antes de toda barreira, como a conversao acima: barbeiro
  // so da equipe encaminha, pacote, escrita_fora_do_teste e a ocorrencia valem como em qualquer remarcacao ou troca.
  const hp = bvgHorarioPendente(i, ctx);
  if (hp) {
    i.operacao = hp.troca ? 'agendar' : 'reagendar';
    if (hp.troca) i.substitui_id_opcao_agendamento = i.id_opcao_agendamento;
  }
  const ja = bvgJaPropostoNoTurno(i, ctx);
  if (ja) return ja;
  const bloq = bvgEscritaPermitida(cfg);
  if (bloq) return bvgFim(bloq);
  if (!ctx.pedido.idCliente && ctx.pedido.cliente_sem_cadastro) return bvgFim(bvgRecusa('cadastre_primeiro', `cliente sem cadastro: faça agora o cadastro rápido com cadastrar_cliente, pedindo ${BV_DADOS_CADASTRO}, e, com ele feito, chame esta ferramenta de novo com a mesma opção`));
  if (!ctx.pedido.idCliente) return bvgFim(bvgRecusa('cliente_nao_identificado', 'identifique o cliente primeiro'));
  // PROD 19/12 (774): "Dois horários com Rodrigo"; diante do resumo das 13:20, "Isso, e outro às 12:40". O modelo chamou agendar com as
  // 12:40, a proposta nova substituiu a do sim e nada foi marcado. O sim com "e outro" (sim_e_outro, da fala) executa antes a pendente de
  // turno anterior; uma vez por turno: se o modelo julgar que a fala nao confirma, a segunda chamada segue.
  const pd = ctx.pendente;
  if (novo && i.sim_e_outro && pd && !pd.mesmo_turno && !/^cancelar/.test(pd.acao) && ctx.pedido.pendente_antes !== i.turno_id) {
    return bvgFim(bvgRecusa('confirme_a_pendente', 'a mensagem do cliente confirma o resumo que aguardava o sim e pede mais um horário: nada foi proposto com este. Chame primeiro a ferramenta da linha "Confirmação pendente" só com o proposta_id dela; gravado esse, a lista anterior deixa de valer: para o outro horário, chame horarios_livres com o dia e a hora que ele disse e siga com o resultado. Se a mensagem não confirma aquele resumo (ele trocou de horário), chame esta ferramenta de novo agora'),
      { pedido: { pendente_antes: i.turno_id }, falha: { motivo: 'graces|sim_e_outro', operacao: 'agendar', code: 'confirme_a_pendente', status: 0, trace: null } });
  }
  // Teto por contato e dia (owner, 17/11): acima dele quem agenda e a equipe; sem ele um numero so conseguia lotar a agenda.
  // Conta as escritas de agendar deste contato no dia (ctx.dia.agendados, do Contexto); trocar de servico nao e agendamento novo.
  if (i.operacao === 'agendar' && !i.substitui_id_opcao_agendamento && !i.troca_ag && cfg.agendamentosMaxDia > 0 && (ctx.dia.agendados || 0) >= cfg.agendamentosMaxDia) return bvgEncaminhar('limite_agendamentos', 'agendar', cfg);
  const fora = bvgRecusa('escrita_fora_do_teste', 'só é possível mexer em agendamentos de teste neste ambiente');
  // bvgDaEquipe aqui e a barreira de escrita: todo `agendar` (novo, sequencia ou troca de servico), mesmo com a oferta feita antes de
  // pedido.ultimo.humano existir. Com hp, o cancelar viraria remarcacao ou troca para o horario de um agendar pendente, que e horario novo:
  // encaminha tambem, e nada e cancelado (o cancelar sem agendar pendente segue o fluxo dele).
  // D6 (17/12): servico de crianca ou adolescente com a crianca do cadastro da equipe, inclusive na oferta feita antes da marca
  if (i.operacao !== 'cancelar' && (bvgTocaHumano(i, ctx, cfg, hp) || ((hp || i.operacao === 'agendar') && bvgDaEquipe(ctx, bvgItensDaChamada(i, ctx, hp).some((x) => bvServicoDeIdade(x.servico)) || !!i.cita_crianca)))) return bvgEncaminhar('barbeiro_humano', i.operacao, cfg);
  const prod = cfg.ambiente === 'producao';
  const real = prod && !!cfg.escritaLiberada; // PROD liberada: agenda real de todos os barbeiros (menos o de teste e os so da equipe)
  const soTeste = prod && !real; // PROD em teste fechado: toda escrita so no barbeiro de teste
  const sq = !hp && i.operacao === 'agendar' && i.id_opcao_horario ? bvgResolver(i.id_opcao_horario, 'sequencia', ctx) : null; // com hp, um id de horario da chamada nao vale
  const bu = ctx.pedido.busca;
  const naoEscolheu = () => bvgFim(bvgRecusa('cliente_nao_escolheu', 'o cliente ainda não escolheu esse horário: diga o que não há (se for o caso), mostre as opções e pergunte qual ele prefere; só chame esta ferramenta com a escolha dele'));
  // O guardado no cadastro segura uma vez por turno (toque_outro, em bvgToqueVale): o cliente pode ter escolhido outro horario depois dele
  if (!hp && novo && bvgToqueOutro(i, ctx)) {
    const id = String(bvgToqueVale(i, ctx)).slice(0, -ctx.opcoes.em.length - 1);
    return bvgFim(bvgRecusa('toque_outro_horario', i.toque ? `o cliente tocou em outro horário da lista (id ${id}) e este id_opcao_horario não é o dele: nada foi proposto nem marcado. Chame agendar de novo com o id do horário que ele tocou`
      : `antes do cadastro o cliente tocou em outro horário da lista (id ${id}) e este id_opcao_horario não é o dele: nada foi proposto nem marcado. Chame agendar de novo com o id ${id}; só se ele escolheu outro horário depois do toque, chame de novo com este id`),
    { ...(i.toque ? {} : { pedido: { toque_outro: i.turno_id } }), falha: { motivo: 'graces|toque_outro_horario', operacao: 'agendar', code: 'toque_outro_horario', status: 0, trace: null } });
  }
  if (sq) {
    // sequencia de outro barbeiro ou de outro horario que o pedido (bvgSeqsDoPedido): no turno da busca, espera a resposta do cliente
    if (bu && bu.turno === i.turno_id && bu.outros) return naoEscolheu();
    if (i.substitui_id_opcao_agendamento || sq.itens.some((x) => x.idProfissional === cfg.testeId) !== soTeste) return bvgFim(bvgOpcaoInvalida());
    if (soTeste && sq.itens.some((x) => x.idProfissional !== cfg.testeId)) return bvgFim(fora);
    if (sq.itens.some((x) => bvSegundaVez(x.servico))) return bvgFim(bvgNaoOferecido());
    const itens = sq.itens.map((x, k) => ({ ordem: k + 1, idServico: x.idServico, servico: x.servico, idProfissional: x.idProfissional, barbeiro: x.apelido, data: sq.data, hora: x.hora, minutos: x.minutos, valor: x.valor, ...(x.indicado ? { indicado: true } : {}) }));
    // item 15 (revisao I4, 20/12): com o ultimo corte de varios servicos, a sequencia tocada vai ao resumo e ao sim (nunca grava direto o
    // que ele pode nao ter aceitado repetir); quem nao tem esse costume segue gravando no toque
    const repete = Array.isArray((ctx.pedido.ultimo || {}).servicos);
    return bvgProporPacote(chamar, 'agendar_conjunto', { idCliente: ctx.pedido.idCliente, itens }, bvgJaTem(ctx.pedido, itens), !repete && bvgTocou(i, ctx, cfg, sq.data));
  }
  if (i.operacao === 'cancelar' && i.id_opcoes_agendamentos) {
    const ags = i.id_opcoes_agendamentos.map((x) => bvgResolver(x, 'agendamento', ctx));
    if (ags.some((a) => !a)) return bvgFim(bvgOpcaoInvalida());
    if (!real && ags.some((a) => a.idProfissional !== cfg.testeId)) return bvgFim(fora);
    const itens = ags.map((a, k) => ({ ordem: k + 1, idAgenda: a.idAgenda, horaInicio: a.horaInicio, servico: a.servico, ...(bvgEhPacote(ctx, a.idAgenda, a) ? { pacote: true } : {}) }));
    const resumo = `Cancelar ${itens.map((x) => `${bvSemSegundaVez(x.servico)} em ${bvgDiaSem(x.horaInicio)} às ${x.horaInicio.slice(11, 16)}`).join(' e ')}`;
    if (itens.every((x) => bvgDecisaoVista(ctx, x))) return bvgCancDireto('cancelar_conjunto', { itens, resumo }, resumo, itens.some((x) => x.pacote));
    return bvgDecisaoCanc({ ok: true, aguardando_confirmacao: true, sugerir_remarcar: true, resumo, ...(itens.some((x) => x.pacote) ? { pacote: BVG_ORIENT_PACOTE } : {}) }, { proposta_nova: { acao: 'cancelar_conjunto', dados: { itens, resumo }, resumo } }, cfg, ags);
  }
  const ag = i.id_opcao_agendamento ? bvgResolver(i.id_opcao_agendamento, 'agendamento', ctx) : null;
  const h = hp || (i.id_opcao_horario ? bvgResolver(i.id_opcao_horario, 'horario', ctx) : null); // hp: o horario da proposta pendente (estado) vence
  const antigo = i.substitui_id_opcao_agendamento ? bvgResolver(i.substitui_id_opcao_agendamento, 'agendamento', ctx) : i.troca_ag || null;
  const ag0 = (antigo || ag);
  if (!real && ag0 && ag0.idProfissional !== cfg.testeId) return bvgFim(fora); // TESTE e PROD fechada: nunca altera agenda de barbeiro real
  if (h && soTeste && h.idProfissional !== cfg.testeId) return bvgFim(fora); // PROD fechada: nunca escreve na agenda de barbeiro real
  if (h && !soTeste && h.idProfissional === cfg.testeId) return bvgFim(bvgOpcaoInvalida()); // FR-012: o modelo nao escolhe o de teste
  // Quem escolhe e o cliente (16/11: o agente pedia confirmacao de um horario que o cliente nao disse): no turno da busca, so vai ao
  // resumo o horario pedido que esta livre, ou o unico da lista quando ele e exatamente o que foi pedido. Unico horario que e de
  // outro barbeiro, ou que nao e a hora dita pelo cliente, espera a resposta dele (17/11: pediu um barbeiro as 9h e recebeu
  // "corte com outro barbeiro as 8h, posso confirmar?").
  const unicoPedido = bu && bu.n === 1 && !bu.hora && !bu.outros;
  // (o horario da proposta pendente ja passou por aqui quando ela nasceu)
  if (h && !hp && i.operacao !== 'cancelar' && bu && bu.turno === i.turno_id && !unicoPedido && bu.livre !== String(i.id_opcao_horario)) return naoEscolheu();
  const alvo = i.operacao === 'reagendar' ? ag : h; // serviço que seria escrito; cancelar segue permitido
  if (i.operacao !== 'cancelar' && alvo && bvSegundaVez(alvo.servico)) return bvgFim(bvgNaoOferecido()); // FR-005
  const agAnt = { idAgenda: ag0 && ag0.idAgenda, horaInicio: ag0 && ag0.horaInicio, recorrente: !!(ag0 && ag0.recorrente), ...(ag0 && bvgEhPacote(ctx, ag0.idAgenda, ag0) ? { pacote: true } : {}) };
  // trocar o servico de um agendamento do pacote cancelaria o antigo (a sessao nao volta): fica com a equipe
  if (i.operacao === 'agendar' && antigo && agAnt.pacote) return bvgFim(bvgRecusa('pacote_equipe', 'esse agendamento é do pacote do cliente e trocar o serviço por aqui faria ele perder a sessão: ofereça passar para a equipe e, se ele aceitar, chame transferir_atendimento com motivo pacote'));
  if (i.operacao === 'agendar') {
    // A gravacao apaga a oferta (TESTE 18/12, R93: 1 de 2): o id antigo do horario tocado para a proxima pessoa caia em opcao_desconhecida
    // e o modelo oferecia a equipe. Com a vez guardada (pessoas.vez), a ferramenta manda buscar o horario dela, sem escrever nada
    const vz = !h && !i.substitui_id_opcao_agendamento && (ctx.pedido.pessoas || {}).vez;
    if (vz) return bvgFim(bvgRecusa('buscar_proxima', `a lista anterior foi apagada quando o agendamento anterior foi gravado e este id não vale mais; nada foi proposto. Para a próxima pessoa do pedido, chame agora horarios_livres com o serviço dela (o que o cliente disse para ela na conversa), data ${vz.data} e hora ${vz.hora} (o barbeiro já fica ${vz.apelido}), e depois agendar com o id que ela devolver; não ofereça a equipe por isso`),
      { falha: { motivo: 'graces|proxima_sem_busca', operacao: 'agendar', code: 'buscar_proxima', status: 0, trace: null } });
    if (!h || (i.substitui_id_opcao_agendamento && !antigo)) return bvgFim(bvgOpcaoInvalida());
    const soUm = antigo ? null : bvgSoUmDosDois(i, ctx, { nome: h.servico, idServico: h.idServico }, h.data);
    if (soUm) return soUm;
    // indicado: o barbeiro foi posto pelo sistema (fila da vez); vai a propostas.dados e dali ao Contexto (rodizio), nunca ao cliente nem ao modelo
    const dados = { idCliente: ctx.pedido.idCliente, idServico: h.idServico, servico: h.servico, idProfissional: h.idProfissional, barbeiro: h.apelido, data: h.data, hora: h.hora, valor: h.preco, minutos: h.minutos, ...(h.indicado ? { indicado: true } : {}) };
    // Substituir pelo MESMO servico nao troca servico (PROD, 23/11: "incluir cabelo" virou "Trocar servico: BARBA EXPRESS" com outro barbeiro)
    if (antigo && h.idServico === antigo.idServico) {
      // A fala pede outro servico (qualif_pedidos, a regra do bvTrocaServico, contra o do agendamento): a marca do turno segura o reagendar dele logo depois
      // (troca_nao_e_remarcar), e o texto nao sugere remarcar. "Trocar o horario" nao marca: o reagendar segue (revisao de 21/12).
      const outro = bvOutroQualif(i.qualif_pedidos || [], [antigo.servico]);
      return bvgFim(bvgRecusa('mesmo_servico', `o horário escolhido é do mesmo serviço do agendamento: isso não troca serviço e nada foi proposto. ${outro
        ? 'O cliente pediu outro serviço e a busca foi do serviço errado: chame horarios_livres com o id_opcao_servico do serviço novo e, com o horário escolhido, agendar com substitui_id_opcao_agendamento; não remarque este agendamento'
        : 'Se o cliente quer outro serviço (a mais ou no lugar), a busca foi do serviço errado: chame horarios_livres com o id_opcao_servico do serviço novo; se ele só quer mudar o horário, chame reagendar com id_opcao_agendamento e este id_opcao_horario'}`),
        { falha: { motivo: 'graces|troca_mesmo_servico', operacao: 'agendar', code: 'mesmo_servico', status: 0, trace: null }, ...(outro ? { pedido: { troca_recusada: { turno: i.turno_id, ...bvgMarcaRec(antigo) } } } : {}) });
    }
    // Servico contido colado (PROD, 14/12): o agendamento novo duplicaria o que ele ja tem com o mesmo barbeiro (bvgIncluso); antes do
    // resumo e do toque direto. Outra pessoa citada na fala do turno ou da busca (D1/D2, 08/12) segue como agendamento a mais; a recusa
    // marca o turno, e a resposta a "para quem é?" num turno seguinte libera (bvgRespondeuQuem).
    const inc = !antigo && !i.cita_outra_pessoa && !(bu && bu.outra_pessoa) ? bvgIncluso(ctx.pedido, h) : null;
    if (inc) {
      const fh = String(inc.horaInicio).slice(11, 16), mesmo = inc.idServico === h.idServico, [maior, menor] = bvgContem(inc, h) ? [inc.servico, h.servico] : [h.servico, inc.servico];
      const troca = mesmo ? 'Se ele quer mudar o horário do que já tem, chame reagendar com o id_opcao_agendamento dele (de meus_agendamentos) e este id_opcao_horario' : bvgOrientTroca(h.servico, inc.servico, fh);
      return bvgFim(bvgRecusa('servico_incluso', `o cliente já tem ${inc.servico} às ${fh} nesse dia com o mesmo barbeiro, junto deste horário, e ${mesmo ? 'é o mesmo serviço' : `${maior} já inclui ${menor}`}: marcar este duplicaria o atendimento, e nada foi proposto nem marcado. Não ofereça os dois para ele. ${troca}; ${BVG_ORIENT_OUTRA_PESSOA}`),
        { falha: { motivo: 'graces|servico_incluso', operacao: 'agendar', code: 'servico_incluso', status: 0, trace: null }, pedido: { incluso_avisado: i.turno_id } });
    }
    if (antigo) dados.antigo = { ...agAnt, servico: antigo.servico }; // o servico que sai vai ao resumo (bvgPropor)
    // horario da proposta pendente: o pacote ja foi lido para ela (a marca segue como estava) e a fase 2 rele a secao; nenhuma chamada a Graces
    if (hp) return bvgPropor({ acao: 'trocar_servico', dados: { ...dados, ...(hp.pacote ? { pacote: true } : {}) }, jaTem: { orientacao: bvgOrientPendente('agendar') }, svs: [], preco: bvgPreco(i) }, []);
    // troca de servico e horario de busca de remarcacao (marca `rec`) ou da troca pedida (marca `troca`, mesmo sem converter) nunca gravam sem o resumo
    return bvgProporPacote(chamar, antigo ? 'trocar_servico' : 'agendar', dados, antigo ? (conv ? { orientacao: bvgOrientConvertido(conv, true) } : {}) : bvgJaTem(ctx.pedido, [h]), !antigo && !h.rec && !h.troca && bvgTocou(i, ctx, cfg, h.data));
  }
  if (!ag) return bvgFim(!i.id_opcao_agendamento || i.id_opcao_agendamento === 'rec' ? bvgSemAgendamento(i.operacao === 'reagendar' ? ' e este id_opcao_horario' : '') : bvgOpcaoInvalida());
  if (i.operacao === 'reagendar') {
    if (!h) return bvgFim(bvgOpcaoInvalida());
    if (h.idServico !== ag.idServico) return bvgFim(bvgRecusa('servico_diferente', 'os horários da lista são de outro serviço, não do agendamento: para remarcar, chame horarios_livres só com id_opcao_agendamento (sem id_opcao_servico); se é um serviço a mais, chame agendar com o horário, sem substitui_id_opcao_agendamento'));
    // PROD 19/12 (10759): a troca para outro corte foi recusada (mesmo_servico, a busca era do servico antigo) e o modelo seguiu com
    // reagendar no mesmo turno: o cliente confirmou o resumo e ficou com o servico antigo em outro horario. Neste turno, nao remarca.
    const tr = ctx.pedido.troca_recusada;
    if (tr && tr.turno === i.turno_id && bvgMesmaMarca(tr, ag)) return bvgFim(bvgRecusa('troca_nao_e_remarcar', `neste turno o pedido era trocar ${ag.servico} por outro serviço, e esta remarcação mantém ${ag.servico}: nada foi proposto. Não decida por ele: pergunte numa frase se ele quer o outro serviço ou só mudar o horário e continuar com ${ag.servico}. Para o outro serviço, busque os horários dele (horarios_livres com o id_opcao_servico) e, com o horário escolhido, chame agendar com substitui_id_opcao_agendamento; só mudar o horário, reagendar depois da resposta dele`),
      { falha: { motivo: 'graces|troca_nao_e_remarcar', operacao: 'reagendar', code: 'troca_nao_e_remarcar', status: 0, trace: null } });
    const dados = { ...agAnt, idProfissionalAntigo: ag.idProfissional, idServico: ag.idServico, servico: ag.servico, idProfissional: h.idProfissional, barbeiro: h.apelido, data: h.data, hora: h.hora, minutos: h.minutos, ...(h.indicado ? { indicado: true } : {}) };
    const resumo = `Remarcar ${bvSemSegundaVez(ag.servico)} de ${bvgDia(ag.horaInicio)} ${ag.horaInicio.slice(11, 16)} para ${bvgDiaSem(h.data)} às ${h.hora} com ${h.apelido}`;
    // convertido: o modelo chamou agendar; sem esta linha ele nao sabe que saiu remarcacao nem como pedir um agendamento a mais
    const orientacao = hp ? { orientacao: bvgOrientPendente('reagendar') } : conv ? { orientacao: bvgOrientConvertido(conv) } : {};
    return bvgFim({ ok: true, aguardando_confirmacao: true, resumo, ...orientacao }, { proposta_nova: { acao: 'reagendar', dados: { ...dados, resumo }, resumo } });
  }
  // barbeiro de teste e barbeiro so da equipe nunca aparecem ao cliente: com o nome no resumo, a frase inteira da confirmacao era
  // cortada na saida e sobrava so "Prontinho!" (suite R34/R35, 18/11)
  const oculto = ag.idProfissional === cfg.testeId || !!bvBarbeiroHumano({ idProfissional: ag.idProfissional, apelido: ag.profissional }, cfg.humanos);
  const resumo = `Cancelar ${bvSemSegundaVez(ag.servico)} em ${bvgDiaSem(ag.horaInicio)} às ${ag.horaInicio.slice(11, 16)}${oculto ? '' : ` com ${ag.profissional}`}`;
  // Recusou a presenca deste agendamento (item 19): a pergunta "remarcar ou cancelar?" ja foi feita no texto da recusa; a lista
  // de decisao voltava a mesma pergunta. So a confirmacao do cancelamento.
  // Desistencia em cima da hora (item 20): a fase 2 inteira roda nesta chamada (agenda relida, DELETE so da ocorrencia, com ?data=), como no toque
  if (bvgEmCima(i, ctx, cfg, ag, agAnt, oculto)) {
    // lembrete: a desistencia veio da resposta ao lembrete (21/12); so marca a proposta, para medir em PROD (dados.lembrete)
    const proposta = { id: i.turno_id, acao: 'cancelar', dados: { ...agAnt, servico: ag.servico, barbeiro: ag.profissional, resumo, em_cima: true, ...(i.desistiu.lembrete ? { lembrete: true } : {}) } };
    return bvgFimDireta(bvgFase2(i, { ...ctx, proposta }, cfg, (reqs, m = {}) => chamar(reqs, { direta: true, proposta, ...m })), { in: i, meta: { direta: true, proposta } });
  }
  if (bvgEhRecusado(ctx, ag) || bvgDecisaoVista(ctx, ag)) return bvgCancDireto('cancelar', { ...agAnt, servico: ag.servico, barbeiro: ag.profissional, resumo }, resumo, agAnt.pacote);
  return bvgDecisaoCanc({ ok: true, aguardando_confirmacao: true, sugerir_remarcar: true, resumo, ...(agAnt.pacote ? { pacote: BVG_ORIENT_PACOTE } : {}) }, { proposta_nova: { acao: 'cancelar', dados: { ...agAnt, servico: ag.servico, barbeiro: ag.profissional, resumo }, resumo } }, cfg, [ag]);
}

// P8c (09/12): o sim a uma proposta que so VENCEU POR TEMPO nunca executa: renova. Cria a proposta nova (o efeito proposta_nova da fase 1)
// e devolve o resumo para ele confirmar de novo; nada e escrito. Fica na proposta_expirada (refaz a fase 1) quando: a fala nao a
// executaria (a ferramenta nao a reivindica, ou o sim_geral falta), a equipe passou depois dela (info.sem_equipe; sem ele, nao renova), o dia e a hora ja
// passaram (ou nao da para saber: sem relogio, sem horario, horario fora do padrao ou conjunto vazio, nao renova) ou nao ha resumo. Antes de renovar valem as barreiras da escrita
// (bvgBarreirasProposta: cancelar_dito, equipe, Jayme, segunda vez, barbeiro de teste); a que recusar sai no lugar do resumo.
// O horario passa pelo relogio de SP de shared/mensagens.js (bvMParseLocal + bvMLocalParaInstante): formato fora do padrao ("9:00") da NaN e fecha.
const bvgInicioDe = (x) => (x && x.data && x.hora ? `${x.data}T${x.hora}` : String((x && x.horaInicio) || '').slice(0, 16));
const bvgFuturo = (x, agoraMs) => { const n = bvMParseLocal(bvgInicioDe(x)); return Number.isFinite(n) && bvMLocalParaInstante(n) > agoraMs; };
// Cancelar direto em cima da hora (owner, 20/12, item 20): desistencia dita (bvgDesistiu) do agendamento que comeca em ate
// cfg.cancelarDiretoMin (graces.cancelar_direto_min; 0 desliga) e e o unico do cliente nessa janela e no dia dele (bvEmCima, sobre os
// futuros lidos e a lista mostrada; a fase 2 confere de novo na agenda relida). Fora: pacote (a fase 2 manda para a equipe), barbeiro
// de teste ou que so a equipe agenda (oculto; a regra dele segue), o turno que ja fez uma escrita direta (pedido.direta) e o turno de
// retorno do vigia (revisao de 21/12, I3: a fala era para a equipe, como no toque).
function bvgEmCima(i, ctx, cfg, ag, agAnt, oculto) {
  if (!i.desistiu || !(ctx.agoraMs > 0) || agAnt.pacote || ctx.pedido.direta === i.turno_id || ctx.pedido.retorno === i.turno_id || (oculto && ag.idProfissional !== cfg.testeId)) return false;
  const vistos = [...(Array.isArray(ctx.pedido.futuros) ? ctx.pedido.futuros : []), ...((ctx.opcoes || {}).tipo === 'agendamento' ? ctx.opcoes.itens.map((x) => x.valor) : [])];
  const a = bvEmCima(vistos, bvAgoraSP(ctx.agoraMs), cfg.cancelarDiretoMin);
  return !!a && bvgMesmaMarca(bvgMarcaRec(a), ag) && bvDesistiuDe(i.desistiu, ag);
}
function bvgRenovar(i, ctx, cfg, f) {
  const d = f.dados, itens = d && Array.isArray(d.itens) ? d.itens : [d];
  const executaria = f.acao && String(i.acoes || '').split(',').includes(f.acao) && !(i.operacao === 'cancelar' && !/^cancelar/.test(f.acao) && !i.sim_geral);
  if (!executaria || f.sem_equipe !== true || !d || !d.resumo || !(ctx.agoraMs > 0) || !itens.length || !itens.every((x) => bvgFuturo(x, ctx.agoraMs))) return null;
  const p = { id: i.proposta_id, acao: f.acao, dados: d };
  const barra = bvgBarreirasProposta(i, ctx, cfg, p);
  if (barra) return barra;
  const falha = { motivo: 'graces|proposta_renovada', operacao: i.operacao, code: 'proposta_renovada', status: 0, trace: null };
  const r = /^cancelar/.test(f.acao) ? bvgCancDireto(f.acao, d, d.resumo, d.pacote || itens.some((x) => x && x.pacote))
    : bvgFim({ ok: true, aguardando_confirmacao: true, resumo: d.resumo, orientacao: `a confirmação anterior venceu e o sim dele não a executa: nada foi feito na agenda. Mande o resumo de novo, como veio, e peça a confirmação em uma frase; com o sim, chame ${i.operacao} só com o proposta_id` }, { proposta_nova: { acao: f.acao, dados: d, resumo: d.resumo } });
  return { final: { ...r.final, efeitos: { ...r.final.efeitos, falha } } };
}

// As barreiras de escrita da proposta reivindicada (cancelar_dito, sim_geral, equipe e Jayme, segunda vez, barbeiro de teste): da fase 2
// e da renovacao da proposta vencida (P8c), que passa pelas mesmas. -> recusa pronta, ou null quando nada barra.
function bvgBarreirasProposta(i, ctx, cfg, p) {
  const d = p.dados || {};
  // Proposta de cancelar que nasceu com a lista "Remarcar / Cancelar mesmo" (cancelar comum, varios de uma vez, recusa do lembrete, e
  // toda proposta anterior a esta versao: so a da pergunta direta leva sim_basta): ela fica pendente enquanto o cliente remarca, e
  // "ok, segunda então" ou "pode ser às 20" passavam na barreira do sim; se o modelo chamasse cancelar, o horario era apagado no meio
  // da remarcacao (27/11). So o cancelamento dito a executa. A recusa encerra a proposta e marca os agendamentos (decisao_vista): a
  // fase 1 seguinte deles sai pela pergunta direta, em que o sim basta, e a lista de decisao nao volta.
  if (/^cancelar/.test(p.acao) && i.confirma && !i.confirma[bvgChaveConfirma(p)]) {
    return bvgFim(bvgRecusa('cliente_nao_disse_cancelar', 'o cliente não disse que quer cancelar (um sim, um dia ou um horário não respondem a "remarcar ou cancelar?"): nada foi apagado e esta confirmação deixou de valer. Se ele falou de dia ou horário, ou quer remarcar, siga a remarcação. Se ele quer cancelar, ou não dá para saber, chame cancelar de novo com o agendamento (id_opcao_agendamento, ou id_opcoes_agendamentos se eram vários), sem proposta_id, e peça só a confirmação do cancelamento, sem mandar a lista de novo: o sim a essa pergunta cancela'),
      { ...((ctx.opcoes || {}).tipo === 'decisao_cancelamento' ? { opcoes: {} } : {}), pedido: { decisao_vista: (Array.isArray(d.itens) ? d.itens : [d]).filter((x) => x && x.idAgenda && x.horaInicio).map(bvgMarcaRec) },
        proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: 'cliente_nao_disse_cancelar' } }, falha: { motivo: 'graces|cancelar_sem_dizer', operacao: 'cancelar', code: 'cliente_nao_disse_cancelar', status: 0, trace: null } });
  }
  // Proposta de remarcar ou de trocar reivindicada pelo cancelar (28/11: o modelo repete no sim a ferramenta que devolveu o resumo,
  // bvgHorarioPendente; antes saia proposta_expirada e a fase 1 seguinte mandava a lista "Remarcar / Cancelar mesmo"). Decide a acao
  // da proposta: o sim a ela e o sim generico, o mesmo do reagendar (sim_geral), e pode citar cancelar ("isso, cancela o do dia 03 e
  // fica o de 28": tirar o antigo e o que o resumo diz). So o cancelamento dito, sem sim nenhum ("cancela", "Cancelar mesmo"), nao e
  // sim a "posso remarcar?": nada e escrito e a proposta deixa de valer. A proposta de cancelar segue exigindo o cancelamento dito, acima.
  if (i.operacao === 'cancelar' && !/^cancelar/.test(p.acao) && !i.sim_geral) {
    return bvgFim(bvgRecusa('cliente_nao_confirmou', 'esta confirmação é de remarcar ou de trocar, não de cancelar, e a mensagem do cliente não é um sim a ela: nada foi feito na agenda e ela deixou de valer. Se ele quer só cancelar, chame cancelar com o id_opcao_agendamento, sem proposta_id, e siga a orientação; se quer outro horário, busque de novo'),
      { proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: 'cliente_nao_confirmou' } }, falha: { motivo: 'graces|cancelar_sem_confirmar', operacao: 'cancelar', code: 'cliente_nao_confirmou', status: 0, trace: null } });
  }
  // ... ou proposta de agendamento novo de cliente que so a equipe agenda, nascida antes da marca (deploy, ou identificacao no meio da sessao)
  if (!/^cancelar/.test(p.acao) && ((/^(agendar|trocar_servico)/.test(p.acao) && bvgDaEquipe(ctx, [d, ...(Array.isArray(d.itens) ? d.itens : [])].some((x) => x && bvServicoDeIdade(x.servico)) || !!i.cita_crianca)) || [d, ...(Array.isArray(d.itens) ? d.itens : [])].some((x) => bvBarbeiroHumano(x && { idProfissional: x.idProfissional, apelido: x.barbeiro }, cfg.humanos)))) {
    return bvgFim(bvgRecusa('barbeiro_humano', 'esse agendamento só a equipe faz; chame transferir_atendimento'), { proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: 'barbeiro_humano' } } });
  }
  // R113 (revisao da rodada 4): o sim a "corte adulto + corte adulto" que diz que o outro e crianca ("pode confirmar, o outro é do meu
  // filho de 9 anos") nao grava os dois de adulto; a pergunta "para quem é o outro?" (bvgParaQuem) era so texto ao modelo. Rodada 3 (I2):
  // a condicao do portao com a prova forte (bvgCriancaNaSeq: a idade de crianca ou o servico de idade dito na sessao, e dois cortes de
  // adulto), e o "sim" sozinho tambem; a palavra de crianca sem idade so pergunta no resumo (rodada 4)
  if (p.acao === 'agendar_conjunto' && bvgCriancaNaSeq(i, d.itens, true)) {
    return bvgFim(bvgRecusa('outro_e_crianca', `o cliente disse nesta conversa a idade de uma criança ou um serviço de criança, e este resumo só tem serviço de adulto: nada foi marcado e esta confirmação deixou de valer. Diga isso numa frase e ${BVG_CRIANCA_BUSCA}`),
      { proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: 'outro_e_crianca' } }, falha: { motivo: 'graces|outro_e_crianca', operacao: i.operacao, code: 'outro_e_crianca', status: 0, trace: null } });
  }
  if (!/^cancelar/.test(p.acao) && [d, ...(Array.isArray(d.itens) ? d.itens : [])].some((x) => x && bvSegundaVez(x.servico))) return bvgFim(bvgNaoOferecido(), { proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: 'servico_nao_oferecido' } } });
  const real = cfg.ambiente === 'producao' && !!cfg.escritaLiberada;
  // PROD liberada: escreve no barbeiro da proposta e nunca no de teste; PROD fechada: defesa extra, a escrita so vai ao de teste
  if (real && !/^cancelar/.test(p.acao) && [d, ...(Array.isArray(d.itens) ? d.itens : [])].some((x) => x && x.idProfissional === cfg.testeId)) {
    return bvgFim(bvgRecusa('barbeiro_de_teste', 'esse horário não está disponível; ofereça outro'), { proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: 'barbeiro_de_teste' } } });
  }
  return null;
}

// Fase 2: a proposta ja vem reivindicada (UPDATE atomico no Contexto: pendente, mesmo contato, turno anterior, na validade).
function bvgFase2(i, ctx, cfg, chamar) {
  const bloq = bvgEscritaPermitida(cfg);
  const p = ctx.proposta;
  if (bloq) return bvgFim(bloq, p ? { proposta_upd: { id: p.id, estado: 'falhou', resultado: { ok: false, code: bloq.code } } } : {});
  if (!p) {
    const f = ctx.info;
    if (!f) return bvgFim(bvgRecusa('proposta_invalida', 'não achei essa confirmação; refaça o resumo'));
    if (f.mesmo_turno) return bvgFim(bvgRecusa('confirmacao_no_mesmo_turno', 'peça a confirmação ao cliente e só execute depois que ele responder'));
    if (f.estado === 'pendente' && f.antes_da_pergunta) return bvgFim(bvgRecusa('confirmacao_antes_da_pergunta', 'a mensagem do cliente chegou antes de ele ver o pedido de confirmação: peça a confirmação de novo, em uma frase, e espere a resposta'));
    if (f.estado !== 'pendente') return bvgFim(bvgRecusa('proposta_nao_pendente', 'essa confirmação já foi usada; refaça o resumo'));
    // sim_no_cancelar: a proposta que nao e de cancelar nao foi reivindicada e segue pendente (bvGNormalizar). So com ela ainda na
    // validade (info.valida, a mesma regra da reivindicacao): vencida, sai proposta_expirada, que manda refazer o resumo. A resposta
    // e uma pergunta fechada com as duas saidas, sem mandar chamar cancelar agora: a fase 1 do cancelar substituiria a proposta de
    // sequencia (que nao converte) e a lista de cancelamento sairia em resposta a quem talvez tenha dito sim.
    if (i.sim_no_cancelar && f.valida && f.acao && !/^cancelar/.test(f.acao)) {
      const novo = /^agendar/.test(f.acao), falha = { falha: { motivo: 'graces|sim_so_no_cancelar', operacao: i.operacao, code: 'cliente_nao_confirmou', status: 0, trace: null } };
      // sem outro agendamento (futuros lidos e vazios) nao ha o que cancelar: a duvida e so se ele confirma ou desistiu (28/11 a noite)
      if (novo && Array.isArray(ctx.pedido.futuros) && !ctx.pedido.futuros.length) return bvgFim(bvgRecusa('cliente_nao_confirmou', 'a mensagem do cliente fala em cancelar e não traz um sim a este resumo antes disso: nada foi feito na agenda e o resumo segue aguardando. A conversa não leu outro agendamento dele. Não escolha por ele: pergunte, numa frase só, se ele confirma este agendamento novo ou se desistiu dele (peça a resposta em uma palavra: sim ou não). Com o sim, chame esta ferramenta de novo com o proposta_id. Com o não, não chame ferramenta de escrita: diga que nada foi marcado e ofereça buscar outro horário'), falha);
      return bvgFim(bvgRecusa('cliente_nao_confirmou', `a mensagem do cliente fala em cancelar e não traz um sim a este resumo antes disso: nada foi feito na agenda e o resumo segue aguardando. Não escolha por ele: pergunte, numa frase só, ${novo
        ? 'se ele confirma este agendamento novo (o que ele já tem continua marcado) ou se é para cancelar o que ele já tem'
        : 'se ele confirma o resumo (o agendamento sai do horário atual e fica no novo) ou se prefere só cancelar, sem o horário novo'} (peça a resposta em uma palavra: sim ou cancelar). Com o sim ao resumo, chame esta ferramenta de novo com o proposta_id. Se for para cancelar, chame cancelar com o id_opcao_agendamento (meus_agendamentos antes, se faltar o id), sem proposta_id, e siga o que a ferramenta devolver; faça isso direto, sem perguntar, só se a mensagem já diz com todas as letras que é só para cancelar ("só cancela", "cancelar mesmo")`),
        falha);
    }
    // Valida mas nao reivindicada: o modelo chamou outra ferramenta que a da proposta (antes saia "venceu", e o modelo refazia o resumo sem necessidade).
    // Valida e da propria ferramenta (acao em i.acoes): outra chamada do mesmo turno a reivindicou antes (corrida); nao e "outra acao".
    if (f.valida && f.acao && String(i.acoes || '').split(',').includes(f.acao)) return bvgFim(bvgRecusa('proposta_nao_pendente', 'essa confirmação já está sendo executada por outra chamada; não refaça o resumo, siga o que a ferramenta devolver'));
    if (f.valida) return bvgFim(bvgRecusa('proposta_outra_ferramenta', `esta confirmação ainda vale, mas é de outra ação${f.acao ? ` (${f.acao})` : ''} e nada foi feito na agenda: só se o cliente confirmou esse resumo, chame a ferramenta que o devolveu, só com o proposta_id; senão, siga o que ele pediu agora`));
    // Vencida por tempo e que este sim executaria: renova (P8c). Senao e expirada (120 min, ou a conversa passou pela equipe depois dela).
    const renovada = bvgRenovar(i, ctx, cfg, f);
    if (renovada) return renovada;
    return bvgFim(bvgRecusa('proposta_expirada', 'a confirmação não vale mais (passou o prazo, ou a conversa passou pela equipe depois dela) e nada foi feito na agenda: refaça a fase 1 desta ferramenta com os dados do pedido, sem proposta_id, e peça a confirmação de novo'),
      { falha: { motivo: 'graces|proposta_expirada', operacao: i.operacao, code: 'proposta_expirada', status: 0, trace: null } });
  }
  const d = p.dados || {};
  const barra = bvgBarreirasProposta(i, ctx, cfg, p);
  if (barra) return barra;
  const real = cfg.ambiente === 'producao' && !!cfg.escritaLiberada;
  const redir = !!cfg.redirecionar || (cfg.ambiente === 'producao' && !real);
  const prof = redir ? cfg.testeId : d.idProfissional; // research Decision 10: toda escrita vai ao barbeiro de teste
  // nome do cliente nos lembretes (owner, 2026-11-15)
  const meta = { fase2: true, proposta: p, prof, redir, nome: String(ctx.pedido.cliente_nome || '') };
  if (p.acao === 'agendar_conjunto') {
    const svs = bvgServicosDe(d.itens.filter((x) => x.pacote));
    return chamar([...bvgReqsLivre(d.itens.map((x) => ({ idServico: x.idServico, idProfissional: bvgProfDe(x, meta), data: x.data }))), ...svs.map((sv) => bvgReqPacote(d.idCliente, sv))], { ...meta, etapa: 'reval_c', res: [], svs });
  }
  // cancelar (um ou varios): antes de qualquer DELETE, a agenda do cliente e lida agora e conferida no passo (etapa confere_canc)
  if (p.acao === 'cancelar' || p.acao === 'cancelar_conjunto') {
    const icc = d.idCliente || ctx.pedido.idCliente;
    if (!icc) return bvgParaEquipe(p, cfg, 'nao_resolvi'); // sem o cliente nao ha como conferir: nao apaga
    return chamar([bvgReqAgenda(icc)], { ...meta, etapa: 'confere_canc', idCliente: icc });
  }
  // reval + linha de base de agendamentos (Decision 8); idCliente so do pedido/proposta (FR-020)
  const ic = d.idCliente || ctx.pedido.idCliente;
  const qs = { idServico: d.idServico, idProfissional: prof, data: d.data };
  const reqs = [{ m: 'GET', path: '/agenda/horarios-livres', qs }];
  if (ic) reqs.push(bvgReqAgenda(ic));
  reqs.push({ m: 'GET', path: '/agenda/horarios', qs }); // ocupacoes depois da linha de base, que continua em resps[1]
  if (d.pacote && ic && p.acao !== 'reagendar') reqs.push(bvgReqPacote(ic, d.idServico)); // por ultimo: os indices acima nao mudam. No reagendar, `pacote` so diz que o agendamento ja e de pacote: o PUT mantem a secao reservada e nao exige secao em aberto
  return chamar(reqs, { ...meta, etapa: 'reval', idCliente: ic });
}

// Requisicao do item k de um conjunto (POST por servico ou DELETE por agendamento).
// Barbeiro do item: redirecionado (TESTE) vai ao de teste; senao o do proprio item (barbeiros diferentes por servico, FR-012).
const bvgProfDe = (x, meta) => (meta.redir ? meta.prof : (x.idProfissional || meta.prof));
function bvgReqItem(p, k, meta) {
  const x = p.dados.itens[k];
  if (p.acao === 'cancelar_conjunto') return bvgDel(x);
  return { m: 'POST', path: '/agenda', body: bvgCorpoAgendar(p.dados.idCliente, x, bvgProfDe(x, meta), `bv-${String(p.id).slice(0, 8)}-${x.ordem}`, (meta.secoes || [])[k]) };
}

// Efeito `mensagens` (research D3): o que programar/cancelar nas mensagens agendadas apos escrita bem-sucedida na Graces.
// shortcut: sem `minutos` o fim vale o inicio (pos-atendimento sai 1 h apos o inicio); upgrade: ler horaFim do GET.
function bvgItemMsg(idAgenda, x, idCliente, prof, nome) {
  const hora = x.hora, fim = Number(x.minutos) > 0 ? bvgSomaMin(hora, x.minutos) : hora;
  return { idAgenda, idCliente, idProfissional: prof, inicio: `${x.data}T${hora}:00`, fim: `${x.data}T${fim}:00`, servico: x.servico, barbeiro: x.barbeiro || x.apelido, recorrente: !!x.recorrente, ...(nome ? { nome } : {}) };
}
// Cancelamento da linha da ocorrencia (serie): leva o inicio quando valido; sem ele cancela por idAgenda (proposta antiga).
const bvgCancMsg = (id, motivo, inicio) => ({ idAgenda: id, motivo, ...(Number.isFinite(bvMParseLocal(inicio)) ? { inicio } : {}) });
function bvgMsgs(p, meta, novoId) {
  const d = p.dados || {}, ic = d.idCliente || meta.idCliente;
  const canc = bvgCancMsg;
  if (p.acao === 'agendar') return novoId ? { criar: [bvgItemMsg(novoId, d, ic, meta.prof, meta.nome)], cancelar: [] } : null;
  if (p.acao === 'trocar_servico') return novoId ? { criar: [bvgItemMsg(novoId, d, ic, meta.prof, meta.nome)], cancelar: [canc(d.antigo.idAgenda, 'cancelada_agente', d.antigo.horaInicio)] } : null;
  if (p.acao === 'reagendar') return { criar: [bvgItemMsg(novoId || d.idAgenda, d, ic, meta.prof, meta.nome)], cancelar: [canc(d.idAgenda, 'reagendada', d.horaInicio)] };
  if (p.acao === 'cancelar') return { criar: [], cancelar: [canc(d.idAgenda, 'cancelada_agente', d.horaInicio)] };
  return null;
}

// lista de agendamentos: o feito por pacote ganha os campos de servico do avulso (bvMComServico, shared/mensagens.js)
const bvgResp = (r) => ({ status: Number((r && r.status) || 0), body: r && Array.isArray(r.body) ? r.body.map(bvMComServico) : r && r.body });

// FR-009: reacao decidida SO pelo `code` (research Decision 9); `detail` nunca e lido. Status so separa "sem resposta".
const BVG_PARAM = ['parametro_invalido', 'data fora das regras da loja ou opção inválida; ofereça alternativas'];
const BVG_CONFIG = ['configuracao', 'a agenda está indisponível agora; ofereça chamar a equipe da loja'];
const BVG_CODES = {
  PARAMETRO_INVALIDO: BVG_PARAM, CORPO_INVALIDO: BVG_PARAM,
  NAO_AUTENTICADO: BVG_CONFIG, LOJA_FORA_ESCOPO: BVG_CONFIG, ACESSO_NEGADO: BVG_CONFIG,
  NAO_ENCONTRADO: ['nao_encontrado', 'não encontrei isso na agenda; recarregue a lista correspondente e pergunte de novo'],
  CONFLITO: ['conflito', 'esse horário foi ocupado; recarregue a grade e ofereça outra opção'],
};

// Motivo que a Graces da quando recusa com 200 e `sucesso: false` (PROD, 08/12, 24/11: sem code). Texto de terceiro: so vai a
// propostas.resultado.msg, nunca ao modelo nem ao cliente. Saneado: sem e-mail nem GUID, sem palavra com maiuscula depois da primeira
// letra da frase (nome proprio, sigla), digitos viram #, 120 caracteres. O campo nao foi medido (D18 sem sonda): vale o primeiro de
// `mensagem`/`message`/`erro`/`error`; sem nenhum, so os nomes das chaves do corpo, sem valores. `detail` nunca e lido.
function bvgMotivo(b) {
  const t = ['mensagem', 'message', 'erro', 'error'].map((k) => b[k]).find((x) => typeof x === 'string' && x.trim());
  if (!t) return `chaves: ${Object.keys(b).filter((k) => /^\w{1,24}$/.test(k)).slice(0, 8).join(',')}`.slice(0, 120);
  return t.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, ' ').replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ' ')
    .split(/\s+/).filter((w, k) => w && !/\p{Lu}/u.test(k ? w : w.slice(1))).join(' ').replace(/\d/g, '#').slice(0, 120);
}

function bvGErro(resp, op) {
  const s = resp.status || 0;
  const b = resp.body && typeof resp.body === 'object' ? resp.body : {};
  const recusou = s >= 200 && s < 300 && b.sucesso === false; // a agenda recusou com 200: nao e erro de rede, nem incerto
  const code = String(b.code || (recusou ? 'agenda_recusou' : s ? `HTTP_${s}` : 'SEM_RESPOSTA')).replace(/[^\w.-]/g, '').slice(0, 60);
  const trace = /^[\w.-]{1,80}$/.test(String(b.traceId || '')) ? String(b.traceId) : null;
  const incerto = s === 0 || s >= 500;
  const conhecido = Object.prototype.hasOwnProperty.call(BVG_CODES, b.code) ? BVG_CODES[b.code] : null;
  const tipo = conhecido ? conhecido[0] : incerto ? 'sem_resposta' : recusou ? 'agenda_recusou' : 'code_desconhecido';
  let orientacao = conhecido ? conhecido[1]
    : recusou ? `a agenda não aceitou e ${op === 'reagendar' ? 'nada mudou: o horário que o cliente já tinha continua marcado' : 'nada foi feito'}. Diga só isso, em uma frase, sem motivo e sem repetir a chamada; depois, em pergunta curta e separada, ofereça a equipe: "Quer que eu chame a equipe para ver isso?"`
    : incerto ? 'a agenda não respondeu; não repita sozinho, confira com meus_agendamentos'
      : 'não consegui concluir na agenda agora; ofereça chamar a equipe da loja, sem repetir a mesma chamada';
  if (tipo === 'parametro_invalido' && op === 'horarios_livres') orientacao = 'dia fechado ou fora do prazo; sugira outro dia';
  return { code, status: s, trace, incerto, tipo, orientacao, ...(recusou ? { msg: bvgMotivo(b) } : {}), falha: { motivo: `graces|${tipo}`, operacao: op, code, status: s, trace } };
}

// Laco de estagios (FR-015): conta o estagio e encerra acima de graces.max_estagios sem nova chamada.
function bvGPasso(st, resps0, cfg) {
  const n = ((st && st.estagio) || 0) + 1;
  const teto = (cfg.graces || {}).max_estagios || 16;
  if (n > teto) return bvgFim({ ok: false, code: 'estagios_esgotados', orientacao: 'a agenda não concluiu a tempo; não repita sozinho, confira com meus_agendamentos ou chame a equipe da loja' }, { falha: { motivo: 'graces|estagios_esgotados', operacao: st && st.meta && st.meta.op, code: 'estagios_esgotados', status: 0, trace: null } });
  const r = bvgPassoUm({ ...st, estagio: n }, resps0, cfg);
  return r.reqs ? { ...r, st: { ...r.st, estagio: n } } : bvgAvisoPendente(bvgContatoNome(bvgSemRetransferir(bvgPessoasFalta(r, st), st.ctx && st.ctx.pedido, st.in && st.in.turno_id), st.ctx && st.ctx.pedido), st.ctx, st.in && st.in.operacao);
}

// Duas pessoas ou mais (G-a, PROD 15/12: "as 2 crianças estão agendadas" com um agendamento so; noutro, 1 de 2 marcado e a equipe marcou
// o outro). Nada guardava quem faltava. pedido.pessoas: `pedidas`, o maior numero de pessoas dito na sessao (bvgPessoas sobre sinais.falas,
// do fluxo; a busca e o agendar o guardam); `marcadas`, os agendamentos gravados desde entao (toque ou sim, simples ou sequencia; o parcial
// conta os criados); `feitos`, os resumos deles (o texto da barreira de saida, bvTextoFaltam); `inicios`, o inicio de cada um
// ("AAAA-MM-DDTHH:MM", so quando ha: bvgProximaPessoa; a remarcacao ou a troca dele o leva junto). Faltando alguem, o resultado da
// escrita diz quantos faltam (falta_pessoas). Um ponto so, na saida do passo: toda escrita termina aqui. O pedido zera na sessao nova.
// shortcut: `marcadas` conta agendamentos, nao pessoas (dois servicos da mesma pessoa contam dois); separar se aparecer em PROD.
const BVG_REDUZ_A_UM = /\bso\s+(?:eu|(?:pr[ao]|para)\s+mim|el[ea]|uma?\b(?!\s+(?:corte|cabelo|barba|servico|horario)))\b/; // \"só um corte pra cada\" nao reduz; "só eu", "só pra mim", "só ele/ela", "só um/uma" (texto de bvgNomeNorm)
function bvgPessoasFalta(r0, st) {
  const r = bvgCriancaNoResumo(r0, st), e = r && r.final && r.final.efeitos;
  if (!e) return r;
  const ant = ((st.ctx && st.ctx.pedido) || {}).pessoas || {}, falas = ((st.in || {}).sinais || {}).falas;
  // Desistencia (revisao da onda 2): a conta recomeca na ultima fala que reduz o pedido ("só eu mesmo" e o toque diziam que faltava uma
  // pessoa); a conta guardada antes dela nao vale, e a nova fica no pedido (a fala sai da janela de falas).
  const fs = Array.isArray(falas) ? falas : [], k = fs.map((f) => BVG_REDUZ_A_UM.test(bvgNomeNorm(String(f || '').slice(0, 600)))).lastIndexOf(true);
  const pedidas = Math.max(k >= 0 ? 0 : Number(ant.pedidas) || 0, bvgPessoasSessao(fs.slice(Math.max(k, 0))));
  const p = (st.meta || {}).proposta, est = (e.proposta_upd || e.proposta_nova || {}).estado, res = r.final.resultado || {};
  const gravou = !!p && /^agendar/.test(p.acao) && (est === 'executada' || est === 'parcial');
  const d = (p && p.dados) || {}, velho = p && est === 'executada' && /^(reagendar|trocar_servico)$/.test(p.acao) ? String((p.acao === 'trocar_servico' ? d.antigo || {} : d).horaInicio).slice(0, 16) : null;
  const moveu = !!velho && Array.isArray(ant.inicios) && ant.inicios.includes(velho);
  const guardar = bvgGuardarToques(st, e, pedidas - (Number(ant.marcadas) || 0));
  if (pedidas < 2 && !(Number(ant.pedidas) >= 2)) return bvgParaQuem(r, st, fs.slice(Math.max(k, 0)), est);
  if (!gravou && !moveu && !guardar.length && pedidas === Number(ant.pedidas)) return r;
  const marcadas = (Number(ant.marcadas) || 0) + (!gravou ? 0 : Array.isArray(res.criados) ? res.criados.length : 1);
  const feitos = [...(Array.isArray(ant.feitos) ? ant.feitos : []), ...(gravou && est === 'executada' && d.resumo ? [d.resumo] : [])];
  const criou = (x) => !!x.data && !!x.hora && (!Array.isArray(res.criados) || res.criados.some((c) => c.hora === x.hora)); // sequencia: so os itens criados
  const inicios = [...(Array.isArray(ant.inicios) ? ant.inicios : []).map((x) => (moveu && x === velho ? `${d.data}T${d.hora}` : x)), ...(gravou ? (d.itens || [d]).filter(criou).map((x) => `${x.data}T${x.hora}`) : [])];
  const falta = gravou ? pedidas - marcadas : 0;
  // D1 (owner, 18/12): horarios tocados para as proximas pessoas (proximos), guardados no resumo da 1a; cada escrita com alguem por
  // marcar entrega o seguinte ao modelo, com o barbeiro dele no pedido (a oferta zera na escrita), e sem ninguem por marcar eles saem
  const prox = guardar.length ? guardar : Array.isArray(ant.proximos) ? ant.proximos : [], vez = falta > 0 ? prox[0] : null;
  const proximos = guardar.length || !gravou ? prox : falta > 0 ? prox.slice(1) : [];
  const aviso = `o pedido é de ${pedidas} pessoas e, com este, ${marcadas} ${marcadas === 1 ? 'agendamento foi gravado' : 'agendamentos foram gravados'} nesta conversa: falta${falta > 1 ? 'm' : ''} ${falta}. Diga só o que foi marcado agora, nunca que todos estão marcados, e que falta marcar a ${marcadas + 1}ª pessoa; ${vez
    ? `o horário que o cliente já tocou para ela é ${vez.hora} com ${vez.apelido} em ${bvgDiaSem(vez.data)} (era da lista de ${vez.servico}, mas o serviço é o dela). Na mesma resposta, sem esperar o cliente pedir: com o serviço dela já dito em alguma fala desta conversa (a resposta a "qual corte para ela?" vale), chame horarios_livres com ele, data ${vez.data} e hora ${vez.hora} (o barbeiro já fica ${vez.apelido}) e mande o resumo; só se ele nunca disse o serviço dela, pergunte qual é`
    : 'peça o que faltar dela (serviço, barbeiro ou horário)'}`;
  const guardou = guardar.length ? { proximos_tocados: `o cliente tocou em mais de um horário e o pedido é de ${pedidas} pessoas: este resumo é de uma delas, e ${guardar.map((x) => `"${x.rotulo}"`).join(' e ')} ${guardar.length > 1 ? 'ficam guardados para as próximas, marcados um de cada vez' : 'fica guardado para a próxima, marcado'} depois do sim deste. Diga isso em uma frase e pergunte só se pode confirmar este` } : {};
  // registro do que ficou faltando (18/12, consulta da frente D): o codigo diz quantos de quantos; a falha da escrita, se houver, vale mais
  const falha = falta > 0 && !e.falha ? { falha: { motivo: 'graces|falta_pessoas', operacao: (st.in || {}).operacao, code: `${marcadas}_de_${pedidas}`, status: 0, trace: null } } : {};
  return bvgFim(falta > 0 ? { ...res, falta_pessoas: aviso } : { ...res, ...guardou }, { ...e, ...falha, pedido: { ...(e.pedido || {}), ...(vez ? { barbeiro: { idProfissional: vez.idProfissional, apelido: vez.apelido, tocado: true }, barbeiro_ag: null } : {}),
    pessoas: { pedidas, marcadas, feitos, ...(inicios.length ? { inicios } : {}), ...(proximos.length ? { proximos } : {}), ...(vez ? { vez: { data: vez.data, hora: vez.hora, apelido: vez.apelido } } : {}) } } });
}
// N horarios sem pessoa (PROD 19/12, 774: "Dois horários com Rodrigo", ninguem perguntou para quem e nada foi marcado): na primeira
// escrita de agendar da sessao (toque ou sim; no resumo nao, que ja pergunta se pode confirmar, salvo o da sequencia com o servico
// repetido, bvgSeqSemQuem), a ferramenta manda perguntar uma vez
// para quem e o outro; a resposta que cita a outra pessoa com quem escreve prova as duas (bvgPessoasSessao) e o pedido segue pelas
// pessoas. Registro graces|para_quem.
function bvgParaQuem(r, st, falas, est) {
  const e = r.final.efeitos, ped = (st.ctx && st.ctx.pedido) || {}, acao = (e.proposta_nova || {}).acao || ((st.meta || {}).proposta || {}).acao;
  // o resumo da sequencia com o servico repetido (bvgSeqSemQuem) pergunta antes do sim: o outro pode ser crianca, de outro servico
  const its = !est && acao === 'agendar_conjunto' && !ped.para_quem && r.final.resultado.aguardando_confirmacao ? ((e.proposta_nova || {}).dados || {}).itens : null, rep = bvgSeqRepete(its);
  const n = !ped.para_quem && /^agendar/.test(acao || '') && (est === 'executada' || est === 'parcial' || rep) ? Math.max(bvgNSemPessoa(falas), rep ? its.length : 0) : 0;
  if (n < 2) return r;
  const op = (st.in || {}).operacao, outro = n > 2 ? 'os outros horários são' : 'o outro horário é';
  return bvgFim({ ...r.final.resultado, para_quem: rep ? `o resumo é de ${n} horários de ${its[0].servico} e ninguém disse para quem são: na mesma mensagem do resumo, numa pergunta só, pergunte para quem ${n > 2 ? 'são os outros' : 'é o outro'} (por exemplo: "o outro corte é pra quem? Sendo pra um adulto, posso confirmar os dois?"); criança ou adolescente tem outro serviço: com essa resposta, nada é confirmado, busque de novo com o serviço de cada um`
    : `o cliente pediu ${n} horários e ninguém disse para quem: este resultado é de um deles. Depois do que esta ferramenta devolveu, pergunte uma vez, numa frase, se ${outro} para ele mesmo ou para outra pessoa (e quem), mesmo que a orientação diga para não terminar com pergunta; com a resposta, siga com o próximo` },
    { ...e, pedido: { ...(e.pedido || {}), para_quem: (st.in || {}).turno_id || true }, ...(e.falha ? {} : { falha: { motivo: 'graces|para_quem', operacao: op, code: String(n), status: 0, trace: null } }) });
}
// D1 (owner, 18/12; PROD 18/12, contato 3788: "18:40 Kiel" e "19:20 Black" no mesmo turno, e o Kiel caiu calado): no resumo (fase 1 do
// agendar) de um dos horarios tocados no turno (sinais.toques, do fluxo), com duas pessoas ou mais por marcar, os outros tocados da mesma
// oferta de horarios ficam guardados com o que a escrita apaga (dia, hora, barbeiro). -> [{ rotulo, data, hora, idProfissional, apelido, servico }]
function bvgGuardarToques(st, e, faltam) {
  const i = st.in || {}, o = (st.ctx || {}).opcoes || {}, n = e.proposta_nova, ts = (i.sinais || {}).toques;
  if (faltam < 2 || !n || n.estado || n.acao !== 'agendar' || o.tipo !== 'horario' || !o.em || !Array.isArray(ts)) return [];
  const ids = ts.map(String).filter((t) => t.endsWith(`@${o.em}`)).map((t) => t.slice(0, -o.em.length - 1));
  if (!ids.includes(String(i.id_opcao_horario)) || ids.length > faltam) return []; // mais tocados que pessoas: a ultima vale (bvEscolhaNaLista)
  return ids.filter((id) => id !== String(i.id_opcao_horario)).map((id) => bvResolverOpcao(id, o)).filter((x) => x.ok && !(x.item.valor || {}).acao && !(x.item.valor || {}).rec)
    .map(({ item: { rotulo, valor: v } }) => ({ rotulo, data: v.data, hora: v.hora, idProfissional: v.idProfissional, apelido: v.apelido, servico: v.servico }));
}
// Proxima pessoa do pedido (TESTE, 16/12, 7 de 7: "agora a outra criança, com o mesmo barbeiro, logo depois desse horário"): a busca
// com o agendamento da 1a crianca virava remarcacao dele (marca `rec`), o toque saia como reagendar e o sim tirava a 1a do horario, com a
// 2a sem marcar. Base: falta pessoa no pedido, o agendamento foi gravado nesta sessao para uma pessoa anterior (pessoas.inicios) e nao e a
// recusa do lembrete (`rec`). Nela, e a proxima pessoa, salvo mudanca dita (bvgMudaDita): o agendamento novo errado e o menos danoso.
const bvgProximaPessoa = (i, ctx, a) => !!a && i.id_opcao_agendamento !== 'rec' && !i.muda_dita && bvgDeOutraPessoa(ctx.pedido, a);
// Remarcar para outro dia sem hora dita (owner, 21/12; PROD 19/12, contato 589: barba de segunda 15:20, "desmarcar segunda e passar pra
// terça", e a lista de terça saiu inteira em vez do resumo). A busca procura primeiro a hora do agendamento, com o barbeiro dele
// (graces.remarcar_mesma_hora). As provas sao do codigo, nunca do modelo (sinais.falas, do fluxo; sem elas nao vale):
// - a remarcacao: a mudanca dita numa fala da sessao (bvgMudaDita) ou a recusa do lembrete em pauta (`rec`);
// - nenhuma hora dita em fala nenhuma da sessao, salvo a do proprio agendamento (revisao, I3: na duvida, a lista do dia como antes);
// - nas falas desde a primeira mudanca (a sessao toda, na recusa), nenhum periodo nem recusa da hora (BVG_RECUSA_HORA, I1).
// Fica fora tambem: hora, periodo ou hora minima na chamada; o mesmo dia; outro barbeiro escolhido ou dito (M3); os proximos dias ("Outro
// dia com ele"); gente por marcar; outro agendamento dele no dia de origem (M2: so um sairia) ou que encosta na hora no destino (M4); a
// proposta pendente de outro horario no destino (I4: ela segue); o dia ja tentado e a sessao que ja teve o resumo (pedido.mesma_hora_vista,
// '*': M6; a escrita apaga). -> 'HH:MM' ou null
const BVG_RECUSA_HORA = new RegExp(`(?:^|[^a-z])(?:${BVG_OUTRA_HORA})(?![a-z])|${bvNegaVerbo('(?:[a-z]+\\s+){0,2}(?<![a-z])hor(?:a|ario)s?(?![a-z])', '(?!)')}`);
function bvgMesmaHora(i, ctx, cfg, ag) {
  const p = ctx.pedido, h = String(ag.horaInicio).slice(11, 16), dia = String(ag.horaInicio).slice(0, 10), fs = (Array.isArray((i.sinais || {}).falas) ? i.sinais.falas : []).map((f) => bvFala(f).t);
  const todos = (Array.isArray(p.futuros) ? p.futuros : []).filter(Boolean), dele = (f) => bvgMesmaMarca(bvgMarcaRec(ag), f), fut = todos.filter((f) => !dele(f));
  // o novo no destino, com a duracao do agendamento (o fim lido; sem ele, so o inicio): outro agendamento dele que comeca nele ou o cobre
  const mn = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)), fimAg = (todos.find(dele) || {}).fim, fimN = fimAg > h ? bvgSomaMin(h, mn(fimAg) - mn(h)) : h;
  const encosta = (f) => { const ini = String(f.horaInicio).slice(11, 16); return ini === h || (ini < fimN && (f.fim || ini) > h); };
  const pd = ctx.pendente, pend = pd && !/^cancelar/.test(pd.acao) ? ((pd.dados || {}).itens || [pd.dados || {}]) : [];
  if (!cfg.remarcarMesmaHora || !/^\d{2}:\d{2}$/.test(h) || i.hora || i.periodo || i.a_partir || i.dias || dia === i.data || /\*/.test(String(p.mesma_hora_vista || ''))
    || String(p.mesma_hora_vista || '').includes(i.data) || (p.barbeiro_ag === ag.idAgenda && (p.barbeiro || {}).idProfissional !== ag.idProfissional) || bvgFaltaGente(i, p)
    || fut.some((f) => String(f.horaInicio).slice(0, 10) === dia || (String(f.horaInicio).slice(0, 10) === i.data && encosta(f)))
    || pend.some((x) => x && x.data === i.data && x.hora !== h)
    || (p.barbeiros || []).some((x) => x && x.idProfissional !== ag.idProfissional && bvgBarbeiroDito(x, ctx, i.sinais))
    || fs.some((t) => bvgHorasNaFala(t).some((x) => x !== h) || BVG_HORA_EXTENSO.test(t.replace(BV_HHMM, ' ')))) return null;
  const k = fs.findIndex(bvgMudaDita), jan = k >= 0 ? fs.slice(k) : i.id_opcao_agendamento === 'rec' ? fs : [];
  return jan.length && !jan.some((t) => BV_PERIODO_FALA.test(t) || BVG_RECUSA_HORA.test(t)) ? h : null;
}

// Nome do contato no Chat Master (owner, 07/12, D5): a identificacao com um cadastro so ou com homonimos de mesmo nome, e o cadastro
// feito agora, poem no pedido contato_nome (o nome da Graces). O efeito sai daqui, num ponto so: uma vez por sessao (o pedido zera a
// cada sessao; a chave presente, mesmo vazia depois de uma falha do Chat Master, segura o resto dela) e so quando o nome difere do da
// sessao anterior. A lista de nomes diferentes (telefone de familia) e o escolher_cliente nunca poem contato_nome.
function bvgContatoNome(r, pedido) {
  const e = r && r.final && r.final.efeitos, nome = e && e.pedido && e.pedido.contato_nome, p = pedido || {};
  if (!nome) return r;
  if (Object.prototype.hasOwnProperty.call(p, 'contato_nome')) { const { contato_nome: _n, ...ped } = e.pedido; return bvgFim(r.final.resultado, { ...e, pedido: ped }); }
  return nome === (p.pedido_anterior || {}).contato_nome ? r : bvgFim(r.final.resultado, { ...e, contato_nome: nome });
}
// Cadastros homonimos no mesmo celular (owner, 07/12, D1; PROD 175695: dois cadastros com o mesmo nome viravam lista com titulos iguais e
// o toque nao virava id): a mesma pessoa duplicada na Graces. O codigo escolhe sem perguntar, num estagio so, com historico e agendamentos de
// ate 3 cadastros em paralelo (as mesmas 2 leituras do cadastro unico, reaproveitadas pelo bvgPassoUltimo): o que tem agendamento
// futuro, senao a visita mais recente, senao o primeiro. falhas_agente leva so o codigo, para a equipe unificar.
const bvgPedCliente = (c) => ({ idCliente: c.idCliente, cliente_sem_cadastro: false, cliente_nome: c.primeiroNome, identificado: true, contato_nome: c.nome });
const bvgReqsCliente = (id, cfg) => [{ m: 'GET', path: '/agenda/historico', qs: { idCliente: id, pageSize: Math.min(200, bvgVisitasN(cfg) * 20) } }, { m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: id, proximos: true } }];
const bvgHomonimos = (cs) => cs.length > 1 && !!bvgNomeNorm(cs[0].nome) && cs.every((c) => bvgNomeNorm(c.nome) === bvgNomeNorm(cs[0].nome)); // sem nome nao e a mesma pessoa
const BVG_FALHA_HOMONIMO = { motivo: 'cliente|homonimo', operacao: 'identificar_cliente', code: 'homonimo', status: 0, trace: null };
const bvgComHomonimo = (r, meta) => { if (meta.homonimo && r.final && !r.final.efeitos.falha) r.final.efeitos.falha = BVG_FALHA_HOMONIMO; return r; }; // so no resultado final
// resps: [historico, agendamentos] de cada cadastro, na ordem de bvgReqsCliente. Devolve o indice do escolhido.
function bvgEscolherHomonimo(n, resps, cfg) {
  const ok = (r) => r && r.status >= 200 && r.status < 300 && Array.isArray(r.body);
  const k = [...Array(n).keys()];
  const fut = k.find((x) => ok(resps[2 * x + 1]) && bvgAgsVisiveis(resps[2 * x + 1].body, cfg).length);
  if (fut !== undefined) return fut;
  const ult = (x) => (ok(resps[2 * x]) ? resps[2 * x].body.map((h) => String((h && h.dataAbertura) || '')).reduce((a, b) => (b > a ? b : a), '') : '');
  return k.reduce((a, x) => (ult(x) > ult(a) ? x : a), 0);
}
// Lista de nomes diferentes: titulo que fica igual a outro depois do corte (lista.max_titulo; o toque e casado por bvNomeBarb) ganha um numero.
function bvgRotulosUnicos(rs, max) {
  const chave = (x) => bvNomeBarb(String(x).slice(0, max));
  return rs.map((r, k) => {
    if (rs.filter((x) => chave(x) === chave(r)).length < 2) return r;
    const sfx = ` (${rs.slice(0, k + 1).filter((x) => chave(x) === chave(r)).length})`;
    return String(r).slice(0, max - sfx.length).trimEnd() + sfx;
  });
}

const BVG_ORIENT_CADASTRO = `cliente sem cadastro neste número: responda dúvidas e siga o agendamento (serviço, barbeiro, horários) sem cadastro; só quando ele escolher o horário peça, numa mensagem só, ${BV_DADOS_CADASTRO}, chame cadastrar_cliente e então agendar com o horário escolhido`;
// Cadastro feito (POST ou, no TESTE, o cliente de teste): o pedido passa a ter o cliente; como_conheceu vai para contatos. futuros vazio:
// cadastro novo nao tem agendamento (no TESTE o cliente de teste tem; a agenda relida na hora de gravar segura a janela do toque).
// nomeGraces: so no POST aceito (a Graces grava nomeCliente e sobrenomeCliente como enviados, graces-api/02-clientes.md); o cliente de
// teste do TESTE tem outro nome na Graces, entao la nao ha contato_nome.
const bvgCadastrado = (cad, idCliente, turno, nomeGraces) => bvgFim(
  { ok: true, cadastrado: true, nome: cad.ns.nome, orientacao: 'cadastro feito: agradeça em poucas palavras e, nesta mesma resposta, chame agendar com o horário que ele já tinha escolhido e siga o resultado (feito: já está agendado; resumo: peça a confirmação) (se o cadastro foi para transferir, chame transferir_atendimento; sem horário escolhido, continue de onde o agendamento parou); não pergunte como pode ajudar' },
  { pedido: { idCliente, cliente_sem_cadastro: false, cliente_nome: cad.ns.nome, identificado: true, futuros: [], cadastro_turno: turno, ...(nomeGraces ? { contato_nome: nomeGraces } : {}) }, ...(cad.como ? { contato: { como_conheceu: cad.como } } : {}) });

// Barbeiro habitual (owner, 2026-11-26): vale quem mais atendeu nas ultimas `n` visitas (graces.habitual.visitas), nao so o da ultima.
// Visita = mesma comanda ou mesmo dia (PROD 23/11: uma linha do historico por servico). `itens` vem da mais recente para a mais antiga.
const bvgDaVisita = (itens, h) => {
  const dia = (x) => String(x.dataAbertura || '').slice(0, 10);
  return itens.filter((x) => x === h || (h.idComanda && x.idComanda === h.idComanda) || (dia(h) && dia(x) === dia(h)));
};
function bvgVisitas(itens) {
  const v = [];
  for (let r = itens; r.length;) { const vis = new Set(bvgDaVisita(r, r[0])); v.push([...vis]); r = r.filter((x) => !vis.has(x)); }
  return v;
}
// Criterio unico do que conta como atendimento do barbeiro. Os cortes (owner, 17/12, D2) sao filtrados antes, nas visitas do ranking
// (bvgPassoUltimo): a marca da equipe (bvgMarcaEquipe, 16/12) vai pelo corte da visita, e so sem ele por qualquer servico (20/12).
// Devolve a chave do barbeiro: o da equipe humana e visto tambem pelo nome (linha sem id), numa chave so; os demais, so pelo id.
const bvgConta = (x, humDe) => { const h = humDe(x); return h ? `h:${h.nome}` : x.idProfissional || null; };
const bvgVisitasN = (cfg) => { const v = parseInt(cfg && cfg.habitual && cfg.habitual.visitas, 10); return v >= 1 && v <= 20 ? v : 5; };
// Ranking: mais visitas primeiro (cada visita conta uma vez por barbeiro, mesmo com dois servicos dele); empate, o que atendeu mais
// recentemente. Considera as `n` visitas mais recentes com barbeiro conhecido; a ordem de chegada das linhas decide o resto.
function bvgHabituais(visitas, n, humDe) {
  const m = new Map();
  visitas.filter((v) => v.some((x) => bvgConta(x, humDe))).slice(0, n).forEach((v, k) => v.forEach((x) => {
    const c = bvgConta(x, humDe);
    if (!c) return;
    const e = m.get(c) || { idProfissional: x.idProfissional, apelido: String(x.profissional || '').trim(), humano: humDe(x), n: 0, k, v: -1 };
    if (e.v !== k) e.n++;
    e.v = k;
    m.set(c, e);
  }));
  return [...m.values()].sort((a, b) => b.n - a.n || a.k - b.k);
}
// Cliente do barbeiro que so a equipe agenda (owner, 16/12, decisao 2; antes valia tambem o mais frequente das ultimas, e 4 de 5 cadastros
// conferidos tinham a ultima visita com outro barbeiro): so a ultima visita com barbeiro conhecido, sem as linhas de servico de faixa de
// idade (bvServicoDeIdade: o filho do mesmo cadastro cortando com ele nao marca o titular). O habitual (bvgHabituais) nao muda.
// Com corte de barbeiro conhecido na visita, so o corte (bvEhCorte) decide (val2012 item 8, 1299: corte com o Rodrigo e barba com o Jayme na
// mesma comanda marcava o cliente do Rodrigo); visita sem corte, ou com o corte sem barbeiro conhecido, segue por qualquer servico (na duvida, transfere).
function bvgMarcaEquipe(visitas, humDe, idade = false) {
  const v = visitas.map((x) => x.filter((y) => bvServicoDeIdade(y.descricaoServico) === idade)).find((x) => x.some((y) => bvgConta(y, humDe)));
  if (!v) return null;
  const cortes = v.filter((y) => bvEhCorte(y.descricaoServico) && bvgConta(y, humDe));
  return (cortes.length ? cortes : v).map(humDe).find(Boolean) || null;
}

// pedido.ultimo (owner, 17/12): { humano } (cliente do barbeiro que so a equipe agenda) ou { servico | servicos, barbeiro, rank, idade }.
// rank: ids dos cortes adultos (D2, D3), sem os da equipe e sem o de teste, ate 5; idade: { rank, barbeiro | humano } dos cortes de
// crianca ou adolescente do mesmo cadastro. { reler: true }: o historico nao foi lido nesta sessao (o Identificar do turno seguinte rele).
const BVG_RELER = { reler: true };
// Sem barbeiro escolhido nem de costume que faca o servico (owner, 17/12): "qualquer" so quando o cliente diz que tanto faz (regra do prompt)
const BVG_SEM_BARBEIRO = 'pergunte com qual barbeiro, mandando a lista (listar_barbeiros)';
// R18 (18/12): o cliente pediu este barbeiro pelo nome numa fala da sessao (sinais.falas, do fluxo; nunca do modelo): apelido, o primeiro
// nome dele ou o nome de registro (tambem_chamado da lista)
const bvgBarbeiroDito = (b, ctx, sn) => { const fs = Array.isArray((sn || {}).falas) ? sn.falas : [], l = (ctx.pedido.barbeiros || []).find((x) => x.idProfissional === b.idProfissional) || {};
  return !!bvBarbeiroHumano({ nome: fs.join(' ') }, [{ nome: b.apelido, apelidos: [String(b.apelido || '').trim().split(/\s+/)[0], l.tambem_chamado].filter(Boolean) }]); };
// PROD 22/12 (2742; graces.costume_depois): o de costume sem horario no periodo pedido, fora do barbeiro do agendamento (doAg). O primeiro
// horario dele depois do periodo (meta.semDepois) era descartado na busca dos outros e o "depois" dos outros saia como se fosse dele.
// Fatos curtos, o nome junto de cada hora e a busca seguinte sem periodo (revisao 22/12: "que nao e Kiel" virava fala do modelo, e com o
// periodo repetido a hora dele era filtrada de novo). outro: { hh, b }, o primeiro de outro barbeiro depois do periodo, so se vem antes do
// dele; lista: a lista do turno e a dos outros (horas no periodo); item: o rotulo de "Outro dia com <ele>". Sem a lista e com os outros
// consultados (no M1 ninguem mais faz o servico), o texto diz que eles tambem nao tem o periodo (revisao 22/12, R2-2).
function bvgCostumeSemPeriodo(meta, outro, lista, item) {
  const ele = String(meta.sem).trim(), dep = meta.semDepois, nenhum = !lista && meta.barbeiros.length > 0;
  const per = meta.aPartir ? `A partir das ${meta.aPartir}, o` : meta.periodo ? `De ${meta.periodo.replace('manha', 'manhã')}, o` : 'O';
  const ex = `${per} ${ele} não tem horário${nenhum ? ', nem os outros barbeiros' : ''}${dep ? `, mas ele tem a partir das ${dep}` : ''}.${outro ? ` ${dep ? 'Se preferir mais cedo, o' : 'O'} ${outro.b} tem às ${outro.hh}.` : lista ? ' Com outros barbeiros, tem estes horários:' : ''}`;
  const busca = [dep && `a hora do ${ele}, chame horarios_livres com essa hora, sem periodo e sem qualquer`, outro && `a do ${outro.b}, com qualquer=true e essa hora, sem periodo`].filter(Boolean);
  return `${ele}, o barbeiro de costume do cliente, não tem horário ${bvgQuando(meta, true)}${nenhum ? ', e nenhum outro barbeiro tem' : ''}.${dep ? ` O primeiro horário dele mais tarde, no mesmo dia, é ${dep}.` : ''}${outro ? ` De outro barbeiro, o primeiro é ${outro.hh}, com o ${outro.b}.` : ''}`
    + ` Diga isso em uma ou duas frases curtas, sempre com o nome do barbeiro junto da hora (por exemplo: "${ex}"), e pergunte o que ele prefere; as opções vão em lista junto${item ? ` ("${item}" busca os próximos dias dele)` : ''}.`
    + (busca.length ? ` Se o cliente escolher ${busca.join('; se escolher ')}.` : '');
}
// ids do ranking da faixa; o pedido de antes de 17/12 (sem rank) vale pelo barbeiro gravado
const bvgCostumeDe = (u, idade) => { const x = u || {}; return idade ? ((x.idade || {}).humano ? [] : (x.idade || {}).rank || []) : Array.isArray(x.rank) ? x.rank : x.barbeiro && x.barbeiro.idProfissional ? [x.barbeiro.idProfissional] : []; };

// Ultimo atendimento (owner, 2026-11-14; 17/12: so cortes, por faixa, D2 a D4). Estagio hist: GET /agenda/historico (mais recente primeiro):
// a marca da equipe (ultima visita adulta, 16/12), o ranking de cada faixa e a visita do ultimo corte adulto; estagio ult: o servico
// dela no catalogo ("2a vez" vira o regular), o primeiro do ranking que o faz e o das criancas, conferido do mesmo jeito. Falha no
// historico: { reler } (o turno seguinte rele, uma vez por sessao), com as marcas da equipe ja lidas; falha no catalogo ou nos
// barbeiros tira so o que dependia dela (o barbeiro do ranking e conferido de novo na busca).
function bvgPassoUltimo(st, resps, cfg) {
  const { meta } = st;
  const ped = meta.ped;
  const ok = (r) => r && r.status >= 200 && r.status < 300 && Array.isArray(r.body);
  // futuros: 2a resposta do estagio hist (falha na leitura = lista vazia, como o historico); o estagio ult a recebe pelo meta
  const fut = meta.etapa === 'hist' ? (ok(resps[1]) ? bvgFutLidos(resps[1].body, cfg) : []) : (meta.fut || []);
  const so = (ult, falha) => { const m = bvUltimoAoModelo(ult); return bvgFim({ ok: true, encontrado: true, nome: ped.cliente_nome, futuros: bvgAoModelo(fut), ...(m ? { ultimo: m } : {}) }, { pedido: { ...ped, ultimo: ult, futuros: fut }, ...(falha ? { falha } : {}) }); };
  if (meta.etapa === 'hist') {
    if (!ok(resps[0])) { // a releitura que falha nao volta (uma por sessao); as marcas da equipe ja lidas deste cadastro ficam (fail-closed)
      const p0 = (st.ctx || {}).pedido || {}, u0 = (String(p0.idCliente) === String(ped.idCliente) && p0.ultimo) || {};
      const marcas = { ...(u0.humano ? { humano: u0.humano } : {}), ...((u0.idade || {}).humano ? { idade: { humano: u0.idade.humano } } : {}) };
      return so(meta.releu ? (Object.keys(marcas).length ? marcas : null) : { ...BVG_RELER, ...marcas }, meta.homonimo ? null : { ...bvGErro(resps[0], meta.op).falha, motivo: 'graces|historico' });
    }
    // o barbeiro de teste nao ocupa vaga do ranking nem e a visita do ultimo corte (fora do contato liberado do TESTE)
    const itens = resps[0].body.filter((x) => x && BVG_UUID.test(String(x.idServico || '')) && (cfg.testeLiberado || !cfg.testeId || x.idProfissional !== cfg.testeId));
    if (!itens.length) return so(null);
    const humDe = (x) => bvBarbeiroHumano({ idProfissional: x.idProfissional, apelido: String(x.profissional || '') }, cfg.humanos);
    const visitas = bvgVisitas(itens), n = bvgVisitasN(cfg), idd = (f) => visitas.map((v) => v.filter((x) => bvServicoDeIdade(x.descricaoServico) === f));
    // cadastro so com servicos de crianca e o da propria crianca: as visitas dela fazem o papel das do titular, marca da equipe inclusive
    const soCr = !itens.some((x) => !bvServicoDeIdade(x.descricaoServico));
    const hum = bvgMarcaEquipe(visitas, humDe, soCr);
    if (hum) return so({ humano: hum.nome });
    const ids = (rk) => bvFiltrarBarbeiros(rk.map((e) => ({ idProfissional: e.idProfissional, apelido: e.apelido })), cfg.testeId, cfg.testeLiberado, cfg.humanos).slice(0, 5);
    const ad = idd(soCr), cortes = ad.map((v) => v.filter((x) => bvEhCorte(x.descricaoServico)));
    const cr = idd(true).map((v) => v.filter((x) => bvEhCorte(x.descricaoServico))).filter((v) => v.length);
    // sem corte adulto nenhum (quem so faz barba aqui), valem as visitas adultas: o ranking dele segue o de antes de 17/12
    const temCorte = cortes.some((v) => v.length), rkA = ids(bvgHabituais((temCorte ? cortes : ad).filter((v) => v.length), n, humDe));
    const rkC = bvgHabituais(cr, n, humDe), hc = bvgMarcaEquipe(visitas, humDe, true) || (rkC[0] && rkC[0].humano);
    if (soCr && hc) return so({ humano: hc.nome }); // so crianca: as visitas dela sao as do titular; propor e transferir ao mesmo tempo, nunca
    const idade = rkC.length ? { rank: ids(rkC).map((e) => e.idProfissional), ...(hc ? { humano: hc.nome } : {}) } : null;
    // D4: a visita do ultimo corte adulto; com mais de um servico adulto nela, os nomes vao adiante (sem "2a vez"), com o barbeiro
    const k = (temCorte ? cortes : ad).findIndex((v) => v.length), h = (temCorte ? cortes : ad)[k][0], hC = idade && !hc ? cr[0][0] : null;
    const nomes = [...new Set(ad[k].map((x) => bvSemSegundaVez(String(x.descricaoServico || '').trim()).slice(0, 60)).filter(Boolean))].slice(0, 5);
    const base = { rank: rkA.map((e) => e.idProfissional), ...(idade ? { idade } : {}), ...(nomes.length > 1 ? { servicos: nomes } : {}) };
    const prof = (x) => ({ m: 'GET', path: '/servicos/profissionais', qs: { idServico: x.idServico } });
    return { reqs: [{ m: 'GET', path: '/agenda/servicos', qs: {} }, prof(h), ...(hC && hC.idServico !== h.idServico ? [prof(hC)] : [])], st: { ...st, meta: { ...meta, etapa: 'ult', h, hC, base, fut } } };
  }
  const cat = ok(resps[0]) ? bvFiltrarServicos(resps[0].body.filter((x) => x && x.ativo !== false).map((x) => ({ ...x, nome: String(x.descricaoAgenda || '') }))) : [];
  const dito = meta.h.descricaoServico, b2 = bvgNomeNorm(bvSemSegundaVez(dito)); // "2a vez" (FR-013): o regular de mesmo nome
  // o "2a vez" vira o regular, mas quem faz foi conferido no id da 2a vez (o da visita): no catalogo de 17/12 os 5 pares tem os mesmos barbeiros
  const s = meta.base.servicos ? null : cat.find((x) => x.idServico === meta.h.idServico) || (bvSegundaVez(dito) && cat.find((x) => bvgNomeNorm(x.nome) === b2 || bvgNomeNorm(x.nome).startsWith(`${b2} `))) || null;
  const bs = ok(resps[1]) ? bvgBarbeiros(resps[1].body, cfg, null, 'idProfissional') : [];
  const b = meta.base.rank.map((id) => bs.find((x) => x.idProfissional === id)).find(Boolean);
  const real = !ok(resps[1]) || bs.length > 0; // servico sem barbeiro real agendavel nao e proposto (14/12); o barbeiro fica
  // o de costume das criancas: o primeiro do ranking delas que faz o ultimo corte infantil, com o apelido da loja (quem saiu nao e proposto)
  const rC = meta.hC && (meta.hC.idServico === meta.h.idServico ? resps[1] : resps[2]), bsC = ok(rC) ? bvgBarbeiros(rC.body, cfg, null, 'idProfissional') : [];
  const c = meta.hC ? meta.base.idade.rank.map((id) => bsC.find((x) => x.idProfissional === id)).find(Boolean) : null;
  const idade = meta.hC ? { ...meta.base.idade, barbeiro: c ? { idProfissional: c.idProfissional, apelido: c.apelido } : null } : meta.base.idade;
  return so({ ...meta.base, ...(idade ? { idade } : {}), ...(s && real ? { servico: { idServico: s.idServico, nome: s.nome, preco: s.valorPadrao, minutos: s.tempoPadrao, opcao_id: 'ult' } } : {}), barbeiro: b ? { idProfissional: b.idProfissional, apelido: b.apelido } : null });
}

// Um estagio depois das chamadas HTTP (bvGPasso conta o estagio e aplica o teto do laco). st vem do estagio anterior; resps alinhado a st.reqs.
function bvgPassoUm(st, resps0, cfg) {
  const { in: i, ctx, meta } = st;
  const resps = (resps0 || []).map(bvgResp);
  const r0 = resps[0] || { status: 0 };
  const ok200 = (r) => r.status >= 200 && r.status < 300;
  const falha = (op, r, extra = {}) => { const e = bvGErro(r, op); return bvgFim({ ok: false, code: e.code, orientacao: e.orientacao, ...extra }, { falha: e.falha }); };
  if (meta.fase2) return bvgFimDireta(bvgPassoEscrita(st, resps, cfg), st);
  const op = meta.op;
  if (meta.enc) {
    const ruim = resps.find((r) => !ok200(r));
    // a consulta dos outros barbeiros falhou: as sequencias do barbeiro escolhido, ja calculadas, seguem valendo (a falha fica registrada)
    if (ruim && (meta.seqs0 || []).length) { const r = bvgPassoEnc({ ...st, meta: { ...meta, barbeiros: [] } }, [], cfg); r.final.efeitos.falha = bvGErro(ruim, op).falha; return r; }
    return ruim ? falha(op, ruim) : bvgPassoEnc(st, resps, cfg);
  }
  if (meta.etapa === 'homonimo') { // falha nas leituras nao desfaz a identificacao: vale a ordem (futuro, visita, primeiro) com o que veio
    const k = bvgEscolherHomonimo(meta.cand.length, resps, cfg), m = { ...meta, ped: bvgPedCliente(meta.cand[k]), homonimo: true };
    return bvgComHomonimo(op === 'meus_agendamentos' ? bvgPassoUm({ ...st, meta: { ...m, etapa: null, ident: m.ped } }, [(resps0 || [])[2 * k + 1]], cfg)
      : bvgPassoUltimo({ ...st, meta: { ...m, etapa: 'hist' } }, resps.slice(2 * k, 2 * k + 2), cfg), m);
  }
  if ((op === 'identificar_cliente' || op === 'escolher_cliente') && meta.etapa) return bvgComHomonimo(bvgPassoUltimo(st, resps, cfg), meta); // historico e catalogo: falha nao desfaz a identificacao
  if (meta.etapa === 'pacote') {
    const r = bvgPropor({ ...meta.prop, preco: bvgPreco(i) }, resps), n = r.final.efeitos.proposta_nova; // falha na leitura do pacote nao impede a proposta
    if (!meta.prop.direta || r.final.efeitos.falha) return r; // sem a prova do toque, ou sem o pacote lido: o resumo de sempre
    // Toque comprovado: a fase 2 inteira roda nesta chamada, com as barreiras e a revalidacao dela; nenhuma logica de escrita aqui.
    const proposta = { id: i.turno_id, acao: n.acao, dados: n.dados }, sd = { ...st, meta: { op, direta: true, proposta } };
    const chamar = (reqs, m = {}) => ({ reqs: m.etapa === 'reval_c' ? [...reqs, bvgReqAgenda(n.dados.idCliente)] : reqs, st: { ...sd, meta: { ...sd.meta, ...m } } }); // sequencia: a agenda do cliente vai por ultimo (semOutro)
    return bvgFimDireta(bvgFase2(i, { ...ctx, proposta }, cfg, chamar), sd);
  }
  if (meta.etapa === 'servico_prof') { // conferencia do listar_servicos (bvgConferirServicos): volta ao catalogo lido, so com os que tem barbeiro
    const tem = meta.conf.map((_, k) => !ok200(resps[k] || {}) || bvgBarbeiros(resps[k].body, cfg, null, 'idProfissional').length > 0); // leitura que falhou: o servico fica
    const r = bvgPassoUm({ ...st, meta: { ...meta, etapa: null, r0s: null, com: meta.conf.filter((_, k) => tem[k]).map((x) => x.idServico), semBarbeiro: meta.conf.filter((_, k) => !tem[k]).map((x) => x.nome) } }, meta.r0s, cfg);
    const ruim = resps.find((x) => !ok200(x));
    if (ruim && r.final && !r.final.efeitos.falha) r.final.efeitos.falha = bvGErro(ruim, op).falha;
    return r;
  }
  if (!resps.some(ok200)) return falha(op, r0);
  const lista = Array.isArray(r0.body) ? r0.body : [];
  switch (op) {
    case 'identificar_cliente': {
      const cs = lista.filter((c) => c && c.idCliente).map((c) => ({ idCliente: c.idCliente, nome: bvMNomeProprio(`${c.nomeCliente || ''} ${c.sobrenomeCliente || ''}`), primeiroNome: bvMNomeProprio(String(c.nomeCliente || '').trim().split(/\s+/)[0]) }));
      // nada com o 9 acrescentado: uma busca a mais, so nesse caso, com o numero como veio (cadastro antigo gravado sem o 9)
      const sem9 = bvMSemDdi(i.telefone);
      if (cs.length === 0 && !meta.sem9 && sem9 !== bvMCelular(i.telefone)) return { reqs: [bvgReqCelular(i.telefone, sem9)], st: { ...st, meta: { ...meta, sem9: true } } };
      if (cs.length === 0) return bvgFim({ ok: true, encontrado: false, cadastro_necessario: true, orientacao: BVG_ORIENT_CADASTRO }, { pedido: { idCliente: null, cliente_sem_cadastro: true, identificado: true } });
      if (bvgHomonimos(cs)) { const cand = cs.slice(0, 3); return { reqs: cand.flatMap((c) => bvgReqsCliente(c.idCliente, cfg)), st: { ...st, meta: { ...meta, etapa: 'homonimo', cand } } }; }
      if (cs.length === 1) {
        const ped = bvgPedCliente(cs[0]);
        if (meta.sem_historico) return bvgFim({ ok: true, encontrado: true, nome: ped.cliente_nome }, { pedido: ped });
        return { reqs: bvgReqsCliente(ped.idCliente, cfg), st: { ...st, meta: { ...meta, etapa: 'hist', ped } } };
      }
      const rot = bvgRotulosUnicos(cs.map((c) => c.nome), cfg.lista.max_titulo);
      const of = bvMontarOferta('cliente', cs.map((c, k) => ({ rotulo: rot[k], valor: c })), cfg);
      return bvgFim({ ok: true, varios: true, opcoes: of.itens.map((x) => ({ id: x.id, nome: x.rotulo })), orientacao: 'mais de um cadastro neste telefone; pergunte "Qual desses cadastros é o seu?" (a lista vai junto) e use escolher_cliente' },
        { opcoes: of, pedido: { idCliente: null, cliente_sem_cadastro: false, identificado: true } });
    }
    case 'cadastrar_cliente': {
      if (meta.etapa === 'busca_nome') { // mesmo nome completo com outro celular: nao cadastra, encaminha (Decision 6)
        const nome = bvgNomeNorm(`${meta.cad.ns.nome} ${meta.cad.ns.sobrenome}`), meu = bvMCelular(i.telefone);
        const homonimo = lista.some((c) => c && bvgNomeNorm(`${c.nomeCliente || ''} ${c.sobrenomeCliente || ''}`) === nome && bvMCom9(bvMSemDdi(c.celular)) !== meu);
        return homonimo ? bvgEncaminhar('nome_outro_celular', 'cadastrar_cliente', cfg) : { reqs: [meta.post], st: { ...st, meta: { ...meta, etapa: 'post' } } };
      }
      return r0.body && r0.body.idCliente ? bvgCadastrado(meta.cad, r0.body.idCliente, i.turno_id, bvMNomeProprio(`${meta.post.body.nomeCliente} ${meta.post.body.sobrenomeCliente}`)) : falha(op, { status: 500 });
    }
    case 'listar_servicos': {
      if (meta.pac && !ok200(r0)) return falha(op, r0); // o 200 dos pacotes nao esconde a falha do catalogo
      const vistos = new Set(); // uma busca por termo: junta sem repetir
      const juntas = (meta.pac ? resps.slice(0, -1) : resps).filter(ok200).flatMap((r) => (Array.isArray(r.body) ? r.body : [])).filter((s) => s && !vistos.has(s.idServico) && vistos.add(s.idServico));
      // Mais pedidos primeiro (owner, 2026-11-16): a API devolve em ordem alfabetica e a lista do WhatsApp so cabe 10; o corte adulto,
      // 55% da agenda, era o 13o. cfg.destaque = nomes na ordem medida; quem nao esta nela segue depois, na ordem da API.
      const dest = (cfg.destaque || []).map((x) => String(x).trim().toLowerCase());
      const peso = (s) => { const k = dest.indexOf(s.nome.trim().toLowerCase()); return k < 0 ? dest.length : k; };
      const todos = bvFiltrarServicos(juntas.filter((s) => s.ativo !== false).map((s) => ({ ...s, nome: String(s.descricaoAgenda || '') })), meta.com)
        .filter((s) => !meta.soCabelo || !/\bunhas?\b/i.test(s.nome))
        .map((s, k) => [peso(s), k, s]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
      if (meta.repetir && !bvgDoPacote(todos, resps[resps.length - 1])) return { final: meta.repetir }; // sem pacote (ou leitura com falha), a pergunta de repetir; antes da conferencia de barbeiros
      if (!meta.com && todos.length) return bvgConferirServicos(st, todos, resps0, cfg);
      const dp = meta.pac ? bvgDoPacote(todos, resps[resps.length - 1]) : null;
      const comb = meta.dois && !dp ? todos.filter((s) => bvgEhCombinado(s.nome)) : [];
      const ss = dp ? [...dp.dele, ...dp.escolher.flatMap((x) => x.opcoes).filter((x) => !dp.ids.has(x.idServico))] : comb.length ? comb : todos;
      const of0 = bvMontarOferta('servico', ss.map((s) => ({ rotulo: s.nome, valor: { idServico: s.idServico, nome: s.nome, preco: s.valorPadrao, minutos: s.tempoPadrao } })), cfg);
      const ids = bvgIdsDeServico(meta.vistos, of0.itens);
      const of = { ...of0, itens: ids.itens };
      if (dp) {
        // A lista do WhatsApp leva so o que falta escolher (o primeiro tipo em aberto); o servico do pacote vai ao modelo com o id
        // (os ids valem para a conversa: servicos_vistos). Nada a escolher: a oferta fica como estava (uma lista de avulsos pendurada
        // deixaria o cliente tocar em um so). pedido.dois_pacote guarda o id do servico fixo de cada tipo: horarios_livres monta o par.
        const idDe = (sv) => (sv ? (ids.itens.find((x) => x.valor.idServico === sv.idServico) || {}).id || null : null);
        const e0 = dp.escolher[0], doTipo = e0 ? new Set(e0.opcoes.map((x) => x.idServico)) : null;
        const pede = !e0 ? 'Sem perguntar o serviço, chame' : `Diga que o pacote dele entra e pergunte qual serviço de ${e0.tipo} ele quer (as opções vão em lista junto)${dp.escolher[1] ? `; depois pergunte qual de ${dp.escolher[1].tipo}` : ''}; com a resposta, chame`;
        return bvgFim({ ok: true, total: ss.length, servicos: ids.itens.map((x) => ({ id: x.id, nome: x.valor.nome, ...(bvgPreco(st.in) ? { preco: x.valor.preco } : {}), ...(dp.ids.has(x.valor.idServico) ? { pacote: true } : {}) })),
          orientacao: `o cliente pediu cabelo e barba e tem pacote de ${dp.dele.map((x) => x.nome).join(' e ')} (dado; marcado com pacote). Não ofereça o serviço combinado de cabelo e barba: é outro serviço e não abate do pacote. ${pede} horarios_livres com id_opcoes_servicos com exatamente dois ids, um de cabelo e um de barba: os dois saem em horários seguidos com o mesmo barbeiro` },
        { ...(e0 ? { opcoes: { ...of, itens: ids.itens.filter((x) => doTipo.has(x.valor.idServico)) } } : {}), pedido: { servicos_vistos: ids.lista, dois_pacote: { cabelo: idDe(dp.fixo.cabelo), barba: idDe(dp.fixo.barba) } } });
      }
      const orientacao = comb.length ? 'o cliente pediu cabelo e barba: estes são os serviços que fazem os dois no mesmo atendimento, em dois horários seguidos com o mesmo barbeiro. Pergunte qual deles ele quer (a lista vai junto); não ofereça corte ou barba avulsos para este pedido, a não ser que ele peça ou diga que tem pacote de um dos dois (aí liste de novo e use id_opcoes_servicos com os dois)'
        : !ss.length && (meta.semBarbeiro || []).length ? bvgSemBarbeiroReal(meta.semBarbeiro)
        // Busca sem resultado (PROD, 23/11: o cliente pediu dois servicos, um nao existia e o agente seguiu so com o outro, calado)
        : !ss.length ? 'nenhum serviço da loja com esse termo: diga ao cliente qual serviço você não achou, sem trocar por outro nem seguir só com o que achou, e pergunte se ele quer ver a lista de serviços ou falar com a equipe'
        : meta.limpou2v ? 'ofereça o serviço regular, sem falar em desconto' : ss.length > of.itens.length ? 'a lista traz os serviços mais pedidos e há outros: se o cliente não achar o que quer, peça um termo para filtrar'
          // um resultado nao vira lista (abaixo): sem este aviso o modelo escrevia "o servico disponivel e este:" contando com ela (R6, 08/12)
          : ss.length === 1 ? `um serviço só com esse termo, e ele não vai em lista: diga o nome dele no texto (nunca "este serviço" ou "o serviço abaixo") e siga o atendimento com ele${bvServicoDeIdade(ss[0].nome) ? '. Ele é de uma faixa de idade: se o cliente não disse a idade de quem vai ser atendido nem pediu este corte pelo nome, não suponha; pergunte a idade ou chame listar_servicos com "corte" e mande a lista' : ''}` : undefined;
      // listagem dos dois sem pacote (ou com a leitura falha): a marca do pacote de uma listagem anterior nao vale mais
      // sem resultado a oferta fica como estava: a lista do outro servico que ele pediu nao pode sumir. Um resultado so tambem nao vira
      // oferta (PROD, 07/12: "qual horario fica melhor?" saiu com a lista de um servico so); o id dele vale pelo servicos_vistos e vai ao
      // contexto dos turnos seguintes em pedido.servico_consultado (bvContextoPedido), como ia na linha da oferta.
      return bvgFim({ ok: true, total: ss.length, servicos: of.itens.map((x) => ({ id: x.id, nome: x.valor.nome, ...(bvgPreco(st.in) ? { preco: x.valor.preco } : {}) })), orientacao }, { ...(ss.length > 1 ? { opcoes: of } : {}), pedido: { servicos_vistos: ids.lista, ...(ss.length ? { servico_consultado: ss.length === 1 ? of.itens[0].id : null } : {}), ...(meta.dois ? { dois_pacote: null } : {}), ...(comb.length ? { dois_turno: st.in.turno_id } : {}) } });
    }
    case 'listar_barbeiros': {
      // o de costume primeiro e marcado (owner, 17/12, D1); a fila segue nos demais
      const bs0 = bvgBarbeiros(lista, cfg, ctx.rodizio, 'id'), dc = (meta.costume || []).map((id) => bs0.find((b) => b.id === id)).find(Boolean);
      const bs = dc ? [dc, ...bs0.filter((b) => b !== dc)] : bs0;
      // "Qualquer barbeiro" e uma opcao da lista (17/11: quem nao conhecia nenhum barbeiro recebia a lista de novo). So com 2 ou mais.
      // Nome de registro na Graces quando difere do apelido (owner, 05/12: o cliente pede "Ezequiel" e a lista traz "Kiel"): so o primeiro nome.
      const reg = (x) => { const n = String(x.nome || '').trim().split(/\s+/)[0]; return n && bvNomeBarb(n) !== bvNomeBarb(x.apelido).split(' ')[0] ? { registro: n[0].toUpperCase() + n.slice(1) } : {}; };
      const brutos = bs.map((b) => ({ rotulo: b.apelido, valor: { idProfissional: b.id, apelido: b.apelido, ...reg(b) } }));
      const of = bvMontarOferta('barbeiro', bs.length > 1 ? [...brutos.slice(0, cfg.lista.max_itens - 1), { rotulo: 'Qualquer barbeiro', valor: { qualquer: true } }] : brutos, cfg);
      const esc = meta.escolhido && of.itens.find((x) => x.valor.idProfissional === meta.escolhido.idProfissional);
      const orientacao = !of.itens.length ? bvgSemBarbeiroReal([meta.servico.nome])
        : esc ? `o cliente já escolheu ${esc.rotulo} nesta conversa: siga com horarios_livres dele, sem perguntar o barbeiro de novo`
          : meta.escolhido ? `${meta.escolhido.apelido}, que o cliente escolheu, não faz este serviço: diga isso e ofereça os barbeiros da lista` : undefined;
      return bvgFim({ ok: true, barbeiros: of.itens.map((x) => ({ id: x.id, nome: x.rotulo, ...(dc && x.valor.idProfissional === dc.id ? { de_costume: true } : {}), ...(x.valor.registro ? { tambem_chamado: x.valor.registro } : {}) })), orientacao },
        { opcoes: of, pedido: { servico: meta.servico, barbeiros: of.itens.filter((x) => x.valor.idProfissional).map((x) => ({ opcao_id: x.id, ...x.valor })), qualquer_opcao: (of.itens.find((x) => x.valor.qualquer) || {}).id || null, horario: null } });
    }
    case 'horarios_livres': {
      // Proximos dias de "Outro dia com ele": o primeiro dia com horario no pedido vira a busca comum desse dia (mesma cauda: oferta,
      // rec, colado, busca). Dia fechado (400) so e pulado; falha de outro tipo antes do achado fica registrada.
      if (meta.dias && !meta.hab) {
        const n = meta.dias.length, b0 = meta.barbeiros[0];
        const grade = (k) => ok200(resps[k]) && resps[k].body && Array.isArray(resps[k].body.horarios);
        const k = meta.dias.findIndex((_, x) => grade(x) && bvgLivre(resps[x].body, resps[n + x]).inicios.some(bvgNoPedido(meta)));
        const ruim = resps.slice(0, k < 0 ? n : k).find((r) => !ok200(r) && bvGErro(r, op).tipo !== 'parametro_invalido');
        if (k >= 0) {
          const r = bvgPassoUm({ ...st, meta: { ...meta, dias: null, data: meta.dias[k] } }, [resps0[k], resps0[n + k]], cfg);
          const res = r.final.resultado, e = r.final.efeitos;
          res.orientacao = `próximo dia com horário de ${b0.apelido}: ${bvgDiaSem(meta.dias[k])}. Diga qual é o dia e mande a lista dele; se ele quiser outro dia, busque de novo` + (res.orientacao ? '; ' + res.orientacao : '');
          return ruim ? bvgFim(res, { ...e, falha: bvGErro(ruim, op).falha }) : r;
        }
        if (ruim || !resps.slice(0, n).some((_, x) => grade(x))) return falha(op, ruim || r0);
        // nenhum dia: a decisao volta sem "Outro horario no dia" e o "Outro dia com ele" avanca (o proximo toque parte do ultimo dia visto)
        const ultimo = meta.dias[n - 1];
        const alt = (ctx.opcoes.itens || []).filter((x) => (x.valor || {}).acao && x.valor.acao !== 'outro_horario').map((x) => ({ rotulo: x.rotulo, valor: x.valor.acao === 'outro_dia' ? { ...x.valor, data: ultimo } : x.valor }));
        const decisao = alt.length > 1 ? bvMontarOferta('decisao_sem_horario', alt, cfg) : null;
        const od = decisao && decisao.itens.find((x) => x.valor.acao === 'outro_dia');
        return bvgFim({ ok: true, total: 0, ...(decisao ? { opcoes: decisao.itens.map((x) => ({ id: x.id, rotulo: x.rotulo })) } : {}),
          orientacao: `${b0.apelido} não tem horário ${bvgQuando(meta, true, `até ${bvgDiaSem(ultimo)}`)} (você só consultou ele). Diga isso e ${decisao ? 'pergunte o que ele prefere; as opções vão em lista junto' : 'pergunte qual outro dia ele prefere'}${od ? `; se ele pedir para olhar mais dias, chame horarios_livres de novo com id_opcao ${od.id} e a data ${ultimo}` : ''}` },
        { opcoes: decisao || {}, pedido: { busca: bvgBusca(i, 0) } });
      }
      if (meta.etapa === 'ag_prof' && meta.hab) { // o de costume (D1): o primeiro do ranking que faz; ninguem = pergunta o barbeiro, como antes
        const fazem = bvgBarbeiros(lista, cfg, null, 'idProfissional'), b = meta.hab.map((id) => fazem.find((x) => x.idProfissional === id)).find(Boolean);
        if (!b) return bvgFim(bvgRecusa('barbeiro_nao_escolhido', BVG_SEM_BARBEIRO));
        return { reqs: bvgReqsLivre((meta.dias || [meta.data]).map((d) => ({ idServico: meta.servico.idServico, idProfissional: b.idProfissional, data: d }))), st: { ...st, meta: { ...meta, etapa: null, hab: null, barbeiros: [b], qualquer: false, habitual: true, prof: lista } } };
      }
      if (meta.etapa === 'ag_prof') {
        const bs = bvgBarbeiros(lista, cfg, ctx.rodizio, 'idProfissional')
          .filter((b) => b.idProfissional !== meta.semId).slice(0, 10); // semId: o barbeiro habitual, ja consultado e sem horario
        // so o de costume faz o servico e tem horario mais tarde: a decisao com a lista do dia dele (a resposta lida passa a guarda de falha; ninguem a consultar)
        if (!bs.length && meta.semDepois) return bvgPassoUm({ ...st, meta: { ...meta, etapa: null, barbeiros: [], qualquer: false } }, resps0, cfg);
        if (!bs.length) return bvgFim({ ok: true, total: 0, orientacao: meta.sem ? `${meta.sem} não tem horário nesse dia e não há outro barbeiro para este serviço; sugira outro dia` : bvgSemBarbeiroReal([meta.servico.nome]) });
        const reqs = bvgReqsLivre(bs.map((b) => ({ idServico: meta.servico.idServico, idProfissional: b.idProfissional, data: meta.data })));
        return { reqs, st: { ...st, meta: { ...meta, etapa: null, barbeiros: bs } } };
      }
      const noPeriodo = bvgNoPedido({ periodo: meta.periodo }); // por_barbeiro conta o periodo, sem a hora minima
      const porBarbeiro = [];
      const livres = []; // um por barbeiro com resposta, na ordem de meta.barbeiros (a da fila quando o sistema indica)
      // servico a mais: o que o cliente ja tem de outro servico nesse dia (remarcacao fica de fora: o horario e do proprio agendamento)
      // o agendamento da troca pedida (i.troca) sai do lugar: nao e ancora de servico a mais (o "mesmo horário" dele segue em ancs0)
      const ancs0 = i.id_opcao_agendamento ? [] : bvgNoDia(ctx.pedido, meta.data, meta.servico.idServico), ancs = ancs0.filter((f) => !bvgMesmaMarca(i.troca, f));
      meta.barbeiros.forEach((b, k) => {
        const r = resps[k];
        if (!ok200(r) || !r.body || !Array.isArray(r.body.horarios)) return;
        const hs = bvgLivre(r.body, resps[meta.barbeiros.length + k]).inicios;
        livres.push({ b, minutos: r.body.minutos, hs: new Set(hs) });
        const hp = hs.filter(noPeriodo);
        porBarbeiro.push({ barbeiro: b.apelido, total: hp.length, primeiro: hp[0] || null });
      });
      const todas = [...new Set(livres.flatMap((x) => [...x.hs]))].sort();
      // a lista mostra um barbeiro por horario: no horario colado vale o barbeiro do agendamento que o cliente ja tem, se ele tiver;
      // nos demais, o mais a frente na fila (bvgRepartir; sem a chave ligada, o primeiro de meta.barbeiros)
      const dono = (x, hh) => !!ancs.length && (bvgColado(ancs, hh, x.minutos) || {}).idProfissional === x.b.idProfissional;
      const porHora = bvgRepartir(todas, (hh) => livres.filter((x) => x.hs.has(hh)), ctx.rodizio ? meta.barbeiros : null, (hh) => livres.find((x) => x.hs.has(hh) && dono(x, hh)) || null);
      const naFaixa = todas.filter(bvgNoPedido(meta));
      const perto = bvgPertoDaHora(naFaixa, meta.hora, cfg, (hh) => hh);
      // o horario colado entra mesmo fora do periodo ou da hora pedidos (barba 11:20-12:00: o "logo depois" e 12:00, que "manha" cortava)
      const junto = (hh) => !!bvgColado(ancs, hh, porHora.get(hh).minutos);
      const horas = ancs.length ? [...new Set([...perto.itens, ...todas.filter(junto)])].sort() : perto.itens;
      const s = meta.servico;
      // D5 (owner, 17/12): o de costume sem horario no pedido; a lista dos outros leva "Outro dia com <ele>", o mesmo item da decisao
      // "Outro dia com <ele>": os proximos dias do mesmo barbeiro, na faixa do pedido (a hora minima de referencia nao vale em outro dia)
      const outroDia = bvgDiasAdiante(cfg) > 0 ? { acao: 'outro_dia', data: meta.data, ag: i.id_opcao_agendamento || null, periodo: meta.periodo || null, a_partir: (!i.a_partir_ref && meta.aPartir) || null } : null;
      const odcItem = meta.sem && !meta.doAg && outroDia ? { rotulo: `Outro dia com ${String(meta.sem).trim().split(/\s+/)[0]}`, valor: outroDia } : null, odc = horas.length ? odcItem : null;
      const cd = !!(cfg.graces || {}).costume_depois, novo = cd && !!meta.sem && !meta.doAg; // PROD 22/12 (2742): bvgCostumeSemPeriodo
      const brutos = horas.map((hh) => {
        const { b, minutos } = porHora.get(hh);
        // indicado: quem pos o barbeiro foi o sistema (qualquer barbeiro), nao o cliente nem o agendamento colado
        // rec: horario de uma busca de remarcacao (o agendamento dela); com o do recusado, `agendar` e a remarcacao (bvgFase1). Nunca vai ao modelo.
        return { rotulo: meta.qualquer ? `${hh} ${b.apelido}` : hh, valor: { data: meta.data, hora: hh, idProfissional: b.idProfissional, apelido: b.apelido, idServico: s.idServico, servico: s.nome, preco: s.preco, minutos, ...(meta.qualquer && !dono(porHora.get(hh), hh) ? { indicado: true } : {}), ...(i.rec ? { rec: i.rec } : {}), ...(i.troca ? { troca: i.troca } : {}) } };
      });
      if (odc) brutos.splice(Math.min(brutos.length, cfg.lista.max_itens - 1), 0, odc);
      const of = bvMontarOferta('horario', brutos, cfg, true); // FR-001: oferta completa; o Compor divide em listas
      const res = { ok: true, data: meta.data, total: horas.length, completa: true, opcoes: of.itens.map((x) => (x.valor.acao ? { id: x.id, rotulo: x.rotulo } : { id: x.id, hora: x.valor.hora, barbeiro: x.valor.apelido, ...(junto(x.valor.hora) ? { junto: true } : {}) })) };
      // A lista mostra um barbeiro por horario: sem o resumo, o modelo concluia "fulano nao tem horario" (teste do owner, 2026-10-22)
      if (meta.qualquer) {
        res.por_barbeiro = porBarbeiro;
        // frase pronta (suite R18, 2026-11-16): o modelo tirava o primeiro horario de cada barbeiro da lista geral e errava
        res.quem_tem_horario = porBarbeiro.map((x) => (x.total ? `${x.barbeiro} a partir de ${x.primeiro}${x.total === 1 ? ' (só esse horário)' : ''}` : `${x.barbeiro} sem horário`)).join('; ');
      }
      // "Lotado" olhando um barbeiro so (atendimentos de 2026-11-15): com o barbeiro habitual sem horario, consulta os outros neste
      // passo; com barbeiro escolhido (ou o do agendamento), o texto fala dele, nunca do dia
      const soUm = !meta.qualquer && meta.barbeiros.length === 1 ? meta.barbeiros[0] : null;
      // Nada no periodo e horario depois dele no mesmo dia (PROD, 14/12: "nao tem mais tarde" com a noite livre): a decisao segue a
      // mesma (com "Outro dia com ele" e os proximos dias), e o texto diz o primeiro horario seguinte, da mesma consulta
      const fimP = meta.periodo && BVG_PERIODOS[meta.periodo][1];
      const depois = !horas.length && fimP ? todas.find((hh) => hh >= fimP && (!meta.aPartir || hh >= meta.aPartir)) : null;
      if (!horas.length && soUm && meta.habitual) {
        const sAg = { ...st, meta: { ...meta, etapa: 'ag_prof', qualquer: true, habitual: false, sem: soUm.apelido, semId: soUm.idProfissional, prof: null, semDepois: cd && !meta.doAg ? depois : null } };
        return meta.prof ? bvgPassoUm(sAg, [{ status: 200, body: meta.prof }], cfg) : { reqs: [{ m: 'GET', path: '/servicos/profissionais', qs: { idServico: s.idServico } }], st: sAg };
      }
      const quando = bvgQuando(meta, todas.length);
      const tambem = depois ? `, mas tem depois, a partir das ${depois} (se ele quiser, busque de novo com a hora que ele escolher)` : '';
      // na busca que segue o de costume, o "depois" dos outros vai com o nome do dono, so se vem antes do dele (2742: o 12:40 era do Black)
      const outro = novo && depois && (!meta.semDepois || depois < meta.semDepois) ? { hh: depois, b: String(porHora.get(depois).b.apelido).trim() } : null;
      // Busca sem horario: as alternativas vao em lista (principio X; antes o agente perguntava em texto "outro dia com ele ou os
      // outros barbeiros?"). "dia lotado" (todos consultados, nada no dia) segue sem lista: a pergunta e aberta, qual outro dia.
      let decisao = null;
      // o item leva a busca (dia, agendamento e o qualquer): o id refaz a busca sem o filtro que a esvaziou (PROD 19/12, 2481)
      // com o horario do de costume mais tarde no texto, "Outro horario no dia" busca o dia dele, o que o texto promete (revisao 22/12, I1 e I2)
      const dele = novo && !!meta.semDepois;
      const outroHorario = todas.length || dele ? [{ rotulo: 'Outro horário no dia', valor: { acao: 'outro_horario', data: meta.data, ag: i.id_opcao_agendamento || null, qualquer: !!meta.qualquer && !dele } }] : [];
      if (!horas.length && soUm) {
        // "Ver outros barbeiros" so quando o servico tem mais de um (ha servico que so um barbeiro faz: o toque levava a "dia lotado")
        const unico = (ctx.pedido.barbeiros || []).length === 1 && ctx.pedido.servico && ctx.pedido.servico.idServico === s.idServico;
        const alt = [...outroHorario, { rotulo: 'Outro dia com ele', valor: outroDia || { acao: 'outro_dia' } },
          ...(unico ? [] : [{ rotulo: 'Ver outros barbeiros', valor: { acao: 'outros_barbeiros', data: meta.data, ag: i.id_opcao_agendamento || null, periodo: meta.periodo || null, a_partir: meta.aPartir || null, hora: meta.hora || null } }])];
        if (alt.length > 1) decisao = bvMontarOferta('decisao_sem_horario', alt, cfg);
        const od = decisao && decisao.itens.find((x) => x.valor.acao === 'outro_dia' && x.valor.data);
        res.orientacao = `${soUm.apelido} não tem horário ${quando}${tambem} (você só consultou ele: não diga que o dia está lotado). Diga isso e ${decisao ? 'pergunte o que ele prefere; as opções vão em lista junto' : 'pergunte qual outro dia ele prefere'}${od ? `; se ele pediu qualquer dia ou o primeiro que tiver, não pergunte: chame horarios_livres de novo com id_opcao ${od.id} e a mesma data (${meta.data}), que a ferramenta busca os próximos dias dele de uma vez` : ''}`;
      } else if (!horas.length && (todas.length || dele)) {
        decisao = bvMontarOferta('decisao_sem_horario', [...outroHorario, (novo && odcItem) || { rotulo: 'Outro dia', valor: { acao: 'outro_dia' } }], cfg); // D5 na decisao (2742)
        if (!novo) res.orientacao = `sem horário livre ${meta.aPartir ? `a partir das ${meta.aPartir}` : `de ${meta.periodo}`} nesse dia${tambem}. Diga isso e pergunte o que ele prefere; as opções vão em lista junto`;
      } else if (!horas.length) res.orientacao = 'dia lotado; sugira outro dia';
      // suite R18 (2026-11-16): o modelo tirava "a partir de que horas" da lista (um barbeiro por horario) e errava o primeiro horario
      else if (meta.qualquer) res.orientacao = 'a lista mostra um barbeiro por horário e não serve para dizer quando cada um começa: para dizer quem tem horário e a partir de que horas, use quem_tem_horario como está, sem trocar as horas; se o cliente pedir um barbeiro específico na próxima mensagem, chame horarios_livres com id_opcao_barbeiro dele (neste turno a lista já é esta)';
      // suite R8 (2026-11-16): com a lista de qualquer barbeiro numa remarcacao, o modelo dizia que "a troca mantem o barbeiro"
      if (meta.agQualquer && horas.length) res.orientacao = 'os horários da lista são de qualquer barbeiro, não do barbeiro do agendamento: não diga que a remarcação mantém o barbeiro, não diga com quem é o agendamento atual e não cite barbeiro nenhum pelo nome; diga só que há horários nesse dia e pergunte qual fica melhor; ' + (res.orientacao || '');
      const odi = odcItem && [...of.itens, ...((decisao || {}).itens || [])].find((x) => x.valor.acao === 'outro_dia' && x.valor.data);
      if (novo && (horas.length || decisao)) res.orientacao = bvgCostumeSemPeriodo(meta, outro, !!horas.length, odi && odi.rotulo) + (res.orientacao ? ' ' + res.orientacao : '');
      else if (meta.sem) res.orientacao = `${meta.sem}, ${meta.doAg ? 'o barbeiro do agendamento' : 'o barbeiro de costume do cliente'}, não tem horário ${bvgQuando(meta, true)}: diga isso ao cliente${horas.length ? ' e que os horários da lista são de outros barbeiros' : ''}${odi ? `; o item "${odi.rotulo}" da lista busca os próximos dias dele` : ''}` + (res.orientacao ? '; ' + res.orientacao : '');
      if (perto.aproximada) res.orientacao = bvgAvisoPerto(meta.hora) + (res.orientacao ? '; ' + res.orientacao : '');
      // Servico a mais: o horario colado sai pronto daqui (o modelo erra conta de hora); ja_tem_no_dia e campo proprio porque a
      // orientacao e sobrescrita quando o horario pedido esta livre
      // Outro servico na hora exata do agendamento que ele ja tem (PROD, 25/11: "é para meu filho", "pode ser no mesmo horário"; a
      // lista do servico novo saiu duas vezes sem a hora dele, como "um serviço a mais"). A hora nao esta livre porque e a do proprio
      // agendamento, e trocar o servico no lugar nao existe por aqui (o PUT nao troca servico; a troca grava o novo antes de apagar).
      const mesmo = meta.hora && !horas.includes(meta.hora) ? ancs0.find((f) => f.hora === meta.hora) : null;
      // Servico contido no que ele ja tem no dia (PROD, 14/12: "só cabelo" com Cabelo adulto + barba marcado saiu como "incluir"): nao
      // e servico a mais, e troca (bvgOrientTroca); a outra pessoa citada na fala segue como servico a mais (D1/D2)
      const sv = { idServico: s.idServico, servico: s.nome }, dentro = !i.cita_outra_pessoa && ancs.find((f) => bvgContem(f, sv) || bvgContem(sv, f));
      if (mesmo) {
        res.mesmo_horario = `${meta.hora} é o horário de ${mesmo.servico || 'um agendamento'} que o cliente já tem nesse dia, e a busca é de outro serviço (${s.nome}). Trocar o serviço mantendo esse mesmo horário só a equipe faz: diga isso em uma frase e pergunte se ele prefere que você passe para a equipe ou outro horário${horas.length ? ' (os da lista vão junto)' : ''}. Não diga que é um serviço a mais sem ele pedir os dois. Se escolher a equipe, chame transferir_atendimento com motivo nao_resolvi; se escolher um horário da lista, chame agendar com id_opcao_horario e, para pôr este serviço no lugar do que ele tem, também substitui_id_opcao_agendamento (o id vem de meus_agendamentos)`;
        res.orientacao = 'siga mesmo_horario antes de qualquer outra coisa' + (res.orientacao ? '; ' + res.orientacao : '');
      } else if (dentro) {
        res.ja_tem_no_dia = `${dentro.servico} às ${dentro.hora}, que o cliente já tem nesse dia, ${bvgContem(dentro, sv) ? 'já inclui' : 'já está incluído em'} ${s.nome}: não é um serviço a mais, e não ofereça marcar os dois para ele. ${bvgOrientTroca(s.nome, dentro.servico, dentro.hora)}; ${BVG_ORIENT_OUTRA_PESSOA}`;
        res.orientacao = 'siga ja_tem_no_dia antes de qualquer outra coisa' + (res.orientacao ? '; ' + res.orientacao : '');
      } else if (ancs.length) {
        const tem = ancs.map((f) => `${f.servico || 'agendamento'} às ${f.hora}`).join(' e ');
        const js = horas.filter(junto).map((hh) => {
          const f = bvgColado(ancs, hh, porHora.get(hh).minutos);
          const b = porHora.get(hh).b; // o barbeiro so e citado quando nao e o do agendamento (ou na lista de qualquer barbeiro)
          return `${hh}${meta.qualquer || b.idProfissional !== f.idProfissional ? ` com ${b.apelido}` : ''} (logo ${f.fim === hh ? 'depois' : 'antes'} de ${f.servico || 'o que ele já tem'})`;
        });
        res.ja_tem_no_dia = `${tem}. Estes horários são de ${s.nome}, um serviço a mais: o que já está marcado não muda; escolhido o horário, chame agendar só com id_opcao_horario, sem substitui_id_opcao_agendamento (esse campo é só para pôr este serviço no lugar do outro)`;
        // semPedido: nada no periodo ou na hora pedidos, a lista so tem o colado que entrou de fora
        const semPedido = horas.length > perto.itens.length && !perto.itens.length;
        const o = js.length ? `para ficar junto do que ele já tem, sem intervalo: ${js.join(' ou ')}. ${semPedido ? 'No período ou na hora que ele pediu não há horário: diga isso, ofereça o horário junto' : 'Diga isso em uma frase'} e pergunte ${horas.length > 1 ? 'qual horário ele prefere' : 'se esse horário serve'}${horas.length > js.length ? '; os outros horários do dia seguem na lista' : ''}`
          : horas.length ? 'nenhum horário da lista fica junto do que ele já tem: diga isso em uma frase e pergunte qual horário da lista ele prefere; só se ele fizer questão de junto, ofereça ver outro barbeiro ou passar para a equipe' : '';
        if (o) res.orientacao = o + (res.orientacao ? '; ' + res.orientacao : '');
      }
      // troca pedida (R112): sem esta linha o modelo chamava o horario de "mais este" (o agendar sai como troca, bvgRemarcaNoAgendar)
      if (i.troca && horas.length) res.troca = `estes horários são de ${s.nome} para ficar no lugar do agendamento de ${bvgDiaSem(i.troca.inicio)} às ${i.troca.inicio.slice(11, 16)}, como o cliente pediu: escolhido o horário, chame agendar só com id_opcao_horario; sai como troca de serviço, com resumo e confirmação, e nada muda no agendamento antes do sim`;
      // Dia e hora escolhidos (owner, 2026-11-14): o horario pedido livre vai direto ao resumo e a confirmacao, sem lista
      const exato = !meta.sem && meta.hora && of.itens.find((x) => x.valor.hora === meta.hora);
      if (exato) { // remarcacao (veio de id_opcao_agendamento) vai a reagendar: agendar criaria um novo e deixaria o antigo
        const ag = i.id_opcao_agendamento;
        res.horario_pedido_livre = exato.id;
        res.orientacao = ag ? `o horário pedido está livre: chame reagendar com id_opcao_agendamento ${ag} e id_opcao_horario ${exato.id} e peça a confirmação, sem mostrar a lista`
          : `o horário pedido está livre: chame agendar com id_opcao_horario ${exato.id} e peça a confirmação, sem mostrar a lista`;
      }
      // o barbeiro so vira escolha da conversa quando o cliente o escolheu (ou e o da remarcacao); o habitual segue sendo sugestao
      const um = soUm && !meta.habitual ? { barbeiro: { idProfissional: soUm.idProfissional, apelido: soUm.apelido }, barbeiro_ag: meta.agId || null } : {};
      // Remarcacao sem hora dita (bvgMesmaHora): a mesma hora livre sai como o resumo da fase 1 do reagendar, com as barreiras dela (nada e
      // gravado sem o sim; o Compor nao manda a lista sob o resumo); ocupada, a lista do dia com a frase. dados.mesma_hora: medir em PROD
      const mh = meta.mesmaHora, mesma = mh && of.itens.find((x) => x.valor.hora === mh), vista = (fim) => (mh ? { mesma_hora_vista: [ctx.pedido.mesma_hora_vista, meta.data, fim].filter(Boolean).join(',') } : {});
      const busca = bvgBusca(i, of.itens.length, { livre: exato ? String(exato.id) : null, hora: !!(meta.hora || meta.aPartir), outros: !!meta.sem || horas.length > perto.itens.length });
      const bm = mesma ? { ...busca, livre: String(mesma.id) } : null; // a hora livre e a escolha que a fase 1 aceita no turno da busca
      // shortcut: a fase 1 do reagendar nao le a Graces (o `chamar` vazio); se um dia ler, `.final` falta e a regra cai na lista do dia
      const f1 = bm ? bvgFase1({ ...i, operacao: 'reagendar', id_opcao_horario: bm.livre }, { ...ctx, opcoes: of, pedido: { ...ctx.pedido, busca: bm } }, cfg, () => ({})).final : null;
      const n1 = f1 && f1.efeitos.proposta_nova;
      if (n1) {
        return bvgFim({ ...f1.resultado, orientacao: 'a mesma hora do agendamento está livre nesse dia: mande o resumo como veio e peça a confirmação, sem lista; com o sim, chame reagendar só com o proposta_id. Se ele preferir outro horário, chame horarios_livres de novo; se pediu outro barbeiro, chame listar_barbeiros' },
          { ...f1.efeitos, proposta_nova: { ...n1, dados: { ...n1.dados, mesma_hora: true } }, opcoes: of, pedido: { servico: s, ...um, busca: bm, ...vista('*') } }); // '*': uma vez por sessao (M6)
      }
      if (mh && !mesma && horas.length) res.orientacao = `a hora do agendamento dele (${mh}) não está livre em ${bvgDiaSem(meta.data)}: diga isso numa frase e pergunte qual horário da lista ele prefere` + (res.orientacao ? '; ' + res.orientacao : '');
      if (decisao) res.opcoes = decisao.itens.map((x) => ({ id: x.id, rotulo: x.rotulo }));
      return bvgFim(res, { opcoes: decisao || of, pedido: { servico: s, ...um, busca, ...vista() } }); // colado de fora do pedido: o cliente escolhe (nao vai ao resumo no turno)
    }
    case 'meus_agendamentos': {
      if (meta.etapa === 'ident') { // 0 ou varios cadastros: devolve a propria identificacao (pedir nome | escolher_cliente)
        const id = bvgPassoUm({ ...st, meta: { op: 'identificar_cliente', sem_historico: true, sem9: meta.sem9 } }, resps0, cfg);
        if (id.reqs && id.st.meta.etapa === 'homonimo') return { reqs: id.reqs, st: { ...st, meta: { ...meta, etapa: 'homonimo', cand: id.st.meta.cand } } }; // homonimos: o estagio deles, depois a lista daqui
        if (id.reqs) return { reqs: id.reqs, st: { ...st, meta: { ...meta, sem9: true } } }; // a 2a busca, sem o 9
        const ped = id.final.efeitos.pedido;
        if (!ped.idCliente) return id;
        return { reqs: [{ m: 'GET', path: '/agenda/agendamentos', qs: { idCliente: ped.idCliente, proximos: true } }], st: { ...st, meta: { ...meta, etapa: null, ident: ped } } };
      }
      const ags = bvgAgsVisiveis(lista, cfg), serie = bvgSerieDita(ags, i.hora_sem_dia, ctx.agoraMs);
      const of = bvMontarOferta('agendamento', (serie ? [serie] : ags).map((a) => ({
        rotulo: `${bvgDia(String(a.horaInicio))} ${String(a.horaInicio).slice(11, 16)} ${bvSemSegundaVez(a.descricaoServico || '')}`.trim(), // D21: o "2º vez" nao vai ao cliente; o valor guarda o nome da Graces (FR-005)
        valor: { idAgenda: a.idAgenda, horaInicio: a.horaInicio, idServico: a.idServico, servico: a.descricaoServico || 'agendamento' /* nunca "undefined" no resumo */, ...(a.pacote ? { pacote: true } : {}), idProfissional: a.idProfissional, profissional: String(a.profissional || '').trim(), recorrente: !!a.recorrente },
      })), cfg);
      const ident = meta.ident ? { nome: meta.ident.cliente_nome } : {};
      // barbeiro de teste e barbeiro so da equipe: o nome nao vai ao modelo (item 21; no TESTE a frase com o nome era cortada na saida e a
      // resposta ficava sem dizer qual era o agendamento). so_equipe diz ao modelo o que fazer sem dizer quem e.
      const hum = (v) => !!bvBarbeiroHumano({ idProfissional: v.idProfissional, apelido: v.profissional }, cfg.humanos);
      const lst = of.itens.map((x) => ({ id: x.id, servico: bvSemSegundaVez(x.valor.servico), ...(x.valor.idProfissional === cfg.testeId || hum(x.valor) ? {} : { barbeiro: x.valor.profissional }), inicio: x.valor.horaInicio, ...(hum(x.valor) ? { so_equipe: true } : {}) }));
      const orient = !of.itens.length ? 'nenhum agendamento futuro' : lst.some((x) => x.so_equipe) ? 'agendamento com so_equipe é com um barbeiro que só a equipe agenda: não diga o nome dele; para remarcar esse, chame transferir_atendimento; cancelar segue o fluxo normal'
        : serie ? `o cliente citou ${String(serie.horaInicio).slice(11, 16)}, o horário fixo semanal dele: este é o mais próximo, ${bvgDiaSem(String(serie.horaInicio).slice(0, 10))}; siga com ele dizendo esse dia ao cliente, sem perguntar qual (se ele falar de outra semana, chame meus_agendamentos de novo)` : undefined;
      return bvgFim({ ok: true, ...ident, agendamentos: lst, orientacao: orient }, { opcoes: of, pedido: { ...(meta.ident ? { ...meta.ident, ultimo: BVG_RELER } : {}), futuros: ags.slice(0, 10).map(bvgFut), agendamentos: of.itens.map((x) => ({ opcao_id: x.id, ...x.valor })), ...(['horario', 'sequencia'].includes((ctx.opcoes || {}).tipo) ? { horarios_oferta: ctx.opcoes } : {}) } });
    }
    case 'reler_agenda': { // F3 (PROD 14/12): os futuros de agora; dos agendamentos ja listados ficam so os que seguem na agenda (o id
      // que sumiu nao resolve mais e o modelo lista de novo). A oferta guardada (a lista que o cliente ve) nao muda.
      // Os futuros ficam no teto de bvgFutLidos; o vivo confere toda a leitura, e `ate` (o ultimo inicio guardado, so quando a leitura
      // passou do teto) diz ao fluxo ate onde a agenda foi conferida: o que vem depois nao e dado como sumido (bvClienteRelido).
      const vis = bvgAgsVisiveis(lista, cfg), fut = bvgFutLidos(lista, cfg);
      const vivo = (a) => !!a && vis.some((f) => f.idAgenda === a.idAgenda && String(f.horaInicio) === String(a.horaInicio));
      const ate = vis.length > fut.length && fut.length ? fut[fut.length - 1].horaInicio : null;
      return bvgFim({ ok: true, futuros: bvgAoModelo(fut), ...(ate ? { ate } : {}) }, { pedido: { futuros: fut, agendamentos: (Array.isArray(ctx.pedido.agendamentos) ? ctx.pedido.agendamentos : []).filter(vivo) } });
    }
    default:
      return falha(op, { status: 500 });
  }
}

// Sequencias que vao a lista (`seqs` em ordem de hora). So as que atendem o pedido: barbeiro escolhido (`esc`) e periodo/hora minima,
// pelo inicio. Sem nenhuma, as que atendem um dos dois (as dele em outro horario, as de outros barbeiros no horario pedido) e, sem
// essas, as do dia: o cliente escolhe, e a orientacao diz o que nao ha. `outros` vai a busca: opcao fora do pedido espera a escolha dele.
function bvgSeqsDoPedido(seqs, meta, cfg, esc) {
  const noP = bvgNoPedido(meta), dele = (q) => !esc || q.id === esc.idProfissional, pedida = (q) => dele(q) && noP(q.hora);
  const base = [seqs.filter(pedida), seqs.filter((q) => dele(q) || noP(q.hora)), seqs].find((x) => x.length) || [];
  const perto = bvgPertoDaHora(base, meta.hora, cfg);
  const its = perto.itens, quando = bvgQuando(meta, true);
  const outros = base.length > 0 && !pedida(base[0]); // os niveis nao se misturam: ou todas sao do pedido, ou nenhuma
  // o que falta vem do dia (seqs); o que a lista traz, dos itens entregues (com hora pedida, `its` e so um trecho da base)
  let o = '';
  if (outros && !esc) o = `sem horário para os serviços em sequência ${quando}: diga isso ao cliente; a lista traz ${its.length < base.length ? 'outros' : 'os'} horários do dia`;
  else if (outros) {
    const falta = meta.naoFaz ? 'não faz todos os serviços pedidos' : `não tem horário para os serviços em sequência ${bvgQuando(meta, seqs.some(dele))}`;
    const lista = its.some(dele) ? `a lista traz os horários dele em outro horário do dia${its.some((q) => !dele(q)) ? ` e os de outros barbeiros ${quando}` : ''}`
      : `os horários da lista são de outros barbeiros${its.some((q) => !noP(q.hora)) ? `, em outro horário do dia (${quando} não há com ninguém)` : ''}`;
    o = `${esc.apelido} ${falta}: diga isso ao cliente; ${lista}${!meta.esc && meta.costume && !its.some(dele) ? `; se ele preferir outro dia com ${esc.apelido}, pergunte o dia` : ''}`;
  }
  if (o) o += '. Pergunte qual horário ele prefere, sem escolher por ele';
  if (perto.aproximada) o = bvgAvisoPerto(meta.hora) + (o ? '; ' + o : '');
  // outros: a proposta espera a escolha do cliente (tambem sem horario perto da hora pedida). fora: a lista saiu da cascata, fora do
  // pedido, e por isso nao trava a busca seguinte do turno; a lista de "mais proximos" continua travando, como antes.
  return { itens: its, orientacao: o || undefined, outros: outros || perto.aproximada, fora: outros };
}

// Busca de sequencia. A mesma busca repetida com a lista ainda guardada (o cliente tocou num item e o modelo buscou de novo antes de
// agendar) guarda o turno da primeira: a escolha dele passa, e a barreira (cliente_nao_escolheu) segue valendo no turno da primeira.
function bvgBuscaSeq(st, n, sel) {
  const b0 = st.ctx.pedido.busca, mesma = b0 && b0.chave === bvgChaveBusca(st.in) && st.ctx.opcoes.tipo === 'sequencia';
  return bvgBusca(st.in, n, { hora: !!(st.meta.hora || st.meta.aPartir), outros: sel.outros, fora: !!sel.fora, ...(mesma ? { turno: b0.turno } : {}) });
}

// Horario que o cliente tocou neste turno, tambem junto de outras mensagens (sinais.escolha, "<id>@<em>", do fluxo; nunca do modelo): o
// item da oferta atual de horarios no dia `data` (o da busca: trocou de dia no mesmo turno, o toque nao vale), ou null. A ancora e a
// da prova do toque (bvgProvaToque).
const bvgEscolhaDoTurno = (i, ctx, data) => (ctx.opcoes.itens || []).find((x) => (x.valor || {}).data === data && !x.valor.acao && bvgProvaToque((i.sinais || {}).escolha, { id_opcao_horario: x.id }, ctx)) || null;

// Encadeamento (FR-008/FR-012, Decision 7): so inicios presentes nas grades de cada servico, em sequencia, com o mesmo barbeiro.
function bvgPassoEnc(st, resps, cfg) {
  const { meta } = st;
  const n = meta.servicos.length;
  const pedido = { servicos: meta.servicos.map((s, k) => ({ opcao_id: s.opcao_id || String(k + 1), idServico: s.idServico, nome: s.nome, preco: s.preco })) };
  // trava: os servicos que o barbeiro escolhido nao faz (sem escolhido, os que ninguem faz). PROD, 14/12 (contato 426): a orientacao
  // generica escondia que o Kiel nao fazia um dos servicos, e a mesma decisao saiu tres vezes. Horario tocado no turno (sinais.escolha):
  // a oferta de horarios fica (o id dele segue valendo) e a orientacao manda seguir com ele; o resto fica a parte.
  // ninguem: nenhum barbeiro oferecivel faz o servico da trava (426: a mao so tinha o de teste). Separar nem trocar de barbeiro resolve:
  // sem a lista de decisao, o resto segue com o escolhido e esse servico fica com a equipe, oferecida em pergunta.
  const semUnico = (trava = [], ninguem = false) => {
    const esc = meta.esc, tq = bvgEscolhaDoTurno(st.in, st.ctx, meta.data), resto = meta.servicos.map((s) => s.nome).filter((x) => !trava.includes(x));
    const motivo = !trava.length ? (esc ? `${esc.apelido} não tem os serviços em sequência nesse dia, nem outro barbeiro` : 'nenhum barbeiro faz todos os serviços em sequência')
      : esc && !ninguem ? `${esc.apelido}, que o cliente escolheu, não faz ${trava.join(' nem ')}` : `nenhum barbeiro disponível faz ${trava.join(' nem ')}`;
    const aParte = trava.length ? trava.join(' e ') : 'o outro serviço', comEsc = esc ? ` com ${esc.apelido}` : '';
    const fica = ninguem ? `${aParte} não tem horário por aqui (se ele quiser, ofereça a equipe da loja)` : `${aParte} fica para agendar à parte`;
    if (tq) return bvgFim({ ok: true, sem_barbeiro_unico: true, orientacao: `${motivo}, então não dá tudo em sequência. O cliente já tocou em "${tq.rotulo}" (id ${tq.id}) na lista de horários: não perca essa escolha. Diga o motivo em uma frase, chame ${bvFerrEscolha(tq)} id_opcao_horario ${tq.id} neste turno (devolve o resumo para ele confirmar) e diga que ${fica}` }, { pedido });
    if (ninguem && resto.length) return bvgFim({ ok: true, sem_barbeiro_unico: true, orientacao: `${motivo}: diga isso e proponha agendar ${resto.join(' + ')}${comEsc} (se ele topar, chame horarios_livres de novo só com ${resto.length > 1 ? 'esses serviços' : 'esse serviço'}); ${fica}` }, { pedido });
    const of = bvMontarOferta('modo_encadeamento', [{ rotulo: 'Barbeiros diferentes', valor: 'barbeiros_diferentes' }, { rotulo: 'Agendar separado', valor: 'separados' }], cfg);
    const proposta = trava.length && resto.length ? `proponha agendar ${resto.join(' + ')}${comEsc} e ${aParte} à parte (opção Agendar separado) ou com barbeiros diferentes` : 'pergunte se prefere barbeiros diferentes ou agendar separado';
    return bvgFim({ ok: true, sem_barbeiro_unico: true, opcoes: of.itens.map((x) => ({ id: x.id, rotulo: x.rotulo })), orientacao: `${motivo}: diga isso e ${proposta}; as opções vão em lista junto` }, { opcoes: of, pedido });
  };
  // as ocupacoes de um barbeiro nao dependem do servico: uma consulta por barbeiro (com o 1o servico), depois das grades
  const reqsDe = (bs) => [...bs.flatMap((b) => meta.servicos.map((s) => ({ m: 'GET', path: '/agenda/horarios-livres', qs: { idServico: s.idServico, idProfissional: b.id, data: meta.data } }))),
    ...bs.map((b) => ({ m: 'GET', path: '/agenda/horarios', qs: { idServico: meta.servicos[0].idServico, idProfissional: b.id, data: meta.data } }))];
  if (meta.etapa === 'enc_prof') {
    const sets = meta.servicos.map((_, k) => bvgBarbeiros(resps[k].body, cfg, st.ctx.rodizio, 'id')); // ja na ordem da fila: `fazem` herda
    const teto = Math.max(1, Math.floor(((cfg.graces || {}).max_consultas_estagio || 20) / (n + 1))); // n grades + 1 ocupacoes por barbeiro
    const fazem = sets[0].filter((b) => sets.every((x) => x.some((y) => y.id === b.id))); // a fila vale antes do teto
    // Barbeiro escolhido: so ele e consultado neste estagio (n + 1 chamadas em vez de (n + 1) por barbeiro); os outros (`resto`) so
    // sao consultados se ele nao tiver o pedido, num estagio a mais, e o total de chamadas fica igual ao de antes, nunca maior.
    const hc = !meta.esc && (meta.hab || []).map((id) => fazem.find((b) => b.id === id)).find(Boolean); // o de costume (D1), sem escolha
    const dele = meta.esc ? fazem.filter((b) => b.id === meta.esc.idProfissional) : hc ? [hc] : []; // o escolhido segue primeiro, fora da fila
    const comuns = [...dele, ...fazem.filter((b) => !dele.includes(b))].slice(0, teto);
    const ninguem = meta.servicos.filter((_, k) => !sets[k].length).map((s) => s.nome);
    const trava = ninguem.length ? ninguem : meta.servicos.filter((_, k) => meta.esc && !sets[k].some((y) => y.id === meta.esc.idProfissional)).map((s) => s.nome);
    if (!comuns.length) return semUnico(trava, ninguem.length > 0);
    const agora = dele.length ? dele : comuns;
    return { reqs: reqsDe(agora), st: { ...st, meta: { ...meta, etapa: 'enc_grade', barbeiros: agora, resto: dele.length ? comuns.slice(1) : [], naoFaz: !!meta.esc && !dele.length && trava, ...(hc ? { costume: { idProfissional: hc.id, apelido: hc.apelido } } : {}) } } };
  }
  if (meta.etapa === 'dif_prof') return bvgDifProf(st, resps, cfg);
  if (meta.etapa === 'dif_grade') return bvgDifGrade(st, resps, cfg);
  const seqs = [...(meta.seqs0 || [])]; // as do barbeiro escolhido, ja calculadas no estagio anterior
  const G = meta.barbeiros.length * n; // grades primeiro (barbeiro x servico), depois uma ocupacao por barbeiro
  meta.barbeiros.forEach((b, bi) => {
    const gr = meta.servicos.map((_, k) => bvgLivre(resps[bi * n + k].body || {}, resps[G + bi]));
    gr[0].inicios.forEach((ini) => {
      let t = ini;
      const itens = [];
      for (let k = 0; k < n; k++) {
        const g = gr[k], s = meta.servicos[k];
        if (!(g.minutos > 0) || !g.cabe(t)) break;
        // indicado: barbeiro posto pelo sistema (fila da vez), nao o que o cliente escolheu
        itens.push({ idServico: s.idServico, servico: s.nome, idProfissional: b.id, apelido: b.apelido, hora: t, minutos: g.minutos, valor: s.preco, ...(!(meta.esc || meta.costume) || b.id !== (meta.esc || meta.costume).idProfissional ? { indicado: true } : {}) });
        t = bvgSomaMin(t, g.minutos);
      }
      if (itens.length === n) seqs.push({ hora: ini, id: b.id, apelido: b.apelido, valor: { data: meta.data, itens } });
    });
  });
  const noP = bvgNoPedido(meta);
  if ((meta.resto || []).length && !seqs.some((q) => noP(q.hora))) return { reqs: reqsDe(meta.resto), st: { ...st, meta: { ...meta, barbeiros: meta.resto, resto: [], seqs0: seqs } } };
  if (!seqs.length) return semUnico(meta.naoFaz || []);
  seqs.sort((x, y) => (x.hora < y.hora ? -1 : x.hora > y.hora ? 1 : 0));
  const sel = bvgSeqsDoPedido(seqs, meta, cfg, meta.esc || meta.costume);
  const of = bvMontarOferta('sequencia', sel.itens.map((q) => ({ rotulo: `${q.hora} ${q.apelido}`, valor: q.valor })), cfg, true);
  // o barbeiro escolhido segue valendo na conversa (como na busca de um servico): a proxima busca sem barbeiro e com ele
  const um = meta.esc ? { barbeiro: meta.esc, barbeiro_ag: null } : {};
  return bvgFim({ ok: true, data: meta.data, total: sel.itens.length, completa: true, opcoes: of.itens.map((x) => ({ id: x.id, hora: x.valor.itens[0].hora, barbeiro: x.valor.itens[0].apelido })), orientacao: sel.orientacao },
    { opcoes: of, pedido: { ...pedido, ...um, modo_encadeamento: 'mesmo_barbeiro', busca: bvgBuscaSeq(st, of.itens.length, sel) } });
}

// Barbeiros diferentes por servico (FR-012): primeiro barbeiro da fila (a ordem de listar_barbeiros) que tem o inicio exato (fim do anterior) na grade.
function bvgDifProf(st, resps, cfg) {
  const { meta } = st;
  const n = meta.servicos.length;
  const teto = Math.max(1, Math.floor(((cfg.graces || {}).max_consultas_estagio || 20) / (2 * n)));
  const sets = meta.servicos.map((_, k) => bvgBarbeiros(resps[k].body, cfg, st.ctx.rodizio, 'id').slice(0, teto));
  if (sets.some((x) => !x.length)) return bvgFim(bvgRecusa('sem_barbeiro_servico', 'nenhum barbeiro disponível para um dos serviços; ofereça chamar a equipe da loja'));
  const reqs = bvgReqsLivre(sets.flatMap((bs, k) => bs.map((b) => ({ idServico: meta.servicos[k].idServico, idProfissional: b.id, data: meta.data }))));
  return { reqs, st: { ...st, meta: { ...meta, etapa: 'dif_grade', sets } } };
}

function bvgDifGrade(st, resps, cfg) {
  const { meta } = st;
  const pedido = { servicos: meta.servicos.map((s, k) => ({ opcao_id: s.opcao_id || String(k + 1), idServico: s.idServico, nome: s.nome, preco: s.preco })), modo_encadeamento: 'barbeiros_diferentes' };
  let o = 0;
  const G = meta.sets.reduce((a, bs) => a + bs.length, 0); // grades primeiro, depois as ocupacoes na mesma ordem
  const grades = meta.sets.map((bs) => bs.map((b) => { const liv = bvgLivre(resps[o].body || {}, resps[G + o]); o++; return { b, ...liv }; }));
  const inicios = [...new Set(grades[0].flatMap((g) => g.inicios))].sort();
  const seqs = [];
  inicios.forEach((ini) => {
    let t = ini;
    const itens = [];
    for (let k = 0; k < meta.servicos.length; k++) {
      const g = grades[k].find((x) => x.minutos > 0 && x.cabe(t));
      if (!g) break;
      const s = meta.servicos[k];
      itens.push({ idServico: s.idServico, servico: s.nome, idProfissional: g.b.id, apelido: g.b.apelido, hora: t, minutos: g.minutos, valor: s.preco, indicado: true });
      t = bvgSomaMin(t, g.minutos);
    }
    if (itens.length === meta.servicos.length) seqs.push({ hora: ini, apelidos: [...new Set(itens.map((x) => x.apelido))], valor: { data: meta.data, itens } });
  });
  if (!seqs.length) { // as alternativas vao em lista (principio X), como as do barbeiro sem horario; a resposta volta por id_opcao
    const alt = bvMontarOferta('modo_encadeamento', [{ rotulo: 'Outro dia', valor: 'outro_dia' }, { rotulo: 'Agendar separado', valor: 'separados' }], cfg);
    return bvgFim({ ok: true, data: meta.data, total: 0, completa: true, opcoes: alt.itens.map((x) => ({ id: x.id, rotulo: x.rotulo })), orientacao: 'nenhuma sequência cabe nesse dia, nem com barbeiros diferentes. Diga isso e pergunte o que ele prefere; as opções vão em lista junto' }, { opcoes: alt, pedido: { ...pedido, seq_dia: meta.data } });
  }
  const sel = bvgSeqsDoPedido(seqs, meta, cfg, null); // o barbeiro escolhido nao vale aqui: cada servico pode ser com um
  const of = bvMontarOferta('sequencia', sel.itens.map((q) => ({ rotulo: `${q.hora} ${q.apelidos.join(' e ')}`, valor: q.valor })), cfg, true);
  return bvgFim({ ok: true, data: meta.data, total: sel.itens.length, completa: true, barbeiros_diferentes: true, opcoes: of.itens.map((x) => ({ id: x.id, hora: x.valor.itens[0].hora, barbeiros: x.valor.itens.map((i) => i.apelido) })), orientacao: sel.orientacao },
    { opcoes: of, pedido: { ...pedido, busca: bvgBuscaSeq(st, of.itens.length, sel) } });
}

// Conjunto (Decision 10): escrita em ordem; para no primeiro item que falha; nunca recria item criado.
// shortcut: item incerto de conjunto nao e verificado nem repetido (vira `incerta`); upgrade: reusar a verificacao da Decision 8 por item.
function bvgPassoConjunto(st, r0, cfg) {
  const { meta } = st;
  const p = meta.proposta, itens = p.dados.itens, k = meta.k;
  const cancela = p.acao === 'cancelar_conjunto';
  const ok = bvMSucesso(r0);
  const e = ok ? null : bvGErro(r0, p.acao);
  const res = [...meta.res, ok ? { ordem: k + 1, estado: 'criado', idAgenda: (r0.body && r0.body.idAgenda) || itens[k].idAgenda } : { ordem: k + 1, estado: e.incerto ? 'incerto' : 'falhou', code: e.code, trace_id: e.trace }];
  if (ok && k + 1 < itens.length) return { reqs: [bvgReqItem(p, k + 1, meta)], st: { ...st, meta: { ...meta, k: k + 1, res } } };
  const hora = (x) => (cancela ? String(x.horaInicio).slice(11, 16) : x.hora);
  const criados = itens.filter((_, j) => res[j] && res[j].estado === 'criado').map((x) => ({ servico: x.servico, hora: hora(x) }));
  const faltaram = itens.filter((_, j) => !res[j] || res[j].estado !== 'criado').map((x) => ({ servico: x.servico }));
  const msgs = cancela ? { criar: [], cancelar: itens.filter((_, j) => res[j] && res[j].estado === 'criado').map((x) => bvgCancMsg(x.idAgenda, 'cancelada_agente', x.horaInicio)) }
    : { criar: itens.map((x, j) => (res[j] && res[j].estado === 'criado' ? bvgItemMsg(res[j].idAgenda, x, p.dados.idCliente, bvgProfDe(x, meta), meta.nome) : null)).filter(Boolean), cancelar: [] };
  const ped = (st.ctx && st.ctx.pedido) || {};
  const futuros = itens.reduce((fs, x, j) => (res[j] && res[j].estado === 'criado' ? bvgFuturos({ futuros: fs }, cancela ? 'cancelar' : 'agendar', x, res[j].idAgenda) : fs), Array.isArray(ped.futuros) ? ped.futuros : []);
  const fim = (estado, resultado, extra = {}) => bvgFim({ ...resultado, criados, faltaram }, { ...extra, pedido: { ...(extra.pedido || {}), futuros }, mensagens: msgs, proposta_upd: { id: p.id, estado, resultado: { ok: !!resultado.ok, code: resultado.code, itens: res } } });
  if (ok) return fim('executada', { ok: true, ...bvgFeito(p) }, { opcoes: {}, pedido: { ...BVG_PEDIDO_FEITO, faltantes: null, pacote_abatido: bvgAbateu(p.dados, p.acao), ...(cancela ? bvgFechaRecusa(st.ctx, itens) : {}) } });
  const falha = { ...e.falha, motivo: criados.length ? 'conjunto_parcial' : e.falha.motivo, operacao: p.acao };
  if (e.incerto) return fim('incerta', { ok: false, code: 'incerta', orientacao: 'a agenda não respondeu num dos itens; avise o cliente, não repita e confira com meus_agendamentos' }, { falha: { ...falha, motivo: 'graces|escrita_incerta' } });
  if (!criados.length) return fim('falhou', { ok: false, code: e.code, orientacao: e.orientacao }, { falha });
  // FR-009/FR-011: CONFLITO no meio nao recria nem cancela o que foi criado; recarregar a grade so dos servicos que faltaram
  const orientacao = 'conjunto parcial: diga o que foi agendado e o que não foi; não recrie nem cancele o que existe; ofereça nova tentativa só para o que faltou (horarios_livres do serviço restante)';
  const pend = itens.filter((_, j) => !res[j] || res[j].estado !== 'criado').map((x) => ({ idServico: x.idServico, nome: x.servico, preco: x.valor }));
  return fim('parcial', { ok: false, code: 'conjunto_parcial', orientacao }, { falha, opcoes: {}, pedido: { horario: null, faltantes: cancela ? null : pend } });
}

// Escrita incerta (Decision 8): status 0/5xx -> relê agendamentos e compara; no maximo 1 repeticao; nunca terceira escrita.
const bvgNumAgenda = (lista) => (Array.isArray(lista) ? lista : []).filter((a) => a && a.idAgenda);
// Agendamento novo desta escrita na lista relida: fora da linha de base, com o mesmo barbeiro e inicio. Pelo pacote o servico nao
// entra na comparacao: nao esta medido se a Graces devolve o mesmo idServico num agendamento feito por secao, e nao reconhece-lo
// repetia o POST e dizia ao cliente que falhou com o horario ja marcado (revisoes de 23/11).
const bvgNova = (d, meta, lista) => bvgNumAgenda(lista).find((a) => !(meta.base || []).includes(a.idAgenda) && (d.pacote || a.idServico === d.idServico)
  && a.idProfissional === meta.prof && String(a.horaInicio).startsWith(`${d.data}T${d.hora}`));
function bvgAplicada(p, d, meta, lista) {
  const ags = bvgNumAgenda(lista);
  // cancelado e a ocorrencia ter sumido (o DELETE e sempre dela): as outras ocorrencias da serie seguem na agenda com o mesmo id
  if (p.acao === 'cancelar') return !bvMOcorrencia(ags, d.idAgenda, d.horaInicio);
  if (p.acao === 'reagendar') return ags.some((a) => a.idAgenda === d.idAgenda && String(a.horaInicio).startsWith(`${d.data}T${d.hora}`));
  return !!bvgNova(d, meta, lista);
}

function bvgPassoEscrita(st, resps, cfg) {
  const { meta } = st;
  const p = meta.proposta, d = p.dados || {};
  const r0 = resps[0] || { status: 0 };
  const sucesso2xx = bvMSucesso;
  const ok = sucesso2xx(r0);
  // pediu_numero: a escrita feita encerra o pedido em curso; o pedido do numero de um pedido novo recomeca (C2, 07/12)
  const limpaCom = (novoId) => ({ opcoes: {}, pedido: { ...BVG_PEDIDO_FEITO, pacote_abatido: bvgAbateu(d, p.acao), ...(/^(reagendar|cancelar|trocar_servico)$/.test(p.acao) ? bvgFechaRecusa(st.ctx, [p.acao === 'trocar_servico' ? d.antigo : d]) : {}), futuros: bvgFuturos(st.ctx && st.ctx.pedido, p.acao, d, novoId) } });
  const termina = (estado, resultado, extra = {}, msg = '') => bvgFim(resultado, { ...extra, proposta_upd: { id: p.id, estado, resultado: { ok: !!resultado.ok, code: resultado.code, ...(msg ? { msg } : {}), ...(meta.destacada ? { ocorrencia: 'destacada' } : {}) } } }); // ocorrencia: a medicao do id trocado, nos tres fins; msg: so a proposta, por fora do que o modelo recebe
  const err = (op, r) => { const e = bvGErro(r, op); return { e, f: meta.destacada ? { ...e.falha, ocorrencia: 'destacada' } : e.falha }; };
  const prox = (etapa, reqs, extra = {}) => ({ reqs, st: { ...st, meta: { ...meta, etapa, ...extra } } });
  // Secoes do pacote relidas agora (rs alinhado a svs). -> { secoes: { idServico: [...] } } ou { fim } quando a leitura falhou:
  // nada foi gravado, entao a proposta falha (nao fica "incerta") e a oferta de horario continua valendo para o novo resumo.
  const lerSecoes = (svs, rs, data) => {
    const j = rs.findIndex((r) => !bvgPacoteLido(r));
    return j < 0 ? { secoes: bvgSecoesPor(svs, rs, data) }
      : { fim: termina('falhou', { ok: false, code: 'pacote_nao_conferido', orientacao: BVG_PACOTE_FORA }, { falha: err('pacotes', rs[j] || { status: 0 }).f }) };
  };
  const semSecao = () => termina('falhou', { ok: false, code: 'pacote_indisponivel', orientacao: BVG_SEM_SECAO });
  // Escrita feita: pela resposta dela, pela verificacao depois de escrita sem resposta, ou porque o agendamento ja estava la (novo toque)
  const feita = (novoId0, verificada, extra = {}) => {
    const novoId = p.acao === 'reagendar' ? (meta.destacada || {}).idAgenda : novoId0; // a linha nova dos futuros leva o id da ocorrencia destacada
    return termina('executada', { ok: true, [{ agendar: 'agendado', trocar_servico: 'serviço_trocado', reagendar: 'remarcado', cancelar: 'cancelado' }[p.acao]]: true, ...(verificada ? { verificada: true } : {}), ...bvgFeito(p) },
    { ...limpaCom(novoId), mensagens: bvgMsgs(p, meta, novoId), ...extra });
  };
  // Rede contra o duplicado no caminho direto (04/12): pedido.futuros pode estar vazio por falha de leitura na identificacao, ou velho
  // (escrita incerta num turno e toque em outro horario no seguinte). A agenda do cliente e relida na hora de gravar: sem a leitura,
  // ou com agendamento dele na janela da confirmacao (bvgNaJanela, sobre a agenda inteira), nada e gravado; os futuros do pedido sao
  // atualizados e a chamada seguinte (pedido.direta ja marcada) sai pelo resumo, com o aviso. -> o fim sem escrita, ou null (pode gravar).
  const semOutro = (ag, data) => {
    const fut = ag && sucesso2xx(ag) && Array.isArray(ag.body) ? bvgAgsVisiveis(ag.body, cfg).map(bvgFut) : null;
    return fut && !bvgNaJanela(fut, data, cfg) ? null : termina('falhou', { ok: false, code: 'confirmar_antes', orientacao: 'nada foi marcado: a agenda do cliente, lida agora, mostra outro agendamento dele nesse dia ou nos dias seguintes (ou não pôde ser lida). Chame agendar de novo, neste turno, com a mesma opção de horário, e siga o que ela devolver (o resumo com o pedido de confirmação)' }, fut ? { pedido: { futuros: fut.slice(0, 10) } } : {});
  };
  if (meta.etapa === 'reval_c') {
    const itens = p.dados.itens;
    const ruim = resps.slice(0, itens.length).findIndex((r) => r.status !== 200); // ocupacoes com falha so tiram o encaixe (bvgLivre)
    if (ruim >= 0) { const { e, f } = err('horarios_livres', resps[ruim]); return termina(e.incerto ? 'incerta' : 'falhou', { ok: false, code: e.incerto ? 'incerta' : e.code, orientacao: e.orientacao }, { falha: f }); }
    const livre = itens.every((x, j) => resps[j].body && Array.isArray(resps[j].body.horarios) && bvgLivre(resps[j].body, resps[itens.length + j]).cabe(x.hora));
    if (!livre) return termina('falhou', { ok: false, code: 'horario_indisponivel', orientacao: 'a sequência não está mais livre; consulte horarios_livres de novo e ofereça outras opções' }, { opcoes: {} });
    const svs = meta.svs || [];
    const outro = meta.direta ? semOutro(resps[2 * itens.length + svs.length], itens[0].data) : null;
    if (outro) return outro;
    const lidas = lerSecoes(svs, svs.map((_, j) => resps[2 * itens.length + j]), itens[0].data);
    if (lidas.fim) return lidas.fim;
    const secoes = itens.map((x) => (x.pacote ? (lidas.secoes[x.idServico] || []).shift() || '' : null)); // '' = item do pacote sem secao
    if (secoes.includes('')) return semSecao();
    return prox('escrita_c', [bvgReqItem(p, 0, { ...meta, secoes })], { k: 0, res: [], secoes });
  }
  if (meta.etapa === 'confere_canc') {
    const c = bvgConfereApagar(p, p.acao === 'cancelar' ? [d] : (d.itens || []), r0, cfg, termina);
    if (c.fim) return c.fim;
    // em cima da hora (revisao de 21/12, I2): a agenda relida agora tem de dar o mesmo caso (o unico na janela e no dia), como o toque
    // confere na hora de gravar; outro agendamento que os futuros nao traziam e nada e apagado
    const a = d.em_cima && bvEmCima(r0.body, bvAgoraSP((st.ctx || {}).agoraMs), cfg.cancelarDiretoMin);
    if (d.em_cima && !(a && bvgMesmaMarca(bvgMarcaRec(a), d))) return termina('falhou', { ok: false, code: 'agenda_mudou', orientacao: 'a agenda relida agora tem outro agendamento do cliente hoje ou perto desse horário, e nada foi cancelado: chame meus_agendamentos e siga a regra do pedido de cancelamento com mais de um agendamento (a lista deles, e cancelar só com a escolha)' }, { opcoes: {} });
    if (p.acao === 'cancelar_conjunto') return prox('escrita_c', [bvgReqItem(p, 0, meta)], { k: 0, res: [] });
    const del = bvgDel(d);
    return prox('escrita', [del], { w: del }); // w: a verificacao so repete este mesmo DELETE, ja conferido
  }
  if (meta.etapa === 'escrita_c') return bvgPassoConjunto(st, r0, cfg);
  if (meta.etapa === 'reval') {
    const livre = r0.status === 200 && r0.body && Array.isArray(r0.body.horarios) && bvgLivre(r0.body, resps[meta.idCliente ? 2 : 1]).cabe(d.hora);
    // Remarcar so a ocorrencia que o cliente confirmou (a serie repete o idAgenda; o PUT a acha pelo inicio original): com a agenda
    // relida e sem ela, nada e escrito. Leitura que falhou segue como antes. Limite: agenda com mais de 200 linhas pode dar falso ausente.
    const lida = p.acao === 'reagendar' && meta.idCliente && resps[1] && sucesso2xx(resps[1]) && Array.isArray(resps[1].body) ? resps[1].body : null;
    // Ocorrencia destacada da serie com idAgenda proprio (PROD, 17/11 a 08/12: o PUT com o id da serie voltou 200 sem sucesso): sem a
    // linha pelo id, vale a UNICA linha do mesmo inicio, barbeiro e servico; zero, duas ou mais, ou outro barbeiro/servico: nada e escrito.
    // O id novo vem so da agenda relida, nunca do modelo, e vale so para o PUT, a verificacao e a linha nova dos futuros (meta.destacada);
    // a marca da recusa, os futuros e os lembretes antigos seguem pelo id e inicio que o cliente confirmou (a proposta nao muda).
    const porId = lida ? bvMOcorrencia(lida, d.idAgenda, d.horaInicio) : null;
    const destacada = lida && !porId && d.idProfissionalAntigo ? bvMOcorrenciaOuInicio(lida, d.idAgenda, d.horaInicio, (x) => x.idAgenda && String(x.idProfissional) === String(d.idProfissionalAntigo) && String(x.idServico) === String(d.idServico)) || null : null;
    const achada = porId || destacada;
    // a linha achada e a confirmada so com o mesmo barbeiro e servico (a equipe pode ter trocado, p.ex. para o Jayme, entre o resumo e o sim)
    const mudou = achada && ((achada.idProfissional && d.idProfissionalAntigo && String(achada.idProfissional) !== String(d.idProfissionalAntigo)) || (achada.idServico && d.idServico && String(achada.idServico) !== String(d.idServico)));
    if (lida && (!achada || mudou)) {
      return termina('falhou', { ok: false, code: 'agendamento_nao_encontrado', orientacao: 'esse horário não está mais na agenda do cliente (pode ter sido cancelado ou alterado) e esta confirmação não remarcou nada: chame meus_agendamentos e confira com ele o que está marcado antes de dizer que algo mudou' }, { opcoes: {} });
    }
    // Novo toque depois de uma escrita que nao ficou registrada (execucao interrompida, resposta incerta): quem ocupa o horario e o
    // agendamento do proprio cliente. Termina como feito, sem segundo POST (a agenda do cliente e a linha de base, lida neste estagio).
    // Fora do toque (resumo + sim, M02 10/12): o horario ocupado pelo agendamento do proprio cliente (mesmo barbeiro e inicio; com o horario ocupado, QUALQUER servico:
    // o 174868 era de outro servico) nao e "tomado"; termina sem POST e sem reoferta. Servico e barbeiro da orientacao vem da agenda lida.
    const meu = p.acao === 'agendar' ? bvgNova(meta.direta || livre ? d : { ...d, pacote: true }, meta, (resps[1] || {}).body) : null;
    if (meu && meta.direta) return feita(meu.idAgenda, true);
    if (meu) {
      const sv = meu.descricaoServico || meu.servico || d.servico, br = String(meu.profissional || d.barbeiro || '').trim();
      return termina('falhou', { ok: false, code: 'ja_marcado', orientacao: `esse horário já está marcado para o cliente (${sv}${br ? ` com ${br}` : ''}): nada foi marcado de novo. Confirme com ele o que está na agenda (meus_agendamentos); se o pedido era para outra pessoa, busque outro horário ou barbeiro, senão não ofereça outro horário por causa disso` }, { opcoes: {} });
    }
    if (!livre) { // US1-4: horario tomado -> falhou + novas opcoes do mesmo dia
      const hs = r0.status === 200 && Array.isArray(r0.body && r0.body.horarios) ? r0.body.horarios.filter((x) => /^\d{2}:\d{2}$/.test(x)) : [];
      const of = bvMontarOferta('horario', hs.map((hh) => ({ rotulo: hh, valor: { data: d.data, hora: hh, idProfissional: d.idProfissional, apelido: d.barbeiro, idServico: d.idServico, servico: d.servico, preco: d.valor, ...(d.indicado ? { indicado: true } : {}), ...(p.acao === 'reagendar' ? { rec: bvgMarcaRec(d) } : {}) } })), cfg); // a reoferta do mesmo barbeiro guarda as marcas da proposta
      const { e, f } = r0.status === 200 ? { e: null, f: null } : err('horarios_livres', r0);
      return termina('falhou', { ok: false, code: 'horario_indisponivel', orientacao: 'esse horário não está mais livre; ofereça as novas opções', opcoes: of.itens.map((x) => ({ id: x.id, hora: x.valor.hora })) }, { opcoes: of, falha: f });
    }
    const outro = meta.direta ? semOutro(resps[1], d.data) : null;
    if (outro) return outro;
    if (p.acao === 'trocar_servico') { // o antigo sera apagado depois do novo: confere agora, na linha de base lida neste estagio
      const c = bvgConfereApagar(p, [d.antigo || {}], meta.idCliente ? resps[1] || { status: 0 } : null, cfg, termina);
      if (c.fim) return c.fim;
    }
    const base = resps[1] && sucesso2xx(resps[1]) && Array.isArray(resps[1].body) ? bvgNumAgenda(resps[1].body).map((a) => a.idAgenda) : null; // linha de base so de ids
    let secao = null;
    if (d.pacote && p.acao !== 'reagendar') { // a resposta do pacote vem depois das ocupacoes (bvgFase2)
      const lidas = lerSecoes([d.idServico], [resps[meta.idCliente ? 3 : 2]], d.data);
      if (lidas.fim) return lidas.fim;
      secao = lidas.secoes[d.idServico][0];
      if (!secao) return semSecao();
    }
    const dd = destacada ? { ...d, idAgenda: destacada.idAgenda, horaInicio: destacada.horaInicio } : d; // so o PUT
    const w = p.acao === 'reagendar'
      ? { m: 'PUT', path: `/agenda/${dd.idAgenda}`, body: { horaInicioOriginal: dd.horaInicio, horaInicioNovo: `${d.data}T${d.hora}:00`, idProfissional: meta.prof } }
      : { m: 'POST', path: '/agenda', body: bvgCorpoAgendar(d.idCliente, d, meta.prof, `bv-${String(p.id).slice(0, 8)}`, secao) };
    return prox('escrita', [w], { base, w, tent: 0, ...(destacada ? { destacada: { idAgenda: destacada.idAgenda } } : {}) });
  }
  if (meta.etapa === 'escrita' || meta.etapa === 'escrita2') {
    const op = meta.etapa === 'escrita2' ? 'cancelar_antigo' : p.acao;
    const repetida = (meta.tent || 0) > 0;
    const sucessoFim = () => {
      if (p.acao === 'trocar_servico' && meta.etapa === 'escrita') {
        return prox('escrita2', [bvgDel(d.antigo)], { novoId: (r0.body && r0.body.idAgenda) || null });
      }
      return feita(meta.etapa === 'escrita2' ? meta.novoId : (r0.body && r0.body.idAgenda), meta.verificada, repetida ? { falha: { motivo: 'graces|escrita_repetida', operacao: p.acao, code: 'REPETIDA', status: 0, trace: null } } : meta.destacada ? { falha: { motivo: 'reagendar|ocorrencia_destacada', operacao: p.acao, code: 'OCORRENCIA_DESTACADA', status: 0, trace: null } } : {});
    };
    if (ok) return sucessoFim();
    const { e, f } = err(op, r0);
    if (meta.etapa === 'escrita2') return termina('incerta', { ok: false, code: 'novo_criado_antigo_nao_cancelado', orientacao: 'o novo agendamento foi criado, mas não consegui cancelar o antigo; avise o cliente e peça para cancelar o antigo' }, { falha: f });
    if (!e.incerto) return termina('falhou', { ok: false, code: e.code, orientacao: e.orientacao }, { falha: f }, e.msg);
    const incerta = (fl) => termina('incerta', { ok: false, code: 'incerta', orientacao: 'a agenda não respondeu; não repita, use a contingência e confira com meus_agendamentos' }, { falha: { ...fl, motivo: 'graces|escrita_incerta' } });
    if (p.acao !== 'cancelar' && p.acao !== 'reagendar' && !meta.base) return incerta(f); // sem linha de base nao ha como comparar
    return prox('verifica', [bvgReqAgenda(meta.idCliente || d.idCliente)], { falhaEscrita: f });
  }
  if (meta.etapa === 'verifica') {
    const f = meta.falhaEscrita;
    const incerta = () => termina('incerta', { ok: false, code: 'incerta', orientacao: 'a agenda não respondeu; não repita, use a contingência e confira com meus_agendamentos' }, { falha: { ...f, motivo: 'graces|escrita_incerta' } });
    if (!sucesso2xx(r0) || !Array.isArray(r0.body)) return incerta(); // leitura falhou: nenhuma nova escrita
    if (bvgAplicada(p, meta.destacada ? { ...d, idAgenda: meta.destacada.idAgenda } : d, meta, r0.body)) {
      const novo = p.acao === 'agendar' || p.acao === 'trocar_servico' ? (bvgNova(d, meta, r0.body) || {}).idAgenda : null;
      if (p.acao === 'trocar_servico') return prox('escrita2', [bvgDel(d.antigo)], { novoId: novo || null });
      return feita(novo, true);
    }
    if ((meta.tent || 0) >= 1) return incerta(); // nunca uma terceira escrita
    return prox('escrita', [meta.w], { tent: 1 });
  }
  return termina('falhou', { ok: false, code: 'etapa_invalida', orientacao: 'não consegui concluir; tente de novo' });
}

// Parametros da query "Persistir" (so $1..$17; nenhum valor entra no texto do SQL).
// msg = { ativo, agora, cfg (mensagens.*), escrita: [digitos] | null }: sem `ativo` (PROD) nada e programado/cancelado.
// $15 = linhas a inserir (tipo, previsto_para, motivo 'ja_passou' quando nao programa), $16 = cancelamentos, $17 = lista de escrita
// (trava do TESTE; null fora do ambiente integracao = sem trava `fora_da_lista`).
function bvgMsgParams(e, msg) {
  const m = e.mensagens;
  if (!m || !msg || !msg.ativo) return [null, null, null];
  const linhas = [];
  for (const it of m.criar) {
    const dados = { servico: it.servico, barbeiro: it.barbeiro, fim: it.fim, ...(it.recorrente ? { recorrente: true } : {}), ...(it.nome ? { nome: it.nome } : {}) };
    const r = bvMProgramar({ inicio: it.inicio, fim: it.fim }, msg.agora, msg.cfg);
    const base = { idAgenda: it.idAgenda, idCliente: it.idCliente, idProfissional: it.idProfissional, inicio: it.inicio, dados };
    r.programar.forEach((x) => linhas.push({ ...base, tipo: x.tipo, previsto_para: x.previsto_para, motivo: null }));
    r.ignorar.forEach((x) => linhas.push({ ...base, tipo: x.tipo, previsto_para: x.previsto_para, motivo: x.motivo }));
  }
  return [JSON.stringify(linhas), JSON.stringify(m.cancelar), msg.escrita == null ? null : JSON.stringify(msg.escrita.map(String))];
}

function bvGParams(i, efeitos, msg) {
  const e = efeitos || {};
  const j = (x) => (x === undefined || x === null ? null : JSON.stringify(x));
  const n = e.proposta_nova, u = e.proposta_upd, f = e.falha;
  return [i.contato_id, j(e.opcoes), j(e.pedido), i.turno_id, n ? n.acao : null, n ? j(n.dados) : null,
    u ? u.id : '', u ? u.estado : (n && n.estado) || null, j(u ? u.resultado : n && n.resultado), // sem `u`, o estado e o da proposta que ja nasce encerrada (bvgFimDireta)
    f ? f.motivo : null, f ? f.operacao : null, f ? f.code : null, f ? f.status : null, f ? f.trace : null,
    ...bvgMsgParams(e, msg), e.contato && e.contato.como_conheceu ? String(e.contato.como_conheceu) : null];
}

if (typeof module !== 'undefined') module.exports = { bvgAbateu, bvgLivre, bvgReqsCliente, bvgEscolhaDoTurno, bvGNormalizar, bvGPlano, bvGPasso, bvgRotulosUnicos, bvGErro, bvGParams, bvgConfirmou, bvgCancelarSemSimAntes, bvgFalaConfirma, bvgChaveConfirma, bvgCabeloEBarba, BVG_PAR_BASE, BVG_PAR_PLURAL, bvgSemRetransferir, bvgFila, bvgRepartir, bvgConviteCliente, bvgConviteReqs, bvgConvite, bvgSecoes, BVG_ACOES, BVG_PEDIDO_FEITO, bvgProximosDias, bvgMsgs, bvgPessoas, bvgPessoasFalta };
