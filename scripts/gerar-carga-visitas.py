"""Carga das visitas do relatorio de comandas da Graces (clientes.xlsx) e plano dos envios do convite de volta.
A base propria so tem a agenda desde 16/11/2026; a carga da ao convite de quem lembrar antes disso (pedidos do owner, 02/12/2026).

Uso (da raiz): python3 -I scripts/gerar-carga-visitas.py clientes.xlsx [--incluir-equipe] [--desde AAAA-MM-DD] [--excluir ARQ] [--saida DIR]
                 ... --plano [--inicio AAAA-MM-DD] [--recusa F | --retorno-medido] [--anexar]
               python3 -I scripts/gerar-carga-visitas.py --autoteste
O periodo e o da linha "Periodo:" do proprio arquivo (toda data tem de estar dentro dele).
--desde: so entram visitas desse dia em diante. --excluir ARQ: um celular por linha, de quem a equipe ja chamou a mao (fica de fora).
Sem --incluir-equipe fica de fora quem teve a ultima visita com o barbeiro que so a equipe agenda (clausula petrea: o agente
nunca o mostra nem agenda; o toque em "Agendar horario" desse cliente viraria transferencia, combinacao nunca medida). Desde 16/12
(owner, decisao 2) vale a regra do agente (bvgMarcaEquipe): a ultima visita sem as linhas de corte de faixa de idade (bvServicoDeIdade,
regex lido de workflows/shared/agente.js), para o corte do filho com ele nao tirar o titular.
A regra do envio (dias_min, dias_max, teto, rampa, dias e horarios) vem de config/ambientes/producao.json desta arvore;
--dias-max, --rampa e --dias-sem-envio so sobrescrevem, para simular.
Sem --plano gera em relatorios/convite/ (fora do git: os dois primeiros tem celular e primeiro nome de cliente), ou em --saida DIR:
  carga-visitas-ensaio.sql   -> faz tudo e DESFAZ (ROLLBACK); so mostra as contagens
  carga-visitas.sql          -> grava (COMMIT); so roda no banco de PRODUCAO (trava no inicio)
  desfazer-carga-visitas.sql -> apaga as linhas da carga (os contatos ficam, sem efeito); convites ja enviados nao mudam
  acompanhar-convite.sql     -> so leitura: teto do dia pela rampa, enviados, falhas e descartes de hoje, a fila que falta
  recolocar-na-fila.sql      -> apaga convites descartados por engano (-v motivo=... -v dia=AAAA-MM-DD; so grava com -v gravar=1)
Os dois primeiros apagam, na mesma transacao, as linhas de carga anterior: cada arquivo novo e um superconjunto do anterior.
Com --plano nao gera SQL: simula os envios dia a dia pela regra do no `Reivindicar convite` (fila da visita mais antiga, teto
por dia com rampa, dias sem envio) e grava plano-envios.md (so contagens e datas; --anexar acrescenta o cenario ao arquivo).

Como a visita entra: uma linha em mensagens_agendadas por celular, tipo 'lembrete_hora', situacao 'cancelada', motivo
'carga_relatorio', sem agendamento_canal_id, `inicio` = dia da visita as 12:00. Com esses valores nenhuma outra consulta dos
workflows a enxerga (sincronizacao, confirmacao, alerta e contexto do agente pedem pendente/enviada, id do canal, inicio futuro
ou tipo lembrete_dia); so a base do `Reivindicar convite` a le. Quem decide o envio continua sendo a Graces, na hora.
Contato gemeo: o celular que ja tem no banco um contato com o mesmo numero sem o nono digito, ou com o mesmo numero gravado com
mascara, fica de fora (sem contato novo e sem visita): o convite sairia por um contato duplicado e o "Nao receber mais" se perderia.
shortcut: celular fora do padrao 55 + DDD + 9 + 8 digitos fica de fora (contado no resumo).
"""
import argparse
import collections
import datetime
import fractions
import json
import os
import re
import sys
import tempfile
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
import zoneinfo

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main", "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
CELULAR = r"55[1-9]\d9\d{8}"
SO_EQUIPE = "jayme"  # como o relatorio escreve o barbeiro de graces.barbeiros_humanos
with open(os.path.join(RAIZ, "workflows", "shared", "agente.js"), encoding="utf-8") as _f:
    _IDADE = re.search(r"const bvServicoDeIdade = \(nome\) => /(.+?)/\.test\(", _f.read())
assert _IDADE, "bvServicoDeIdade mudou de forma em workflows/shared/agente.js"
IDADE = re.compile(_IDADE.group(1))  # corte de faixa de idade: o vocabulario do agente, uma definicao so
# graces_agendamento_id = CHAVE + celular. O indice unico da tabela so vale para `pendente` (0010): rodar de novo nao duplica
# porque o SQL apaga a carga anterior antes de inserir e o insert ainda pede NOT EXISTS da chave.
CHAVE = "carga:"
LINHAS_DE_CARGA = f"graces_agendamento_id LIKE '{CHAVE}%' AND tipo = 'lembrete_hora' AND motivo = 'carga_relatorio'"
UM = datetime.timedelta(1)
HOJE = datetime.datetime.now(zoneinfo.ZoneInfo("America/Sao_Paulo")).date()  # o servidor roda em UTC; a regra do convite e no dia de Sao Paulo
SEMANA = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"]
PSQL = "\\set ON_ERROR_STOP on\n\\pset tuples_only off\n\\pset format aligned\n\\pset footer off"
GUARDA = "DO $g$ BEGIN IF current_database() NOT IN ({}) THEN RAISE EXCEPTION 'banco errado para este arquivo: %', current_database(); END IF; END $g$;"
OS_DOIS_BANCOS = "'barbearia_vila', 'barbearia_vila_teste'"
# Trechos copiados do no `Reivindicar convite` (workflows/bv-mensagens.json), com os parametros dele ($5 max_por_dia, $7 dias_min,
# $8 dias_max, $12 rampa). O autoteste trava a copia: se o no mudar um deles, falha, e este arquivo tem de acompanhar.
NO_BASE = ("base AS (SELECT m.contato_id, max(m.inicio) FILTER (WHERE m.inicio <= (SELECT sp FROM agora) AND coalesce(m.motivo, '') NOT IN ('orfa','reagendada','cancelada_agente')) AS visita, "
           "bool_or(m.inicio > (SELECT sp FROM agora) AND m.situacao IN ('pendente','enviada')) AS futuro FROM mensagens_agendadas m WHERE m.tipo IN ('lembrete_dia','lembrete_hora') "
           "AND m.inicio > (SELECT sp FROM agora) - make_interval(days => $8::int + 1) GROUP BY m.contato_id)")
NO_FAIXA = "b.visita::date BETWEEN (SELECT sp FROM agora)::date - $8::int AND (SELECT sp FROM agora)::date - $7::int"
NO_UM_POR_VISITA = "NOT EXISTS (SELECT 1 FROM mensagens_agendadas v WHERE v.contato_id = c.id AND v.tipo = 'convite_volta' AND v.inicio >= b.visita::date AND v.motivo IS DISTINCT FROM 'graces_falhou')"
NO_DIAS_COM_ENVIO = "(SELECT count(DISTINCT (d.enviada_em AT TIME ZONE 'America/Sao_Paulo')::date) FROM mensagens_agendadas d WHERE d.tipo = 'convite_volta' AND d.enviada_em < date_trunc('day', sp) AT TIME ZONE 'America/Sao_Paulo')"
NO_CONTAM_NO_TETO = "(SELECT count(*) FROM mensagens_agendadas e WHERE e.tipo = 'convite_volta' AND CASE e.situacao WHEN 'falhou' THEN e.criado_em ELSE e.enviada_em END >= date_trunc('day', sp) AT TIME ZONE 'America/Sao_Paulo')"
NO_TETO = f"COALESCE((string_to_array($12::text, ',')::int[])[1 + {NO_DIAS_COM_ENVIO}::int], $5::int)"
RECOLOCAVEIS = ("sem_visita", "sem_cadastro", "varios_cadastros", "visita_antiga", "voltou", "tem_horario")  # situacao 'cancelada'; mais 'falhou' com motivo 'envio'


def config(dias_max=None, rampa=None, dias_sem_envio=None):
    """O bloco `convite` de producao.json desta arvore; os argumentos so sobrescrevem (simulacao)."""
    with open(os.path.join(RAIZ, "config", "ambientes", "producao.json"), encoding="utf-8") as f:
        c = json.load(f)["convite"]
    c["dias_sem_envio"] = {datetime.date.fromisoformat(d) for d in c["dias_sem_envio"]}
    return {**c, **{k: v for k, v in (("dias_max", dias_max), ("rampa", rampa), ("dias_sem_envio", dias_sem_envio)) if v is not None}}


def com_valores(trecho, cfg):
    """Troca os parametros do no pelos valores da configuracao."""
    for de, para in (("$5::int", cfg["max_por_dia"]), ("$7::int", cfg["dias_min"]), ("$8::int", cfg["dias_max"]), ("$12::text", "'%s'::text" % ",".join(map(str, cfg["rampa"])))):
        trecho = trecho.replace(de, str(para))
    assert not re.search(r"\$\d", trecho), "sobrou parametro do no sem valor"
    return trecho


def ler_excluir(caminho):
    """Um celular por linha (mascara aceita). Linha que nao e celular para tudo, sem mostrar o conteudo."""
    tels = set()
    with open(caminho, encoding="utf-8") as f:
        for n, l in enumerate(f, 1):
            tel = re.sub(r"\D", "", l)
            if l.strip() and not re.fullmatch(CELULAR, tel): sys.exit(f"--excluir: a linha {n} nao e um celular no padrao 55 + DDD + 9 + 8 digitos")
            if tel: tels.add(tel)
    return frozenset(tels)


def ler_xlsx(caminho):
    z = zipfile.ZipFile(caminho)
    ss = ["".join(t.text or "" for t in si.iter("{%s}t" % N["m"])) for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", N)]
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    sh = ET.fromstring(z.read("xl/workbook.xml")).find("m:sheets", N)[0]
    alvo = rels[sh.get("{%s}id" % N["r"])].lstrip("/")
    linhas = []
    for row in ET.fromstring(z.read(alvo if alvo.startswith("xl/") else "xl/" + alvo)).iter("{%s}row" % N["m"]):
        l = []
        for c in row.findall("m:c", N):
            i = 0
            for ch in re.match(r"[A-Z]+", c.get("r")).group(0): i = i * 26 + ord(ch) - 64
            while len(l) < i: l.append(None)
            v = c.find("m:v", N)
            l[i - 1] = ss[int(v.text)] if c.get("t") == "s" and v is not None else (v.text if v is not None else None)
        linhas.append(l)
    return linhas


def visitas(linhas, incluir_equipe=False, desde=None, excluir=frozenset()):
    """-> ([{tel, dia, nome}] com a ultima visita de cada celular valido, resumo em contagens, {tel: dias de visita} de todos os validos)."""
    cab = next(i for i, l in enumerate(linhas) if "Data comanda" in l and "Celular" in l)
    ix = {c: i for i, c in enumerate(linhas[cab])}
    de, ate = (datetime.datetime.strptime(str(x)[:10], "%d/%m/%Y").date() for x in next(l for l in linhas[:cab] if l and str(l[0] or "").startswith("Período"))[1:3])
    ult, adulto, todas, fora, fora_do_periodo = {}, {}, collections.defaultdict(set), collections.Counter(), 0
    for l in linhas[cab + 1:]:
        l = l + [None] * (len(ix) - len(l))
        tel = re.sub(r"\D", "", str(l[ix["Celular"]] or ""))
        if not re.fullmatch(CELULAR, tel): fora["celular_fora_do_padrao"] += 1; continue
        try: dia = datetime.datetime.strptime(str(l[ix["Data comanda"]])[:10], "%d/%m/%Y").date()
        except ValueError: fora["data_invalida"] += 1; continue
        fora_do_periodo += not de <= dia <= ate
        todas[tel].add(dia)
        nome = (re.sub(r"[^\w' -]", " ", str(l[ix["Cliente"]] or "")).split() or [""])[0][:40]  # so o primeiro nome (LGPD: o minimo)
        if tel not in ult or dia > ult[tel]["dia"]: ult[tel] = {"tel": tel, "dia": dia, "nome": nome}
        serv = "".join(c for c in unicodedata.normalize("NFKD", str(l[ix["Serviço/Produto"]] or "")) if not unicodedata.combining(c)).lower()
        if IDADE.search(serv): continue  # so a ultima visita de adulto marca o cliente do barbeiro da equipe (a visita = o dia)
        prof = str(l[ix["Profissional"]] or "").strip().lower()
        if tel not in adulto or dia > adulto[tel]["dia"]: adulto[tel] = {"dia": dia, "profs": {prof}}
        elif dia == adulto[tel]["dia"]: adulto[tel]["profs"].add(prof)
    assert not fora_do_periodo, f"{fora_do_periodo} linhas com data fora do Periodo do cabecalho ({de} a {ate})"
    if not incluir_equipe:
        dele = {t for t in ult if SO_EQUIPE in adulto.get(t, {}).get("profs", ())}
        fora["ultima_visita_com_barbeiro_so_da_equipe"] = len(dele)
        # se o relatorio mudar o rotulo do profissional, ninguem ficaria de fora em silencio
        assert dele, f"nenhuma ultima visita com o barbeiro da equipe ('{SO_EQUIPE}'): o relatorio mudou o rotulo do profissional?"
        ult = {t: v for t, v in ult.items() if t not in dele}
    if desde:
        fora["visita_antes_de_" + desde.isoformat()] = sum(v["dia"] < desde for v in ult.values())
        ult = {t: v for t, v in ult.items() if v["dia"] >= desde}
    if excluir:
        fora["ja_convidado_pela_equipe"] = sum(t in excluir for t in ult)
        fora["da_lista_de_excluir_fora_da_planilha"] = len(excluir - set(todas))
        ult = {t: v for t, v in ult.items() if t not in excluir}
    vs = sorted(({k: v[k] for k in ("tel", "dia", "nome")} for v in ult.values()), key=lambda v: (v["dia"], v["tel"]))
    assert vs and len({v["tel"] for v in vs}) == len(vs)
    return vs, {"periodo": f"{de} a {ate}", "linhas": len(linhas) - cab - 1, "celulares": len(vs), **fora}, todas


def fila_atrasada(cfg):
    """A fila de hoje pela regra do no: `base`, a faixa de dias e o "um convite por visita" sao os trechos dele."""
    return com_valores(f"""WITH agora AS (SELECT now() AT TIME ZONE 'America/Sao_Paulo' AS sp),
{NO_BASE},
fila AS (SELECT b.visita::date AS visita, b.futuro FROM base b JOIN contatos c ON c.id = b.contato_id WHERE {NO_FAIXA} AND {NO_UM_POR_VISITA})
SELECT (SELECT count(*) FROM base b WHERE {NO_FAIXA}) AS ultima_visita_ha_{cfg['dias_min']}_a_{cfg['dias_max']}_dias, count(*) AS fila_atrasada_sem_convite,
       count(*) FILTER (WHERE visita < (SELECT sp FROM agora)::date - $7::int) AS fila_atrasada_com_mais_de_{cfg['dias_min']}_dias,
       count(*) FILTER (WHERE NOT futuro) AS da_fila_sem_horario_futuro_na_base, min(visita) AS visita_mais_antiga, max(visita) AS visita_mais_nova
FROM fila;""", cfg)


def sql(vs, gravar, periodo, cfg):
    carga = json.dumps([{**v, "dia": v["dia"].isoformat()} for v in vs], ensure_ascii=False)
    assert "$carga$" not in carga
    dias_min, dias_max = cfg["dias_min"], cfg["dias_max"]
    return f"""-- Carga das visitas do relatorio de comandas da Graces ({periodo}). {'GRAVA (COMMIT): so no banco de PRODUCAO.' if gravar else 'ENSAIO: desfaz tudo no fim (ROLLBACK).'}
-- Gerado por scripts/gerar-carga-visitas.py em {HOJE.isoformat()}. A saida so tem contagens e datas.
{PSQL}
BEGIN;
{GUARDA.format("'barbearia_vila'" if gravar else OS_DOIS_BANCOS)}
-- planilha = tudo o que veio; carga = o que entra. A unica definicao de contato gemeo e a destas duas colunas.
CREATE TEMP TABLE planilha ON COMMIT DROP AS
WITH d AS (SELECT telefone, regexp_replace(telefone, '\\D', '', 'g') AS digitos FROM contatos)
SELECT x.*, EXISTS (SELECT 1 FROM d WHERE d.digitos = left(x.tel, 4) || right(x.tel, 8)) AS gemeo_sem_nono,
       EXISTS (SELECT 1 FROM d WHERE d.digitos = x.tel AND d.telefone <> x.tel) AS gemeo_com_mascara
FROM jsonb_to_recordset($carga${carga}$carga$::jsonb) AS x(tel text, dia date, nome text);
CREATE TEMP TABLE carga ON COMMIT DROP AS SELECT tel, dia, nome FROM planilha WHERE NOT gemeo_sem_nono AND NOT gemeo_com_mascara;

\\echo
\\echo == 0. Carga anterior apagada (o arquivo novo e um superconjunto; convites ja enviados nao mudam)
WITH d AS (DELETE FROM mensagens_agendadas WHERE {LINHAS_DE_CARGA} RETURNING 1) SELECT count(*) AS linhas_de_carga_anterior_apagadas FROM d;

\\echo
\\echo == 1. A carga e o que ja existe no banco (antes de gravar). Fora por contato gemeo: nao cria contato nem grava a visita
SELECT (SELECT count(*) FROM planilha) AS visitas_na_planilha,
       (SELECT count(*) FROM planilha WHERE gemeo_sem_nono) AS fora_por_gemeo_sem_o_nono_digito,
       (SELECT count(*) FROM planilha WHERE gemeo_com_mascara) AS fora_por_contato_gravado_com_mascara,
       count(*) AS visitas_na_carga, min(dia) AS primeira, max(dia) AS ultima,
       (SELECT count(*) FROM carga g JOIN contatos c ON c.telefone = g.tel) AS contatos_ja_existentes,
       (SELECT count(*) FROM carga g WHERE NOT EXISTS (SELECT 1 FROM contatos c WHERE c.telefone = g.tel)) AS contatos_a_criar,
       (SELECT count(*) FROM carga g JOIN contatos c ON c.telefone = g.tel WHERE EXISTS (SELECT 1 FROM mensagens_agendadas m WHERE m.contato_id = c.id AND m.tipo IN ('lembrete_dia','lembrete_hora') AND m.inicio::date >= g.dia AND m.inicio <= now() AT TIME ZONE 'America/Sao_Paulo' AND coalesce(m.motivo, '') NOT IN ('orfa','reagendada','cancelada_agente'))) AS ja_tinham_visita_igual_ou_mais_nova_na_base
FROM carga;

INSERT INTO contatos (telefone) SELECT tel FROM carga ON CONFLICT (telefone) DO NOTHING;
INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, motivo, inicio, dados)
SELECT c.id, 'lembrete_hora', (g.dia + time '12:00') AT TIME ZONE 'America/Sao_Paulo', '{CHAVE}' || g.tel, 'cancelada', 'carga_relatorio', g.dia + time '12:00', jsonb_build_object('nome', g.nome)
FROM carga g JOIN contatos c ON c.telefone = g.tel
WHERE NOT EXISTS (SELECT 1 FROM mensagens_agendadas m WHERE m.graces_agendamento_id = '{CHAVE}' || g.tel);

\\echo
\\echo == 2. Depois da carga
SELECT (SELECT count(*) FROM mensagens_agendadas WHERE graces_agendamento_id LIKE '{CHAVE}%') AS linhas_da_carga,
       (SELECT count(*) FROM mensagens_agendadas WHERE graces_agendamento_id LIKE '{CHAVE}%' AND NOT (tipo = 'lembrete_hora' AND situacao = 'cancelada' AND motivo = 'carga_relatorio' AND agendamento_canal_id IS NULL AND reservada_em IS NULL AND enviada_em IS NULL AND inicio < now() AT TIME ZONE 'America/Sao_Paulo')) AS linhas_fora_do_esperado,
       (SELECT count(*) FROM contatos) AS contatos_no_banco;

\\echo
\\echo == 3. Fila atrasada hoje, ja com a carga: contatos (carga + agenda) com a ultima visita ha {dias_min} a {dias_max} dias e sem convite para ela
\\echo    (estado de hoje; o no ainda tira quem pediu para parar, esta com a equipe ou conversou ha pouco, e a Graces tira quem voltou ou tem horario)
{fila_atrasada(cfg)}

{'COMMIT' if gravar else 'ROLLBACK'};
\\echo
\\echo {'GRAVADO.' if gravar else 'ENSAIO: nada foi gravado.'}
"""


DESFAZER = f"""-- Desfaz a carga das visitas do relatorio de comandas: apaga so as linhas da carga. Contatos criados ficam (sem efeito); convites ja enviados nao mudam.
{PSQL}
BEGIN;
{GUARDA.format(OS_DOIS_BANCOS)}
WITH d AS (DELETE FROM mensagens_agendadas WHERE {LINHAS_DE_CARGA} RETURNING 1)
SELECT (SELECT count(*) FROM d) AS linhas_apagadas, (SELECT count(*) FROM mensagens_agendadas WHERE tipo = 'convite_volta') AS convites_ja_gravados_que_ficam;
COMMIT;
"""


def acompanhar(cfg):
    """So leitura, para o owner rodar em PRODUCAO: o dia de hoje pela regra do no (teto pela rampa), a fila que falta e o historico."""
    hoje = "date_trunc('day', sp) AT TIME ZONE 'America/Sao_Paulo'"
    do_convite = "FROM mensagens_agendadas e WHERE e.tipo = 'convite_volta'"
    return f"""-- Convite de volta: acompanhamento em PRODUCAO. Regra: ultima visita ha {cfg['dias_min']} a {cfg['dias_max']} dias, teto de {cfg['max_por_dia']} por dia com rampa {cfg['rampa']}.
-- So leitura (BEGIN READ ONLY ... ROLLBACK), sem objeto temporario. A saida tem SO contagens e datas: nenhum nome, telefone ou id.
-- Gerado em {HOJE.isoformat()} por scripts/gerar-carga-visitas.py com os valores de config/ambientes/producao.json; o teto e a fila usam os trechos do no `Reivindicar convite`.
-- Rodar no banco de PRODUCAO (barbearia_vila), pelo owner:  python3 -I scripts/_vps.py psql barbearia_vila < este-arquivo.sql
\\pset tuples_only off
\\pset format aligned
\\pset footer off
\\timing on
BEGIN READ ONLY;

\\echo
\\echo == 1. Hoje: o teto do dia pela rampa (nos primeiros dias com envio: {', '.join(map(str, cfg['rampa'])) or 'sem rampa'}; depois {cfg['max_por_dia']}), o que ja saiu, o disjuntor da ultima hora e linha parada
\\echo    dias_anteriores_com_envio decide o degrau da rampa; o envio do dia para quando contam_no_teto_hoje (enviados + falhas de hoje) chega em teto_de_hoje
\\echo    falhas_hoje = o canal recusou ou a rodada caiu no meio; descartes_hoje = a decisao foi nao enviar (nao gasta o teto)
WITH agora AS (SELECT now() AT TIME ZONE 'America/Sao_Paulo' AS sp)
SELECT to_char(sp, 'DD/MM HH24:MI') AS agora_sp,
       extract(isodow FROM sp)::int = ANY(string_to_array('{','.join(map(str, cfg['dias_semana']))}', ',')::int[]) AND to_char(sp, 'YYYY-MM-DD') <> ALL(string_to_array('{','.join(sorted(d.isoformat() for d in cfg['dias_sem_envio']))}', ',')) AS hoje_tem_envio,
       {NO_DIAS_COM_ENVIO} AS dias_anteriores_com_envio,
       {com_valores(NO_TETO, cfg)} AS teto_de_hoje,
       {NO_CONTAM_NO_TETO} AS contam_no_teto_hoje,
       (SELECT count(*) {do_convite} AND e.enviada_em >= {hoje}) AS enviados_hoje,
       (SELECT count(*) {do_convite} AND e.situacao = 'falhou' AND e.criado_em >= {hoje}) AS falhas_hoje,
       (SELECT count(*) {do_convite} AND e.situacao = 'cancelada' AND e.criado_em >= {hoje}) AS descartes_hoje,
       (SELECT count(*) FROM falhas_agente f WHERE f.motivo = 'mensagem|convite_falhou' AND f.criado_em > now() - interval '1 hour') AS falhas_de_envio_1h,
       (SELECT count(*) {do_convite} AND e.criado_em > now() - interval '1 hour' AND (e.situacao = 'pendente' OR e.motivo = 'graces_falhou')) AS graces_falhou_ou_pendente_1h,
       {cfg['falhas_max_hora']} AS disjuntor_para_com,
       (SELECT count(*) {do_convite} AND e.situacao = 'pendente' AND e.reservada_em < now() - interval '15 minutes') AS pendentes_paradas_ha_15_min
FROM agora;

\\echo
\\echo == 2. Hoje, por desfecho. enviada = saiu; cancelada = nao saiu, com o motivo da decisao; falhou/envio = o canal recusou; falhou/incerto = a rodada caiu no meio (pode ter saido; nao e reenviado)
\\echo    motivos do descarte: tem_horario, voltou, visita_antiga, sem_visita, sem_cadastro, varios_cadastros, graces_falhou (tenta de novo); parou = recebeu e pediu para nao receber mais
WITH agora AS (SELECT now() AT TIME ZONE 'America/Sao_Paulo' AS sp)
SELECT e.situacao, coalesce(e.motivo, '-') AS motivo, count(*) AS convites
{do_convite} AND e.criado_em >= (SELECT {hoje} FROM agora)
GROUP BY e.situacao, e.motivo ORDER BY convites DESC;

\\echo
\\echo == 3. A fila que falta: contatos com a ultima visita ha {cfg['dias_min']} a {cfg['dias_max']} dias e sem convite para ela (o no ainda tira quem pediu para parar,
\\echo    esta com a equipe ou conversou ha pouco, e a Graces tira quem voltou ou tem horario). A visita mais antiga mostra o atraso.
\\echo    em dia = fila_atrasada_com_mais_de_{cfg['dias_min']}_dias igual a zero no fim do dia
{fila_atrasada(cfg)}

\\echo
\\echo == 4. Convites por dia e desfecho (ultimos 14 dias)
SELECT to_char((criado_em AT TIME ZONE 'America/Sao_Paulo')::date, 'DD/MM/YYYY') AS dia, situacao, coalesce(motivo, '-') AS motivo, count(*) AS convites,
       count(*) FILTER (WHERE (dados->>'sessoes')::int > 0) AS com_frase_do_pacote
FROM mensagens_agendadas
WHERE tipo = 'convite_volta' AND criado_em > now() - interval '14 days'
GROUP BY (criado_em AT TIME ZONE 'America/Sao_Paulo')::date, situacao, motivo ORDER BY (criado_em AT TIME ZONE 'America/Sao_Paulo')::date DESC, convites DESC;

\\echo
\\echo == 5. Falhas de envio do convite (ultimos 14 dias), por dia e codigo
SELECT to_char((criado_em AT TIME ZONE 'America/Sao_Paulo')::date, 'DD/MM/YYYY') AS dia, code, status_http, count(*) AS falhas
FROM falhas_agente WHERE motivo = 'mensagem|convite_falhou' AND criado_em > now() - interval '14 days'
GROUP BY (criado_em AT TIME ZONE 'America/Sao_Paulo')::date, code, status_http ORDER BY (criado_em AT TIME ZONE 'America/Sao_Paulo')::date DESC;

\\echo
\\echo == 6. O que aconteceu depois do convite enviado (ultimos 30 dias): quem respondeu em ate 3 dias, quem pediu para parar, quem marcou horario depois
SELECT count(*) AS enviados,
       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM mensagens x WHERE x.contato_id = m.contato_id AND x.direcao = 'entrada' AND x.criado_em > m.enviada_em AND x.criado_em <= m.enviada_em + interval '3 days')) AS responderam,
       count(*) FILTER (WHERE m.motivo = 'parou') AS pediram_para_parar,
       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM mensagens_agendadas a WHERE a.contato_id = m.contato_id AND a.tipo IN ('lembrete_dia','lembrete_hora') AND a.criado_em > m.enviada_em AND a.inicio > m.enviada_em AT TIME ZONE 'America/Sao_Paulo' AND coalesce(a.motivo, '') NOT IN ('orfa','reagendada','cancelada_agente'))) AS com_horario_marcado_depois,
       count(*) FILTER (WHERE EXISTS (SELECT 1 FROM handoffs h WHERE h.contato_id = m.contato_id AND h.iniciado_em > m.enviada_em AND h.iniciado_em <= m.enviada_em + interval '3 days')) AS foram_para_a_equipe
FROM mensagens_agendadas m WHERE m.tipo = 'convite_volta' AND m.situacao = 'enviada' AND m.enviada_em > now() - interval '30 days';

\\echo
\\echo == 7. Visitas com mais de uma linha de convite (ultimos 30 dias). O esperado e 0 ou perto disso: a leitura da Graces que falhou tenta de novo e
\\echo    deixa uma linha por tentativa (graces_falhou). Mais de uma linha que NAO seja graces_falhou na mesma visita seria reenvio: tem de ser 0.
SELECT count(*) AS visitas_com_convite,
       count(*) FILTER (WHERE linhas > 1) AS com_mais_de_uma_linha,
       count(*) FILTER (WHERE fora_graces_falhou > 1) AS com_mais_de_uma_que_nao_e_graces_falhou,
       count(*) FILTER (WHERE enviadas > 1) AS com_mais_de_um_envio,
       count(*) FILTER (WHERE incertas > 0) AS com_envio_incerto,
       COALESCE(max(linhas), 0) AS maximo_de_linhas_numa_visita
FROM (SELECT count(*) AS linhas, count(*) FILTER (WHERE motivo IS DISTINCT FROM 'graces_falhou') AS fora_graces_falhou,
             count(*) FILTER (WHERE situacao = 'enviada') AS enviadas, count(*) FILTER (WHERE motivo = 'incerto') AS incertas
      FROM mensagens_agendadas WHERE tipo = 'convite_volta' AND criado_em > now() - interval '30 days' GROUP BY contato_id, inicio::date) v;
ROLLBACK;
"""


_LISTA = ", ".join(f"'{m}'" for m in RECOLOCAVEIS)
_DO_DIA = "tipo = 'convite_volta' AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date = :'dia'::date"
RECOLOCAR = f"""-- Convite de volta: recoloca na fila quem foi descartado por engano. Apaga as linhas `convite_volta` de UM motivo, criadas em UM dia
-- (dia de Sao Paulo); sem a linha, o cliente volta a ser candidato na proxima avaliacao. So apaga situacao 'cancelada' com motivo
-- {', '.join(RECOLOCAVEIS)}, ou situacao 'falhou' com motivo envio.
-- NUNCA apaga convite enviado, pedido de nao receber mais (parou) nem envio incerto (pode ter saido): esses ficam, o cliente nao recebe de novo.
-- Uso (termina em ROLLBACK; so grava com gravar=1):
--   psql -v motivo=voltou -v dia=2026-12-04 [-v gravar=1] -f recolocar-na-fila.sql
--   ou, pelo acesso do projeto:  {{ printf '\\\\set motivo voltou\\n\\\\set dia 2026-12-04\\n'; cat recolocar-na-fila.sql; }} | python3 -I scripts/_vps.py psql <banco>
-- Gerado por scripts/gerar-carga-visitas.py. A saida so tem contagens.
{PSQL}
\\if :{{?motivo}}
\\else
  \\echo falta a variavel motivo
  \\quit
\\endif
\\if :{{?dia}}
\\else
  \\echo falta a variavel dia (AAAA-MM-DD)
  \\quit
\\endif
\\if :{{?gravar}}
\\else
  \\set gravar 0
\\endif
SELECT :'motivo' IN ({_LISTA}, 'envio') AS motivo_aceito, :'gravar' = '1' AS vai_gravar \\gset
\\if :motivo_aceito
\\else
  \\echo motivo recusado: so {', '.join(RECOLOCAVEIS)}, envio
  \\quit
\\endif
BEGIN;
{GUARDA.format(OS_DOIS_BANCOS)}

\\echo
\\echo == 1. Convites criados no dia, por desfecho (antes)
SELECT situacao, coalesce(motivo, '-') AS motivo, count(*) AS convites FROM mensagens_agendadas WHERE {_DO_DIA} GROUP BY situacao, motivo ORDER BY situacao, motivo;

\\echo
\\echo == 2. Apagadas (voltam para a fila)
WITH d AS (DELETE FROM mensagens_agendadas WHERE {_DO_DIA} AND motivo = :'motivo'
           AND ((situacao = 'cancelada' AND motivo IN ({_LISTA})) OR (situacao = 'falhou' AND motivo = 'envio')) RETURNING 1)
SELECT count(*) AS linhas_apagadas FROM d;

\\echo
\\echo == 3. Convites criados no dia, por desfecho (depois)
SELECT situacao, coalesce(motivo, '-') AS motivo, count(*) AS convites FROM mensagens_agendadas WHERE {_DO_DIA} GROUP BY situacao, motivo ORDER BY situacao, motivo;

\\if :vai_gravar
  COMMIT;
  \\echo GRAVADO.
\\else
  ROLLBACK;
  \\echo ENSAIO: nada foi apagado. Para gravar, repita com gravar=1.
\\endif
"""


def plano(por_dia, inicio, cfg, recusa=0, extra=5):
    """Simula os envios pela regra do no. por_dia: {dia da ultima visita: contatos}; -> uma linha por dia de envio (contagens e datas).
    Vai ate `extra` dias de envio depois do primeiro em que a fila termina zerada (ou ate nao sobrar visita que ainda possa entrar).
    Recusa da Graces: fracao fixa das avaliacoes, repartida por igual (sem sorteio, para o plano sair sempre o mesmo)."""
    envia = lambda d: d.isoweekday() in cfg["dias_semana"] and d not in cfg["dias_sem_envio"]
    minutos = lambda s: int(s[:2]) * 60 + int(s[3:])
    avaliacoes = (minutos(cfg["hora_fim"]) - minutos(cfg["hora_inicio"])) // cfg["intervalo_min"]
    recusa = fractions.Fraction(recusa)
    assert cfg["dias_semana"] and 0 <= recusa < 1 and por_dia
    resta, acc, com_envio, faltam, saida, d = dict(por_dia), 0, 0, None, [], inicio  # resta: visita -> contatos ainda sem convite
    while faltam != 0 and d <= max(por_dia) + UM * cfg["dias_max"]:
        if not envia(d): d += UM; continue
        anterior = d - UM
        while not envia(anterior): anterior -= UM
        venceram = sum(resta.pop(v) for v in [v for v in resta if (d - v).days > cfg["dias_max"]])
        fila = sorted(v for v in resta if (d - v).days >= cfg["dias_min"])  # a visita mais antiga primeiro
        no_comeco = sum(resta[v] for v in fila)
        entram = sum(resta[v] for v in fila if (anterior - v).days < cfg["dias_min"])
        teto = cfg["rampa"][com_envio] if com_envio < len(cfg["rampa"]) else cfg["max_por_dia"]
        enviados = recusados = 0
        for _ in range(avaliacoes):  # um candidato por avaliacao; a recusada gasta a avaliacao e nao conta no teto
            if enviados >= teto or not fila: break
            acc += recusa
            if acc >= 1: acc -= 1; recusados += 1
            else: enviados += 1
            resta[fila[0]] -= 1
            if not resta[fila[0]]: del resta[fila.pop(0)]
        com_envio += enviados > 0
        no_fim = no_comeco - enviados - recusados
        saida.append({"data": d, "teto": teto, "no_comeco": no_comeco, "entram": entram, "enviados": enviados, "recusados": recusados, "venceram": venceram,
                      "no_fim": no_fim, "atraso": (d - fila[0]).days if fila else None, "em_dia": faltam is None and no_fim == 0,
                      "alem": d > max(por_dia) + UM * cfg["dias_min"]})  # alem: a planilha ja nao tem quem entre; o dia nao vale como previsao
        faltam = extra if saida[-1]["em_dia"] else faltam and faltam - 1
        d += UM
    return saida


def retorno_medido(todas, ate, dias_min):
    """Quem cortou ha menos de dias_min dias do fim da planilha (`ate`) ainda pode voltar antes de entrar na fila. Mede na propria
    planilha: das visitas com dias_min dias de acompanhamento, quantas tiveram nova visita em ate dias_min dias, e em que dia.
    -> (fica(dia da visita) = fracao esperada que NAO volta ate completar dias_min, dado que nao voltou ate `ate`; visitas medidas; retornos)."""
    medidas, volta_em = 0, collections.Counter()
    for dias in todas.values():
        dias = sorted(dias)
        for d, proxima in zip(dias, dias[1:] + [None]):
            if (ate - d).days < dias_min: continue
            medidas += 1
            if proxima and (proxima - d).days <= dias_min: volta_em[(proxima - d).days] += 1

    def fica(visita):
        k = (ate - visita).days  # dias ja observados sem retorno
        ainda_nao_voltou = medidas - sum(n for g, n in volta_em.items() if g <= k)
        return 1 if k >= dias_min or not ainda_nao_voltou else 1 - sum(n for g, n in volta_em.items() if g > k) / ainda_nao_voltou
    return fica, medidas, sum(volta_em.values())


def descontar(por_dia, fica):
    """por_dia com cada dia multiplicado por fica(dia), arredondando pelo acumulado (o total nao se perde no arredondamento)."""
    saida, acumulado, ja = {}, 0, 0
    for d, n in sorted(por_dia.items()):
        acumulado += n * fica(d)
        saida[d] = round(acumulado) - ja
        ja += saida[d]
    return {d: n for d, n in saida.items() if n}


COMO_LER = """# Convite de volta: plano dos envios

Cada tabela é uma simulação, dia a dia, de como a fila de convites atrasados é escoada até ficar em dia. Só há contagens e datas.

**Como ler.** Cada linha é um dia em que o convite sai (terça a sábado, das 10h às 18h, um cliente avaliado a cada 5 minutos;
domingo, segunda e os dias sem envio não aparecem). **Teto** é o máximo de convites do dia (começa menor e sobe: é a rampa).
**Na fila no começo** são os clientes com o último corte há 30 a 60 dias e ainda sem convite; **Entraram** são os que completaram
30 dias desde o dia de envio anterior (já estão dentro de "Na fila no começo"). **Enviados** sai sempre de quem cortou há mais tempo.
**Recusados** são os que a Graces tira na hora (já voltou, tem horário marcado ou não tem cadastro): saem da fila sem gastar o teto.
**Passaram de 60 dias** são os que saíram da janela sem receber. **Fila no fim** é o que sobra para o dia seguinte, e **Atraso do
mais antigo** é há quantos dias cortou o cliente mais antigo que sobrou. **EM DIA** marca o primeiro dia em que a fila termina zerada:
daí em diante só saem os que completam 30 dias no dia.

**Por que o plano é pessimista.** A planilha vai só até a data final do período: quem cortou nas últimas semanas e ainda vai voltar
ou marcar horário aparece aqui como candidato futuro, mas na prática a Graces o tira na hora (é o que os cenários com recusa imitam).
A simulação também não desconta quem pediu para não receber, quem está com a equipe ou quem conversou com o agente nos últimos dias.
Pelo outro lado, depois de 30 dias do fim da planilha a coluna "Entraram" zera só porque a planilha acabou: na vida real continuam
entrando os clientes de cada dia. Essas linhas vêm marcadas com "(além da planilha)" e não valem como previsão.

**A recusa da Graces ainda não foi medida.** Os cenários com recusa de 0% e de 30% são só as duas pontas de uma suposição: ninguém
sabe ainda qual é a taxa real. O primeiro dia de envio vai medi-la (o arquivo `acompanhar-convite.sql` mostra os descartes do dia por
motivo), e aí o plano deve ser refeito com o número medido. O cenário "retorno medido" não usa essa suposição: ele desconta das
entradas quem costuma voltar antes de completar 30 dias, pela taxa que a própria planilha mostra.
"""


def plano_md(linhas, titulo):
    """O cenario em Markdown (cabecalho com o resumo e a tabela)."""
    br = lambda d: d.strftime("%d/%m/%Y")
    em_dia = next((l for l in linhas if l["em_dia"]), None)
    ate = linhas[:linhas.index(em_dia) + 1] if em_dia else linhas
    t = [f"## {titulo}", "",
         f"- Na fila no primeiro dia ({br(linhas[0]['data'])}): **{linhas[0]['no_comeco']}**",
         f"- Fica em dia em: **{br(em_dia['data']) + ' (' + SEMANA[em_dia['data'].weekday()] + '), no ' + str(len(ate)) + 'º dia de envio' if em_dia else 'não fica em dia dentro do que a planilha alcança'}**"
         + (" (ATENÇÃO: só zera depois do último dia que a planilha alcança, porque aí ela para de ter quem entre; leia como \"não fica em dia dentro do que a planilha alcança\")" if em_dia and em_dia["alem"] else ""),
         f"- Até {'ficar em dia' if em_dia else 'o fim da simulação'}: {sum(l['enviados'] for l in ate)} enviados, {sum(l['recusados'] for l in ate)} recusados pela Graces, "
         f"{sum(l['venceram'] for l in ate)} passaram de 60 dias sem convite; maior envio num dia: {max(l['enviados'] for l in linhas)}; "
         f"maior atraso de quem sobrou no fim de um dia: {max(l['atraso'] or 0 for l in linhas)} dias", "",
         "| Data | Dia | Teto | Na fila no começo | Entraram | Enviados | Recusados | Passaram de 60 dias | Fila no fim | Atraso do mais antigo (dias) | |",
         "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|"]
    t += [f"| {br(l['data'])} | {SEMANA[l['data'].weekday()]} | {l['teto']} | {l['no_comeco']} | {l['entram']} | {l['enviados']} | {l['recusados']} | {l['venceram']} | {l['no_fim']} | "
          f"{'-' if l['atraso'] is None else l['atraso']} | {'**EM DIA**' if l['em_dia'] else ''}{' (além da planilha)' if l['alem'] else ''} |" for l in linhas]
    return "\n".join(t) + "\n"


def autoteste():
    """Sem rede, sem banco e sem a planilha real: dados de brinquedo, o no versionado e a configuracao desta arvore."""
    D = datetime.date
    cab = ["Cliente", "Data comanda", "Profissional", "Celular", "Serviço/Produto"]  # linha sem servico: corte de adulto
    L = [["Relatorio"], ["Período:", "01/10/2026", "30/11/2026"], cab,
         ["Ana Maria Souza", "05/10/2026", "Beto", "5511900000001"], ["Ana Maria Souza", "10/11/2026", "Beto", "(55) 11 90000-0001"],  # ultima: 10/11
         ["Caio", "01/10/2026", "Beto", "5511900000002"], ["Caio", "03/11/2026", "Jayme", "5511900000002"],  # ultima com o barbeiro da equipe
         ["Davi", "20/10/2026", "Beto", "5511900000003"], ["Edu", "21/10/2026", "Beto", "11900000004"], ["Fabi", "xx", "Beto", "5511900000005"],
         # 16/12 (owner, decisao 2): o corte de faixa de idade nao marca; a visita e o dia, e o dia da ultima visita (qualquer uma) segue o do convite
         ["Gil", "01/11/2026", "Beto", "5511900000006", "corte adulto"], ["Gil", "12/11/2026", "Jayme", "5511900000006", "Corte Infantil ate 11 anos"],  # fica, com 12/11
         ["Hugo", "15/11/2026", "Beto", "5511900000007", "corte adulto"], ["Hugo", "15/11/2026", "Jayme", "5511900000007", "corte juvenil 12 a 17 anos"],  # fica
         ["Ivo", "05/11/2026", "Jayme", "5511900000008", "corte adulto"], ["Ivo", "18/11/2026", "Beto", "5511900000008", "Corte Criança"]]  # sai
    vs, r, todas = visitas(L)
    assert [(v["tel"][-1], v["dia"], v["nome"]) for v in vs] == [("3", D(2026, 10, 20), "Davi"), ("1", D(2026, 11, 10), "Ana"), ("6", D(2026, 11, 12), "Gil"), ("7", D(2026, 11, 15), "Hugo")], vs
    assert r == {"periodo": "2026-10-01 a 2026-11-30", "linhas": 13, "celulares": 4, "celular_fora_do_padrao": 1, "data_invalida": 1, "ultima_visita_com_barbeiro_so_da_equipe": 2}, r
    assert {t[-1]: sorted(d.day for d in ds) for t, ds in todas.items()} == {"1": [5, 10], "2": [1, 3], "3": [20], "6": [1, 12], "7": [15], "8": [5, 18]}
    assert [v["tel"][-1] for v in visitas(L, incluir_equipe=True)[0]] == ["3", "2", "1", "6", "7", "8"]
    vs, r, _ = visitas(L, desde=D(2026, 11, 1))
    assert [v["tel"][-1] for v in vs] == ["1", "6", "7"] and r["visita_antes_de_2026-11-01"] == 1
    try: visitas(L + [["Gil", "01/12/2026", "Beto", "5511900000006"]]); raise SystemExit("aceitou data fora do Periodo")
    except AssertionError as e: assert "fora do Periodo" in str(e)
    # --excluir: o 3 sai; o 2 ja estava fora pela equipe (nao conta); o 9 nao esta na planilha
    vs, r, _ = visitas(L, excluir=frozenset({"5511900000003", "5511900000002", "5511900000009"}))
    assert [v["tel"][-1] for v in vs] == ["1", "6", "7"] and (r["ja_convidado_pela_equipe"], r["da_lista_de_excluir_fora_da_planilha"]) == (1, 1), r
    with tempfile.TemporaryDirectory() as pasta:
        arq = os.path.join(pasta, "lista.txt")
        with open(arq, "w", encoding="utf-8") as f: f.write("(55) 11 90000-0003\n\n5511900000002\n")
        assert ler_excluir(arq) == {"5511900000003", "5511900000002"}
        with open(arq, "a", encoding="utf-8") as f: f.write("1190000-0004\n")
        try: ler_excluir(arq); raise AssertionError("aceitou linha que nao e celular")
        except SystemExit as e: assert "linha 4" in str(e) and "0004" not in str(e)
    # o rotulo do barbeiro da equipe sumiu do relatorio: para, em vez de carregar os clientes dele em silencio
    sem_rotulo = [l for l in L if "Jayme" not in l]
    try: visitas(sem_rotulo); raise SystemExit("aceitou planilha sem o barbeiro da equipe")
    except AssertionError as e: assert "rotulo" in str(e)
    assert len(visitas(sem_rotulo, incluir_equipe=True)[0]) == 6

    cfg = {"dias_min": 30, "dias_max": 60, "dias_semana": [2, 3, 4, 5, 6], "hora_inicio": "10:00", "hora_fim": "18:00", "intervalo_min": 5,
           "max_por_dia": 3, "rampa": [1, 2], "dias_sem_envio": {D(2026, 12, 3)}, "falhas_max_hora": 3}
    for gravar in (False, True):
        s = sql(vs, gravar, r["periodo"], cfg)
        assert s.index("DELETE FROM mensagens_agendadas WHERE graces_agendamento_id LIKE 'carga:%'") < s.index("INSERT INTO") and "'carga:' || g.tel" in s
        assert s.rstrip().splitlines()[-3] == ("COMMIT;" if gravar else "ROLLBACK;") and ("'barbearia_vila_teste'" in s) != gravar
        # contato gemeo: uma definicao so (planilha -> carga); os dois inserts e a contagem saem de `carga`
        assert s.count("left(x.tel, 4) || right(x.tel, 8)") == 1 and s.count("WHERE NOT gemeo_sem_nono AND NOT gemeo_com_mascara") == 1
        assert s.index("CREATE TEMP TABLE carga") < s.index("INSERT INTO contatos (telefone) SELECT tel FROM carga ON CONFLICT") < s.index("FROM carga g JOIN contatos c ON c.telefone = g.tel\nWHERE NOT EXISTS")
        assert "fora_por_gemeo_sem_o_nono_digito" in s and "fora_por_contato_gravado_com_mascara" in s and "BETWEEN (SELECT sp FROM agora)::date - 60 AND (SELECT sp FROM agora)::date - 30" in s

    # trava da copia: os trechos da fila e do teto tem de existir, iguais, no no versionado; e a configuracao tem de trazer a regra toda
    with open(os.path.join(RAIZ, "workflows", "bv-mensagens.json"), encoding="utf-8") as f:
        no = next(n for n in json.load(f)["nodes"] if n["name"] == "Reivindicar convite")["parameters"]["query"]
    for nome, trecho in (("base", NO_BASE), ("faixa de dias", NO_FAIXA), ("um convite por visita", NO_UM_POR_VISITA), ("teto pela rampa", NO_TETO), ("o que conta no teto", NO_CONTAM_NO_TETO)):
        assert no.count(trecho) == 1, f"o no `Reivindicar convite` mudou o trecho '{nome}': atualize a copia em scripts/gerar-carga-visitas.py"
    real = config()
    assert all(k in real for k in ("dias_min", "dias_max", "max_por_dia", "rampa", "dias_semana", "hora_inicio", "hora_fim", "intervalo_min", "falhas_max_hora"))
    assert all(isinstance(d, D) for d in real["dias_sem_envio"]) and config(dias_max=45, rampa=[])["dias_max"] == 45 and config(rampa=[])["rampa"] == [] and config()["rampa"] == real["rampa"]

    ac = acompanhar(cfg)
    assert "BEGIN READ ONLY;" in ac and ac.rstrip().endswith("ROLLBACK;") and not re.search(r"\b(INSERT|UPDATE|DELETE|COMMIT|CREATE)\b", ac)
    assert "COALESCE((string_to_array('1,2'::text, ',')::int[])[1 + (SELECT count(DISTINCT" in ac and "], 3) AS teto_de_hoje" in ac and "WHEN 'falhou' THEN e.criado_em ELSE e.enviada_em END" in ac and "string_to_array('2026-12-03', ',')" in ac
    assert "fila_atrasada_com_mais_de_30_dias igual a zero no fim do dia" in ac and "count(*) FILTER (WHERE visita < (SELECT sp FROM agora)::date - 30) AS fila_atrasada_com_mais_de_30_dias" in ac
    apaga = RECOLOCAR[RECOLOCAR.index("DELETE FROM"):RECOLOCAR.index("RETURNING 1")]  # so descarte da lista ou falha de envio; nunca enviada, parou, incerto
    assert "motivo = :'motivo'" in apaga and "situacao = 'cancelada' AND motivo IN ('sem_visita', 'sem_cadastro', 'varios_cadastros', 'visita_antiga', 'voltou', 'tem_horario')" in apaga
    assert "situacao = 'falhou' AND motivo = 'envio'" in apaga and not any(x in apaga for x in ("enviada", "parou", "incerto", "graces_falhou", "pendente"))
    assert RECOLOCAR.count("COMMIT;") == 1 and RECOLOCAR.index("\\if :vai_gravar") < RECOLOCAR.index("COMMIT;") < RECOLOCAR.index("\\else\n  ROLLBACK;") and ":'gravar' = '1' AS vai_gravar" in RECOLOCAR

    # simulacao: 01/12/2026 e terca; 03/12 (quinta) sem envio; rampa 1, 2 e depois teto 3
    por_dia = {D(2026, 10, 20): 4, D(2026, 11, 1): 3, D(2026, 11, 4): 2}
    p = pl = plano(por_dia, D(2026, 11, 29), cfg)  # 29/11 e domingo: comeca na terca
    col = lambda k: [l[k] for l in pl]
    assert col("data")[:5] == [D(2026, 12, 1), D(2026, 12, 2), D(2026, 12, 4), D(2026, 12, 5), D(2026, 12, 8)], col("data")  # sem quinta 03, domingo e segunda
    assert col("teto")[:4] == [1, 2, 3, 3] and col("enviados")[:4] == [1, 2, 3, 3]  # rampa e teto
    assert col("no_comeco")[:4] == [7, 6, 6, 3] and col("entram")[:4] == [3, 0, 2, 0] and col("no_fim")[:4] == [6, 4, 3, 0]
    assert col("atraso")[:4] == [42, 43, 33, None]  # a mais antiga primeiro: em 04/12 a de 20/10 ja saiu e sobra a de 01/11
    assert col("em_dia") == [False] * 3 + [True] + [False] * 5 and sum(col("enviados")) == 9  # em dia + 5 dias de envio
    pl = plano(por_dia, D(2026, 12, 1), cfg, recusa="1/2")  # recusa: gasta a avaliacao, sai da fila, nao conta no teto
    assert (col("enviados")[:2], col("recusados")[:2], col("no_fim")[:2]) == ([1, 2], [0, 2], [6, 2]), pl[:2]
    pl = plano(por_dia, D(2026, 12, 1), {**cfg, "rampa": [], "hora_fim": "10:10"})  # so 2 avaliacoes no dia
    assert col("enviados")[0] == 2 and col("teto")[0] == 3
    pl = plano(por_dia, D(2026, 12, 1), {**cfg, "dias_max": 42})  # a visita de 20/10 sai da janela em 02/12
    assert col("venceram")[:2] == [0, 3] and col("no_comeco")[1] == 3
    pl = plano({D(2026, 11, 1): 1}, D(2026, 12, 1), {**cfg, "dias_sem_envio": {D(2026, 12, 1)}})  # dia sem envio nao gasta a rampa
    assert (col("data")[0], col("teto")[0]) == (D(2026, 12, 2), 1)
    assert [l["data"] for l in p if l["alem"]] == [D(2026, 12, 5), D(2026, 12, 8), D(2026, 12, 9), D(2026, 12, 10), D(2026, 12, 11), D(2026, 12, 12)]  # ultima visita 04/11 + 30
    md = plano_md(p, "teste")
    assert "| 05/12/2026 | sáb | 3 | 3 | 0 | 3 | 0 | 0 | 0 | - | **EM DIA** (além da planilha) |" in md and "ATENÇÃO" in md and "maior atraso de quem sobrou no fim de um dia: 43 dias" in md and "55119" not in md, md

    # retorno medido: 7 visitas com 30 dias de acompanhamento ate 30/11; 2 voltaram (no 5o e no 19o dia)
    todas = {"a": {D(2026, 10, 1), D(2026, 10, 20)}, "b": {D(2026, 10, 1)}, "c": {D(2026, 10, 5), D(2026, 11, 25)}, "d": {D(2026, 10, 28)}, "e": {D(2026, 10, 2), D(2026, 10, 7)}}
    fica, medidas, retornos = retorno_medido(todas, D(2026, 11, 30), 30)
    assert (medidas, retornos) == (7, 2)
    # 2 dias vistos: 2 de 7 ainda voltam; 10 e 18 dias vistos: quem voltou no 5o dia sai da conta, 1 de 6; 19 dias vistos ou 30 completos: ninguem mais
    assert [round(fica(d), 4) for d in (D(2026, 11, 28), D(2026, 11, 20), D(2026, 11, 12), D(2026, 11, 11), D(2026, 10, 31))] == [0.7143, 0.8333, 0.8333, 1, 1]
    assert descontar({D(2026, 10, 1): 2, D(2026, 11, 20): 2, D(2026, 11, 21): 2, D(2026, 11, 22): 2}, fica) == {D(2026, 10, 1): 2, D(2026, 11, 20): 2, D(2026, 11, 21): 1, D(2026, 11, 22): 2}  # 2 + 3 x 1,67 = 7


def main(argv):
    ap = argparse.ArgumentParser(description="Carga das visitas do relatorio de comandas e plano dos envios do convite de volta.")
    ap.add_argument("xlsx", nargs="?")
    ap.add_argument("--incluir-equipe", action="store_true")
    ap.add_argument("--desde", type=datetime.date.fromisoformat)
    ap.add_argument("--excluir", metavar="ARQ", help="um celular por linha: quem a equipe ja chamou a mao")
    ap.add_argument("--saida", metavar="DIR", default=os.path.join(RAIZ, "relatorios", "convite"))
    ap.add_argument("--plano", action="store_true")
    ap.add_argument("--anexar", action="store_true", help="acrescenta o cenario ao plano-envios.md em vez de recomecar o arquivo")
    ap.add_argument("--inicio", type=datetime.date.fromisoformat, default=HOJE + UM, help="padrao: o proximo dia de envio depois de hoje")
    ap.add_argument("--recusa", type=lambda s: fractions.Fraction(s.replace(",", ".")), default=fractions.Fraction(0))
    ap.add_argument("--retorno-medido", action="store_true", help="desconta das entradas quem costuma voltar antes de completar dias_min (taxa medida na planilha)")
    ap.add_argument("--dias-max", type=int, help="sobrescreve o producao.json")
    ap.add_argument("--rampa", type=lambda s: [int(x) for x in s.split(",") if x], help="sobrescreve o producao.json (ex.: 10,20)")
    ap.add_argument("--dias-sem-envio", type=lambda s: {datetime.date.fromisoformat(x) for x in s.split(",") if x}, help="sobrescreve o producao.json")
    ap.add_argument("--autoteste", action="store_true")
    a = ap.parse_args(argv)
    if a.autoteste:
        autoteste()
        print("autoteste: ok")
        return 0
    if not a.xlsx: ap.error("falta o caminho do clientes.xlsx")
    cfg = config(a.dias_max, a.rampa, a.dias_sem_envio)
    excluir = ler_excluir(a.excluir) if a.excluir else frozenset()
    vs, resumo, todas = visitas(ler_xlsx(a.xlsx), a.incluir_equipe, a.desde, excluir)
    print("resumo:", resumo)
    if excluir:
        print(f"lista de --excluir: {len(excluir)} celulares; {resumo['ja_convidado_pela_equipe']} tirados da carga; "
              f"{resumo['da_lista_de_excluir_fora_da_planilha']} nao estao na planilha; os demais ja estavam fora por outro motivo")
    por_dia = collections.Counter(v["dia"] for v in vs)
    print("ultima visita por dia:", {d.strftime("%d/%m"): n for d, n in sorted(por_dia.items())})
    os.makedirs(a.saida, exist_ok=True)
    if a.plano:
        br = lambda d: d.strftime("%d/%m/%Y")
        nota = ""
        if a.retorno_medido:
            ate = max(max(dias) for dias in todas.values())
            fica, medidas, retornos = retorno_medido(todas, ate, cfg["dias_min"])
            por_dia = descontar(por_dia, fica)
            nota = (f"\nRetorno medido: das {medidas} visitas da planilha com {cfg['dias_min']} dias de acompanhamento (até {br(ate - UM * cfg['dias_min'])}), {retornos} ({retornos / medidas:.0%}) tiveram "
                    f"nova visita em até {cfg['dias_min']} dias (conta todos os clientes, também os do barbeiro da equipe). Aproximação: cada dia de corte ainda não observado por {cfg['dias_min']} dias "
                    f"(de {br(ate - UM * (cfg['dias_min'] - 1))} em diante) foi multiplicado pela chance de o cliente não voltar até completar {cfg['dias_min']} dias, dado que não voltou até o fim da "
                    f"planilha ({br(ate)}); quanto mais recente o corte, maior o desconto. Dos {resumo['celulares']} clientes ficam {sum(por_dia.values())} esperados na fila.\n")
        linhas = plano(por_dia, a.inicio, cfg, a.recusa)
        titulo = (f"Início em {br(linhas[0]['data'])}, {'retorno medido na planilha, ' if a.retorno_medido else ''}recusa da Graces de {float(a.recusa):.0%}, "
                  f"{'com' if a.incluir_equipe else 'sem'} os clientes do barbeiro da equipe" + (f", só quem cortou de {br(a.desde)} em diante" if a.desde else "")
                  + (", sem quem a equipe já chamou" if excluir else ""))
        md = plano_md(linhas, titulo) + nota + (f"\nBase: planilha de {re.sub(r'(\d{4})-(\d\d)-(\d\d)', r'\3/\2/\1', resumo['periodo'])}, {resumo['celulares']} clientes. Regra: último corte há {cfg['dias_min']} a "
              f"{cfg['dias_max']} dias, teto de {cfg['max_por_dia']} por dia com rampa {cfg['rampa']}, dias da semana {cfg['dias_semana']} (2 = terça), das {cfg['hora_inicio']} às {cfg['hora_fim']} a cada "
              f"{cfg['intervalo_min']} min, sem envio em {', '.join(br(d) for d in sorted(cfg['dias_sem_envio'])) or 'nenhum dia'}.\n")
        with open(os.path.join(a.saida, "plano-envios.md"), "a" if a.anexar else "w", encoding="utf-8") as f: f.write(("\n" if a.anexar else COMO_LER + "\n") + md)
        print("\n" + md)
        return 0
    for nome, texto in (("desfazer-carga-visitas.sql", DESFAZER), ("acompanhar-convite.sql", acompanhar(cfg)), ("recolocar-na-fila.sql", RECOLOCAR)):
        with open(os.path.join(a.saida, nome), "w", encoding="utf-8") as f: f.write(texto)
    for nome, gravar in (("carga-visitas-ensaio.sql", False), ("carga-visitas.sql", True)):
        caminho = os.path.join(a.saida, nome)
        with open(os.open(caminho, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f: f.write(sql(vs, gravar, resumo["periodo"], cfg))
        os.chmod(caminho, 0o600)  # o arquivo ja existia com outra permissao
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
