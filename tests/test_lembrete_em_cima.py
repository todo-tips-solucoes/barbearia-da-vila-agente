"""Recusa ao lembrete em cima da hora (owner, 21/12; frente B do lote pos-validacao de 20/12). O toque em "Nao vou poder" na lista do
lembrete de 24 h, ou a recusa por texto ao de 24 h ou ao de 1 h, faltando ate graces.cancelar_direto_min para o horario e com esse
lembrete como o unico aberto, segue o item 20 (cancela direto, bvgEmCima). O titulo do toque vira turno do agente (Rota do titulo), o id
do mesmo toque nao reivindica (Escolher: ao_agente, sem lista e sem tirar o titulo da rajada), o Preparar aceita a recusa curta com o
lembrete e a ferramenta cancelar a re-deriva com o mesmo lembrete (sinais). Chave graces.cancelar_direto_lembrete: TESTE ligada, PROD
desligada (tudo como antes). Executa o JS renderizado dos Code nodes e, com docker, as consultas num Postgres descartavel."""
import importlib.util
import json
import os
import shutil
import subprocess
import time
import unittest

from _pg_descartavel import PgDescartavel

# os trechos de SQL do lembrete (o envio e o lembrete de 1 h), com o mesmo texto na rota, no claim e no Ler contexto (R3-I1, R3-M2)
LMS = "(SELECT (extract(epoch from max(GREATEST(COALESCE(l.enviada_em, l.previsto_para), (SELECT max(s.criado_em) FROM mensagens s WHERE s.mensagem_id_canal = ('agendada-' || l.id))))) * 1000)::bigint FROM mensagens_agendadas l WHERE l.contato_id = m.contato_id AND l.inicio = m.inicio AND l.tipo IN ('confirmacao','lembrete_dia','lembrete_hora') AND bv_respondivel(l.situacao, 'lembrete_dia', l.agendamento_canal_id, l.previsto_para))"
LH = '(SELECT jsonb_build_object(\'servico\', m.dados->>\'servico\', \'inicio\', to_char(m.inicio, \'YYYY-MM-DD"T"HH24:MI:SS\'), \'lembrete_ms\', (SELECT (extract(epoch from max(GREATEST(COALESCE(l.enviada_em, l.previsto_para), (SELECT max(s.criado_em) FROM mensagens s WHERE s.mensagem_id_canal = (\'agendada-\' || l.id))))) * 1000)::bigint FROM mensagens_agendadas l WHERE l.contato_id = m.contato_id AND l.inicio = m.inicio AND l.tipo IN (\'confirmacao\',\'lembrete_dia\',\'lembrete_hora\') AND bv_respondivel(l.situacao, \'lembrete_dia\', l.agendamento_canal_id, l.previsto_para))) FROM mensagens_agendadas m WHERE m.contato_id = $1::bigint AND m.tipo = \'lembrete_hora\' AND bv_respondivel(m.situacao, \'lembrete_dia\', m.agendamento_canal_id, m.previsto_para) AND m.motivo IS NULL AND m.inicio > (now() AT TIME ZONE \'America/Sao_Paulo\') ORDER BY m.inicio LIMIT 1) AS lembrete_hora'

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_s = importlib.util.spec_from_file_location("dep", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
dep = importlib.util.module_from_spec(_s)
_s.loader.exec_module(dep)
os.environ.setdefault("BV_WEBHOOK_TOKEN_SHA256", "tok")  # o render da recepcao pede o hash do token (fora do .env.n8n nos testes)
os.environ.setdefault("BV_WEBHOOK_TOKEN_SHA256_PRODUCAO", "tok")
CFGS = {a: json.load(open(os.path.join(RAIZ, "config", "ambientes", a + ".json"), encoding="utf-8")) for a in ("integracao", "producao")}
# a chave desligada (ligada em PROD pelo owner em 22/12, depois da medicao): uma copia do config de PROD com ela em false
CFGS["desligada"] = {**CFGS["producao"], "graces": {**CFGS["producao"]["graces"], "cancelar_direto_lembrete": False}}
TESTE = CFGS["integracao"]["graces"]["barbeiro_teste_id"]


def nos(arq, amb):
    return {n["name"]: n for n in json.loads(dep.renderizar(open(os.path.join(RAIZ, arq), encoding="utf-8").read(), CFGS[amb], RAIZ))["nodes"]}


def rodar(no, input_, refs):
    r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                       input=json.dumps({"js": no["parameters"]["jsCode"], "input": input_, "refs": refs}))
    assert r.returncode == 0, r.stderr[:500]
    return json.loads(r.stdout)[0]


def sp(minutos):
    """Relogio de parede de SP (sem horario de verao desde 2019) daqui a `minutos`, no formato das linhas do lembrete."""
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() - 3 * 3600 + minutos * 60))


@unittest.skipUnless(shutil.which("node"), "node ausente")
class CodeNodes(unittest.TestCase):
    def test_chave(self):
        self.assertEqual([CFGS[a]["graces"]["cancelar_direto_lembrete"] for a in ("integracao", "producao", "desligada")], [True, True, False])  # PROD ligada pelo owner em 22/12 (R138-R140, R144, R145 medidos)
        self.assertIn("const bvMCfgEmCima = () => ({ ligada: '{{BV:graces.cancelar_direto_lembrete}}' === 'True', min: {{BV:graces.cancelar_direto_min}}",
                      open(os.path.join(RAIZ, "workflows", "shared", "config.js"), encoding="utf-8").read())

    def test_rota_do_titulo(self):
        def rota(amb, tit="nao", minutos=60, prof=TESTE, **o):
            env = int(time.time() * 1000) - 300000  # o lembrete saiu ha 5 min e a lista dele e a ultima saida
            e = {"contato_id": "1", "abertas": "1", "recentes": "0", "propostas": "0", "ultima_lista": True, "ultima_saida_ms": env + 1000, "handoff_aberto": False, "fila_id": 520,
                 "lista_abertas": [{"inicio": sp(minutos), "id_profissional": prof, "lembrete_ms": env}], **o}
            return rodar(nos("workflows/bv-recepcao.json", amb)["Rota do titulo"], [e], {"Normalizar": [{"msg": {"confirmaTitulo": tit, "confirmaDigitado": False}}], "Upsert contato": [{"contato_id": 77}]})["rota"]
        self.assertEqual(rota("integracao"), "agente")  # o "Nao vou poder" em cima da hora vira turno do agente
        self.assertEqual(rota("desligada"), "consumir")  # chave desligada: como antes
        self.assertEqual(rota("integracao", minutos=180), "consumir")  # a 3 h: a lista do bv-confirmacao, como antes
        self.assertEqual(rota("integracao", tit="sim"), "consumir")  # "Confirmo": como antes
        self.assertEqual(rota("integracao", recentes="1"), "consumir")  # o id ja respondeu (lista enviada): o titulo e o gemeo
        self.assertEqual(rota("integracao", prof="outro"), "consumir")  # TESTE com barbeiro real: fora_do_teste, como antes
        self.assertEqual(rota("integracao", lista_abertas=[{"inicio": sp(60), "id_profissional": TESTE, "lembrete_ms": 1}, {"inicio": sp(1500), "id_profissional": TESTE, "lembrete_ms": 1}]), "consumir")  # duas abertas
        # I1: com a conversa na equipe (fila humana, inclusive pela fala recente dela), transferencia aberta ou outra saida depois da lista, o
        # bv-confirmacao responde como sempre; a lista do lembrete nao foi a ultima saida, o titulo vai ao agente e o id o tira da rajada (tg)
        fila = CFGS["integracao"]["handoff"]["setor_id"]
        self.assertEqual(rota("integracao", fila_id=fila), "consumir")
        self.assertEqual(rota("integracao", handoff_aberto=True), "consumir")
        agora = int(time.time() * 1000)
        self.assertEqual(rota("integracao", ultima_saida_ms=agora, ultima_lista=False), "agente")  # o agente falou depois: o titulo vai ao agente, mas o id reivindica e manda a lista
        self.assertEqual(rota("integracao", ultima_saida_ms=agora), "consumir")
        # R2-I1: na ultima hora, o de 1 h do mesmo horario saiu depois da fala do agente (e nao entra em mensagens): ele e o lembrete
        self.assertEqual(rota("integracao", ultima_saida_ms=agora - 600000, ultima_lista=False, lista_abertas=[{"inicio": sp(50), "id_profissional": TESTE, "lembrete_ms": agora - 120000}]), "agente")
        self.assertEqual(rota("integracao", fila_id=None), "agente")

    def test_claim_do_toque_fica_com_o_agente(self):
        row = {"id": "7", "situacao": "enviada", "resposta": None, "motivo": None, "recente": False, "id_profissional": TESTE, "futuro": True, "repetidas": "0",
               "inicio": sp(60), "telefone": "5500000000931", "graces_agendamento_id": "A", "graces_cliente_id": "C", "dados": {"servico": "corte adulto"},
               "lembrete_ms": int(time.time() * 1000) - 300000, "ultima_saida_ms": int(time.time() * 1000) - 299000, "handoff_aberto": False, "fila_id": 520}
        ent = {"ok": True, "contato_id": "1", "origem": "id", "confirmado": False, "mensagem_id": "7"}
        t = nos("workflows/sub/bv-confirmacao.json", "integracao")
        e = rodar(t["Escolher"], [row], {"Normalizar": [ent]})
        self.assertEqual((e["acao"], e["code"]), ("fim", "ao_agente"))
        d = rodar(t["Desfecho"], [e], {})
        self.assertEqual((d["enviar"], d["texto"], d["recusada"], d["decisao"], d["liberar"]), (False, "", False, None, False))  # nada sai, nada e gravado
        self.assertIn("WHERE $13::text = 'id' AND $9::text IS DISTINCT FROM 'ao_agente' AND contato_id", t["Registrar"]["parameters"]["query"])  # o titulo segue na rajada
        self.assertEqual(rodar(t["Escolher"], [row], {"Normalizar": [{**ent, "confirmado": True}]})["acao"], "claim")
        self.assertEqual(rodar(t["Escolher"], [{**row, "inicio": sp(180)}], {"Normalizar": [ent]})["acao"], "claim")
        fila = CFGS["integracao"]["handoff"]["setor_id"]
        for o in ({"fila_id": fila}, {"handoff_aberto": True}, {"ultima_saida_ms": int(time.time() * 1000)}):  # I1: a mesma regra da rota, com as mesmas colunas
            self.assertEqual(rodar(t["Escolher"], [{**row, **o}], {"Normalizar": [ent]})["acao"], "claim", o)
        e = rodar(t["Escolher"], [{**row, "motivo": "cancelada_agente"}], {"Normalizar": [ent]})  # M2: o id atrasado, ja cancelado pelo agente
        self.assertEqual(rodar(t["Desfecho"], [e], {})["enviar"], False)
        e = rodar(t["Escolher"], [{**row, "motivo": "cancelada_agente", "fila_id": fila}], {"Normalizar": [ent]})  # R2-M1: com a equipe, o caminho de sempre
        self.assertEqual((e["code"], bool(rodar(t["Desfecho"], [e], {})["texto"])), ("desatualizada", True))  # o "nao esta mais valendo" (contato simulado: so gravado)
        p = nos("workflows/sub/bv-confirmacao.json", "desligada")
        self.assertEqual(rodar(p["Escolher"], [row], {"Normalizar": [ent]})["acao"], "claim")  # chave desligada: como antes

    def preparar(self, amb, falas, ctx, historico=(), sessao_nova=None):
        itens = [{"tipo": "texto", "conteudo": f, "recebida_em": "2026-12-21T16:00:00.000Z"} for f in falas]
        pedido = {"identificado": True, "idCliente": "c1", "cliente_nome": "Ana", "futuros": []}
        nova = not historico if sessao_nova is None else sessao_nova
        refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": itens}],
                "Ler contexto": [{"pedido": pedido, "opcoes": None, "historico": list(historico), **ctx}], "Registrar turno": [{}],
                "Decidir silencio": [{"rec": {"sessaoNova": nova, "pedido": pedido, "opcoes": None}, "transferido": False, "limpar": False}]}
        return rodar(nos("workflows/sub/entregar-rajada.json", amb)["Preparar"], [{}], refs)

    def test_preparar_e_ferramenta_cancelar(self):
        env = int(time.time() * 1000) - 5 * 60000  # o lembrete saiu ha 5 min
        conf = lambda m: {"confirmacoes": [{"id": 9, "servico": "corte adulto", "barbeiro": "Kiel", "inicio": sp(m), "enviada_ms": env, "lembrete_ms": env}]}
        c = conf(60)
        o = self.preparar("integracao", ["Não vou poder"], c)
        self.assertEqual((o["desistiu"]["resto"], o["desistiu"]["lembrete"], o["lembrete_em_cima"]), ([], True, {"inicio": c["confirmacoes"][0]["inicio"]}))
        for amb, ctx in (("integracao", conf(180)), ("desligada", conf(60))):  # fora da janela, ou chave desligada: a confirmacao aberta segura, como antes
            o = self.preparar(amb, ["Não vou poder"], ctx)
            self.assertEqual((o["desistiu"], o["lembrete_em_cima"]), (None, None), amb)
        # o lembrete de 1 h, sem confirmacao aberta (a de 24 h ja respondida)
        lh = {"servico": "corte adulto", "inicio": sp(50), "lembrete_ms": env}
        o = self.preparar("integracao", ["não vou poder"], {"confirmacoes": [], "lembrete_hora": lh})
        self.assertEqual(o["lembrete_em_cima"], {"inicio": lh["inicio"]})
        # R2-I1: a de 24 h sem resposta (enviada ontem), uma fala do agente depois dela e o de 1 h do mesmo horario agora: o de 1 h e o lembrete
        ontem = env - 22 * 3600000
        c24 = {"id": 9, "servico": "corte adulto", "barbeiro": "Kiel", "inicio": sp(50), "enviada_ms": ontem, "lembrete_ms": ontem}
        fala = ontem + 600000  # a fala do agente depois da lista de ontem: a ultima saida gravada (o de 1 h nao entra em mensagens)
        self.assertEqual(self.preparar("integracao", ["Não vou poder"], {"confirmacoes": [c24], "ultima_saida_ms": fala}, (), True)["desistiu"], None)  # sem o de 1 h
        o = self.preparar("integracao", ["Não vou poder"], {"confirmacoes": [{**c24, "lembrete_ms": env}], "lembrete_hora": {**lh, "inicio": c24["inicio"]}, "ultima_saida_ms": fala}, (), True)  # o lembrete_ms do SQL: o de 1 h
        self.assertEqual((o["desistiu"]["resto"], o["lembrete_em_cima"]), ([], {"inicio": c24["inicio"]}))
        self.assertEqual(self.preparar("integracao", ["Não vou poder"], {"confirmacoes": [c24], "lembrete_hora": {**lh, "inicio": sp(80)}}, (), True)["desistiu"], None)  # outro horario (R3-M2)
        self.assertEqual(self.preparar("integracao", ["não vou poder"], {"confirmacoes": [], "lembrete_hora": {**lh, "lembrete_ms": None}})["lembrete_em_cima"], None)  # sem o envio
        # I2: o lembrete tem de ser a ultima saida da barbearia. A ultima saida gravada (ultima_saida_ms, o mesmo SQL da rota) depois dele, seja
        # a pergunta do agente, a lista de horarios sem "?" ("não dá") ou a fala da equipe, em sessao nova ou nao: a recusa curta nao vale
        for nova in (False, True):
            self.assertEqual(self.preparar("integracao", ["não dá"], {"confirmacoes": [], "lembrete_hora": lh, "ultima_saida_ms": env + 120000}, (), nova)["lembrete_em_cima"], None)
            self.assertEqual(self.preparar("integracao", ["Não vou poder"], {**c, "ultima_saida_ms": env + 120000}, (), nova)["desistiu"], None)  # com a confirmacao aberta, ela segura, como antes
        self.assertEqual(self.preparar("integracao", ["Não vou poder"], {**c, "ultima_saida_ms": env + 1000})["lembrete_em_cima"], {"inicio": c["confirmacoes"][0]["inicio"]})  # a propria lista
        # presenca com faltar ou desistir negado (C1) nunca vira desistencia pelo lembrete
        for fala in ("não vou poder faltar", "não vou poder desistir", "não vou desistir"):
            o = self.preparar("integracao", [fala], c)
            self.assertTrue(o["desistiu"] is None or o["desistiu"]["resto"], fala)
        # sem lembrete, a recusa curta nao e desistencia; a do item 20 segue sem o lembrete
        self.assertEqual(self.preparar("integracao", ["não vou poder"], {"confirmacoes": []})["desistiu"], None)
        self.assertEqual(self.preparar("integracao", ["não vou conseguir ir hoje"], {"confirmacoes": []})["lembrete_em_cima"], None)
        # a ferramenta cancelar recebe o lembrete pelo fluxo (sinais), nunca pelo modelo; o bv-graces aceita o campo
        t = nos("workflows/sub/entregar-rajada.json", "integracao")["Ferramenta cancelar"]["parameters"]["workflowInputs"]
        expr = t["value"]["sinais"]
        self.assertNotIn("$fromAI", expr)
        self.assertIn("sinais", [s["id"] for s in t["schema"]])
        for valor, saida in (({"inicio": "2026-12-21T14:00:00"}, {"lembrete_em_cima": {"inicio": "2026-12-21T14:00:00"}}), (None, {"lembrete_em_cima": None})):
            js = "const $ = () => ({ first: () => ({ json: { lembrete_em_cima: %s } }) }); console.log(%s);" % (json.dumps(valor), expr[len("={{ "):-len(" }}")])
            r = subprocess.run(["node", "-e", js], capture_output=True, text=True)
            self.assertEqual(json.loads(r.stdout), saida, r.stderr[:300])
        g = json.load(open(os.path.join(RAIZ, "workflows", "sub", "bv-graces.json"), encoding="utf-8"))
        self.assertIn("sinais", {v["name"] for n in g["nodes"] if n["name"] == "Gatilho" for v in n["parameters"]["workflowInputs"]["values"]})

    def test_rota_claim_e_preparar_leem_o_mesmo_sql(self):  # I1, R3-I1, R3-M2: uma regra so, com os mesmos fatos nas tres consultas
        rota = nos("workflows/bv-recepcao.json", "integracao")["Confirmacao aberta?"]["parameters"]["query"]
        sel = nos("workflows/sub/bv-confirmacao.json", "integracao")["Selecionar"]["parameters"]["query"]
        ler = nos("workflows/sub/entregar-rajada.json", "integracao")["Ler contexto"]["parameters"]["query"]
        usm = "(SELECT (extract(epoch from max(criado_em)) * 1000)::bigint FROM mensagens WHERE contato_id = $1::bigint AND direcao = 'saida') AS ultima_saida_ms"
        self.assertEqual((rota.count(usm), sel.count(usm), ler.count(usm)), (1, 1, 1))
        for col in ("(SELECT fila_id FROM contatos WHERE id = $1::bigint) AS fila_id", "EXISTS (SELECT 1 FROM handoffs WHERE contato_id = $1::bigint AND situacao = 'aberto') AS handoff_aberto"):
            self.assertEqual((rota.count(col), sel.count(col)), (1, 1), col)
        # o envio do lembrete (o enviada_em ou a gravacao da saida agendada-<id>, o mais recente) e o lembrete de 1 h, com o mesmo texto nas tres
        for q in (rota, sel, ler):
            self.assertEqual((q.count(LMS), q.count(LH)), (2, 1))
        self.assertIn("'lembrete_ms', " + LMS + ") ORDER BY m.inicio), '[]'::jsonb) FROM mensagens_agendadas m WHERE m.contato_id = x.cid AND m.tipo IN ('confirmacao','lembrete_dia')", ler)  # as confirmacoes do Preparar


class Consultas(PgDescartavel):
    TEL = "5500000000932"

    def setUp(self):
        self.sql("TRUNCATE contatos CASCADE;")
        self.sql(f"INSERT INTO contatos (telefone) VALUES ('{self.TEL}');")
        self.cid = int(self.sql(f"SELECT id FROM contatos WHERE telefone = '{self.TEL}'"))
        self.sql(f"INSERT INTO conversas (contato_id) VALUES ({self.cid});")

    def lembrete(self, ag, horas, prof="p1"):
        return int(self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, id_profissional, enviada_em) "
                            f"VALUES ({self.cid}, 'lembrete_dia', now() - interval '1 minute', '{ag}', 'enviada', (now() AT TIME ZONE 'America/Sao_Paulo') + interval '{horas} hours', '{prof}', now() - interval '{horas} minutes') RETURNING id;"))

    def linhas(self, arq, no, args):
        """As linhas da consulta renderizada (TESTE), como o n8n as entrega: um objeto por linha, com os nomes das colunas."""
        q = nos(arq, "integracao")[no]["parameters"]["query"]
        r = self.sql(f"PREPARE q AS SELECT row_to_json(z) FROM ({q}) z; EXECUTE q({','.join('NULL' if a is None else repr(a) if isinstance(a, str) else str(a) for a in args)}); DEALLOCATE q;")
        return [json.loads(x) for x in r.splitlines()]

    def test_selecionar_traz_o_tocado_e_as_abertas(self):
        a, b = self.lembrete("A", 1), self.lembrete("B", 25)
        ids = lambda x: [int(r["id"]) for r in self.linhas("workflows/sub/bv-confirmacao.json", "Selecionar", [self.cid, x, 20])]
        self.assertEqual(ids(a), [a, b])  # o tocado primeiro; a outra aberta para a contagem do em cima
        self.assertEqual(ids(b), [b, a])
        self.assertEqual(len(ids(None)), 2)  # o titulo: como antes
        self.sql(f"UPDATE mensagens_agendadas SET motivo = 'cancelada_agente' WHERE id = {b};")
        self.assertEqual(ids(b), [b, a])  # o tocado encerrado vem (desatualizada)
        self.assertEqual(ids(None), [a])

    def test_confirmacao_aberta_lista_as_abertas(self):
        a = self.lembrete("A", 1, prof="p1")
        rota = lambda: self.linhas("workflows/bv-recepcao.json", "Confirmacao aberta?", [self.cid, 20, 30])[0]
        r = rota()
        self.assertEqual([x["id_profissional"] for x in r["lista_abertas"]], ["p1"])
        self.assertRegex(r["lista_abertas"][0]["inicio"], r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$")
        self.assertEqual((r["ultima_saida_ms"], r["fila_id"], r["handoff_aberto"], r["ultima_lista"], r["lembrete_hora"]), (None, None, False, False, None))
        env = int(self.sql(f"SELECT (extract(epoch from enviada_em) * 1000)::bigint FROM mensagens_agendadas WHERE id = {a}"))
        self.assertEqual(r["lista_abertas"][0]["lembrete_ms"], env)
        # R3-I1: a sincronizacao gravou a lista do lembrete 3 min depois do enviada_em: o envio e a gravacao da saida, nao uma saida depois dele
        self.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo, criado_em) VALUES ({self.cid}, 'agendada-{a}', 'saida', 'lista', 'x', now() + interval '2 minutes'); "
                 f"UPDATE contatos SET fila_id = 78 WHERE id = {self.cid}; INSERT INTO handoffs (contato_id, motivo) VALUES ({self.cid}, 'nao_resolvi');")
        saida = int(self.sql(f"SELECT (extract(epoch from criado_em) * 1000)::bigint FROM mensagens WHERE contato_id = {self.cid}"))
        self.assertGreater(saida - env, 60000)
        r = rota()
        self.assertEqual((r["lista_abertas"][0]["lembrete_ms"], r["ultima_saida_ms"], r["fila_id"], r["handoff_aberto"], r["ultima_lista"]), (saida, saida, 78, True, True))
        # R2-I1: o de 1 h do mesmo horario conta no lembrete_ms; R3-M2: o lembrete de 1 h que o Preparar ve (o mais proximo) vem tambem na rota e no claim
        ini = self.sql(f"SELECT inicio FROM mensagens_agendadas WHERE id = {a}")
        self.sql(f"INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, enviada_em) VALUES "
                 f"({self.cid}, 'lembrete_hora', now(), 'A', 'enviada', '{ini}', now() + interval '3 minutes'), ({self.cid}, 'lembrete_hora', now(), 'X', 'enviada', '{ini}'::timestamp + interval '30 minutes', now() + interval '4 minutes');")
        hora = int(self.sql(f"SELECT (extract(epoch from enviada_em) * 1000)::bigint FROM mensagens_agendadas WHERE tipo = 'lembrete_hora' AND graces_agendamento_id = 'A'"))
        r = rota()
        self.assertEqual((r["lista_abertas"][0]["lembrete_ms"], r["lembrete_hora"]["lembrete_ms"], r["lembrete_hora"]["inicio"]), (hora, hora, r["lista_abertas"][0]["inicio"]))
        s = self.linhas("workflows/sub/bv-confirmacao.json", "Selecionar", [self.cid, a, 20])[0]
        self.assertEqual((s["lembrete_ms"], s["ultima_saida_ms"], s["fila_id"], s["handoff_aberto"], s["lembrete_hora"]), (hora, saida, 78, True, r["lembrete_hora"]))  # os mesmos fatos no claim

    def decisoes(self):
        """O toque em "Nao vou poder" (rota) e a fala "Não vou poder" (Preparar), com o estado do banco: as duas decisoes da regra."""
        r = self.linhas("workflows/bv-recepcao.json", "Confirmacao aberta?", [self.cid, 20, 30])[0]
        rota = rodar(nos("workflows/bv-recepcao.json", "integracao")["Rota do titulo"], [r], {"Normalizar": [{"msg": {"confirmaTitulo": "nao", "confirmaDigitado": False}}], "Upsert contato": [{"contato_id": self.cid}]})
        ctx = self.linhas("workflows/sub/entregar-rajada.json", "Ler contexto", [self.cid, "33333333-3333-4333-8333-333333333333", 20])[0]
        pedido = {"identificado": True, "idCliente": "c1", "cliente_nome": "Ana", "futuros": []}
        refs = {"Gatilho": [{"telefone": "+" + self.TEL, "turno_id": "33333333-3333-4333-8333-333333333333", "itens": [{"tipo": "texto", "conteudo": "Não vou poder", "recebida_em": "2026-12-21T16:00:00.000Z"}]}],
                "Ler contexto": [{**ctx, "pedido": pedido}], "Registrar turno": [{}],
                "Decidir silencio": [{"rec": {"sessaoNova": True, "pedido": pedido, "opcoes": None}, "transferido": False, "limpar": False}]}
        prep = rodar(nos("workflows/sub/entregar-rajada.json", "integracao")["Preparar"], [{}], refs)
        return rota["ao_agente"], prep["lembrete_em_cima"] is not None

    def test_rota_e_preparar_decidem_igual(self):  # R3-M2: os mesmos fatos dao a mesma decisao, na rota e no Preparar
        TESTE_ = CFGS["integracao"]["graces"]["barbeiro_teste_id"]
        a = int(self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, id_profissional, enviada_em) "
                         f"VALUES ({self.cid}, 'lembrete_dia', now() - interval '23 hours', 'A', 'enviada', (now() AT TIME ZONE 'America/Sao_Paulo') + interval '60 minutes', '{TESTE_}', now() - interval '23 hours') RETURNING id;"))
        ini = self.sql(f"SELECT inicio FROM mensagens_agendadas WHERE id = {a}")
        saida = lambda canal, tipo, quando: self.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo, criado_em) VALUES ({self.cid}, '{canal}', 'saida', '{tipo}', 'x', {quando});")
        saida(f"agendada-{a}", "lista", "now() - interval '23 hours' + interval '3 minutes'")  # a sincronizacao gravou a lista 3 min depois (R3-I1)
        self.assertEqual(self.decisoes(), (True, True))
        saida("fala-agente", "texto", "now() - interval '22 hours'")  # o agente falou depois do lembrete
        self.assertEqual(self.decisoes(), (False, False))
        self.sql(f"INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, enviada_em) VALUES ({self.cid}, 'lembrete_hora', now() - interval '1 minute', 'X', 'enviada', '{ini}'::timestamp - interval '20 minutes', now() - interval '1 minute');")
        self.assertEqual(self.decisoes(), (False, False))  # o de 1 h de outro horario (R3-M2)
        self.sql(f"UPDATE mensagens_agendadas SET inicio = '{ini}' WHERE tipo = 'lembrete_hora';")
        self.assertEqual(self.decisoes(), (True, True))  # o de 1 h do mesmo horario, depois da fala do agente, sem saida gravada (R2-I1)


if __name__ == "__main__":
    unittest.main()
