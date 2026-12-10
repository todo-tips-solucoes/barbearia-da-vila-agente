// Texto puro compartilhado por agente.js e mensagens.js. So `function` (declaracao repetida no mesmo Code node e inofensiva: o deploy
// expande a linha "BV:REQUIRE" dos dois arquivos). Nada de const/let aqui.
function bvNormalizarDescricao(s) { return String(s || '').normalize('NFKD').replace(/\p{M}/gu, ''); }
// FR-005: "2a vez" no nome do servico ("2ª/2º/2a/2o/2 vez"); a fonte do padrao e uma so, `flags` para quem precisa trocar.
function bvSegundaVezRe(flags) { return new RegExp('\\b2\\s*[ao\u00aa\u00ba\u00b0]?\\s*vez\\b', flags || 'i'); }
function bvSegundaVez(s) { return bvSegundaVezRe('i').test(bvNormalizarDescricao(s)); }
// O nome sem o sufixo, para texto que vai ao cliente ("corte adulto 2º vez" -> "corte adulto").
function bvSemSegundaVez(s) { return String(s == null ? '' : s).replace(new RegExp('\\s*' + bvSegundaVezRe('i').source, 'gi'), '').trim(); }
if (typeof module !== 'undefined') module.exports = { bvNormalizarDescricao, bvSegundaVezRe, bvSegundaVez, bvSemSegundaVez };
