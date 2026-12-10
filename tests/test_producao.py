"""Feature producao: render de PROD sem [TESTE], TESTE identico ao de antes, crons e limpeza de 12 meses."""
import importlib.util
import json
import os
import subprocess
import unittest
import unittest.mock

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("dep", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
dep = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dep)


def cfg(amb):
    return json.load(open(os.path.join(RAIZ, "config", "ambientes", f"{amb}.json"), encoding="utf-8"))


def render(arq, amb, texto=None):
    os.environ.setdefault("BV_WEBHOOK_TOKEN_SHA256", "x")
    os.environ.setdefault("BV_WEBHOOK_TOKEN_SHA256_PRODUCAO", "y")
    texto = texto if texto is not None else open(os.path.join(RAIZ, "workflows", arq), encoding="utf-8").read()
    return json.loads(dep.renderizar(texto, cfg(amb), RAIZ))


class Rotulo(unittest.TestCase):  # 2.2
    ARQS = ("bv-vigia.json", "bv-verificacao.json")

    def test_prod_sem_teste_e_teste_identico_ao_anterior(self):
        for arq in self.ARQS:
            p, t = render(arq, "producao"), render(arq, "integracao")
            self.assertTrue(p["name"].endswith("[PROD]"), p["name"])
            self.assertNotIn("[TESTE]", json.dumps(p, ensure_ascii=False))
            self.assertTrue(t["name"].endswith("[TESTE]"), t["name"])
            # o TESTE renderiza igual ao arquivo de antes da parametrizacao (commit 00a0688, develop da #16)
            # (o bv-vigia mudou de proposito em 2026-11-16: avisa o cliente do turno que estourou o tempo; a comparacao vale para os demais)
            antigo = subprocess.run(["git", "-C", RAIZ, "show", f"00a0688:workflows/{arq}"], capture_output=True, text=True)
            if antigo.returncode == 0 and arq != "bv-vigia.json":
                self.assertEqual(t, render(arq, "integracao", antigo.stdout))

    def test_verificacao_com_path_e_webhook_distintos(self):
        p, t = cfg("producao")["verificacao"], cfg("integracao")["verificacao"]
        self.assertNotEqual(p["path"], t["path"])
        self.assertNotEqual(p["webhook_id"], t["webhook_id"])
        self.assertEqual(render("bv-verificacao.json", "producao")["nodes"][0]["parameters"]["path"], p["path"])


def vps(arq):
    return open(os.path.join(RAIZ, "config", "vps", arq), encoding="utf-8").read()


class Retencao(unittest.TestCase):  # 2.3
    def setUp(self):
        s = importlib.util.spec_from_file_location("lm", os.path.join(RAIZ, "scripts", "limpar-mensagens.py"))
        self.lm = importlib.util.module_from_spec(s)
        s.loader.exec_module(self.lm)

    def test_sql_so_apaga_mensagens_de_mais_de_12_meses(self):
        sql = self.lm.SQL
        self.assertIn("DELETE FROM mensagens WHERE criado_em < now() - interval '12 months'", sql)
        for t in ("contatos", "conversas", "propostas", "mensagens_agendadas"):
            self.assertNotIn(t, sql.replace("FROM mensagens", ""))

    def test_producao_exige_a_trava(self):
        os.environ.pop("BV_DEPLOY_PRODUCAO_AUTORIZADO", None)
        chamadas = []
        self.assertEqual(self.lm.main(["--alvo", "producao"], psql=lambda b, q: chamadas.append(b) or "0"), 2)
        self.assertEqual(chamadas, [])
        self.assertEqual(self.lm.main(["--alvo", "teste"], psql=lambda b, q: chamadas.append(b) or "3"), 0)
        self.assertEqual(chamadas, ["barbearia_vila_teste"])

    def test_cron_backup_antes_da_limpeza_com_14_dias(self):
        sh, cron = vps("barbearia-backup-limpeza.sh"), vps("barbearia-backup-limpeza.cron")
        self.assertIn(self.lm.SQL, sh)  # mesmo SQL do script local
        self.assertIn("set -eu", sh)  # backup falhou = sem limpeza
        self.assertLess(sh.index("pg_dump"), sh.index("DELETE FROM mensagens"))
        self.assertIn("tail -n +15", sh)  # mantem os 14 mais recentes
        linhas = [x for x in cron.splitlines() if x and not x.startswith("#")]
        self.assertEqual(len(linhas), 1)
        self.assertTrue(linhas[0].startswith("30 6 * * * root sh /root/barbearia_vila/barbearia-backup-limpeza.sh"))


class CronMidia(unittest.TestCase):  # 2.5
    def test_uma_linha_por_ambiente_com_o_id_do_config(self):
        linhas = [x for x in vps("barbearia-limpar-midia.cron").splitlines() if x and not x.startswith("#")]
        for amb in ("integracao", "producao"):
            wid = cfg(amb)["workflows_sub"]["interpretar_midia"]
            if not wid and amb == "producao":
                self.skipTest("producao: interpretar_midia sem id ate o deploy (tarefa 3.4)")
            self.assertEqual(sum(f"/workflows/{wid};" in x for x in linhas), 1, amb)


class Liberacao(unittest.TestCase):  # producao liberada a todos (owner, 2026-10-22); barbeiro de teste so para os numeros de teste
    def codigo_normalizar(self, amb):
        n = next(x for x in render("bv-recepcao.json", amb)["nodes"] if x["name"] == "Normalizar")
        return n["parameters"]["jsCode"]

    def test_prod_so_o_owner_e_teste_todos(self):
        self.assertIn("liberados: [] }", self.codigo_normalizar("producao"))
        for arq, no, chave in (("sub/bv-graces.json", "Planejar", "testeLiberado: "), ("sub/entregar-rajada.json", "Compor", "teste_liberado: ")):
            c = next(x for x in render(arq, "producao")["nodes"] if x["name"] == no)["parameters"]["jsCode"]
            self.assertIn(chave + "[].includes(", c)  # owner, 2026-11-15: barbeiro de teste fora de PROD para todos
            c = next(x for x in render(arq, "integracao")["nodes"] if x["name"] == no)["parameters"]["jsCode"]
            self.assertIn(chave + "[].includes(", c)
        self.assertIn("liberados: [] }", self.codigo_normalizar("integracao"))


class Alerta(unittest.TestCase):  # 3.6
    def decidir(self, banco, estado, conexao="CONNECTED", js=None):
        """Executa o no Decidir renderizado de PROD (tests/harness_code_node.js) -> (tipos dos alertas, estado guardado)."""
        js = js or next(n["parameters"]["jsCode"] for n in render("bv-alerta.json", "producao")["nodes"] if n["name"] == "Decidir")
        entrada = {"js": js, "input": [{"whatsapps": [{"id": 159, "status": conexao}]} if conexao else {"error": "timeout"}], "refs": {"Checar banco": [banco]}, "estado": estado}
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps(entrada))
        self.assertEqual(r.returncode, 0, r.stderr[:400])
        s = json.loads(r.stdout)
        return [(a["tipo"], a["reserva"]) for a in s["out"]], s["estado"]

    def test_decidir_executado(self):  # 27/11: o no so tinha comparacao de texto; erro nele derruba todos os alertas de PROD
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 0}, {})[0], [])
        tipos, est = self.decidir({"falhas": 0, "lembretes": 2}, {})
        self.assertEqual((tipos, list(est["ultimo"])), ([("lembrete", False)], ["lembrete"]))
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 2}, est)[0], [])  # segunda rodada com o estado guardado: nao repete
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 2}, {"ultimo": {"lembrete": 1}})[0], [("lembrete", False)])  # passada a hora, repete
        # os tipos que ja existiam: falhas do agente, Postgres com erro (sem contagem de lembretes) e conexao fora (um por queda, pela reserva)
        self.assertEqual(self.decidir({"falhas": 3, "lembretes": 0}, {})[0], [("agente", False)])
        self.assertEqual(self.decidir({"falhas": 2, "lembretes": 1}, {})[0], [("lembrete", False)])
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 0, "reservas": 5}, {})[0], [("modelo_reserva", False)])  # modelo de reserva em uso sustentado (10/12)
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 0, "reservas": 4}, {})[0], [])
        self.assertEqual(self.decidir({"error": "connection refused"}, {})[0], [("postgres", False)])
        tipos, est = self.decidir({"falhas": 0, "lembretes": 4}, {}, "DISCONNECTED")
        self.assertEqual(tipos, [("whatsapp", True)])  # com a conexao fora o lembrete nao alerta junto
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 4}, est, "DISCONNECTED")[0], [])
        self.assertEqual(self.decidir({"falhas": 0, "lembretes": 1}, {}, None)[0], [("lembrete", False)])  # estado da conexao desconhecido: avalia
        self.assertEqual(self.decidir({"falhas": 5, "lembretes": 0}, {"ultimo": {"whatsapp": 1}}, "DISCONNECTED")[0], [("agente", True)])  # estado guardado pela versao anterior

    def test_render_prod_envia_ao_owner_e_so_em_prod(self):
        w = render("bv-alerta.json", "producao")
        self.assertTrue(w["name"].endswith("[PROD]"))
        nos = {n["name"]: n for n in w["nodes"]}
        self.assertEqual(nos["Checar banco"]["onError"], "continueRegularOutput")  # banco fora vira alerta, nao erro mudo
        self.assertIn("number: '5511967296849'", nos["Enviar alerta"]["parameters"]["jsonBody"])
        self.assertIn("function bvAlertaDecidir", nos["Decidir"]["parameters"]["jsCode"])
        # listas do lembrete de 24 h que nao sairam (27/11): contadas na mesma consulta, pelo indice (situacao, previsto_para)
        q = nos["Checar banco"]["parameters"]["query"]
        self.assertIn("tipo = 'lembrete_dia' AND agendamento_canal_id IS NULL AND situacao IN ('pendente', 'falhou', 'cancelada') AND previsto_para > now() - make_interval(mins => $2::int) AND previsto_para <= now() - interval '5 minutes'", q)
        # a pendente que espera a proxima retentativa ainda vai sair; a linha que nasce ja_passou nunca foi devida
        self.assertIn("(situacao = 'falhou' OR (situacao = 'pendente' AND COALESCE(proxima_tentativa_em, previsto_para) <= now() - interval '5 minutes') OR (situacao = 'cancelada' AND motivo = 'ja_passou' AND criado_em <= previsto_para))) AS lembretes", q)
        self.assertEqual(nos["Checar banco"]["parameters"]["options"]["queryReplacement"], "={{ [10, 60] }}")
        with open(os.path.join(RAIZ, "workflows", "bv-alerta.json"), encoding="utf-8") as f:  # a janela da contagem e a da repeticao: a mesma configuracao
            self.assertIn("{{BV:alerta.janela_min}}, {{BV:alerta.repetir_min}}] }}", f.read())
        # WhatsApp da loja fora do ar (2026-11-21): status pela API do Chat Master; com a conexao fora, o alerta sai pela conexao reserva
        chk = nos["Checar WhatsApp"]
        self.assertEqual((chk["parameters"]["url"], chk["onError"], chk["credentials"]["httpHeaderAuth"]["id"]), ("https://api.chatmasterveloz.com/api/whatsapp-status", "continueRegularOutput", cfg("producao")["credenciais"]["chatmaster"]))
        self.assertIn("bvAlertaConexao($input.first().json, '159')", nos["Decidir"]["parameters"]["jsCode"])
        res = nos["Enviar pela reserva"]
        self.assertIn("number: '5511967296849', openTicket: '0', queueId: '0', whatsappId: '145'", res["parameters"]["jsonBody"])
        self.assertEqual(res["credentials"]["httpHeaderAuth"]["id"], cfg("producao")["credenciais"]["chatmaster_reserva"])
        self.assertNotEqual(cfg("producao")["credenciais"]["chatmaster_reserva"], cfg("producao")["credenciais"]["chatmaster"])  # outra empresa: nao cai junto
        self.assertIn("whatsappId: '159'", nos["Enviar alerta"]["parameters"]["jsonBody"])
        con = w["connections"]
        self.assertEqual([[d["node"] for d in s] for s in con["Pela reserva?"]["main"]], [["Enviar pela reserva"], ["Enviar alerta"]])
        self.assertEqual([con[a]["main"][0][0]["node"] for a in ("A cada janela", "Checar banco", "Checar WhatsApp", "Decidir")], ["Checar banco", "Checar WhatsApp", "Decidir", "Pela reserva?"])
        self.assertEqual(len(w["nodes"]), 7)
        # a resposta do status traz dados de todas as conexoes: nenhum no de rede derruba a execucao, para ela nunca ser salva com a resposta
        self.assertEqual({n["name"] for n in w["nodes"] if n.get("onError") == "continueRegularOutput"}, {"Checar banco", "Checar WhatsApp", "Enviar pela reserva", "Enviar alerta"})
        self.assertEqual(w["settings"]["saveDataSuccessExecution"], "none")
        self.assertIn("bv-alerta", cfg("producao")["workflows"])
        self.assertNotIn("bv-alerta", cfg("integracao")["workflows"])  # TESTE dispara falhas de proposito (smokes)


class MensagensAtivo(unittest.TestCase):  # 2.7
    def test_bv_mensagens_nao_consulta_a_flag(self):
        # evidencia da 2.7: so recepcao e bv-graces leem mensagens.ativo; a varredura/reconciliacao do bv-mensagens nao.
        # Se um dia passar a ler, revisar a trava do deploy-n8n (bv-mensagens fora de PROD com ativo false).
        txt = open(os.path.join(RAIZ, "workflows", "bv-mensagens.json"), encoding="utf-8").read()
        self.assertNotIn("mensagens.ativo", txt)
        for arq in ("bv-recepcao.json", "sub/bv-graces.json"):
            self.assertIn("{{BV:mensagens.ativo}}", open(os.path.join(RAIZ, "workflows", arq), encoding="utf-8").read())


if __name__ == "__main__":
    unittest.main()


class AvisarOwner(unittest.TestCase):  # 4.1.2: destino so o alerta.contato de PROD, pela 145
    def test_corpo_fixo(self):
        s = importlib.util.spec_from_file_location("ao", os.path.join(RAIZ, "scripts", "avisar-owner.py"))
        m = importlib.util.module_from_spec(s)
        s.loader.exec_module(m)
        c = m.corpo("oi", cfg("producao"))
        self.assertEqual((c["number"], c["whatsappId"], c["queueId"], c["body"]), ("5511967296849", "159", "107", "oi"))


class VirarConexaoProd(unittest.TestCase):
    """owner, 2026-11-15: webhook da conexao de PROD so com a trava; sem ela, recusa antes de qualquer chamada."""

    def test_recusa_sem_trava(self):
        env = {k: v for k, v in os.environ.items() if not k.startswith("BV_DEPLOY")}
        r = subprocess.run(["python3", "-I", os.path.join(RAIZ, "scripts", "virar-conexao-prod.py")], capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 2)
        self.assertIn("recusado", r.stderr)


class HashDoTokenPorAmbiente(unittest.TestCase):
    """2026-11-15: PROD (conexao 159, outra conta) autentica com o hash do token proprio; o TESTE segue com o da 145."""

    def test_prod_usa_o_hash_de_producao(self):
        wf = '{"p": "{{BV:TOKEN_SHA256}}"}'
        with unittest.mock.patch.dict(os.environ, {"BV_WEBHOOK_TOKEN_SHA256": "h145", "BV_WEBHOOK_TOKEN_SHA256_PRODUCAO": "h159"}):
            self.assertIn("h159", dep.renderizar(wf, cfg("producao"), RAIZ))
            self.assertIn("h145", dep.renderizar(wf, cfg("integracao"), RAIZ))
        with unittest.mock.patch.dict(os.environ, {"BV_WEBHOOK_TOKEN_SHA256_PRODUCAO": ""}):
            with self.assertRaises(dep.Falha):
                dep.renderizar(wf, cfg("producao"), RAIZ)
