import json, os, re, unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def carregar(rel):
    with open(os.path.join(RAIZ, "workflows", rel), encoding="utf-8") as f:
        texto = f.read()
    return texto, json.loads(texto)


class WorkflowRecepcao(unittest.TestCase):
    def test_conexoes_referenciam_nos_existentes(self):
        for rel in ("bv-recepcao.json", "sub/entregar-rajada.json"):
            _, wf = carregar(rel)
            nomes = {n["name"] for n in wf["nodes"]}
            for origem, c in wf["connections"].items():
                self.assertIn(origem, nomes)
                for saidas in c.values():
                    for saida in saidas:
                        for d in saida:
                            self.assertIn(d["node"], nomes, rel)

    def test_sem_segredo_nem_log_de_conteudo(self):
        texto, _ = carregar("bv-recepcao.json")
        self.assertNotIn("console.log", texto)
        self.assertNotRegex(texto, r"[0-9a-f]{64}")  # so placeholder, nunca o hash/token
        self.assertIn("{{BV:TOKEN_SHA256}}", texto)
        # sem token so passa o aviso de chamado encerrado, e como descartado (nada e processado)
        self.assertIn("bvEncerradoSemToken(ev.body) ? { resultado: 'descartada', motivo: 'nao_mensagem' } : { resultado: 'nao_autenticada' }", texto)
        self.assertEqual(json.loads(texto)["settings"]["saveDataSuccessExecution"], "none")

    def test_numeros_internos_descartados_depois_da_fala_da_equipe(self):  # G-f, 16/12/2026
        _, wf = carregar("bv-recepcao.json")
        js = next(n for n in wf["nodes"] if n["name"] == "Normalizar")["parameters"]["jsCode"]
        self.assertIn("internos: {{BV:handoff.avisar_numeros}}, celular: bvMCelular", js)
        self.assertIn("{{BV:INCLUDE:shared/mensagens.js}}", js)  # bvMCelular vem dele
        self.assertLess(js.index("bvEquipe(ev.body"), js.index("bvNormalizar(ev"))  # a fala da equipe e registrada antes e nao passa pelo filtro

    def test_hash_do_token_le_token_origin_e_o_token_do_ticket(self):
        # tag-sync e open vem sem token_origin, com o token em ticketData.whatsapp.token (F7, 08/12); mesmo hash, mesma comparacao
        _, wf = carregar("bv-recepcao.json")
        n = next(x for x in wf["nodes"] if x["name"] == "Hash do token")
        self.assertEqual(n["parameters"]["type"], "SHA256")
        self.assertEqual(n["parameters"]["value"], "={{ String(($json.body || {}).token_origin || ((($json.body || {}).ticketData || {}).whatsapp || {}).token || '') }}")

    def test_caminho_do_token_do_ticket_vem_da_doc_do_fornecedor_e_das_fixtures(self):
        # o caminho nao e suposicao: a doc oficial o lista para todos os avisos, e toda fixture de tag-sync/open o traz
        for doc in ("webhooks-da-conexao.md", "webhook-de-setor.md"):
            with open(os.path.join(RAIZ, "chatmasterveloz-api", "15-webhooks", doc), encoding="utf-8") as f:
                self.assertIn("`ticketData.whatsapp.token`", f.read())
        for n in (28, 29):
            with open(os.path.join(RAIZ, "tests", "fixtures", "chatmaster", "evento-%02d.json" % n), encoding="utf-8") as f:
                b = json.load(f)["body"]
            self.assertFalse(b.get("token_origin"))
            self.assertTrue(b["ticketData"]["whatsapp"]["token"])

    def test_chaves_redis_usam_prefixo_do_ambiente(self):
        _, wf = carregar("bv-recepcao.json")
        for n in wf["nodes"]:
            if n["type"] == "n8n-nodes-base.redis":
                self.assertIn("{{BV:redis.prefixo}}", n["parameters"]["key"])
                self.assertNotIn("telefone", n["parameters"]["key"])

    def test_chamada_ao_sub_marca_e_desmarca_turno(self):
        _, wf = carregar("bv-recepcao.json")
        q = {n["name"]: n["parameters"].get("query", "") for n in wf["nodes"]}
        self.assertIn("processada_em = now()", q["Marcar processada"])
        self.assertIn("turno_id = NULL", q["Desmarcar turno"])
        self.assertIn("ON CONFLICT (mensagem_id_canal) DO NOTHING", q["Inserir mensagem"])
        self.assertIn("{{BV:workflows_sub.entregar_rajada}}", json.dumps(wf))

    def _grafo(self):
        _, wf = carregar("bv-recepcao.json")
        n = {x["name"]: x for x in wf["nodes"]}
        return n, {o: [[d["node"] for d in s] for s in c["main"]] for o, c in wf["connections"].items()}

    def test_posse_so_liberada_pelo_dono(self):  # FR-012 / CA-5
        n, g = self._grafo()
        for nome in ("Marcar processada", "Desmarcar turno"):
            self.assertIn("count(*)", n[nome]["parameters"]["query"])
        self.assertEqual(g["Marcar processada"], [["Dono apos entrega?"]])
        self.assertEqual(g["Dono apos entrega?"], [["Liberar posse"], ["Fim"]])
        self.assertEqual(g["Dono apos falha?"], [["Liberar posse apos falha"], ["Falha da entrega"]])
        self.assertEqual(g["Turno vazio?"][0], ["Ainda dono vazio?"])
        self.assertEqual(g["Ainda dono vazio?"], [["Liberar posse turno vazio"], ["Fim"]])
        # nenhum DEL de posse e alcancavel sem passar por um teste de dono
        for d in ("Liberar posse", "Liberar posse apos falha", "Liberar posse turno vazio"):
            pais = [o for o, s in g.items() if any(d in x for x in s)]
            self.assertTrue(pais and all(p.startswith(("Dono", "Ainda dono")) for p in pais), (d, pais))

    def test_falhas_registradas_sem_pii(self):  # FR-025 / FR-007
        n, g = self._grafo()
        self.assertEqual(g["Responder 400"], [["Registrar falha payload"]])
        self.assertEqual(g["Registrar falha Redis"], [["Fim Redis indisponivel"]])
        self.assertEqual(g["Desmarcar turno"], [["Registrar falha entrega"]])
        for o, s in g.items():
            if o != "Registrar falha Redis":
                self.assertFalse(any("Fim Redis indisponivel" in x for x in s), o)
        for nome in ("Registrar falha Redis", "Registrar falha payload", "Registrar falha entrega"):
            p = n[nome]["parameters"]
            self.assertIn("INSERT INTO falhas_recepcao", p["query"])
            blob = json.dumps(p).lower()
            for proibido in ("telefone", "conteudo", "token", "midia"):
                self.assertNotIn(proibido, blob, nome)
            self.assertEqual(n[nome]["onError"], "continueRegularOutput")  # log nunca derruba o fluxo

    def test_janela_maior_so_no_cumprimento_sozinho(self):
        n, _ = self._grafo()
        amt = n["Esperar janela"]["parameters"]["amount"]
        self.assertEqual(amt, "={{ $('Normalizar').first().json.msg.soSaudacao ? {{BV:buffer.janela_saudacao_s}} : {{BV:buffer.janela_s}} }}")  # ramos invertidos reprovam
        for a in ("integracao", "producao"):
            b = json.load(open(os.path.join(RAIZ, "config", "ambientes", a + ".json"), encoding="utf-8"))["buffer"]
            self.assertTrue(b["janela_s"] <= b["janela_saudacao_s"] <= b["teto_s"] and b["janela_saudacao_s"] < 65, a)  # 65 s: o Wait passa a gravar a execucao

    def test_resposta_so_depois_de_gravar(self):  # FR-001..FR-004
        n, g = self._grafo()
        self.assertEqual(g["Roteador"][3], ["Upsert contato"])
        self.assertEqual(g["Upsert contato"], [["Contar taxa"], ["Registrar falha contato"]])  # limite de taxa por contato antes de gravar a mensagem (revisao de 17/11)
        self.assertEqual(g["Contar taxa"], [["Taxa ok?"]])
        self.assertEqual(g["Taxa ok?"], [["Titulo de confirmacao?"], ["Responder 200 taxa"]])  # mensagens-agendadas: titulo da lista antes do buffer
        self.assertEqual(g["Responder 200 taxa"], [["Registrar taxa"]])
        self.assertEqual(g["Titulo de confirmacao?"], [["Confirmacao aberta?"], ["Inserir mensagem"]])
        self.assertEqual(g["Confirmacao aberta?"], [["Rota do titulo"]])
        self.assertEqual(g["Rota do titulo"], [["Consumir titulo?"]])
        self.assertEqual(g["Consumir titulo?"], [["Responder 200 titulo"], ["Inserir mensagem"]])
        self.assertEqual(g["Inserir mensagem"], [["Gravada?"], ["Registrar falha mensagem"]])
        self.assertEqual(g["Gravada?"], [["Responder 200 aceita"], ["Responder 200 descartada"]])
        self.assertEqual(g["Registrar falha contato"], [["Responder 500"]])
        self.assertEqual(g["Registrar falha mensagem"], [["Responder 500"]])
        # unico caminho ate o 200 de aceita passa por Gravada?
        pais = [o for o, s in g.items() if any("Responder 200 aceita" in x for x in s)]
        self.assertEqual(pais, ["Gravada?"])
        for nome in ("Upsert contato", "Inserir mensagem"):
            self.assertEqual(n[nome]["onError"], "continueErrorOutput")
        # sem alwaysOutputData: ele joga item vazio na saida 0 mesmo com erro, e o erro viraria "descartada"
        self.assertNotIn("alwaysOutputData", n["Inserir mensagem"])
        self.assertIn("SELECT (SELECT id FROM ins) AS id, $1::bigint AS contato_id", n["Inserir mensagem"]["parameters"]["query"])
        self.assertEqual(n["Responder 500"]["parameters"]["options"]["responseCode"], 500)
        for nome, motivo in (("Registrar falha contato", "contato_falhou"), ("Registrar falha mensagem", "mensagem_falhou")):
            self.assertEqual(n[nome]["onError"], "continueRegularOutput")  # FR-004
            p = n[nome]["parameters"]
            self.assertIn(f"'gravacao', '{motivo}'", p["query"])
            blob = json.dumps(p).lower()
            for proibido in ("telefone", "conteudo", "token", "midia", "error"):
                self.assertNotIn(proibido, blob, nome)

    def test_dedupe_por_conteudo_no_mesmo_statement(self):  # FR-010..FR-012
        n, g = self._grafo()
        q = n["Inserir mensagem"]["parameters"]["query"]
        self.assertIn("ON CONFLICT (contato_id, hash_conteudo) DO UPDATE SET visto_em = now()", q)
        self.assertIn("sha256(convert_to($4::text, 'UTF8'))", q)
        self.assertIn("$2::text IS NULL AND $3::text = 'texto'", q)  # so texto sem id gera marca
        self.assertIn("$3::text <> 'texto' OR $2::text IS NOT NULL OR EXISTS (SELECT 1 FROM marca)", q)  # midia e id fora
        self.assertNotIn("||", q)  # sem concatenacao
        r = n["Inserir mensagem"]["parameters"]["options"]["queryReplacement"]
        self.assertIn("{{BV:dedup.conteudo_janela_s}}", r)
        self.assertEqual(g["Responder 200 aceita"], [["Limpar marcas"]])
        self.assertEqual(g["Limpar marcas"], [["Abrir tentativa"]])
        self.assertEqual(g["Abrir tentativa"], [["Marcar ultima"]])
        self.assertEqual(n["Limpar marcas"]["onError"], "continueRegularOutput")
        self.assertIn("DELETE FROM marcas_conteudo", n["Limpar marcas"]["parameters"]["query"])

    def test_grava_e_devolve_metadados_de_midia(self):  # audio-imagem FR-002
        n, g = self._grafo()
        q = n["Inserir mensagem"]["parameters"]["query"]
        for col in ("midia_mime", "midia_segundos", "midia_bytes"):
            self.assertIn(col, q)
            self.assertIn("m." + col, n["Montar turno"]["parameters"]["query"])
        r = n["Inserir mensagem"]["parameters"]["options"]["queryReplacement"]
        for campo in ("midiaMime", "midiaSegundos", "midiaBytes"):
            self.assertIn("msg." + campo, r)
        self.assertIn("midia_bytes:", n["Montar entrega"]["parameters"]["jsCode"])

    def test_tempo_maximo_da_execucao_parametrizado(self):  # FR-006 / dec-020
        texto, wf = carregar("bv-recepcao.json")
        self.assertEqual(wf["settings"]["executionTimeout"], "{{BV:NUM:execucao.timeout_s}}")
        self.assertNotIn("redis-op", texto)
        for n in wf["nodes"]:
            if n["type"] == "n8n-nodes-base.redis" and n["name"].startswith(("Marcar", "Ler", "Tomar")):
                self.assertEqual(n["onError"], "continueErrorOutput", n["name"])
        for a in ("integracao", "producao"):
            cfg = json.load(open(os.path.join(RAIZ, "config", "ambientes", a + ".json"), encoding="utf-8"))
            self.assertIsInstance(cfg["execucao"]["timeout_s"], int)
            self.assertGreater(cfg["execucao"]["timeout_s"], cfg["buffer"]["teto_s"] + cfg["lock"]["espera_s"] * cfg["lock"]["tentativas"] + cfg["buffer"]["janela_saudacao_s"])
            self.assertEqual(cfg["dedup"]["conteudo_janela_s"], 10)

    def test_vigia_registra_tentativas_estouradas(self):  # block-003 / dec-025
        _, wf = carregar("bv-vigia.json")
        tipos = {n["name"]: n["type"] for n in wf["nodes"]}
        self.assertIn("n8n-nodes-base.scheduleTrigger", tipos.values())
        q = [n for n in wf["nodes"] if n["type"] == "n8n-nodes-base.postgres"][0]["parameters"]
        self.assertIn("DELETE FROM tentativas_recepcao", q["query"])
        self.assertIn("'tempo_esgotado'", q["query"])
        self.assertIn("{{BV:execucao.timeout_s}}", q["options"]["queryReplacement"])
        self.assertNotIn("conteudo", q["query"])  # sem PII
        # PROD, 2026-11-15: uma mensagem ficou 2h25 sem resposta porque o turno travou e morreu em silencio. O vigia fecha o turno
        # preso e avisa o cliente, so se ele ainda nao recebeu resposta e nao esta com a equipe.
        for t in ("UPDATE turnos SET estado = 'falhou', concluido_em = now() WHERE estado = 'em_andamento'", "s.direcao = 'saida' AND s.criado_em > x.desde", "k.pedido->>'handoff'"):
            self.assertIn(t, q["query"])
        self.assertEqual(q["query"].count("("), q["query"].count(")"))
        vn = {n["name"]: n for n in wf["nodes"]}
        dest = lambda n, i=0: [d["node"] for d in wf["connections"][n]["main"][i]]
        self.assertEqual((dest("Registrar estouradas"), dest("Envia aviso?", 0), dest("Envia aviso?", 1), dest("Resultado aviso")), (["Montar aviso"], ["Enviar aviso"], ["Resultado aviso"], ["Gravar aviso"]))
        self.assertIn("{{BV:textos.contingencia}}", vn["Montar aviso"]["parameters"]["jsCode"])
        self.assertEqual(vn["Enviar aviso"]["credentials"]["httpHeaderAuth"]["id"], "{{BV:credenciais.chatmaster}}")
        self.assertIn("'vigia-'", vn["Gravar aviso"]["parameters"]["query"])
        _, er = carregar("sub/entregar-rajada.json")
        mo = next(n for n in er["nodes"] if n["name"] == "Modelo")["parameters"]["options"]
        self.assertEqual((mo["timeout"], mo["maxRetries"]), ("{{BV:NUM:agente.modelo_timeout_ms}}", "{{BV:NUM:agente.modelo_retentativas}}"))  # chamada travada falha rapido e cai na contingencia
        self.assertEqual(next(n for n in er["nodes"] if n["name"] == "Modelo reserva")["parameters"]["options"], mo)  # a reserva tem as mesmas opcoes
        _, rc = carregar("bv-recepcao.json")
        nos = {n["name"]: n for n in rc["nodes"]}
        for fim in ("Fim", "Fim Redis indisponivel", "Fim sem posse"):
            self.assertIn("DELETE FROM tentativas_recepcao", nos[fim]["parameters"]["query"])
        self.assertIn("DELETE FROM tentativas_recepcao", nos["Registrar falha entrega"]["parameters"]["query"])


if __name__ == "__main__":
    unittest.main()


class LimiteDeTaxa(unittest.TestCase):  # revisao de 17/11: um numero so nao enche a fila de execucoes
    @classmethod
    def setUpClass(cls):
        wf = json.load(open(os.path.join(RAIZ, "workflows", "bv-recepcao.json"), encoding="utf-8"))
        cls.nos = {n["name"]: n for n in wf["nodes"]}

    def test_conta_por_contato_e_minuto_sem_telefone_na_chave(self):
        n = self.nos["Contar taxa"]
        self.assertEqual(n["parameters"]["key"], "={{ '{{BV:redis.prefixo}}taxa:' + $('Upsert contato').first().json.contato_id + ':' + Math.floor(Date.now() / 60000) }}")
        self.assertEqual([n["parameters"]["operation"], n["parameters"]["expire"], n["parameters"]["ttl"]], ["incr", True, 120])
        self.assertEqual(n["onError"], "continueRegularOutput")  # Redis fora: a mensagem segue (o limite nao pode calar o atendimento)

    def test_acima_do_limite_responde_200_e_registra_uma_vez(self):
        cond = self.nos["Taxa ok?"]["parameters"]["conditions"]["conditions"][0]
        self.assertIn("|| 0) <= {{BV:taxa.max_por_minuto}}", cond["leftValue"])
        self.assertEqual(self.nos["Responder 200 taxa"]["parameters"]["options"]["responseCode"], 200)
        q = self.nos["Registrar taxa"]["parameters"]["query"]
        self.assertIn("SELECT 'taxa', 'taxa_excedida', $1::bigint WHERE $2::int = $3::int + 1", q)  # so o primeiro evento acima do limite
        self.assertIn("$('Upsert contato').first().json.contato_id", self.nos["Inserir mensagem"]["parameters"]["options"]["queryReplacement"])
        for a in ("integracao", "producao"):
            self.assertEqual(json.load(open(os.path.join(RAIZ, "config", "ambientes", a + ".json"), encoding="utf-8"))["taxa"]["max_por_minuto"], 30)
