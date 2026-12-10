import importlib.util
import io
import json
import os
import shutil
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("dep", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
dep = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dep)

WF = {"name": "BV Verificacao", "nodes": [], "connections": {}, "settings": {}}


class FakeApi:
    def __init__(self, falha=None, existentes=()):
        self.corpos, self.chamadas, self.falha, self.existentes = [], [], falha, list(existentes)

    def __call__(self, metodo, rota, corpo=None):
        self.chamadas.append((metodo, rota))
        self.corpos.append((metodo, rota, corpo))
        if self.falha and (metodo, rota.split("?")[0]) in self.falha and self.falha.count((metodo, rota.split("?")[0])) :
            self.falha.remove((metodo, rota.split("?")[0]))
            raise dep.Falha(f"{metodo} {rota} -> HTTP 500")
        if metodo == "GET" and rota.startswith("/workflows?"):
            return {"data": [{"name": n} for n in self.existentes]}
        if metodo == "GET":
            return {"name": "antigo", "nodes": [], "connections": {}, "settings": {}}
        if metodo == "POST" and rota == "/workflows":
            return {"id": "novo1"}
        return {}


class T(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        os.makedirs(f"{self.d}/config/ambientes")
        os.makedirs(f"{self.d}/workflows")
        self.cfg = {"workflows": {"bv-verificacao": "wf1"}}
        self.pcfg = {"workflows": {"bv-verificacao": "wfP"}}
        json.dump(self.cfg, open(f"{self.d}/config/ambientes/integracao.json", "w"))
        json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
        json.dump(WF, open(f"{self.d}/workflows/bv-verificacao.json", "w"))
        os.environ["N8N_API_URL"], os.environ["N8N_API_KEY"] = "http://x", "k"
        os.environ.pop("BV_DEPLOY_PRODUCAO_AUTORIZADO", None)

    def tearDown(self):
        shutil.rmtree(self.d)

    def run_main(self, argv, api, pendentes=lambda amb: []):
        out, err = io.StringIO(), io.StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            rc = dep.main(argv, self.d, api, pendentes)
        return rc, out.getvalue(), err.getvalue()

    def test_migracao_pendente_recusa_sem_tocar_no_n8n(self):  # P10, 10/12: a 0021 antes do entregar-rajada
        api, vistos = FakeApi(), []
        rc, _, err = self.run_main(["integracao"], api, lambda amb: vistos.append(amb) or ["0021_saidas_pendentes.sql"])
        self.assertEqual((rc, api.chamadas, vistos), (2, [], ["integracao"]))
        self.assertIn("0021_saidas_pendentes.sql", err)
        self.assertIn("--alvo teste", err)
        os.environ["BV_DEPLOY_PRODUCAO_AUTORIZADO"] = "sim"
        api = FakeApi()
        rc, _, err = self.run_main(["producao", "--confirmar-id", "wfP"], api, lambda amb: ["0021_x.sql"])
        self.assertEqual((rc, api.chamadas), (2, []))
        self.assertIn("--alvo producao", err)

    def test_migracoes_pendentes_le_o_banco_do_ambiente(self):
        import migrar
        vistos = []
        orig = migrar.planejar
        migrar.planejar = lambda banco, psql: vistos.append(banco) or ([("0021", "0021_x.sql", "h", "")], ["0003_y.sql"])
        try:
            self.assertEqual(dep.migracoes_pendentes("integracao"), ["0021_x.sql", "0003_y.sql"])
            self.assertEqual(dep.migracoes_pendentes("producao"), ["0021_x.sql", "0003_y.sql"])
        finally:
            migrar.planejar = orig
        self.assertEqual(vistos, ["barbearia_vila_teste", "barbearia_vila"])

    def test_tres_deploys_um_workflow_sem_post(self):
        api = FakeApi()
        for _ in range(3):
            self.assertEqual(self.run_main(["integracao"], api)[0], 0)
        self.assertNotIn(("POST", "/workflows"), api.chamadas)
        self.assertEqual({r for _, r in api.chamadas}, {"/workflows/wf1", "/workflows/wf1/publish"})

    def test_falha_no_put_nao_publica(self):
        api = FakeApi(falha=[("PUT", "/workflows/wf1")])
        rc, _, err = self.run_main(["integracao"], api)
        self.assertEqual(rc, 1)
        self.assertIn("etapa PUT", err)
        self.assertNotIn(("POST", "/workflows/wf1/publish"), api.chamadas)

    def test_falha_no_publish_restaura(self):
        api = FakeApi(falha=[("POST", "/workflows/wf1/publish")])
        rc, _, err = self.run_main(["integracao"], api)
        self.assertEqual(rc, 1)
        self.assertEqual([c for c in api.chamadas if c[0] == "PUT"].__len__(), 2)
        self.assertIn("restaurado", err)

    def test_id_inexistente_falha(self):
        json.dump({"workflows": {"bv-verificacao": ""}}, open(f"{self.d}/config/ambientes/integracao.json", "w"))
        api = FakeApi()
        rc, _, err = self.run_main(["integracao"], api)
        self.assertEqual(rc, 1)
        self.assertEqual(api.chamadas, [])
        self.assertIn("sem id", err)

    def test_producao_sem_confirmacao_recusada(self):
        api = FakeApi()
        self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfP"], api)[0], 2)
        os.environ["BV_DEPLOY_PRODUCAO_AUTORIZADO"] = "sim"
        self.assertEqual(self.run_main(["producao"], api)[0], 2)
        self.assertEqual(self.run_main(["producao", "--confirmar-id", "outro"], api)[0], 2)
        self.assertEqual(api.chamadas, [])

    def test_producao_recusa_captura_e_config_vazio(self):
        os.environ["BV_DEPLOY_PRODUCAO_AUTORIZADO"] = "sim"
        try:
            self.pcfg["workflows"]["bv-captura"] = "wfC"
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            api = FakeApi()
            rc, _, err = self.run_main(["producao", "--confirmar-id", "wfC", "--so", "bv-captura"], api)
            self.assertEqual(rc, 2)
            self.assertIn("bv-captura", err)
            self.pcfg["workflows"] = {"bv-recepcao": "wfR"}
            self.pcfg["webhook"] = {"path": ""}
            self.pcfg["chatmaster"] = {"whatsapp_id": "145"}
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfR"], api)[0], 2)
            self.pcfg["webhook"], self.pcfg["chatmaster"] = {"path": "p"}, {"whatsapp_id": ""}
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfR"], api)[0], 2)
            self.assertEqual(api.chamadas, [])
        finally:
            os.environ.pop("BV_DEPLOY_PRODUCAO_AUTORIZADO")

    def test_producao_bv_mensagens_so_com_ativo(self):
        os.environ["BV_DEPLOY_PRODUCAO_AUTORIZADO"] = "sim"
        try:
            self.pcfg["workflows"]["bv-mensagens"] = "wfM"
            self.pcfg["workflows_sub"] = {"bv_confirmacao": "wfC"}
            os.makedirs(f"{self.d}/workflows/sub")
            json.dump(dict(WF, name="M"), open(f"{self.d}/workflows/bv-mensagens.json", "w"))
            json.dump(dict(WF, name="C"), open(f"{self.d}/workflows/sub/bv-confirmacao.json", "w"))
            for ativo in (False, None):  # desligado ou sem a chave: bv-mensagens fica fora
                self.pcfg["mensagens"] = {} if ativo is None else {"ativo": ativo}
                json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
                api = FakeApi()
                rc, _, err = self.run_main(["producao", "--confirmar-id", "wfM", "--so", "bv-mensagens"], api)
                self.assertEqual((rc, api.chamadas), (2, []))
                self.assertIn("mensagens.ativo true", err)
                api = FakeApi()  # deploy geral publica o resto, inclusive bv_confirmacao, e pula bv-mensagens
                self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfP"], api)[0], 0)
                self.assertIn(("POST", "/workflows/wfC/publish"), api.chamadas)
                self.assertTrue(all("wfM" not in r for _, r in api.chamadas))
            self.pcfg["mensagens"] = {"ativo": True}
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            api = FakeApi()
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfM", "--so", "bv-mensagens"], api)[0], 0)
            self.assertIn(("POST", "/workflows/wfM/publish"), api.chamadas)
        finally:
            os.environ.pop("BV_DEPLOY_PRODUCAO_AUTORIZADO")

    def test_producao_chave_teste_so_inerte(self):
        os.environ["BV_DEPLOY_PRODUCAO_AUTORIZADO"] = "sim"
        try:
            json.dump(dict(WF, name="{{BV:teste.contato}}"), open(f"{self.d}/workflows/bv-verificacao.json", "w"))
            api = FakeApi()
            rc, _, err = self.run_main(["producao", "--confirmar-id", "wfP"], api)
            self.assertEqual((rc, api.chamadas), (2, []))  # chave desconhecida
            self.assertIn("teste.*", err)
            json.dump(dict(WF, name="x {{BV:teste.redirecionar_escrita}} {{BV:teste.contatos_escrita}}"),
                      open(f"{self.d}/workflows/bv-verificacao.json", "w"))
            for t in ({}, {"redirecionar_escrita": True, "contatos_escrita": []}, {"redirecionar_escrita": False, "contatos_escrita": ["+55"]}):
                self.pcfg["teste"] = t
                json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
                api = FakeApi()
                self.assertEqual((self.run_main(["producao", "--confirmar-id", "wfP"], api)[0], api.chamadas), (2, []), t)
            self.pcfg["teste"] = {"redirecionar_escrita": False, "contatos_escrita": []}
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfP"], FakeApi())[0], 0)
            # a chave usada dentro de um arquivo incluido conta tambem (revisao de 17/11: a lista de escrita mora em shared/config.js)
            os.makedirs(f"{self.d}/workflows/shared", exist_ok=True)
            open(f"{self.d}/workflows/shared/c.js", "w").write("const e = {{BV:teste.contatos_escrita}};\n")
            json.dump(dict(WF, name="x {{BV:INCLUDE:shared/c.js}}"), open(f"{self.d}/workflows/bv-verificacao.json", "w"))
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfP"], FakeApi())[0], 0)
            self.pcfg["teste"] = {"redirecionar_escrita": False, "contatos_escrita": ["+55"]}
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            api = FakeApi()
            self.assertEqual((self.run_main(["producao", "--confirmar-id", "wfP"], api)[0], api.chamadas), (2, []))
            # contato_nome_ids (D5, 08/12): inerte so com [] em PROD; ausente ou com id, recusa
            open(f"{self.d}/workflows/shared/c.js", "w").write("const e = {{BV:teste.contatos_escrita}};\nconst n = {{BV:teste.contato_nome_ids}};\n")
            for t in ({"redirecionar_escrita": False, "contatos_escrita": []}, {"redirecionar_escrita": False, "contatos_escrita": [], "contato_nome_ids": [7]}):
                self.pcfg["teste"] = t
                json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
                api = FakeApi()
                self.assertEqual((self.run_main(["producao", "--confirmar-id", "wfP"], api)[0], api.chamadas), (2, []), t)
            self.pcfg["teste"] = {"redirecionar_escrita": False, "contatos_escrita": [], "contato_nome_ids": []}
            json.dump(self.pcfg, open(f"{self.d}/config/ambientes/producao.json", "w"))
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wfP"], FakeApi())[0], 0)
        finally:
            os.environ.pop("BV_DEPLOY_PRODUCAO_AUTORIZADO")

    def test_placeholders_include_e_sub_primeiro(self):
        os.environ["BV_WEBHOOK_TOKEN_SHA256"] = "abc"
        os.makedirs(f"{self.d}/workflows/shared"); os.makedirs(f"{self.d}/workflows/sub")
        open(f"{self.d}/workflows/shared/r.js", "w").write('var a = "x";\n')
        wf = {"name": "R", "nodes": [{"p": "{{BV:webhook.path}}|{{BV:TOKEN_SHA256}}|{{BV:INCLUDE:shared/r.js}}"}],
              "connections": {}, "settings": {}}
        json.dump(wf, open(f"{self.d}/workflows/bv-recepcao.json", "w"))
        json.dump(dict(WF, name="S"), open(f"{self.d}/workflows/sub/entregar-rajada.json", "w"))
        self.cfg.update(workflows={"bv-recepcao": "wfR"}, workflows_sub={"entregar_rajada": "wfS"}, webhook={"path": "pp"})
        json.dump(self.cfg, open(f"{self.d}/config/ambientes/integracao.json", "w"))
        api = FakeApi()
        self.assertEqual(self.run_main(["integracao"], api)[0], 0)
        puts = [x for x in api.corpos if x[0] == "PUT"]
        self.assertEqual([p[1] for p in puts], ["/workflows/wfS", "/workflows/wfR"])
        self.assertEqual(puts[1][2]["nodes"][0]["p"], 'pp|abc|var a = "x";\n')

    def test_placeholder_num_vira_numero_cru(self):
        out = dep.renderizar('{"t": "{{BV:NUM:a.b}}", "s": "{{BV:a.b}}"}', {"a": {"b": 300}}, self.d)
        self.assertEqual(json.loads(out), {"t": 300, "s": "300"})
        for ruim in ({"a": {"b": "x"}}, {"a": {}}):
            with self.assertRaises(dep.Falha):
                dep.renderizar('"{{BV:NUM:a.b}}"', ruim, self.d)

    def test_include_troca_os_placeholders_de_dentro(self):  # revisao de 17/11: config de varios nos num arquivo so
        os.makedirs(f"{self.d}/workflows/shared", exist_ok=True)
        open(f"{self.d}/workflows/shared/c.js", "w").write("const c = { amb: '{{BV:ambiente}}', lista: {{BV:t.lista}} };\n")
        out = dep.renderizar('{"js": "{{BV:INCLUDE:shared/c.js}}return c;"}', {"ambiente": "integracao", "t": {"lista": ["55\"1"]}}, self.d)
        self.assertEqual(json.loads(out)["js"], "const c = { amb: 'integracao', lista: ['55\"1'] };\nreturn c;")
        open(f"{self.d}/workflows/shared/c.js", "w").write("{{BV:nao.existe}}")
        with self.assertRaises(dep.Falha):
            dep.renderizar("{{BV:INCLUDE:shared/c.js}}", {}, self.d)

    def test_require_troca_a_linha_pelo_arquivo(self):  # shared/texto.js: dependencia de agente.js e mensagens.js sem duplicar o codigo
        os.makedirs(f"{self.d}/workflows/shared", exist_ok=True)
        open(f"{self.d}/workflows/shared/t.js", "w").write("function f() { return 1; }\n")
        open(f"{self.d}/workflows/shared/a.js", "w").write("if (typeof f === 'undefined') require('./t.js'); // BV:REQUIRE shared/t.js\nconst a = 2;\n")
        out = dep.renderizar('{"js": "{{BV:INCLUDE:shared/a.js}}"}', {}, self.d)
        self.assertEqual(json.loads(out)["js"], "function f() { return 1; }\nconst a = 2;\n")

    def test_placeholder_sem_valor_falha(self):
        with self.assertRaises(dep.Falha):
            dep.renderizar("{{BV:nao.existe}}", {}, self.d)

    def test_criar_grava_id_e_recusa_repeticao(self):
        json.dump({"workflows": {"bv-verificacao": ""}}, open(f"{self.d}/config/ambientes/integracao.json", "w"))
        api = FakeApi()
        rc, out, _ = self.run_main(["integracao", "--criar", "bv-verificacao"], api)
        self.assertEqual((rc, out.strip()), (0, "bv-verificacao -> novo1"))
        self.assertEqual(json.load(open(f"{self.d}/config/ambientes/integracao.json"))["workflows"]["bv-verificacao"], "novo1")
        self.assertEqual(self.run_main(["integracao", "--criar", "bv-verificacao"], api)[0], 1)

    def test_criar_recusa_nome_existente(self):
        json.dump({"workflows": {"bv-verificacao": ""}}, open(f"{self.d}/config/ambientes/integracao.json", "w"))
        api = FakeApi(existentes=["BV Verificacao"])
        self.assertEqual(self.run_main(["integracao", "--criar", "bv-verificacao"], api)[0], 1)
        self.assertNotIn(("POST", "/workflows"), api.chamadas)

    def test_criar_sub_grava_em_workflows_sub_e_deploy_seguinte_atualiza(self):
        os.makedirs(f"{self.d}/workflows/sub")
        json.dump(dict(WF, name="Sub"), open(f"{self.d}/workflows/sub/entregar-rajada.json", "w"))
        json.dump({"workflows": {"bv-verificacao": "wf1"}, "workflows_sub": {"entregar_rajada": ""}},
                  open(f"{self.d}/config/ambientes/integracao.json", "w"))
        api = FakeApi()
        rc, out, _ = self.run_main(["integracao", "--criar", "entregar_rajada"], api)
        self.assertEqual((rc, out.strip()), (0, "entregar_rajada -> novo1"))
        cfg = json.load(open(f"{self.d}/config/ambientes/integracao.json"))
        self.assertEqual(cfg["workflows_sub"]["entregar_rajada"], "novo1")
        self.assertEqual(cfg["workflows"], {"bv-verificacao": "wf1"})  # principal intacto
        self.assertEqual(self.run_main(["integracao", "--criar", "entregar_rajada"], api)[0], 1)  # id preenchido
        api2 = FakeApi()
        self.assertEqual(self.run_main(["integracao", "--so", "entregar_rajada"], api2)[0], 0)
        self.assertEqual({r for _, r in api2.chamadas}, {"/workflows/novo1", "/workflows/novo1/publish"})

    def test_criar_principal_continua_em_workflows(self):
        json.dump({"workflows": {"bv-verificacao": ""}, "workflows_sub": {}}, open(f"{self.d}/config/ambientes/integracao.json", "w"))
        self.assertEqual(self.run_main(["integracao", "--criar", "bv-verificacao"], FakeApi())[0], 0)
        cfg = json.load(open(f"{self.d}/config/ambientes/integracao.json"))
        self.assertEqual((cfg["workflows"]["bv-verificacao"], cfg["workflows_sub"]), ("novo1", {}))

    def test_criar_producao_exige_trava_e_grava_id(self):
        json.dump({"workflows": {"bv-verificacao": ""}}, open(f"{self.d}/config/ambientes/producao.json", "w"))
        api = FakeApi()
        self.assertEqual(self.run_main(["producao", "--criar", "bv-verificacao"], api)[0], 2)  # sem a trava
        self.assertEqual(api.chamadas, [])
        os.environ["BV_DEPLOY_PRODUCAO_AUTORIZADO"] = "sim"
        try:
            self.assertEqual(self.run_main(["producao", "--criar", "bv-verificacao"], FakeApi(existentes=["BV Verificacao"]))[0], 1)
            rc, out, _ = self.run_main(["producao", "--criar", "bv-verificacao"], api)
            self.assertEqual((rc, out.strip()), (0, "bv-verificacao -> novo1"))
            self.assertEqual(json.load(open(f"{self.d}/config/ambientes/producao.json"))["workflows"]["bv-verificacao"], "novo1")
            self.assertEqual(self.run_main(["producao", "--criar", "bv-verificacao"], FakeApi())[0], 1)  # id preenchido
            # atualizar segue exigindo --confirmar-id de um id de PROD
            self.assertEqual(self.run_main(["producao", "--so", "bv-verificacao"], FakeApi())[0], 2)
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "wf1", "--so", "bv-verificacao"], FakeApi())[0], 2)
            self.assertEqual(self.run_main(["producao", "--confirmar-id", "novo1", "--so", "bv-verificacao"], FakeApi())[0], 0)
        finally:
            os.environ.pop("BV_DEPLOY_PRODUCAO_AUTORIZADO")

if __name__ == "__main__":
    unittest.main()
