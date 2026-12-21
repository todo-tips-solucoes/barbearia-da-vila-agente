// Texto puro compartilhado por agente.js e mensagens.js. So `function` (declaracao repetida no mesmo Code node e inofensiva: o deploy
// expande a linha "BV:REQUIRE" dos dois arquivos). Nada de const/let aqui.
function bvNormalizarDescricao(s) { return String(s || '').normalize('NFKD').replace(/\p{M}/gu, ''); }
// FR-005: "2a vez" no nome do servico ("2ª/2º/2a/2o/2 vez"); a fonte do padrao e uma so, `flags` para quem precisa trocar.
function bvSegundaVezRe(flags) { return new RegExp('\\b2\\s*[ao\u00aa\u00ba\u00b0]?\\s*vez\\b', flags || 'i'); }
function bvSegundaVez(s) { return bvSegundaVezRe('i').test(bvNormalizarDescricao(s)); }
// O nome sem o sufixo, para texto que vai ao cliente ("corte adulto 2º vez" -> "corte adulto").
function bvSemSegundaVez(s) {
  const r = new RegExp('\\s*' + bvSegundaVezRe('i').source, 'gi'), x = String(s == null ? '' : s).replace(r, '').trim();
  return bvSegundaVez(x) ? bvNormalizarDescricao(x).replace(r, '').trim() : x; // "2ᵃ vez", "２ª vez", "VÉZ": so a forma normalizada casa
}
// Cumprimento no inicio da mensagem; fonte unica do padrao (agente.js e bvSoSaudacao).
function bvSaudacaoRe() { return /^\s*(oi+e?|ol[aá]+|opa|salve|bom dia|boa tarde|boa noite|e aí|eai|fala|hey)(?=[\s,!.?]|$)/i; } // sem \b: ele nao fecha palavra depois de á/í
// A mensagem e so um cumprimento ("Bom dia tudo bem") ou um sinal sem conteudo (".", "?")?
function bvSoSaudacao(texto) {
  const re = bvSaudacaoRe();
  let t = String(texto || '').trim();
  if (!t || t.length > 60) return false;
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(t)) return true;
  let n = 0;
  while (re.test(t)) { t = t.replace(re, '').replace(/^[\s,!.?]+/, ''); n += 1; }
  return n > 0 && !t.replace(/tudo (?:bem|bom)|como vai|[^\p{L}\p{N}\p{Extended_Pictographic}]+/giu, ''); // emoji e conteudo ("Opa 👍" responde)
}
if (typeof module !== 'undefined') module.exports = { bvNormalizarDescricao, bvSegundaVezRe, bvSegundaVez, bvSemSegundaVez, bvSaudacaoRe, bvSoSaudacao };
