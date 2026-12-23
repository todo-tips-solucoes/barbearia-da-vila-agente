import time, json, os, re, shutil, subprocess, unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def ler(rel):
    with open(os.path.join(RAIZ, rel), encoding="utf-8") as f:
        return f.read()


class BvGraces(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.texto = ler("workflows/sub/bv-graces.json")
        cls.wf = json.loads(cls.texto)
        cls.nos = {n["name"]: n for n in cls.wf["nodes"]}
        cls.js = ler("workflows/shared/graces.js")

    def test_conexoes_referenciam_nos_existentes(self):
        for origem, c in self.wf["connections"].items():
            self.assertIn(origem, self.nos)
            for saida in c["main"]:
                for d in saida:
                    self.assertIn(d["node"], self.nos)

    def test_handoff_transfere_ticket_apos_persistir_e_registra_falha(self):  # 3.4.2b, sonda S5
        c = self.wf["connections"]
        self.assertEqual(c["Persistir"]["main"][0][0]["node"], "Nome do contato?")  # o ramo do nome (D5) fica entre o Persistir e o Handoff?
        self.assertEqual([c["Nome do contato?"]["main"][1][0]["node"], c["Registrar nome"]["main"][0][0]["node"]], ["Handoff?", "Handoff?"])
        self.assertEqual(c["Handoff?"]["main"][1][0]["node"], "Saida")  # sem handoff segue direto
        h = self.nos["Transferir ticket"]
        self.assertEqual(h["parameters"]["url"], "=https://api.chatmasterveloz.com{{ '/api/tickets/updateAPI' }}")
        self.assertIn("ticketId", h["parameters"]["jsonBody"])
        self.assertIn("queueId", h["parameters"]["jsonBody"])
        self.assertNotIn("changequeue", self.texto)
        self.assertIn("handoff_falhou", self.nos["Registrar handoff"]["parameters"]["query"])
        # item 26: toda transferencia grava o inicio em handoffs (uma aberta por contato), com o motivo so em letras
        rh = self.nos["Registrar handoff"]["parameters"]
        self.assertIn("INSERT INTO handoffs (contato_id, motivo) VALUES ($1::bigint, COALESCE(NULLIF(left(regexp_replace($3::text, '[^a-z_]', '', 'g'), 60), ''), 'nao_informado')) ON CONFLICT (contato_id) WHERE situacao = 'aberto' DO NOTHING", rh["query"])
        self.assertTrue(rh["options"]["queryReplacement"].endswith("String(($('Efeitos').first().json.resultado || {}).motivo || ''), $('Efeitos').first().json.handoff.queueId] }}"))
        # S2 (16/12): a transferencia aceita (2xx) grava a fila humana no contato, para o vigia ve-la; o prazo (fila_interacao_em) nao e tocado
        self.assertIn("fl AS (UPDATE contatos SET fila_id = $4::int, atualizado_em = now() WHERE id = $1::bigint AND $2::int BETWEEN 200 AND 299 RETURNING 1)", rh["query"])
        self.assertNotIn("fila_interacao_em", rh["query"])
        self.assertIn("ticket_id", self.nos["Contexto"]["parameters"]["query"])  # ticketId vem do estado, nunca do modelo

    def test_nome_do_contato_no_chat_master(self):  # owner, 07/12, D5: ramo linear depois do Efeitos, sem ciclo e sem derrubar o turno
        c = self.wf["connections"]
        alvo = lambda n: [[x["node"] for x in saida] for saida in c[n]["main"]]
        self.assertEqual([alvo("Persistir"), alvo("Nome do contato?"), alvo("Atualizar contato"), alvo("Registrar nome")],
                         [[["Nome do contato?"]], [["Atualizar contato"], ["Handoff?"]], [["Registrar nome"]], [["Handoff?"]]])
        self.assertFalse({"Nome do contato?", "Atualizar contato", "Registrar nome"} & {d["node"] for n in ("Handoff?", "Ticket conhecido?", "Transferir ticket", "Registrar handoff", "Aviso equipe", "Avisa?", "Enviar aviso equipe")
                                                                                     for saida in c.get(n, {}).get("main", []) for d in saida})  # nada volta ao ramo: sem ciclo
        self.assertIn("String(!!$('Efeitos').first().json.contato)", self.nos["Nome do contato?"]["parameters"]["conditions"]["conditions"][0]["leftValue"])
        h = self.nos["Atualizar contato"]
        p = h["parameters"]
        self.assertEqual([p["method"], p["url"], p["jsonBody"]], ["POST", "=https://api.chatmasterveloz.com{{ $('Efeitos').first().json.contato.path }}", "={{ JSON.stringify($('Efeitos').first().json.contato.body) }}"])
        self.assertEqual([p["options"]["timeout"], p["options"]["response"]["response"]["neverError"], h["onError"], h.get("retryOnFail")], ["{{BV:NUM:graces.timeout_ms}}", True, "continueRegularOutput", None])
        self.assertEqual(h["credentials"]["httpHeaderAuth"]["id"], "{{BV:credenciais.chatmaster}}")  # a mesma credencial do Transferir ticket
        self.assertEqual(h["credentials"], self.nos["Transferir ticket"]["credentials"])
        e = self.nos["Efeitos"]["parameters"]["jsCode"]
        self.assertIn("contato: bvMContatoNome((j.final.efeitos || {}).contato_nome, $('Contexto').first().json.contato_canal_id, BV_CONTATO_NOME_TESTE)", e)  # o nome so do efeito (Graces), o id so do estado
        self.assertIn("{{BV:INCLUDE:shared/config.js}}", e)  # a trava do TESTE mora em config.js
        self.assertIn("(SELECT chatmaster_contato_id FROM contatos WHERE id = x.cid) AS contato_canal_id", self.nos["Contexto"]["parameters"]["query"])
        r = self.nos["Registrar nome"]
        self.assertTrue(r.get("alwaysOutputData"))  # sem linha devolvida o turno ainda chega ao Handoff? e a Saida
        q = r["parameters"]["query"]
        self.assertIn("SELECT 'chatmaster', 'chatmaster|contato_nome_falhou', 'contact/update', 'contato_nome_falhou', $2::int, $1::bigint WHERE $2::int IS NULL OR $2::int NOT BETWEEN 200 AND 299", q)
        self.assertIn("pedido = pedido || '{\"contato_nome\": \"\"}'::jsonb", q)  # falhou: a sessao nao tenta de novo, a proxima sim (bvgContatoNome)
        self.assertNotIn("name", q)  # nenhum nome em registro
        self.assertEqual(r["parameters"]["options"]["queryReplacement"], "={{ [$('Efeitos').first().json.params[0], $json.statusCode || null] }}")
        if not shutil.which("node"):
            self.skipTest("node ausente")
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_nome", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        def contato(efeitos, canal, amb="producao"):
            js = json.loads(dep.renderizar(json.dumps({"js": e}), json.loads(ler(f"config/ambientes/{amb}.json")), RAIZ))["js"]
            ent = [{"final": {"resultado": {"ok": True}, "efeitos": efeitos}, "st": {"in": {"contato_id": "7", "turno_id": "11111111-1111-4111-8111-111111111111"}}}]
            refs = {"Contexto": [{"pedido": {}, "ticket_id": None, "contato_canal_id": canal}], "Gatilho": [{"telefone": "+5511988887777"}]}
            out = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": js, "input": ent, "refs": refs}))
            self.assertEqual(out.returncode, 0, out.stderr[:500])
            return json.loads(out.stdout)[0]["contato"]
        self.assertEqual(contato({"contato_nome": "Carlos Mendes"}, "138449"), {"path": "/api/contact/update", "body": {"id": "138449", "name": "Carlos Mendes"}})
        self.assertIsNone(contato({}, "138449"))  # sem o efeito (lista de familia, escolher_cliente, demais ferramentas): nada sai
        self.assertIsNone(contato({"contato_nome": "Carlos Mendes"}, None))  # contato ainda sem id do Chat Master: nada sai
        # TESTE: so o contato simulado do R58; o contato real para o qual apontam os eventos simulados da suite nunca e tocado
        self.assertEqual(json.loads(ler("config/ambientes/integracao.json"))["teste"]["contato_nome_ids"], [242273])
        self.assertIsNone(contato({"contato_nome": "Carlos Mendes"}, "138449", "integracao"))
        self.assertEqual(contato({"contato_nome": "Carlos Mendes"}, "242273", "integracao")["body"], {"id": "242273", "name": "Carlos Mendes"})

    def test_gatilho_so_aceita_campos_do_contrato(self):
        g = self.nos["Gatilho"]
        self.assertEqual(g["type"], "n8n-nodes-base.executeWorkflowTrigger")
        campos = {v["name"] for v in g["parameters"]["workflowInputs"]["values"]}
        permitidos = set(re.search(r"BVG_CAMPOS = \[(.*?)\]", self.js, re.S).group(1).replace("'", "").replace("\n", "").replace(" ", "").split(","))
        self.assertEqual(campos, permitidos)
        self.assertNotIn("idCliente", campos | {"id_cliente"})  # FR-020: o modelo nunca informa o cliente
        self.assertIn("bvGNormalizar", self.nos["Normalizar"]["parameters"]["jsCode"])

    def test_http_graces_com_timeout_neverError_e_credencial(self):
        https = [n for n in self.wf["nodes"] if n["type"] == "n8n-nodes-base.httpRequest" and n["name"] not in ("Transferir ticket", "Enviar aviso equipe", "Atualizar contato")]  # os tres do Chat Master tem teste proprio
        self.assertEqual(len(https), 2)  # laco: 1 sem corpo + 1 com corpo
        for n in https:
            p = n["parameters"]
            self.assertTrue(p["url"].startswith("=https://{{BV:graces.host}}/public/v1"))
            self.assertEqual(p["options"]["timeout"], "{{BV:NUM:graces.timeout_ms}}")
            self.assertTrue(p["options"]["response"]["response"]["neverError"])
            self.assertEqual(n["credentials"]["httpHeaderAuth"]["id"], "{{BV:credenciais.graces}}")
            self.assertEqual(n["onError"], "continueRegularOutput")
            self.assertIs(p["sendQuery"], True)  # schema exige booleano literal
            self.assertIs(p["sendBody"], n["name"].endswith("corpo"))

    def test_nunca_usa_agenda_completa(self):  # FR-020 / contrato regra 5
        self.assertNotIn("/agenda/completa", self.texto)
        self.assertNotIn("agenda/completa", self.js)

    def test_idcliente_so_do_pedido_ou_telefone(self):  # FR-020
        self.assertNotRegex(self.js, r"\bi\.(idCliente|id_cliente)\b")
        self.assertIn("ctx.pedido.idCliente", self.js)
        self.assertIn("qs: { celular: c } });", self.js)  # o celular buscado e sempre o deste WhatsApp (bvgReqCelular)
        self.assertEqual(self.js.count("bvgReqCelular(i.telefone"), 3)  # identificar, meus_agendamentos e a 2a busca, sem o 9

    def test_filtros_aplicados_antes_da_saida(self):  # FR-012 / FR-013
        def corpo(caso):
            a = self.js.rindex(f"case '{caso}':")
            return self.js[a:a + 2500]  # o passo de listar_servicos cresceu com cabelo e barba (24/11)
        b = corpo("listar_barbeiros")
        self.assertLess(b.index("bvgBarbeiros"), b.index("bvMontarOferta"))  # bvgBarbeiros = bvFiltrarBarbeiros e depois a fila
        d = self.js[self.js.index("const bvgBarbeiros ="):][:600]
        self.assertIn("bvgFila(bvFiltrarBarbeiros(", d)  # o filtro e o argumento da fila: roda antes, sempre
        s = corpo("listar_servicos")
        self.assertLess(s.index("bvFiltrarServicos"), s.index("bvMontarOferta"))
        self.assertIn(".trim()", d)  # apelido com espaco no final
        for nome in ("Planejar", "Passo"):
            self.assertIn("{{BV:INCLUDE:shared/agente.js}}", self.nos[nome]["parameters"]["jsCode"])

    def test_sql_so_com_parametros(self):
        qs = {n: x for n, x in self.nos.items() if x["type"] == "n8n-nodes-base.postgres"}
        self.assertEqual(set(qs), {"Contexto", "Substituir pendente", "Persistir", "Registrar handoff", "Registrar nome"})
        for nome, n in qs.items():
            q = n["parameters"]["query"]
            self.assertIn("$1", q, nome)
            self.assertNotIn("{{", q, nome)
            self.assertNotIn("${", q, nome)
            self.assertNotIn("'+", q.replace(" ", ""), nome)
            self.assertTrue(n["parameters"]["options"]["queryReplacement"].startswith("={{"), nome)
        persistir = qs["Persistir"]["parameters"]["query"]
        self.assertEqual(sorted({int(x) for x in re.findall(r"\$(\d+)", persistir)}), list(range(1, 19)))
        self.assertIn("ct AS (UPDATE contatos SET como_conheceu = $18::text", persistir)  # 0011: como conheceu, so por parametro
        self.assertEqual(persistir.count("("), persistir.count(")"))  # CTE a mais quebrou o SQL inteiro (2026-11-14)
        # mensagens-agendadas 3.1.2: cancela pendentes, insere por idAgenda sem duplicar, fora da lista de escrita nasce cancelada
        for trecho in ("mc AS (UPDATE mensagens_agendadas", "ma AS (INSERT INTO mensagens_agendadas", "ON CONFLICT (graces_agendamento_id, tipo, inicio) WHERE situacao = 'pendente' DO UPDATE",
                       "(x.inicio IS NULL OR m.inicio = x.inicio::timestamp)", "y.inicio::timestamp = m.inicio",  # M17: chave por ocorrencia, nao por idAgenda
                      
                       "'fora_da_lista'", "y.motivo IS NULL", "m.situacao <> 'pendente'",
                       "m.situacao = 'pendente' AND m.reservada_em IS NULL AND NOT EXISTS",  # item 9: reservada nao e cancelada (o envio grava)
                       "me AS (UPDATE mensagens_agendadas m SET motivo = x.motivo",  # item 3: confirmacao ja enviada fica encerrada
                       "m.tipo IN ('confirmacao','lembrete_dia') AND m.resposta IS NULL AND ((m.situacao = 'enviada' AND m.motivo IS NULL) OR (m.situacao = 'falhou' AND m.motivo = 'incerto'))",  # G-b, 16/12: a incerta tambem
                       "$17::jsonb IS NOT NULL AND NOT EXISTS"):  # item 8: fora_da_lista so com lista (TESTE)
            self.assertIn(trecho, persistir)
        ef = self.nos["Efeitos"]["parameters"]["jsCode"]
        self.assertIn("{{BV:INCLUDE:shared/mensagens.js}}", ef)
        self.assertIn("bvGParams(j.st.in, j.final.efeitos, msg)", ef)
        self.assertIn("'{{BV:mensagens.ativo}}' === 'True'", ef)

    def test_fase2_so_com_proposta_pendente_do_turno_anterior(self):  # FR-007 / 4.2.2
        q = self.nos["Contexto"]["parameters"]["query"]
        for trecho in ("estado = 'pendente'", "contato_id = $1::bigint", "turno_id::text <> $3::text", "make_interval(mins => $4::int)",
                       "ANY(string_to_array($5::text"):
            self.assertIn(trecho, q)
        self.assertIn("{{BV:proposta.validade_min}}", self.nos["Contexto"]["parameters"]["options"]["queryReplacement"])
        # revalida antes de escrever e o POST/PUT so nasce depois da revalidacao
        self.assertLess(self.js.index("etapa === 'reval'"), self.js.index("m: 'POST', path: '/agenda', body: bvgCorpoAgendar(d.idCliente"))

    def test_pacote_item_12(self):  # owner, 2026-11-23: agendar abatendo do pacote
        # um so lugar monta o corpo do POST /agenda, com exatamente um entre o servico e a secao do pacote
        self.assertEqual(self.js.count("m: 'POST', path: '/agenda', body: bvgCorpoAgendar("), 2)
        self.assertNotIn("path: '/agenda', body: {", self.js)
        self.assertIn("...(secao ? { idClienteItemPacote: secao } : { idServico: x.idServico })", self.js)
        # a secao so nasce da leitura da Graces: nenhum campo de entrada (modelo ou Gatilho) a carrega, e so ha GET em /agenda/pacotes
        i = self.js.index("const BVG_CAMPOS")
        self.assertNotIn("acote", self.js[i:self.js.index("];", i)])
        self.assertNotIn("acote", json.dumps(self.nos["Gatilho"]["parameters"]))
        self.assertEqual(self.js.count("path: '/agenda/pacotes'"), 1)
        # um construtor so; sem servico le todos os pacotes do cliente (cabelo e barba de quem tem pacote, 24/11)
        self.assertIn("({ m: 'GET', path: '/agenda/pacotes', qs: idServico ? { idCliente, idServico } : { idCliente } })", self.js)

    def test_agendar_reivindica_a_proposta_de_remarcar(self):
        # 27/11: `agendar` no horario de uma busca de remarcacao grava a proposta de reagendar; no sim, o modelo pode repetir a mesma
        # ferramenta. Sem isto o Contexto nao reivindicava, saia proposta_expirada, a fase 1 convertia de novo e o "posso confirmar?"
        # voltava. Reagendar nao executa agendar. Desde 28/11 o cancelar reivindica tambem reagendar e trocar_servico, e o reagendar, trocar_servico.
        # O mapa fica num lugar so (BVG_ACOES): o bvGNormalizar devolve `acoes` e o no reivindica por $json.in.acoes (revisao de 28/11)
        rep = self.nos["Contexto"]["parameters"]["options"]["queryReplacement"]
        self.assertIn("{{BV:proposta.validade_min}}, $json.in.acoes || '', {{BV:retomada.resposta_max_min}}", rep)
        self.assertNotIn("trocar_servico", rep)
        self.assertNotIn("$json.in.operacao", rep)
        self.assertIn("if (v.proposta_id !== undefined) v.acoes = BVG_ACOES[v.operacao] || '';", self.js)
        self.assertIn("const BVG_ACOES = { agendar: 'agendar,trocar_servico,agendar_conjunto,reagendar', reagendar: 'reagendar,trocar_servico', cancelar: 'cancelar,cancelar_conjunto,reagendar,trocar_servico' };", self.js)
        self.assertIn("AND acao = ANY(string_to_array($5::text, ','))", self.nos["Contexto"]["parameters"]["query"])  # a reivindicacao continua pela acao da proposta

    def test_cancelar_com_agendar_pendente_vira_remarcacao(self):
        # PROD, 25/11: com um agendar aguardando o sim, o cliente pediu para cancelar o outro agendamento; a proposta de agendar virou
        # substituida, o cancelamento saiu e o horario novo nunca foi criado. O Contexto devolve a proposta pendente do contato (na
        # validade, com a marca de ser deste turno) e a fase 1 do cancelar a converte em remarcacao. Nenhum no, parametro ou chamada nova.
        q = self.nos["Contexto"]["parameters"]["query"]
        # A consulta inteira, presa por comparacao (terceira revisao de 28/11: a clausula "entrada deste turno depois da pergunta" da
        # reivindicacao podia sair sem teste nenhum falhar). Pedacos: `v`, a proposta pendente do contato que ainda vale (30 min, ou a
        # retomada), lida pelo indice unico de pendentes e escrita uma vez; `k`, a reivindicacao, que confere na propria linha o
        # estado, o contato, o turno, a acao e a entrada depois da pergunta (e isso que a deixa atomica entre duas chamadas) e a
        # validade por `v`; `i`, a info da proposta pedida, com a acao e se ainda vale; e a selecao, em que `pendente` le direto de `v`.
        consulta = (
            "WITH v AS (SELECT p.id, p.acao, p.dados, p.turno_id FROM propostas p WHERE p.contato_id = $1::bigint AND p.estado = 'pendente' AND (p.criada_em > now() - make_interval(mins => $4::int) OR EXISTS (SELECT 1 FROM conversas r WHERE r.contato_id = $1::bigint AND r.retomada_em > p.criada_em AND r.retomada_em > now() - make_interval(mins => $6::int))) AND "
            "NOT EXISTS (SELECT 1 FROM handoffs hf WHERE hf.contato_id = p.contato_id AND hf.iniciado_em >= p.criada_em) AND NOT EXISTS (SELECT 1 FROM mensagens eq WHERE eq.contato_id = p.contato_id AND eq.direcao = 'saida' AND eq.mensagem_id_canal LIKE 'equipe-%' AND eq.criado_em > p.criada_em))"
            ", k AS (UPDATE propostas SET estado = 'executando', atualizada_em = now() WHERE id::text = $2::text AND contato_id = $1::bigint AND estado = 'pendente' AND turno_id::text <> $3::text AND acao = ANY(string_to_array($5::text, ',')) AND id IN (SELECT id FROM v) AND EXISTS (SELECT 1 FROM mensagens e WHERE e.contato_id = $1::bigint AND e.direcao = 'entrada' AND e.turno_id::text = $3::text AND e.criado_em > (SELECT min(s.criado_em) FROM mensagens s WHERE s.contato_id = $1::bigint AND s.direcao = 'saida' AND s.criado_em >= propostas.criada_em)) RETURNING id::text AS id, acao, dados)"
            ", i AS (SELECT estado, acao, dados, p.id IN (SELECT id FROM v) AS valida, (NOT EXISTS (SELECT 1 FROM handoffs hf WHERE hf.contato_id = p.contato_id AND hf.iniciado_em >= p.criada_em) AND NOT EXISTS (SELECT 1 FROM mensagens eq WHERE eq.contato_id = p.contato_id AND eq.direcao = 'saida' AND eq.mensagem_id_canal LIKE 'equipe-%' AND eq.criado_em > p.criada_em)) AS sem_equipe, turno_id::text = $3::text AS mesmo_turno, NOT EXISTS (SELECT 1 FROM mensagens e WHERE e.contato_id = $1::bigint AND e.direcao = 'entrada' AND e.turno_id::text = $3::text AND e.criado_em > (SELECT min(s.criado_em) FROM mensagens s WHERE s.contato_id = $1::bigint AND s.direcao = 'saida' AND s.criado_em >= p.criada_em)) AS antes_da_pergunta FROM propostas p WHERE p.id::text = $2::text AND p.contato_id = $1::bigint) "
            "SELECT c.pedido, c.opcoes, (SELECT to_jsonb(k) FROM k) AS proposta, (SELECT to_jsonb(i) FROM i) AS info, (SELECT ticket_id FROM contatos WHERE id = x.cid) AS ticket_id, (SELECT chatmaster_contato_id FROM contatos WHERE id = x.cid) AS contato_canal_id, jsonb_build_object('agendados', (SELECT count(*)::int FROM propostas WHERE contato_id = x.cid AND acao IN ('agendar', 'agendar_conjunto') AND estado = 'executada' AND atualizada_em >= date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')) AS dia, "
            '(SELECT COALESCE(jsonb_object_agg(r.prof, r.em), \'{}\'::jsonb) FROM (SELECT it.prof, to_char(max(p.atualizada_em) AT TIME ZONE \'UTC\', \'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"\') AS em FROM propostas p CROSS JOIN LATERAL (SELECT DISTINCT e ->> \'idProfissional\' AS prof FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.dados -> \'itens\') = \'array\' THEN p.dados -> \'itens\' ELSE jsonb_build_array(p.dados) END) e WHERE e @> \'{"indicado": true}\'::jsonb AND e ->> \'idProfissional\' IS NOT NULL) it WHERE $7::int > 0 AND p.estado = \'executada\' AND p.acao IN (\'agendar\', \'agendar_conjunto\', \'reagendar\', \'trocar_servico\') AND p.atualizada_em >= now() - make_interval(days => $7::int) GROUP BY it.prof) r) AS rodizio, '
            "(SELECT jsonb_build_object('acao', v.acao, 'dados', v.dados, 'mesmo_turno', v.turno_id::text = $3::text) FROM v) AS pendente FROM (SELECT $1::bigint AS cid) x LEFT JOIN conversas c ON c.contato_id = x.cid"
        )
        self.assertEqual(q, consulta)
        self.assertEqual((q.count("make_interval(mins => $4::int)"), q.count("make_interval(mins => $6::int)"), q.count("FROM propostas p ")), (1, 1, 3))  # com alias: o v (a guarda da equipe, P8b), o i (P8c) e o rodizio
        self.assertEqual(q.count(" AS pendente"), 1)
        self.assertEqual(sorted({int(n) for n in re.findall(r"\$(\d+)", q)}), list(range(1, 8)))  # os mesmos 7 parametros: a validade e a do $4
        self.assertEqual(q.count("("), q.count(")"))
        # a subconsulta le no maximo uma linha: o indice unico parcial de pendentes por contato
        self.assertIn("CREATE UNIQUE INDEX IF NOT EXISTS propostas_pendente_unica_idx ON propostas (contato_id) WHERE estado = 'pendente';", ler("db/migrations/0006_agente.sql"))
        self.assertEqual(len(self.wf["nodes"]), 25)  # nenhum no novo para isto (os 3 a mais sao o ramo do nome do contato, D5 de 07/12)
        if not shutil.which("node"):
            self.skipTest("node ausente")
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_pendente", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        cfg = json.loads(ler("config/ambientes/integracao.json"))
        wf = {n["name"]: n for n in json.loads(dep.renderizar(self.texto, cfg, RAIZ))["nodes"]}
        tel, teste = "+5511999998888", cfg["graces"]["barbeiro_teste_id"]

        def rodar(no, input_, refs):
            r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                               input=json.dumps({"js": wf[no]["parameters"]["jsCode"], "input": input_, "refs": dict(refs, Gatilho=[{"telefone": tel}])}))
            self.assertEqual(r.returncode, 0, r.stderr[:500])
            return json.loads(r.stdout)
        ent = rodar("Normalizar", [{"operacao": "cancelar", "contato_id": "1", "telefone": tel, "turno_id": "22222222-2222-4222-8222-222222222222", "ambiente": "integracao",
                                    "id_opcao_agendamento": "1", "texto_cliente": "O do dia 03/12 pode cancelar"}], {})[0]
        self.assertTrue(ent["ok"])
        pedido = {"idCliente": "c1", "agendamentos": [{"opcao_id": "1", "idAgenda": "ag03", "horaInicio": "2026-12-03T12:00:00", "idServico": "sv1", "servico": "corte adulto",
                                                        "idProfissional": teste, "profissional": "ZZ TESTE INTEGRACAO - NAO AGENDAR", "recorrente": False}]}
        pend = {"acao": "agendar", "dados": {"idCliente": "c1", "idServico": "sv1", "servico": "corte adulto", "idProfissional": "rod", "barbeiro": "Rodrigo", "data": "2026-11-28", "hora": "09:20", "valor": 90, "minutos": 40}}
        # a linha do Contexto como o no a devolve: a coluna `pendente` chega ao plano
        r = rodar("Planejar", [{"pedido": pedido, "opcoes": {}, "pendente": pend}], {"Normalizar": [ent]})
        self.assertEqual((len(r), "req" in r[0]), (1, False))  # nenhuma chamada a Graces
        f = r[0]["final"]
        self.assertEqual(f["resultado"]["resumo"], "Remarcar corte adulto de 03/12 12:00 para sábado, 28/11 às 09:20 com Rodrigo")
        self.assertEqual([f["efeitos"]["proposta_nova"]["acao"], f["efeitos"]["proposta_nova"]["dados"]["idAgenda"], "opcoes" in f["efeitos"]], ["reagendar", "ag03", False])
        # Efeitos: a proposta nova substitui a pendente (o no Substituir pendente roda com `nova`) e e gravada como reagendar
        e = rodar("Efeitos", [r[0]], {"Normalizar": [ent], "Contexto": [{"ticket_id": None}]})[0]
        self.assertEqual([e["nova"], e["params"][4], json.loads(e["params"][5])["hora"]], [True, "reagendar", "09:20"])
        # a proposta de agendar deste mesmo turno ("marca sábado 9h20 e cancela o do dia 03/12") converte igual
        f = rodar("Planejar", [{"pedido": pedido, "opcoes": {}, "pendente": dict(pend, mesmo_turno=True)}], {"Normalizar": [ent]})[0]["final"]
        self.assertEqual(f["efeitos"]["proposta_nova"]["acao"], "reagendar")
        # sem a coluna (ou nula: sem pendente ou vencida), o cancelar de sempre, com a lista de decisao
        for linha in ({"pedido": pedido, "opcoes": {}}, {"pedido": pedido, "opcoes": {}, "pendente": None}):
            f = rodar("Planejar", [linha], {"Normalizar": [ent]})[0]["final"]
            self.assertEqual([f["efeitos"]["proposta_nova"]["acao"], f["efeitos"]["opcoes"]["tipo"]], ["cancelar", "decisao_cancelamento"])
        # o sim pela ferramenta cancelar: a entrada deriva sim_geral e o plano revalida o horario da remarcacao (nao le a agenda para apagar)
        PID = "55555555-5555-4555-8555-555555555555"
        dados = rodar("Planejar", [{"pedido": pedido, "opcoes": {}, "pendente": pend}], {"Normalizar": [ent]})[0]["final"]["efeitos"]["proposta_nova"]["dados"]

        def sim(fala):
            n = rodar("Normalizar", [{"operacao": "cancelar", "contato_id": "1", "telefone": tel, "turno_id": "33333333-3333-4333-8333-333333333333", "ambiente": "integracao", "proposta_id": PID, "texto_cliente": fala}], {})[0]
            self.assertTrue(n["ok"], fala)
            return rodar("Planejar", [{"pedido": pedido, "opcoes": {}, "proposta": {"id": PID, "acao": "reagendar", "dados": dados}}], {"Normalizar": [n]})
        r = sim("sim")
        self.assertEqual([x["req"]["path"] for x in r], ["/agenda/horarios-livres", "/agenda/agendamentos", "/agenda/horarios"])
        self.assertEqual(r[0]["req"]["qs"], {"idServico": "sv1", "idProfissional": teste, "data": "2026-11-28"})  # TESTE: a escrita vai ao barbeiro de teste
        # sem sim antes da oracao do cancelar a ferramenta nao reivindica a remarcacao (as acoes que chegam ao no nao a incluem): o
        # plano recebe so a `info` da proposta, nada e alterado e sai a pergunta fechada; com a proposta vencida, manda refazer o resumo
        def sem_sim(fala, valida=True):
            n = rodar("Normalizar", [{"operacao": "cancelar", "contato_id": "1", "telefone": tel, "turno_id": "33333333-3333-4333-8333-333333333333", "ambiente": "integracao", "proposta_id": PID, "texto_cliente": fala}], {})[0]
            self.assertEqual((n["ok"], n["in"]["acoes"], n["in"]["sim_no_cancelar"]), (True, "cancelar,cancelar_conjunto", True), fala)
            return rodar("Planejar", [{"pedido": pedido, "opcoes": {}, "info": {"estado": "pendente", "acao": "reagendar", "valida": valida, "mesmo_turno": False, "antes_da_pergunta": False}}], {"Normalizar": [n]})
        for fala in ("Cancelar mesmo", "pode cancelar mesmo", "só cancela por favor"):
            r = sem_sim(fala)
            self.assertEqual((len(r), "req" in r[0], r[0]["final"]["resultado"]["code"], sorted(r[0]["final"]["efeitos"])), (1, False, "cliente_nao_confirmou", ["falha"]), fala)
            self.assertIn("pergunte, numa frase só, se ele confirma o resumo", r[0]["final"]["resultado"]["orientacao"])
            e = rodar("Efeitos", [r[0]], {"Normalizar": [{"in": {"contato_id": "1", "turno_id": "33333333-3333-4333-8333-333333333333"}}], "Contexto": [{"ticket_id": None}]})[0]
            self.assertEqual((e["nova"], e["params"][6], e["params"][7], e["params"][9]), (False, "", None, "graces|sim_so_no_cancelar"), fala)  # nenhuma proposta nova nem alterada
        self.assertEqual(sem_sim("pode cancelar mesmo", valida=False)[0]["final"]["resultado"]["code"], "proposta_expirada")
        # O 5o parametro do Contexto (as acoes que a ferramenta reivindica) sai do Normalizar renderizado e chega igual ao mapa que o no
        # trazia escrito ate 28/11, nas tres operacoes; na fase 1 vai vazio. Sem sim antes da oracao do cancelar, a ferramenta deixa de
        # reivindicar o que nao e cancelamento (a proposta segue pendente)
        rep = wf["Contexto"]["parameters"]["options"]["queryReplacement"]
        self.assertTrue(rep.startswith("={{ ") and rep.endswith(" }}") and "{{BV:" not in rep)

        def params(entrada):
            n = rodar("Normalizar", [dict({"contato_id": "1", "telefone": tel, "turno_id": "33333333-3333-4333-8333-333333333333", "ambiente": "integracao"}, **entrada)], {})[0]
            self.assertTrue(n["ok"], entrada)
            x = subprocess.run(["node", "-e", "const $json = JSON.parse(process.argv[1]); process.stdout.write(JSON.stringify(" + rep[4:-3] + "));", json.dumps(n)], capture_output=True, text=True)
            self.assertEqual(x.returncode, 0, x.stderr[:500])
            return json.loads(x.stdout)
        antes = {"agendar": "agendar,trocar_servico,agendar_conjunto,reagendar", "reagendar": "reagendar,trocar_servico", "cancelar": "cancelar,cancelar_conjunto,reagendar,trocar_servico"}
        for op, acoes in antes.items():
            pr = params({"operacao": op, "proposta_id": PID, "texto_cliente": "sim"})
            self.assertEqual((len(pr), pr[0], pr[1], pr[2], pr[3], pr[4]), (7, "1", PID, "33333333-3333-4333-8333-333333333333", cfg["proposta"]["validade_min"], acoes), op)
            self.assertEqual(params({"operacao": op, "proposta_id": PID})[4], acoes, op)  # sem a fala do turno tambem
        self.assertEqual(params({"operacao": "cancelar", "id_opcao_agendamento": "1"})[1:5:3], ["", ""])  # fase 1: sem proposta e sem acoes
        self.assertEqual(params({"operacao": "agendar", "proposta_id": PID, "texto_cliente": "O do dia 03/12 pode cancelar"})[4], "")
        self.assertEqual(params({"operacao": "reagendar", "proposta_id": PID, "texto_cliente": "pode cancelar o do dia 03"})[4], "")
        self.assertEqual(params({"operacao": "cancelar", "proposta_id": PID, "texto_cliente": "pode cancelar"})[4], "cancelar,cancelar_conjunto")
        self.assertEqual(params({"operacao": "agendar", "proposta_id": PID, "texto_cliente": "sim, e pode cancelar o de quinta"})[4], antes["agendar"])

    def test_fase2_reivindica_propostas_de_conjunto(self):  # achado do roteiro r7/r9: conjunto nunca era reivindicado
        i = self.js.index("const BVG_ACOES")
        for acao in ("agendar_conjunto", "cancelar_conjunto"):
            self.assertIn(acao, self.js[i:i + 300])  # o no le o mapa pelo bvGNormalizar (acoes): test_cancelar_com_agendar_pendente_vira_remarcacao

    def test_escrita_so_no_barbeiro_de_teste(self):  # 4.2.4
        self.assertIn("cfg.ambiente === 'producao' ? !(cfg.escritaLiberada || cfg.testeLiberado) : !cfg.redirecionar", self.js)
        for no in ("Normalizar", "Planejar", "Passo", "Efeitos"):  # a configuracao vem de um lugar so (revisao de 17/11)
            self.assertIn("{{BV:INCLUDE:shared/config.js}}\nconst cfg = bvGCfg(($('Gatilho').first().json || {}).telefone);", self.nos[no]["parameters"]["jsCode"])
            self.assertNotIn("{{BV:graces.", self.nos[no]["parameters"]["jsCode"])
        self.assertIn("escritaLiberada: '{{BV:graces.escrita_liberada}}' === 'True'", ler("workflows/shared/config.js"))  # owner, 2026-11-15: agenda real em PROD por config
        self.assertIn("const prof = redir ? cfg.testeId", self.js)
        self.assertIn("escrita_fora_do_teste", self.js)
        self.assertIn("'{{BV:teste.redirecionar_escrita}}' === 'True'", ler("workflows/shared/config.js"))
        # Cadastro proprio (owner, 2026-11-14): trava por ambiente no config; no TESTE redireciona ao cliente de teste
        for no in ("Normalizar", "Planejar", "Passo", "Efeitos"):
            self.assertIn("cadastroLiberado: '{{BV:cadastro.liberado}}' === 'True', clienteTesteId: '{{BV:cadastro.cliente_teste_id}}'", ler("workflows/shared/config.js"))
        integ, prod = (json.load(open(os.path.join(RAIZ, "config", "ambientes", f"{a}.json"), encoding="utf-8")) for a in ("integracao", "producao"))
        self.assertTrue(integ["teste"]["redirecionar_escrita"] and integ["cadastro"]["cliente_teste_id"])
        self.assertFalse(prod["teste"]["redirecionar_escrita"])
        self.assertEqual((integ["graces"]["escrita_liberada"], prod["graces"]["escrita_liberada"], prod["graces"]["teste_contatos"]), (False, True, []))

    def test_contador_diario_vem_do_banco(self):  # ctx.dia vem do banco, nunca fica vazio (hoje: o teto de agendamentos)
        q = self.nos["Contexto"]["parameters"]["query"]
        self.assertRegex(q, r"AS dia, ")
        self.assertIn("'agendados'", q)
        self.assertIn("America/Sao_Paulo", q)

    def test_sem_codigo_das_ferramentas_de_outra_pessoa(self):  # revisao de 17/11, etapa 4: sairam do agente na etapa 1 e do codigo aqui
        import pathlib
        raiz = pathlib.Path(__file__).resolve().parent.parent
        for arq in ("workflows/shared/graces.js", "workflows/shared/config.js", "workflows/sub/bv-graces.json", "workflows/sub/entregar-rajada.json",
                    "config/ambientes/producao.json", "config/ambientes/integracao.json"):
            t = (raiz / arq).read_text(encoding="utf-8")
            for termo in ("buscar_pessoa", "escolher_pessoa", "cadastrar_terceiro", "terceiroLiberado", "para_terceiro", "busca_pessoa"):
                self.assertNotIn(termo, t, (arq, termo))
        self.assertNotIn("terceiro", json.loads((raiz / "config/ambientes/producao.json").read_text()))

    def test_sem_segredo_nem_log(self):
        self.assertNotIn("console.log", self.texto)
        self.assertNotRegex(self.texto, r"[0-9a-f]{64}")
        self.assertNotRegex(self.texto, r"sk-[A-Za-z0-9]|X-Api-Key|Bearer ")
        self.assertEqual(self.wf["settings"]["saveDataSuccessExecution"], "none")
        self.assertEqual(self.wf["settings"]["saveDataErrorExecution"], "none")

    def test_logica_pura_em_node(self):
        if not shutil.which("node"):
            self.skipTest("node ausente")
        for t in ("agente.test.js", "graces.test.js", "outro-dia.test.js", "decisao-repetida.test.js", "mais-tarde.test.js", "repetir-descrito.test.js"):
            r = subprocess.run(["node", os.path.join(RAIZ, "tests", t)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[-800:])


    def test_laco_de_estagios(self):  # FR-015 / u20: um so HTTP em laco, Passo volta a "Tem chamada?"
        con = self.wf["connections"]
        self.assertEqual(con["Passo"]["main"][0][0]["node"], "Tem chamada?")
        self.assertEqual(con["Tem chamada?"]["main"][0][0]["node"], "Corpo?")
        self.assertEqual(con["Tem chamada?"]["main"][1][0]["node"], "Efeitos")
        self.assertEqual({n for n in self.nos if n.startswith("Graces")}, {"Graces", "Graces corpo"})
        self.assertIn("graces: { max_estagios: {{BV:graces.max_estagios}}", ler("workflows/shared/config.js"))
        self.assertIn("estagios_esgotados", self.js)

if __name__ == "__main__":
    unittest.main()


class EntregarRajadaAgente(unittest.TestCase):
    """Tarefas 5.1.1-5.1.4 e 5.2.1: workflow do turno (AI Agent) e envio pelo Chat Master."""

    @classmethod
    def setUpClass(cls):
        cls.texto = ler("workflows/sub/entregar-rajada.json")
        cls.wf = json.loads(cls.texto)
        cls.nos = {n["name"]: n for n in cls.wf["nodes"]}

    def _destinos(self, nome):
        return {i: [d["node"] for d in s] for i, s in enumerate(self.wf["connections"].get(nome, {}).get("main", []))}

    def test_preparar_conta_a_loja_falando_primeiro(self):  # M04: sem a ligacao, voltar a `hist.length === 0` passaria na suite
        js = self.nos["Preparar"]["parameters"]["jsCode"]
        # val2012 (item 22): a sessao em que nada saiu ainda (a resposta do primeiro turno foi superada) segue cumprimentando
        self.assertIn("primeira_da_sessao: !hist.some((h) => h && h.direcao === 'saida') && !bvLojaFalouPrimeiro(ctx, convite, bvMRecusa(", js)
        if shutil.which("node"):  # agente.js + mensagens.js no mesmo no, com texto.js expandido duas vezes, compila
            import importlib.util
            spec = importlib.util.spec_from_file_location("deploy_n8n_prep", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
            dep = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(dep)
            cfg = json.loads(ler("config/ambientes/integracao.json"))
            rend = json.loads(dep.renderizar(json.dumps({"js": js}), cfg, RAIZ))["js"]
            r = subprocess.run(["node", "-e", "new Function(require('fs').readFileSync(0, 'utf8'))"], input=rend, capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, r.stderr[:500])

    def test_horarios_livres_termina_em_data(self):
        """10/12: com `periodo`/`hora` por ultimo o modelo degenerava (chave inventada, recusa da OpenAI) na manha sem hora.
        A ordem dos $fromAI e a ordem em que ele escreve os argumentos: o objeto termina em `data`, sempre preenchida."""
        v = json.dumps(self.nos["Ferramenta horarios_livres"]["parameters"]["workflowInputs"]["value"])
        campos = re.findall(r"\$fromAI\('([^']+)'", v)
        self.assertEqual(campos[-1], "data")
        for raro in ("id_opcoes_servicos", "id_opcao", "id_opcao_agendamento"):
            self.assertLess(campos.index("periodo"), campos.index(raro))
            self.assertLess(campos.index("hora"), campos.index(raro))

    def test_conexoes_referenciam_nos_existentes(self):
        for origem, c in self.wf["connections"].items():
            self.assertIn(origem, self.nos)
            for saidas in c.values():
                for saida in saidas:
                    for d in saida:
                        self.assertIn(d["node"], self.nos)

    def test_conexao_e_filas_do_config(self):  # owner, 2026-11-14: PROD na conexao 159, fila do agente 106, humana 107
        import glob
        for f in glob.glob(os.path.join(RAIZ, "workflows", "**", "*.json"), recursive=True) + glob.glob(os.path.join(RAIZ, "workflows", "shared", "*.js")):
            t = open(f, encoding="utf-8").read()
            self.assertNotIn("queueId: '0'", t, f)
            self.assertNotRegex(t, r"whatsappId: '1[0-9]{2}'", f)
        prod = json.load(open(os.path.join(RAIZ, "config", "ambientes", "producao.json"), encoding="utf-8"))
        self.assertEqual((prod["chatmaster"], prod["handoff"]["setor_id"], prod["handoff"]["whatsapp_id"]), ({"whatsapp_id": "159", "timeout_ms": 20000, "digitando_timeout_ms": 10000, "queue_id": "107", "user_id": "234", "etiquetas": {"confirmado": 534, "cancelado": 535}}, 106, "159"))  # owner, 2026-11-15: 106 Atendimento (humano), 107 Atendimento Agente
        self.assertNotEqual(prod["credenciais"]["chatmaster"], integ_cred := json.load(open(os.path.join(RAIZ, "config", "ambientes", "integracao.json"), encoding="utf-8"))["credenciais"]["chatmaster"])  # 159 e de outra conta
        integ = json.load(open(os.path.join(RAIZ, "config", "ambientes", "integracao.json"), encoding="utf-8"))
        self.assertEqual((integ["chatmaster"], integ["handoff"]["setor_id"]), ({"whatsapp_id": "160", "timeout_ms": 20000, "digitando_timeout_ms": 10000, "queue_id": "0", "user_id": "100", "etiquetas": {"confirmado": 0, "cancelado": 0}}, 78))
        self.assertIn("handoff: { setor_id: {{BV:handoff.setor_id}}, funcionamento: {{BV:handoff.funcionamento}}, fechados: {{BV:convite.dias_sem_envio}} }", ler("workflows/shared/config.js"))

    def test_corrida_nao_repete_resposta(self):  # atendimentos de 2026-11-15: respostas duplicadas
        self.assertIn("bvCorrida(itens, hist)", ler("workflows/shared/agente.js")[ler("workflows/shared/agente.js").index("function bvSinaisTurno"):])  # 07/12: nos sinais do turno
        self.assertEqual(self.nos["Preparar"]["parameters"]["jsCode"].count("sinais.corrida ?"), 3)  # 18/12: a linha da troca de servico tambem cala na corrida
        c = self.nos["Compor"]["parameters"]["jsCode"]
        self.assertIn("saida = bvSemRepetir(saida, ($('Gatilho').first().json || {}).itens", c)
        self.assertLess(c.index("bvSaudar("), c.index("bvSemRepetir("))  # depois do texto de reformular: saida vazia e silencio, nao "nao entendi"

    def test_jayme_clausula_petrea(self):  # owner, 2026-11-14: so a equipe agenda o Jayme
        self.assertEqual(self._destinos("Sessao"), {0: ["Transferido?"]})  # depois da transferencia o agente fica em silencio
        self.assertEqual(self._destinos("Transferido?"), {0: ["Silencio"], 1: ["So midia?"]})
        self.assertEqual(self._destinos("Silencio"), {0: ["Saidas"]})
        # fila humana (owner, 2026-11-16): silencio pelo ticket na fila; sem fila no evento, vale a marca da transferencia na sessao
        # a regra mora em bvTransferido (agente.js, testada em agente.test.js); o no so a chama
        self.assertIn("const fh = bvTransferido({ porFila: '{{BV:handoff.silencio_por_fila}}' === 'True', filaHumana: {{BV:handoff.setor_id}}, fila: ctx.fila_id, sessaoNova: rec.sessaoNova, handoff: (ctx.pedido || {}).handoff, handoffMs: ctx.handoff_ms, itens: ($('Gatilho').first().json || {}).itens });", self.nos["Decidir silencio"]["parameters"]["jsCode"])
        self.assertIn("transferido: fh.transferido, limpar_handoff: fh.limpar,", self.nos["Preparar"]["parameters"]["jsCode"])
        # S4 (16/12): o inicio da transferencia aberta, para a mensagem que cruzou com ela (bvTransferido)
        self.assertIn("(SELECT (extract(epoch from h.iniciado_em) * 1000)::bigint FROM handoffs h WHERE h.contato_id = x.cid AND h.situacao = 'aberto') AS handoff_ms FROM", self.nos["Ler contexto"]["parameters"]["query"])
        t = self.nos["Ferramenta transferir_atendimento"]["parameters"]
        self.assertEqual(t["workflowInputs"]["value"]["operacao"], "transferir_atendimento")
        self.assertEqual(self.wf["connections"]["Ferramenta transferir_atendimento"]["ai_tool"][0][0]["node"], "Agente")
        self.assertIn("humanos: {{BV:graces.barbeiros_humanos}}", self.nos["Preparar"]["parameters"]["jsCode"])
        for a in ("integracao", "producao"):
            cfg = json.load(open(os.path.join(RAIZ, "config", "ambientes", f"{a}.json"), encoding="utf-8"))
            j = next(h for h in cfg["graces"]["barbeiros_humanos"] if h["id"] == "b623cd84-6068-4a57-9ce6-2f7d9a37a11e")
            self.assertEqual(j["nome"], "Jayme")
            self.assertLessEqual({"Jaime", "Jaimão"}, set(j["apelidos"]))  # 07/12 (175694): o apelido aciona as mesmas barreiras
        self.assertIn("humanos: {{BV:graces.barbeiros_humanos}}", ler("workflows/shared/config.js"))
        for k in ("encaminhar_equipe", "encaminhar_aberta", "encaminhar_fechada"):
            self.assertIn(f"{k}: '{{{{BV:textos.{k}}}}}'", ler("workflows/shared/config.js"))  # texto da transferencia chega a ferramenta

    def test_sessao_comeca_na_mensagem_que_a_abriu(self):  # 2026-11-14: a 1a mensagem sumia do historico do turno seguinte
        q = self.nos["Sessao"]["parameters"]["query"]
        self.assertIn("COALESCE((SELECT min(criado_em) FROM mensagens WHERE contato_id = $1::bigint AND turno_id = $4::uuid), now())", q)
        self.assertNotIn("THEN now()", q)
        self.assertTrue(self.nos["Sessao"]["parameters"]["options"]["queryReplacement"].endswith("$('Gatilho').first().json.turno_id, String(!!$json.limpar_handoff), String(!!$json.transferido), String(!!$json.parar_convite), String(!!$json.recusa_valida)] }}"))
        # convite de volta (27/11): o pedido de parar de receber e gravado aqui, na propria linha do convite (sem coluna nova: o agente nao depende da migracao)
        self.assertIn("oc AS (UPDATE mensagens_agendadas SET motivo = 'parou', atualizado_em = now() WHERE contato_id = $1::bigint AND tipo = 'convite_volta' AND situacao = 'enviada' AND $7::boolean RETURNING 1)", self.nos["Sessao"]["parameters"]["query"])
        # item 26: quando o agente volta a atender o contato, a transferencia aberta e encerrada (com o agente em silencio, nao)
        self.assertTrue(q.startswith("WITH hf AS (UPDATE handoffs SET situacao = 'encerrado', encerrado_em = now(), encerrado_por = 'retorno' WHERE contato_id = $1::bigint AND situacao = 'aberto' AND NOT $6::boolean RETURNING 1), oc AS (UPDATE mensagens_agendadas SET motivo = 'parou'"))
        self.assertIn("RETURNING 1) INSERT INTO conversas", q)
        # ticket fora da fila humana: a marca da transferencia sai, senao toda ferramenta recusava com handoff_ativo (17/11)
        self.assertIn("WHEN $5::boolean THEN conversas.pedido - 'handoff' ELSE conversas.pedido END", q)

    def test_recusa_de_presenca_atravessa_a_sessao_nova(self):
        # PROD/TESTE, 27/11: a recusa por toque ("Não vou poder") nao passa por turno do agente; a mensagem seguinte ("Remarcar") abria
        # sessao nova e o no Sessao levava a recusa para pedido_anterior: as ferramentas nao sabiam mais qual era o agendamento.
        # A validade e uma regra so (bvMRecusa): no Preparar, para o Sessao manter a recusa valida no pedido da sessao nova (a vencida vai
        # embora com o pedido, como sempre); e nas ferramentas (bvgRecusado), com o relogio do Planejar e a mesma janela da configuracao.
        q = self.nos["Sessao"]["parameters"]["query"]
        self.assertIn("recusa_valida: !!bvMRecusa(ctx.pedido, Date.now(), {{BV:conversa.janela_recencia_min}}),", self.nos["Preparar"]["parameters"]["jsCode"])
        # so na sessao nova; sem a chave na conversa nao grava `confirmacao_recusada: null` (jsonb_strip_nulls no objeto montado)
        self.assertIn("pedido = CASE WHEN $2::boolean THEN (CASE WHEN NULLIF($3::text, '') IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('pedido_anterior', NULLIF($3::text, '')::jsonb) END) || (CASE WHEN $8::boolean THEN jsonb_strip_nulls(jsonb_build_object('confirmacao_recusada', conversas.pedido->'confirmacao_recusada')) ELSE '{}'::jsonb END) WHEN $5::boolean THEN conversas.pedido - 'handoff' ELSE conversas.pedido END, opcoes = CASE WHEN $2::boolean THEN '{}'::jsonb ELSE conversas.opcoes END", q)
        self.assertEqual(q.count("$8"), 1)  # na mesma sessao o Sessao nao mexe na recusa (um toque em "Nao vou poder" entre a leitura e a gravacao se perderia)
        self.assertEqual(q.count("("), q.count(")"))
        self.assertEqual(q.count("CASE"), q.count(" END"))
        self.assertIn("const p = bvGPlano(i, { ...$input.first().json, agora_ms: Date.now() }, cfg);", next(n for n in json.loads(ler("workflows/sub/bv-graces.json"))["nodes"] if n["name"] == "Planejar")["parameters"]["jsCode"])
        self.assertIn("recusaJanelaMin: {{BV:conversa.janela_recencia_min}},", ler("workflows/shared/config.js"))
        self.assertIn("agoraMs: Number(ctx0 && ctx0.agora_ms), recusaMin: cfg.recusaJanelaMin }", ler("workflows/shared/graces.js"))

    def test_identifica_o_cliente_antes_do_modelo(self):  # owner, 2026-11-14
        self.assertEqual(self._destinos("Limite?")[1], ["Identificar?"])
        self.assertEqual(self._destinos("Identificar?"), {0: ["Identificar"], 1: ["Cliente"]})
        self.assertEqual(self._destinos("Identificar"), {0: ["Cliente"]})
        self.assertEqual(self._destinos("Cliente"), {0: ["Agente"]})
        idf = self.nos["Identificar"]
        self.assertEqual((idf["type"], idf["onError"]), ("n8n-nodes-base.executeWorkflow", "continueRegularOutput"))  # falha nao derruba o turno
        # F3 (14/12): o mesmo no rele a agenda depois de uma pausa (reler_agenda); a operacao vem do fluxo, nunca do modelo
        self.assertEqual(idf["parameters"]["workflowInputs"]["value"]["operacao"], "={{ $('Preparar').first().json.reler_agenda ? 'reler_agenda' : 'identificar_cliente' }}")
        self.assertEqual(idf["parameters"]["workflowInputs"]["value"]["telefone"], "={{ String($('Gatilho').first().json.telefone) }}")  # nunca do modelo
        self.assertIn("identificar: rec.sessaoNova || !(ctx.pedido || {}).identificado", self.nos["Preparar"]["parameters"]["jsCode"])
        self.assertEqual(self.nos["Agente"]["parameters"]["options"]["systemMessage"], "={{ $('Cliente').first().json.system }}")
        self.assertEqual(self.nos["Agente"]["parameters"]["text"], "={{ $('Cliente').first().json.entrada }}")  # cache da OpenAI (18/12): o contexto do turno abre a mensagem do turno
        self.assertIn("bvContextoCliente(c, bvNeutralizar, p.agora)", self.nos["Cliente"]["parameters"]["jsCode"])
        cad = self.nos["Ferramenta cadastrar_cliente"]["parameters"]["workflowInputs"]
        self.assertTrue({"nome", "nascimento", "como_conheceu"} <= set(cad["value"]) and {"nascimento", "como_conheceu"} <= {x["id"] for x in cad["schema"]})

    def test_gatilho_e_idempotencia_do_turno(self):  # 5.1.1
        self.assertEqual(self.nos["Gatilho"]["id"], "741e271a-ab2d-582e-91f1-bd3affabd0e1")  # mesmo id do stub
        q = self.nos["Registrar turno"]["parameters"]["query"]
        self.assertIn("ON CONFLICT (turno_id) DO NOTHING", q)
        self.assertEqual(self._destinos("Ja tratado?")[0], ["Responder repetido"])
        self.assertIn("Concluir turno", self._destinos("Pos 4?")[0] + self._destinos("Pos 4?")[1])
        cm = self.nos["Compor midia"]["parameters"]["jsCode"]  # 5.1.3: precedencia grande x nao entendida
        self.assertIn("{{BV:textos.midia_grande}}", cm)
        self.assertIn("{{BV:textos.midia_nao_entendida}}", cm)
        self.assertNotIn("{{BV:textos.midia}}", cm)

    def test_ramo_de_midia_no_turno(self):  # 5.1.1, 5.1.4
        # silencio decidido antes da midia (revisao de 17/11): na fila humana o audio e a imagem nem sao interpretados
        self.assertEqual(self._destinos("Ler contexto")[0], ["Decidir silencio"])
        self.assertEqual(self._destinos("Decidir silencio")[0], ["Tem midia?"])
        self.assertIn("&& !$('Decidir silencio').first().json.transferido", json.dumps(self.nos["Tem midia?"]["parameters"]))
        self.assertIn("const rec = ds.rec, fh = ds;", self.nos["Preparar"]["parameters"]["jsCode"])
        self.assertEqual(self._destinos("Tem midia?"), {0: ["Itens de midia"], 1: ["Preparar"]})
        self.assertEqual(self._destinos("Itens de midia")[0], ["Interpretar midia"])
        self.assertEqual(self._destinos("Interpretar midia")[0], ["Preparar"])
        c = self.nos["Interpretar midia"]
        self.assertEqual(c["parameters"]["workflowId"]["value"], "{{BV:workflows_sub.interpretar_midia}}")
        self.assertEqual((c["onError"], c["alwaysOutputData"]), ("continueRegularOutput", True))
        self.assertTrue(c["parameters"]["options"]["waitForSubWorkflow"])
        prep = self.nos["Preparar"]["parameters"]["jsCode"]
        self.assertIn("bvMontarTurno(itens, res)", prep)  # saida ausente/erro => res indefinido => 'interpretacao'
        q = self.nos["Ler contexto"]["parameters"]["query"]
        self.assertIn("conteudo_derivado", q)
        self.assertIn("'audio','imagem'", q)
        self.assertNotIn("console.log", prep)

    def test_agente_modelo_e_treze_ferramentas_sem_memoria(self):  # 5.1.2
        ag = self.nos["Agente"]
        self.assertEqual((ag["type"], ag["typeVersion"]), ("@n8n/n8n-nodes-langchain.agent", 3))
        self.assertEqual(ag["parameters"]["options"]["maxIterations"], "{{BV:NUM:agente.iteracoes_max}}")
        m = self.nos["Modelo"]
        self.assertEqual((m["type"], m["typeVersion"]), ("@n8n/n8n-nodes-langchain.lmChatOpenAi", 1.3))
        self.assertEqual(m["parameters"]["model"]["value"], "{{BV:agente.modelo}}")
        self.assertEqual(m["parameters"]["options"]["reasoningEffort"], "{{BV:agente.raciocinio}}")
        tools = [n for n in self.wf["nodes"] if n["type"] == "@n8n/n8n-nodes-langchain.toolWorkflow"]
        conf = [t for t in tools if t["parameters"]["name"] == "confirmar_presenca"]  # mensagens-agendadas 4.3.2: ferramenta propria, outro sub-workflow
        tools = [t for t in tools if t not in conf]
        self.assertEqual(len(conf), 1)
        vc = conf[0]["parameters"]["workflowInputs"]["value"]
        self.assertEqual(conf[0]["parameters"]["workflowId"]["value"], "{{BV:workflows_sub.bv_confirmacao}}")
        self.assertEqual(vc["origem"], "agente")
        self.assertNotIn("$fromAI", vc["contato_id"])  # o modelo nunca informa o contato
        self.assertEqual(sorted(k for k, x in vc.items() if "$fromAI" in x), ["confirmado", "mensagem_id"])
        self.assertIn("confirmar_presenca", ler("workflows/shared/agente.js"))
        self.assertIn("m.resposta IS NULL", self.nos["Ler contexto"]["parameters"]["query"])
        self.assertIn("bvMPromptConfirmacoes(ctx, Date.now(), {{BV:conversa.janela_recencia_min}}, bvNeutralizar, hist.length === 0, cfg.graces.humanos)", self.nos["Preparar"]["parameters"]["jsCode"])  # confirmacoes e recusa (mensagens.js); humanos: a recusa do Jayme transfere
        self.assertIn("m.motivo IS NULL", self.nos["Ler contexto"]["parameters"]["query"])  # confirmacao encerrada (cancelar/remarcar) nao entra
        # lembrete de 1 hora no contexto (17/11): enviado ou prestes a sair (a regra unica de bv_respondivel, com o tipo fixo: a funcao
        # so da a folga de 2 min ao lembrete do Chat Master), ate a hora marcada; cancelado (motivo) nao entra
        self.assertIn("m.tipo = 'lembrete_hora' AND bv_respondivel(m.situacao, 'lembrete_dia', m.agendamento_canal_id, m.previsto_para) AND m.motivo IS NULL AND m.inicio > (now() AT TIME ZONE 'America/Sao_Paulo') ORDER BY m.inicio LIMIT 1) AS lembrete_hora", self.nos["Ler contexto"]["parameters"]["query"])
        self.assertIn("ctx.lembrete_hora", ler("workflows/shared/mensagens.js"))
        self.assertIn("bvNeutralizar, hist.length === 0, cfg.graces.humanos)", self.nos["Preparar"]["parameters"]["jsCode"])  # so sem conversa em andamento
        self.assertEqual({t["parameters"]["name"] for t in tools}, {
            "identificar_cliente", "cadastrar_cliente", "escolher_cliente", "listar_servicos", "listar_barbeiros",
            "horarios_livres", "meus_agendamentos", "agendar", "reagendar", "cancelar",
            "funcionamento", "transferir_atendimento"})  # sem buscar_pessoa, escolher_pessoa e cadastrar_terceiro (17/11)
        campos_graces = set(re.search(r"BVG_CAMPOS = \[(.*?)\]", ler("workflows/shared/graces.js"), re.S).group(1).replace("'", "").replace("\n", "").replace(" ", "").split(","))
        for t in tools:
            self.assertEqual(t["typeVersion"], 2.2)
            self.assertEqual(t["parameters"]["workflowId"]["value"], "{{BV:workflows_sub.bv_graces}}")
            v = t["parameters"]["workflowInputs"]["value"]
            self.assertEqual(v["operacao"], t["parameters"]["name"])
            self.assertLessEqual(set(v), campos_graces)  # bv-graces recusa campo desconhecido
            for fixo in ("contato_id", "telefone", "turno_id", "ambiente"):
                self.assertNotIn("$fromAI", v[fixo])  # FR-020: o modelo nunca informa o cliente
            self.assertNotIn("idCliente", json.dumps(v))
            self.assertIn(("Agente", "ai_tool"), [(d["node"], k) for k, ss in self.wf["connections"][t["name"]].items() for s in ss for d in s])
        self.assertFalse([n for n in self.wf["nodes"] if "memory" in n["type"].lower()])

    def test_contingencia_limite_e_sem_handoff(self):  # 5.1.3
        self.assertEqual(self.nos["Agente"]["onError"], "continueErrorOutput")
        # erro intermitente do n8n ("Paired item data ... from node 'Limite?' is unavailable", R8 em 2026-10-28): uma retentativa antes da contingencia
        # e a recusa intermitente da OpenAI ("Request blocked."/"flagged", ou a chamada presa ate o timeout; 3862 em PROD, 09/12): a rede de
        # seguranca e o modelo de reserva (needsFallback, por chamada ao modelo); a retentativa do no recomeca o laco do zero (reexecuta
        # ferramentas), por isso so mais uma (maxTries 2) e o maxRetries do SDK em 0 (10/12)
        self.assertEqual((self.nos["Agente"]["retryOnFail"], self.nos["Agente"]["maxTries"]), (True, 2))
        self.assertEqual(self._destinos("Agente")[1], ["Registrar falha agente"])
        self.assertIn("{{BV:textos.contingencia}}", self.nos["Contingencia"]["parameters"]["jsCode"])
        self.assertIn("'agente_falhou'", self.nos["Registrar falha agente"]["parameters"]["query"])
        self.assertNotIn("conteudo", self.nos["Registrar falha agente"]["parameters"]["query"])  # sem PII
        # a causa do erro vai em falhas_agente.code, por parametro (nunca no SQL), cortada em 300; nunca chega ao cliente
        rf = self.nos["Registrar falha agente"]["parameters"]
        self.assertIn("NULLIF($2::text, '')", rf["query"])
        self.assertNotIn("{{", rf["query"])
        self.assertIn("$json.error", rf["options"]["queryReplacement"])
        self.assertIn(".slice(0, 300)", rf["options"]["queryReplacement"])
        self.assertNotIn("$json.error", json.dumps(self.nos["Contingencia"]["parameters"]))
        self.assertIn("{{BV:agente.turnos_max_contato_hora}}", self.nos["Preparar"]["parameters"]["jsCode"])
        self.assertIn("{{BV:textos.humano}}", self.nos["Compor humano"]["parameters"]["jsCode"])
        # o fluxo do agente so escreve em handoffs para encerrar a transferencia no retorno (no Sessao); o inicio e do bv-graces.
        # As outras mencoes sao leituras no `Ler contexto`: a guarda da equipe (P8b) e o inicio da transferencia aberta (S4, 16/12);
        # e no `Reler opcoes`: transferencia aberta e turno que mexeu, e a resposta dele sai mesmo superada (val2012, item 22)
        self.assertEqual(self.texto.count("handoffs"), 4)

    def test_concluir_turno_e_resposta(self):  # 5.1.4
        q = self.nos["Concluir turno"]["parameters"]["query"]
        self.assertIn("estado = 'concluido'", q)
        self.assertIn("ultima_entrada_em = now()", q)
        self.assertIn("ok: true", self.nos["Responder ok"]["parameters"]["jsCode"])
        self.assertIn("ok: false", self.nos["Responder falha"]["parameters"]["jsCode"])

    def test_modelo_de_reserva_nativo_do_agente(self):  # owner, 10/12/2026: rede de seguranca contra a recusa ou a chamada presa do modelo
        self.assertIs(self.nos["Agente"]["parameters"]["needsFallback"], True)  # sem a ligacao no indice 1 derruba todo turno: os dois juntos
        self.assertEqual(sum(n["type"] == "@n8n/n8n-nodes-langchain.agent" for n in self.wf["nodes"]), 1)
        lms = [n for n in self.wf["nodes"] if n["type"] == "@n8n/n8n-nodes-langchain.lmChatOpenAi"]
        self.assertEqual(sorted((n["name"], n["typeVersion"]) for n in lms), [("Modelo", 1.3), ("Modelo reserva", 1.3)])
        lig = {n["name"]: [(d["node"], d["index"]) for s in self.wf["connections"][n["name"]]["ai_languageModel"] for d in s] for n in lms}
        self.assertEqual(lig, {"Modelo": [("Agente", 0)], "Modelo reserva": [("Agente", 1)]})
        p, r = self.nos["Modelo"], self.nos["Modelo reserva"]
        self.assertEqual(p["parameters"]["model"]["value"], "{{BV:agente.modelo}}")
        self.assertEqual(r["parameters"]["model"]["value"], "{{BV:agente.modelo_reserva}}")
        self.assertNotEqual(p["id"], r["id"])
        for k in ("responsesApiEnabled", "options"):  # mesmas opcoes: so o modelo muda
            self.assertEqual(p["parameters"][k], r["parameters"][k])
        self.assertEqual({k: v for k, v in p["parameters"]["model"].items() if k != "value"}, {k: v for k, v in r["parameters"]["model"].items() if k != "value"})
        self.assertEqual((p["credentials"], p["typeVersion"]), (r["credentials"], r["typeVersion"]))  # a reserva sem a mesma credencial derruba todo turno
        self.assertEqual(r["credentials"]["openAiApi"]["id"], "{{BV:credenciais.openai}}")
        ferr = [n["name"] for n in self.wf["nodes"] if n["type"] == "@n8n/n8n-nodes-langchain.toolWorkflow"]
        self.assertEqual(len(ferr), 13)
        for t in ferr:
            self.assertEqual([d["node"] for s in self.wf["connections"][t]["ai_tool"] for d in s], ["Agente"])
        for amb in ("integracao", "producao"):
            c = json.loads(ler(f"config/ambientes/{amb}.json"))
            self.assertTrue(c["agente"]["modelo_reserva"])
            self.assertEqual((c["agente"]["modelo_retentativas"], c["alerta"]["modelo_reserva_limiar"]), (0, 5))
        # o registro de que a reserva atendeu: CTE irmao do sem_lastro, sem migracao; o alerta de falhas (agente_falhou) nao o conta
        q = self.nos["Concluir turno"]["parameters"]["query"]
        self.assertIn("'agente', 'agente|modelo_reserva', $6::text, $2::bigint FROM t WHERE $6::text IN ('respondeu', 'contingencia')", q)
        qr = self.nos["Concluir turno"]["parameters"]["options"]["queryReplacement"]
        self.assertIn("$('Modelo reserva').isExecuted ? ($('Contingencia').isExecuted ? 'contingencia' : 'respondeu') : ''", qr)
        self.assertEqual(sorted(set(int(x) for x in re.findall(r"\$(\d+)", q))), [1, 2, 3, 4, 5, 6, 7])

    def test_registra_afirmacao_de_dia_e_hora_sem_lastro(self):
        # PROD, 25/11: "Recebi sua confirmação para sábado, 28/11, às 09:20", sem nada marcado. Por decisao do owner (28/11) o agente so
        # REGISTRA a frase que afirma dia e hora sem lastro na agenda: o texto ao cliente nao muda. Nenhum no, ligacao ou parametro de
        # configuracao novo; nenhuma chamada a mais a Graces ou ao modelo.
        self.assertEqual((len(self.wf["nodes"]), sum(len(sai or []) for v in self.wf["connections"].values() for tipo in v.values() for sai in tipo)), (83, 104))
        # Reler opcoes (um por turno): a mesma consulta devolve o lastro, pelos indices que ja existem (propostas_contato_idx e
        # mensagens_agendadas_contato_idx): os agendamentos futuros que a conversa conhece, os dados das escritas executadas no ultimo
        # dia e os horarios (sem repetir) com mensagem programada e nao cancelada. Das mensagens ja enviadas, so sai a do agendamento
        # que o proprio agente cancelou ou remarcou (o motivo que o bv-graces grava nelas); os outros motivos sao de agendamento que existe
        self.assertEqual(self.nos["Reler opcoes"]["parameters"]["query"],
                         "SELECT opcoes, EXISTS (SELECT 1 FROM propostas p WHERE p.contato_id = $1::bigint AND p.estado = 'pendente' AND p.turno_id = $2::uuid AND p.acao NOT LIKE 'cancelar%') AS proposta_nova, "
                         "EXISTS (SELECT 1 FROM propostas p WHERE p.contato_id = $1::bigint AND p.estado = 'pendente' AND p.acao NOT LIKE 'cancelar%') AS proposta_pendente, "
                         "pedido->'futuros' AS futuros, pedido->'pessoas' AS pessoas, "  # 16/12 (G-a): a conta de pessoas do pedido (bvTextoFaltam)
                         "(SELECT COALESCE(jsonb_agg(p.dados), '[]'::jsonb) FROM propostas p WHERE p.contato_id = $1::bigint AND p.estado IN ('executada', 'parcial') AND p.atualizada_em > now() - interval '1 day') AS escritas, "
                         "(SELECT COALESCE(jsonb_agg(DISTINCT to_char(m.inicio, 'YYYY-MM-DD\"T\"HH24:MI')), '[]'::jsonb) FROM mensagens_agendadas m WHERE m.contato_id = $1::bigint AND m.situacao <> 'cancelada' AND COALESCE(m.motivo, '') NOT IN ('cancelada_agente', 'reagendada') "
                         "AND m.inicio > (now() AT TIME ZONE 'America/Sao_Paulo') - interval '1 day') AS lembretes, "
                         # 04/12: a proposta que o toque gravou neste turno (nasce ja encerrada, com o turno do toque); so os estados em que algo pode ter sido escrito.
                         # 20/12 (item 20): o cancelamento direto em cima da hora tambem nasce encerrado neste turno, e nao e o agendamento do toque (bvSaidaDoToque)
                         "(SELECT jsonb_build_object('estado', p.estado, 'dados', p.dados) FROM propostas p WHERE p.contato_id = $1::bigint AND p.turno_id = $2::uuid AND p.estado IN ('executada', 'parcial', 'incerta') AND p.acao NOT LIKE 'cancelar%' ORDER BY p.atualizada_em DESC LIMIT 1) AS direta, "
                         # val2012 (item 22): fala do cliente que chegou com o turno em andamento (ainda sem turno) e o que o turno mexeu
                         # (proposta dele, proposta atualizada desde o inicio dele, transferencia aberta): a resposta superada (bvSuperada).
                         # So o texto conta (revisao de 21/12, I1): audio, imagem e PDF seguem rotas sem modelo e a resposta sumiria
                         "EXISTS (SELECT 1 FROM mensagens m WHERE m.contato_id = $1::bigint AND m.direcao = 'entrada' AND m.tipo = 'texto' AND m.processada_em IS NULL AND m.turno_id IS NULL) AS cliente_depois, "
                         "(EXISTS (SELECT 1 FROM propostas p WHERE p.contato_id = $1::bigint AND (p.turno_id = $2::uuid OR p.atualizada_em >= (SELECT t.iniciado_em FROM turnos t WHERE t.turno_id = $2::uuid))) "
                         "OR EXISTS (SELECT 1 FROM handoffs h WHERE h.contato_id = $1::bigint AND h.situacao = 'aberto')) AS mexeu, "
                         # I6: a escrita executada neste turno (acao e resumo), o texto seco que o Compor manda se o texto degenerado nao deixou resposta
                         "(SELECT jsonb_build_object('acao', p.acao, 'resumo', p.dados->>'resumo') FROM propostas p WHERE p.contato_id = $1::bigint AND p.estado = 'executada' "
                         "AND p.atualizada_em >= (SELECT t.iniciado_em FROM turnos t WHERE t.turno_id = $2::uuid) ORDER BY p.atualizada_em DESC LIMIT 1) AS feita "
                         "FROM conversas WHERE contato_id = $1::bigint")
        self.assertEqual(self.nos["Reler opcoes"]["parameters"]["options"]["queryReplacement"], "={{ [$('Gatilho').first().json.contato_id, $('Gatilho').first().json.turno_id] }}")
        self.assertIn("CREATE INDEX IF NOT EXISTS propostas_contato_idx ON propostas (contato_id, atualizada_em);", ler("db/migrations/0018_revisao_etapa3.sql"))
        self.assertIn("CREATE INDEX IF NOT EXISTS mensagens_agendadas_contato_idx ON mensagens_agendadas (contato_id, tipo, inicio);", ler("db/migrations/0018_revisao_etapa3.sql"))
        # Concluir turno: o registro sai na mesma instrucao, so quando o turno concluiu agora (FROM t) e so com o par no formato
        # DD/MM HH:MM (a expressao trava o tamanho e o conteudo: nenhum texto do cliente nem do agente chega a tabela). `operacao`
        # separa as duas populacoes: 'com_proposta' no turno que criou proposta (afirmou com o resumo aguardando o sim), nulo no
        # resto; o valor e fixo na consulta. A conclusao do turno e a conversa nao dependem do registro
        self.assertEqual(self.nos["Concluir turno"]["parameters"]["query"],
                         "WITH t AS (UPDATE turnos SET estado = 'concluido', concluido_em = now() WHERE turno_id = $1::uuid AND estado = 'em_andamento' RETURNING 1), "
                         "c AS (INSERT INTO conversas (contato_id, ultima_entrada_em) VALUES ($2::bigint, now()) ON CONFLICT (contato_id) DO UPDATE SET ultima_entrada_em = now(), atualizado_em = now(), "
                         "pedido = CASE WHEN $5::text = '' THEN conversas.pedido ELSE COALESCE(conversas.pedido, '{}'::jsonb) || jsonb_build_object('toque_cadastro', $5::text) END RETURNING 1), "  # 07/12: toque do cliente sem cadastro
                         "f AS (INSERT INTO falhas_agente (tipo, motivo, operacao, code, contato_id) SELECT 'agente', 'agente|sem_lastro', CASE WHEN $4::text = 'true' THEN 'com_proposta' END, $3::text, $2::bigint FROM t "
                         "WHERE $3::text ~ '^([0-9]{2}/[0-9]{2} [0-9]{2}:[0-9]{2}|toque|agenda|pessoas)$' RETURNING 1), "  # 04/12: `toque` = afirmou a escrita no turno do toque sem nada gravado; 14/12: `agenda` = citou horario que sumiu da agenda relida; 16/12: `pessoas` = deu por marcadas mais pessoas do que as gravadas
                         "r AS (INSERT INTO falhas_agente (tipo, motivo, operacao, contato_id) SELECT 'agente', 'agente|modelo_reserva', $6::text, $2::bigint "  # 10/12: a reserva atendeu o turno
                         "FROM t WHERE $6::text IN ('respondeu', 'contingencia') RETURNING 1), "
                         # val2012: registros do Compor (lista branca; nada do texto do cliente ou do agente chega a tabela)
                         "x AS (INSERT INTO falhas_agente (tipo, motivo, contato_id) SELECT 'agente', 'agente|' || r, $2::bigint FROM t, unnest(string_to_array(NULLIF($7::text, ''), ',')) AS r "
                         "WHERE r IN ('texto_degenerado', 'resposta_superada', 'preco_sem_pedido', 'horario_passado') RETURNING 1) "  # 21/12: horario de hoje que ja passou (C10)
                         "SELECT (SELECT count(*) FROM t)::int AS t, (SELECT count(*) FROM c)::int AS c")
        rep = self.nos["Concluir turno"]["parameters"]["options"]["queryReplacement"]
        self.assertEqual(rep, "={{ [$('Gatilho').first().json.turno_id, $('Gatilho').first().json.contato_id, $('Saidas').first().json.sem_lastro || null, String($('Saidas').first().json.com_proposta === true), "
                              "(() => { try { return $('Preparar').first().json.toque_cadastro || ''; } catch (e) { return ''; } })(), "
                              "(() => { try { return $('Modelo reserva').isExecuted ? ($('Contingencia').isExecuted ? 'contingencia' : 'respondeu') : ''; } catch (e) { return ''; } })(), "
                              "(() => { try { return ($('Saidas').first().json.registros || []).join(','); } catch (e) { return ''; } })()] }}")
        self.assertIn("CHECK (tipo IN ('graces','chatmaster','agente','turno','midia','mensagem'));", ler("db/migrations/0010_mensagens_agendadas.sql"))  # 'agente' e aceito
        # O Concluir turno le a marca do no Saidas, que roda em todo caminho que conclui o turno (o Compor nao roda na contingencia, no
        # so midia, no limite por hora nem no silencio, e referir um no nao executado derrubaria a conclusao)
        # (07/12: o $5, do Preparar, vem num try: no silencio e na contingencia o Preparar pode nao ter rodado, e ai vale vazio)
        self.assertEqual(sorted({int(n) for n in re.findall(r"\$(\d+)", self.nos["Concluir turno"]["parameters"]["query"])}), [1, 2, 3, 4, 5, 6, 7])
        con = self.wf["connections"]
        chegam = {o for o, v in con.items() for sai in v.get("main", []) for d in (sai or []) if d["node"] == "Concluir turno"}
        self.assertEqual(chegam, {"Pos 1?", "Pos 2?", "Pos 3?", "Pos 4?", "Gravada 4?", "Simulado 4?", "Enviado 4?"})
        self.assertEqual([d["node"] for d in con["Saidas"]["main"][0]], ["Pos 1?"])
        self.assertNotIn("$('Compor')", rep)
        self.assertEqual({o for o, v in con.items() for sai in v.get("main", []) for d in (sai or []) if d["node"] == "Saidas"}, {"Compor midia", "Compor humano", "Contingencia", "Silencio", "Laco?"})
        if not shutil.which("node"):
            self.skipTest("node ausente")
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_lastro", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        cfg = json.loads(ler("config/ambientes/integracao.json"))
        wf = {n["name"]: n for n in json.loads(dep.renderizar(self.texto, cfg, RAIZ))["nodes"]}

        def rodar(no, input_, refs):
            r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": wf[no]["parameters"]["jsCode"], "input": input_, "refs": refs}))
            self.assertEqual(r.returncode, 0, r.stderr[:500])
            return json.loads(r.stdout)[0]

        def compor(texto, reler, historico=(), retorno=False, sessao_nova=False):
            refs = {"Agente": [{"output": texto}], "Ler contexto": [{"opcoes": None, "historico": list(historico)}], "Preparar": [{"sessao_nova": sessao_nova, "primeira_da_sessao": False, "escolheu_opcao": False, "retorno": retorno}],
                    "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "28/11 está confirmado", "recebida_em": "2026-11-25T18:29:00.000Z"}]}]}
            return rodar("Compor", [dict({"opcoes": None, "proposta_nova": False}, **reler)], refs)
        falsa = "Perfeito! Recebi sua confirmação para sábado, 28/11, às 09:20, com o Rodrigo."
        sem = compor(falsa, {"futuros": [], "escritas": [{"idAgenda": "a", "horaInicio": "2026-12-03T12:00:00"}], "lembretes": []})  # o caso real: so o cancelamento de 03/12 foi escrito
        self.assertEqual(sem, {"saida": [{"n": 1, "tipo": "texto", "texto": falsa}], "laco": False, "sem_lastro": "28/11 09:20", "com_proposta": False})
        # O TEXTO NAO MUDA: com lastro (sem marca) e sem lastro (com marca) a saida e a mesma, byte a byte, e e a do proprio modelo
        for reler in ({"futuros": [{"horaInicio": "2026-11-28T09:20:00"}]}, {"escritas": [{"data": "2026-11-28", "hora": "09:20"}]}, {"lembretes": ["2026-11-28T09:20"]}):
            com = compor(falsa, reler)
            self.assertEqual(com, {"saida": sem["saida"], "laco": False}, reler)
            self.assertEqual(json.dumps(com["saida"], ensure_ascii=False), json.dumps(sem["saida"], ensure_ascii=False))
        # o que a equipe escreveu na conversa tambem e lastro; a mensagem do cliente ou do agente com o mesmo par, nao
        equipe = {"direcao": "saida", "tipo": "texto", "conteudo": "Marquei você sábado 28/11 às 9h20", "criado_em": "2026-11-25T18:00:00.000Z"}
        self.assertNotIn("sem_lastro", compor(falsa, {}, [dict(equipe, equipe=True)]))
        self.assertEqual(compor(falsa, {}, [dict(equipe, equipe=False)])["sem_lastro"], "28/11 09:20")
        # O turno que criou proposta tambem e avaliado, marcado a parte (com_proposta): a proposta pendente nao e lastro, e "agendado"
        # dito so com o resumo aguardando o sim e o que se quer contar. Os resumos das ferramentas nao marcam (tests/graces.test.js)
        prop = compor("Agendado! Seu corte ficou marcado para sábado, 28/11, às 09:20.", {"proposta_nova": True, "futuros": [{"horaInicio": "2026-12-03T12:00:00"}]})
        self.assertEqual((prop["sem_lastro"], prop["com_proposta"]), ("28/11 09:20", True))
        resumo = "Vou marcar corte adulto com Rodrigo em sábado, 28/11 às 09:20 (R$ 90,00). Você já tem um corte adulto agendado em quinta-feira, 03/12 às 12:00. Posso confirmar mais este?"
        self.assertEqual(set(compor(resumo, {"proposta_nova": True, "futuros": [{"horaInicio": "2026-12-03T12:00:00"}]}).keys()), {"saida", "laco"})
        # o resumo na redacao do modelo ("fica agendado ... Posso confirmar?"): no turno com proposta, a mensagem que termina
        # perguntando nao e afirmacao; fora dele, a mesma frase conta
        parafrase = "O corte fica agendado para sábado, 28/11, às 09:20. Posso confirmar?"
        self.assertEqual(set(compor(parafrase, {"proposta_nova": True}).keys()), {"saida", "laco"})
        self.assertEqual(compor(parafrase, {"proposta_nova": False})["sem_lastro"], "28/11 09:20")
        # sem as colunas novas (contexto de antes desta versao) e com valores estranhos, a conta nao derruba o no
        self.assertEqual(compor(falsa, {})["sem_lastro"], "28/11 09:20")
        for estranho in ({"futuros": "x", "escritas": 5, "lembretes": {"a": 1}}, {"futuros": [None, 3], "escritas": [None, "y", {"itens": "z"}], "lembretes": [None, 7]}):
            self.assertEqual(compor(falsa, estranho), sem, estranho)
        # resposta sem afirmacao, com pergunta, ou sem dia e hora: nenhuma marca, e a saida segue com os dois campos de sempre
        for texto in ("Para sábado, 28/11, tenho 09:20 e 11:20. Qual fica melhor pra você?", "Perfeito, está confirmado! Te esperamos.", "O horário de 28/11 às 09:20 ainda não está marcado."):
            self.assertEqual(set(compor(texto, {}).keys()), {"saida", "laco"}, texto)
        # vale o que SAI para o cliente, nao o que o modelo escreveu: no turno de retorno do atendimento humano a resposta que promete
        # a equipe e trocada pelo texto fixo, e a afirmacao que estava nela nao chegou ao cliente
        # Proposta pendente de turno ANTERIOR (28/11 a noite): a pergunta fechada ("o horário ... está reservado aguardando a sua
        # confirmação") caia na populacao principal, igual a uma afirmacao falsa. Agora o turno em que o agente tem uma proposta
        # pendente diante de si sai como com_proposta. So a marca muda: a mensagem e avaliada normalmente (a que termina perguntando
        # so fica de fora no turno que criou a proposta), e "Agendado ...! Posso ajudar em algo mais?" segue contando
        fechada = "O horário de sábado, 05/12 às 09:20 com o Rodrigo está reservado aguardando a sua confirmação. Você confirma este novo ou é para cancelar o de quinta?"
        anterior = {"proposta_nova": False, "proposta_pendente": True, "futuros": [{"horaInicio": "2026-12-03T12:00:00"}]}
        self.assertEqual([compor(fechada, anterior)[k] for k in ("sem_lastro", "com_proposta")], ["05/12 09:20", True])
        self.assertEqual([compor(fechada, dict(anterior, proposta_pendente=False))[k] for k in ("sem_lastro", "com_proposta")], ["05/12 09:20", False])  # sem proposta nenhuma: populacao principal
        dito = "Agendado para 05/12 às 09:20! Posso ajudar em algo mais?"
        self.assertEqual([compor(dito, anterior)[k] for k in ("sem_lastro", "com_proposta")], ["05/12 09:20", True])
        self.assertEqual(set(compor(dito, dict(anterior, proposta_nova=True)).keys()), {"saida", "laco"})  # no turno que criou a proposta, a mensagem que pergunta e o resumo
        # em sessao nova o agente nao tem a proposta antiga no contexto (a linha "Confirmação pendente" nao sai): populacao principal;
        # a proposta criada neste turno vale em qualquer sessao
        self.assertIs(compor(fechada, anterior, sessao_nova=True)["com_proposta"], False)
        self.assertIs(compor("Agendado! Seu corte ficou marcado para sábado, 28/11, às 09:20.", {"proposta_nova": True, "proposta_pendente": True}, sessao_nova=True)["com_proposta"], True)
        self.assertEqual(compor(fechada, anterior)["saida"], compor(fechada, {})["saida"])  # e o texto e o mesmo
        self.assertIn("(!rec.sessaoNova && ctx.pendente ? '\\nConfirmação pendente (dado): proposta_id='", self.nos["Preparar"]["parameters"]["jsCode"])  # a mesma condicao do contexto
        prometeu = "Confirmado para 28/11 às 09:20. A equipe vai te responder em breve."
        self.assertEqual(compor(prometeu, {})["sem_lastro"], "28/11 09:20")
        self.assertEqual(compor(prometeu, {}, retorno=True), {"saida": [{"n": 1, "tipo": "texto", "texto": cfg["textos"]["retorno_sem_equipe"]}], "laco": False})
        # no laco (terceira vez da mesma lista) o texto composto nao sai: o item segue ao Transferir por limite so com os dois campos
        oferta = {"tipo": "horario", "em": "2026-11-24T23:00:00.000Z", "completa": True, "itens": [{"id": "1", "rotulo": "18:00 Black", "valor": {"hora": "18:00", "apelido": "Black"}}]}
        lista = lambda em: {"direcao": "saida", "tipo": "lista", "conteudo": "Está confirmado para 28/11 às 09:20. Qual desses horários você prefere?", "criado_em": em}
        hist = [lista("2026-11-24T23:01:00.000Z"), {"direcao": "entrada", "tipo": "texto", "conteudo": "Show", "criado_em": "2026-11-24T23:50:00.000Z"}, lista("2026-11-24T23:51:00.000Z")]
        refs = {"Agente": [{"output": "Está confirmado para 28/11 às 09:20. Qual desses horários você prefere?"}], "Ler contexto": [{"opcoes": oferta, "historico": hist}],
                "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": False}], "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "oi", "recebida_em": "2026-11-24T23:56:27.000Z"}]}]}
        laco = rodar("Compor", [{"opcoes": oferta, "proposta_nova": False}], refs)
        self.assertEqual((laco["laco"], set(laco.keys())), (True, {"saida", "laco"}))
        # P5 (08/12): lista de barbeiros sob pergunta de dia ou horario cai, volta no turno em que a pergunta e de barbeiro, e nao vale como "repete" com toque ou corrida
        ob = {"tipo": "barbeiro", "em": "2026-12-08T15:00:00.000Z", "itens": [{"id": "1", "rotulo": "Rodrigo", "valor": {}}, {"id": "2", "rotulo": "Qualquer barbeiro", "valor": {"qualquer": True}}]}
        tipos = lambda r: [m["tipo"] for m in r["saida"]]

        def p5(out, antes, hist, escolheu=False, itens=None, oferta=None):
            refs = {"Agente": [{"output": out}], "Ler contexto": [{"opcoes": antes, "historico": hist}], "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": escolheu}],
                    "Gatilho": [{"telefone": "+5500000000500", "itens": itens or [{"tipo": "texto", "conteudo": "oi", "recebida_em": "2026-12-08T16:00:00.000Z"}]}]}
            return rodar("Compor", [{"opcoes": oferta or ob, "proposta_nova": False}], refs)
        saiu = lambda tipo, quando: {"direcao": "saida", "tipo": tipo, "conteudo": "Qual horário você prefere?", "criado_em": quando}
        self.assertEqual(tipos(p5("Qual horário fica melhor para você?", None, [])), ["texto"])  # turno 1: oferta nova, lista retirada
        h1 = [saiu("texto", "2026-12-08T15:01:00.000Z")]
        self.assertEqual(tipos(p5("Qual barbeiro você prefere?", ob, h1)), ["lista"])  # turno 2: oferta que nunca saiu, pergunta de barbeiro
        self.assertEqual(tipos(p5("Qual horário você prefere?", ob, h1)), ["texto"])  # pergunta de horario nao a puxa
        self.assertEqual(tipos(p5("Quer que eu veja um horário?", ob, h1)), ["texto"])  # sem assunto de barbeiro tambem nao
        self.assertNotIn("lista", tipos(p5("Qual barbeiro você prefere?", ob, h1, escolheu=True)))  # pendente nao vale com toque
        self.assertNotIn("lista", tipos(p5("Qual barbeiro você prefere?", ob, h1, itens=[{"tipo": "texto", "conteudo": "Rodrigo", "recebida_em": "2026-12-08T15:00:30.000Z"}])))  # nem com corrida
        sem_em = dict(ob); del sem_em["em"]
        self.assertNotIn("lista", tipos(p5("Qual barbeiro você prefere?", sem_em, h1, oferta=sem_em)))  # oferta legada sem `em` nao vira pendente
        h2 = [dict(saiu("lista", "2026-12-08T15:01:00.000Z"), conteudo="Qual barbeiro você prefere?")]
        self.assertEqual(tipos(p5("Qual barbeiro você prefere?", ob, h2)), ["lista"])  # segunda vez, sem toque nem corrida: como hoje
        self.assertEqual(tipos(p5("Qual barbeiro você prefere?", ob, h2, escolheu=True)), ["texto"])  # toque com a mesma oferta: sem lista
        corrida = [{"tipo": "texto", "conteudo": "Rodrigo", "recebida_em": "2026-12-08T15:00:30.000Z"}]
        self.assertEqual(tipos(p5("Qual barbeiro você prefere?", ob, h2, itens=corrida)), [])  # corrida: sem lista, e o texto repetido some (bvSemRepetir)
        # Saidas leva a marca adiante sem tocar nos envios; sem a marca, a saida e a de sempre
        gat = {"Gatilho": [{"telefone": "+5500000000500"}]}
        s0 = rodar("Saidas", [{"saida": sem["saida"]}], gat)
        s1 = rodar("Saidas", [sem], gat)
        self.assertEqual(set(s0.keys()), {"simulado", "reqs", "total"})
        self.assertEqual(s1, dict(s0, sem_lastro="28/11 09:20", com_proposta=False))
        self.assertEqual(s1["reqs"][0]["texto"], falsa)
        self.assertEqual(rodar("Saidas", [{"saida": sem["saida"], "sem_lastro": "", "com_proposta": True}], gat), s0)  # sem o par nao ha o que levar
        s2 = rodar("Saidas", [dict(sem, com_proposta=True)], gat)
        self.assertEqual(s2, dict(s0, sem_lastro="28/11 09:20", com_proposta=True))
        self.assertIs(rodar("Saidas", [dict(sem, com_proposta="sim")], gat)["com_proposta"], False)  # so o verdadeiro do Compor vale
        # a expressao de parametros do Concluir turno, avaliada: o terceiro e o par, ou nulo; o quarto, "true" so no turno com proposta
        expr = rep[4:-3]

        def params(saidas, preparar=None):
            refs = {"Gatilho": {"turno_id": "t1", "contato_id": 7}, "Saidas": saidas, **({"Preparar": preparar} if preparar else {})}
            x = subprocess.run(["node", "-e", "const refs = JSON.parse(process.argv[1]); const $ = (n) => ({ first: () => ({ json: refs[n] }) }); process.stdout.write(JSON.stringify(" + expr + "));",
                                json.dumps(refs)], capture_output=True, text=True)
            self.assertEqual(x.returncode, 0, x.stderr[:500])
            return json.loads(x.stdout)
        self.assertEqual(params(s1), ["t1", 7, "28/11 09:20", "false", "", "", ""])
        self.assertEqual(params(s2), ["t1", 7, "28/11 09:20", "true", "", "", ""])
        self.assertEqual(params(s0), ["t1", 7, None, "false", "", "", ""])  # sete parametros sempre, nenhum indefinido (sem o Preparar: vazio)
        # 20/12: preco so para quem pediu; a barreira do Compor registra pelo mesmo canal dos registros (agente|preco_sem_pedido)
        sp = rodar("Saidas", [dict(sem, registros=["preco_sem_pedido"])], gat)
        self.assertEqual(params(sp)[6], "preco_sem_pedido")
        self.assertEqual(params(s0, {"toque_cadastro": "2@x"})[4], "2@x")  # 07/12: toque do cliente sem cadastro, guardado no pedido
        # val2012: os registros do Compor passam pelo Saidas e chegam ao $7 juntos; sem eles, vazio
        s3 = rodar("Saidas", [dict(sem, registros=["texto_degenerado", "resposta_superada"])], gat)
        self.assertEqual(s3, dict(s1, registros=["texto_degenerado", "resposta_superada"]))
        self.assertEqual(params(s3)[6], "texto_degenerado,resposta_superada")
        # O alerta a equipe conta so as falhas do agente de verdade: o registro novo (outro motivo) nao dispara aviso
        alerta = json.loads(ler("workflows/bv-alerta.json"))
        qa = next(n for n in alerta["nodes"] if n["name"] == "Checar banco")["parameters"]["query"]
        self.assertTrue(qa.endswith("FROM falhas_agente WHERE motivo = 'agente_falhou' AND criado_em > now() - make_interval(mins => $1::int)"))
        self.assertEqual(json.dumps(alerta).count("FROM falhas_agente"), 4)  # leituras da tabela no alerta: agente_falhou e, em subconsultas, envio_falhou (P3), agente|modelo_reserva (10/12) e reenvio_vencido (P10)
        self.assertIn("motivo = 'agente|modelo_reserva' AND criado_em > now() - make_interval(mins => $2::int)) AS reservas", qa)
        self.assertIn("{{BV:alerta.modelo_reserva_limiar}}", json.dumps(alerta))
        self.assertIn("motivo = 'envio_falhou'", qa)
        self.assertIn("operacao LIKE '%com_escrita'", qa)
        self.assertIn("{{BV:alerta.envio_falhou_limiar}}", json.dumps(alerta))
        for amb in ("producao", "integracao"):
            self.assertEqual(json.loads(ler(f"config/ambientes/{amb}.json"))["alerta"]["envio_falhou_limiar"], 1)
        self.assertEqual(self.texto.count("agente|sem_lastro"), 1)
        # e os smokes do TESTE que contam falhas por contato nao contam o registro (nao e falha): um ajudante so, e a consulta solta
        sm = ler("scripts/smoke-agente.py")
        self.assertIn('SEM_LASTRO = "agente|sem_lastro"', sm)
        self.assertIn('MODELO_RESERVA = "agente|modelo_reserva"', sm)
        self.assertIn("FROM falhas_agente WHERE contato_id={cid(n) or 0} AND motivo NOT IN ('{SEM_LASTRO}', '{MODELO_RESERVA}');", sm)
        self.assertIn("FROM falhas_agente WHERE contato_id={cid} AND motivo NOT IN ('{sa.SEM_LASTRO}', '{sa.MODELO_RESERVA}');", ler("scripts/smoke-mensagens.py"))

    def test_envio_por_posicao(self):  # 5.2.1 / 5.2.3
        self.assertIn("const lista = m.tipo === 'lista' ? JSON.stringify((m.opcoes || []).map((o) => ({ id: o.id, rotulo: o.rotulo }))) : null;", self.nos["Saidas"]["parameters"]["jsCode"])
        exprs = []
        for n in range(1, 5):
            self.assertIn("ON CONFLICT (mensagem_id_canal) DO NOTHING", self.nos[f"Gravar saida {n}"]["parameters"]["query"])
            # item 26: os itens da lista enviada ficam em mensagens.lista
            self.assertIn("tipo, conteudo, lista) VALUES ($1::bigint, $2::text, 'saida', $3::text, $4::text, $5::jsonb)", self.nos[f"Gravar saida {n}"]["parameters"]["query"])
            self.assertTrue(self.nos[f"Gravar saida {n}"]["parameters"]["options"]["queryReplacement"].endswith(f"$('Saidas').first().json.reqs[{n - 1}].lista] }}}}"))
            ordem = [f"Gravar saida {n}", f"Gravada {n}?", f"Simulado {n}?", f"Digitando {n}", f"Espera {n}", f"Enviar {n}", f"Enviado {n}?"]
            for a, b in zip(ordem, ordem[1:]):
                self.assertIn(b, self._destinos(a)[0], (a, b))
            self.assertIn(f"Falha envio {n}", self._destinos(f"Enviado {n}?")[1])
            self.assertEqual(self._destinos(f"Falha envio {n}")[0], ["Concluir falhou"])
            # P3 (08/12): resposta nao entregue sai do historico e encerra a proposta do turno; as quatro consultas sao um molde so (muda so o N)
            q = self.nos[f"Falha envio {n}"]["parameters"]["query"]
            self.assertEqual(q, self.nos["Falha envio 1"]["parameters"]["query"])
            self.assertIn("UPDATE propostas SET estado = 'substituida', atualizada_em = now() WHERE contato_id = $1::bigint AND turno_id = $2::uuid AND estado = 'pendente'", q)
            # 7.1: so a falha certa (HTTP fora de 2xx, $5 = status) apaga a saida; sem resposta ela pode ter chegado e fica
            self.assertIn("DELETE FROM mensagens WHERE $5::text <> '' AND contato_id = $1::bigint AND mensagem_id_canal = 'out-' || $2::text || '-' || $3::text", q)
            self.assertIn("estado IN ('executada', 'parcial', 'incerta') AND atualizada_em >= (SELECT iniciado_em FROM turnos WHERE turno_id = $2::uuid)", q)
            self.assertIn("'|com_escrita'", q)
            # P10 (D14): com reenvio.ativo a saida que falhou e as seguintes (nem tentadas) vao para saidas_pendentes, na ordem (posicao = ordinal);
            # desligado, o INSERT nao roda e vale so a regra do P3. A regra de quando a saida e apagada do historico nao muda
            self.assertIn("INSERT INTO saidas_pendentes (contato_id, turno_id, posicao, tipo, texto, lista, envio, desde, validade_em)", q)
            self.assertIn("WITH ORDINALITY AS t(x, ord) WHERE $6::boolean AND t.ord >= $3::int ON CONFLICT (turno_id, posicao) DO NOTHING", q)
            self.assertIn("now() + make_interval(mins => $8::int)", q)
            self.assertEqual(sorted({int(x) for x in re.findall(r"\$(\d+)", q)}), list(range(1, 9)))
            rep = self.nos[f"Falha envio {n}"]["parameters"]["options"]["queryReplacement"]
            self.assertIn(f"$('Gatilho').first().json.turno_id, '{n}', ", rep)
            self.assertIn(f"$('Enviar {n}')", rep)
            self.assertNotIn("Enviar " + str(n % 4 + 1), rep)
            # a causa gravada em falhas_agente.code: as quatro expressoes sao a mesma (muda so o N) e o corte e o do bvGErro
            exprs.append(rep.replace(f"'{n}'", "'N'").replace(f"$('Enviar {n}')", "$('Enviar N')"))
            self.assertEqual(self.nos[f"Enviar {n}"]["parameters"]["options"]["timeout"], "{{BV:NUM:chatmaster.timeout_ms}}")
            self.assertEqual(self.nos[f"Digitando {n}"]["parameters"]["options"]["timeout"], "{{BV:NUM:chatmaster.digitando_timeout_ms}}")
            for http in (f"Digitando {n}", f"Enviar {n}"):
                p = self.nos[http]["parameters"]
                self.assertIs(p["sendQuery"], False)
                self.assertIs(p["sendBody"], True)
                self.assertEqual(self.nos[http]["credentials"]["httpHeaderAuth"]["id"], "{{BV:credenciais.chatmaster}}")
            # contato simulado nunca chega ao HTTP: so a saida "real" (0) de Simulado vai ao digitando
            self.assertNotIn(f"Enviar {n}", self._destinos(f"Simulado {n}?")[1])
        self.assertEqual(len(set(exprs)), 1, exprs)
        self.assertIn("'{{BV:reenvio.ativo}}' === 'True'", exprs[0])
        self.assertIn("{{BV:reenvio.validade_min}}", exprs[0])
        self.assertIn("lista: r.lista ? JSON.parse(r.lista) : null, envio: r.envio", exprs[0])  # o envio (path e corpo) sai pronto do no Saidas
        corte = ".replace(/[^\\w.-]/g, '').slice(0, 60)"
        self.assertIn(corte, exprs[0])
        self.assertIn(corte.replace("'", "'"), ler("workflows/shared/graces.js").split("function bvGErro")[1].split("\n}\n")[0])  # corpo do bvGErro, nao uma linha fixa
        # a lista de estados de escrita e a mesma na falha de envio e no Reler opcoes (escrita do turno)
        lista = lambda q: re.search(r"estado IN \(('executada'[^)]*'incerta')\)", q).group(1)
        self.assertEqual(lista(self.nos["Falha envio 1"]["parameters"]["query"]), lista(self.nos["Reler opcoes"]["parameters"]["query"]))
        for amb in ("producao", "integracao"):
            self.assertEqual(json.loads(ler(f"config/ambientes/{amb}.json"))["chatmaster"]["timeout_ms"], 20000)
        js = self.nos["Saidas"]["parameters"]["jsCode"]
        # texto e lista saem dos montadores de shared/mensagens.js (um lugar so decide endpoint, numero e ticket); aqui so o "digitando"
        self.assertEqual(js.count("whatsappId: cm.wid"), 1)
        self.assertIn("{{BV:INCLUDE:shared/mensagens.js}}", js)
        self.assertIn("{{BV:INCLUDE:shared/config.js}}", js)
        self.assertIn("const cm = bvMCfgEnvio();", js)  # conexao, setor e textos da lista: a mesma configuracao de envio do bv-mensagens
        self.assertNotIn("{{BV:chatmaster.", js)
        self.assertIn("const envio = m.tipo === 'lista' ? bvMListaDe(m.texto, m.opcoes, g.telefone, cm) : bvMTexto({ texto: m.texto }, g.telefone, cm);", js)
        self.assertNotIn("openTicket", js)  # a decisao sobre o ticket mora no montador
        self.assertIn("const simulado = bvSimulado(g.telefone);", js)  # so contato de escrita recebe de verdade (shared/config.js)
        self.assertNotIn("1.", self.nos["Compor"]["parameters"]["jsCode"].split("OPCOES")[0])  # sem lista numerada em texto

    def test_concluir_falhou_atualiza_o_relogio_da_sessao(self):  # P3: sem isso o turno seguinte podia cair em sessao nova
        clausula = "ON CONFLICT (contato_id) DO UPDATE SET ultima_entrada_em = now(), atualizado_em = now()"
        qf = self.nos["Concluir falhou"]["parameters"]["query"]
        self.assertIn(clausula, qf)
        self.assertIn(clausula, self.nos["Concluir turno"]["parameters"]["query"])
        self.assertIn("estado = 'falhou'", qf)
        self.assertIn("INSERT INTO conversas (contato_id, ultima_entrada_em) VALUES ($2::bigint, now())", qf)
        # turno que falhou, reentregue com o mesmo turno_id, nao roda de novo: Registrar turno -> novo = 0 -> Responder repetido, qualquer estado
        self.assertIn("ON CONFLICT (turno_id) DO NOTHING", self.nos["Registrar turno"]["parameters"]["query"])
        self.assertEqual(self._destinos("Ja tratado?")[0], ["Responder repetido"])

    def test_node_syntax_dos_code_nodes(self):
        if not shutil.which("node"):
            self.skipTest("node ausente")
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        d = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(d)
        cfg = json.loads(ler("config/ambientes/integracao.json"))
        wf = json.loads(d.renderizar(self.texto, cfg, RAIZ))
        for n in wf["nodes"]:
            if n["type"] == "n8n-nodes-base.code":
                p = subprocess.run(["node", "--check", "-"], input="async function f(){" + n["parameters"]["jsCode"] + "\n}", capture_output=True, text=True)
                self.assertEqual(p.returncode, 0, (n["name"], p.stderr[:200]))


class RevisaoEtapa1(unittest.TestCase):  # revisao de 17/11/2026: defeitos que confundiam o cliente
    @classmethod
    def setUpClass(cls):
        w = json.loads(ler("workflows/sub/entregar-rajada.json"))
        cls.nos = {n["name"]: n for n in w["nodes"]}
        cls.con = w["connections"]
        cls.graces = {n["name"]: n for n in json.loads(ler("workflows/sub/bv-graces.json"))["nodes"]}

    def test_confirmacao_sem_lista_de_horarios(self):
        # so a proposta de agendar ou remarcar tira a lista: "cancela o de quarta e marca pra segunda" cria a de cancelar e busca os
        # horarios de segunda no mesmo turno, e a lista deles tem de sair (suite R8, 18/11)
        self.assertIn("p.estado = 'pendente' AND p.turno_id = $2::uuid AND p.acao NOT LIKE 'cancelar%') AS proposta_nova", self.nos["Reler opcoes"]["parameters"]["query"])
        self.assertIn("bvCompor(out, oferta, cfg, ofertaNova || pendente, !!$input.first().json.proposta_nova, repete)", self.nos["Compor"]["parameters"]["jsCode"])
        # terceira vez (owner, 24/11): nao sai mais a oferta da equipe; o Compor so marca o laco e o ramo Laco? transfere
        self.assertIn("const laco = bvTerceiraVez(out, histC, antes, ofertaNova, composta.some((x) => x.tipo === 'lista')) && !corrida && !troca && !($('Preparar').first().json.escolheu_opcao && !bvOfereceEquipe(out));", self.nos["Compor"]["parameters"]["jsCode"])  # quem tocou numa opcao nao e transferido pelo laco (PROD, 24/11)
        self.assertIn("const lacoFinal = laco && !$('Preparar').first().json.retorno;", self.nos["Compor"]["parameters"]["jsCode"])
        self.assertIn("return [{ json: { saida, laco: lacoFinal, ...(semLastro ? { sem_lastro: semLastro, com_proposta: comProposta } : {}), ...(registros.length ? { registros } : {}) } }];", self.nos["Compor"]["parameters"]["jsCode"])
        self.assertIn("if (out !== outModelo) registros.push('preco_sem_pedido');", self.nos["Compor"]["parameters"]["jsCode"])
        # turno de retorno: resposta que diz que o pedido ficou com a equipe e trocada pelo texto configurado (27/11)
        self.assertIn("if ($('Preparar').first().json.retorno && (bvPrometeEquipe(out) || bvBarbeiroHumano({ nome: out }, {{BV:graces.barbeiros_humanos}}))) saida = [{ n: 1, tipo: 'texto', texto: \"{{BV:textos.retorno_sem_equipe}}\" }];", self.nos["Compor"]["parameters"]["jsCode"])
        for amb in ("integracao", "producao"):
            self.assertTrue(json.load(open(os.path.join(RAIZ, "config", "ambientes", amb + ".json"), encoding="utf-8"))["textos"]["retorno_sem_equipe"])  # so esses campos seguem para o sub-workflow
        for amb in ("producao", "integracao"):
            self.assertNotIn("laco", json.loads(ler(f"config/ambientes/{amb}.json"))["textos"])
        # etapa 4: a mesma pergunta pela segunda vez leva a lista junto; a terceira nao sai (o contexto manda oferecer a equipe)
        self.assertIn("const repete = !ofertaNova && !corrida && !troca && !$('Preparar').first().json.escolheu_opcao && vezes === 1 && bvRepetePergunta(out, histC);", self.nos["Compor"]["parameters"]["jsCode"])
        # troca de servico (18/12, R18): sem busca nova, a lista antiga (de outro servico) nao volta nem transfere pelo laco; o Preparar manda buscar de novo
        self.assertIn("const troca = !ofertaNova && !!bvTrocaServico($('Preparar').first().json.texto_cliente, antes);", self.nos["Compor"]["parameters"]["jsCode"])
        self.assertIn("+ (sinais.corrida ? '' : bvTrocaServico(falaBarreira, rec.opcoes))", self.nos["Preparar"]["parameters"]["jsCode"])
        self.assertIn("bvLaco(hist, rec.opcoes)", self.nos["Preparar"]["parameters"]["jsCode"])
        # a oferta nasce carimbada com a hora (em): e o que permite contar quantas vezes a lista dela ja foi enviada
        qp = self.graces["Persistir"]["parameters"]["query"]
        self.assertEqual(qp.count("WHEN ($2::jsonb -> 'itens') IS NOT NULL THEN $2::jsonb || jsonb_build_object('em',"), 2)
        # a mesma lista buscada de novo guarda a hora em que nasceu: chamar a ferramenta outra vez nao zera a contagem (suite R38)
        self.assertIn("CASE WHEN conversas.opcoes - 'em' = $2::jsonb AND conversas.opcoes->>'em' IS NOT NULL THEN conversas.opcoes->>'em' ELSE", qp)

    def test_laco_transfere_direto_sem_ciclo(self):
        # owner, 24/11: na terceira vez transfere de uma vez. Ramo linear que reaproveita o Transferir por limite; nada volta ao Agente
        self.assertEqual([x["node"] for x in self.con["Compor"]["main"][0]], ["Laco?"])
        self.assertEqual([[x["node"] for x in saida] for saida in self.con["Laco?"]["main"]], [["Transferir por limite"], ["Saidas"]])
        c = self.nos["Laco?"]["parameters"]["conditions"]["conditions"][0]
        self.assertEqual([c["leftValue"], c["rightValue"], c["operator"]["operation"]], ["={{ String($json.laco) }}", "true", "equals"])
        t = self.nos["Transferir por limite"]
        self.assertEqual([t.get("retryOnFail"), t.get("maxTries"), t.get("onError")], [True, 2, "continueRegularOutput"])  # repetir e inofensivo: handoff_ativo
        visto, fila = set(), ["Laco?"]
        while fila:
            n = fila.pop()
            if n in visto:
                continue
            visto.add(n)
            fila += [x["node"] for saida in self.con.get(n, {}).get("main", []) for x in (saida or [])]
        self.assertNotIn("Agente", visto)
        self.assertNotIn("Compor", visto)
        self.assertIn("Concluir turno", visto)

    def test_limite_de_turnos_transfere_de_verdade(self):
        self.assertEqual(self.con["Limite?"]["main"][0][0]["node"], "Transferir por limite")
        self.assertEqual(self.con["Transferir por limite"]["main"][0][0]["node"], "Compor humano")
        p = self.nos["Transferir por limite"]["parameters"]
        self.assertEqual(p["workflowId"]["value"], "{{BV:workflows_sub.bv_graces}}")
        v = p["workflowInputs"]["value"]
        # 23/11: o pedido claro de falar com uma pessoa usa o mesmo ramo, com o motivo proprio; o motivo sai do Preparar, nunca do modelo
        self.assertEqual([v["operacao"], v["motivo"]], ["transferir_atendimento", "={{ $('Preparar').first().json.motivo_limite }}"])
        prep = self.nos["Preparar"]["parameters"]["jsCode"]
        self.assertIn("const estourou = Number(reg.turnos_hora) >= {{BV:agente.turnos_max_contato_hora}};", prep)
        # G-d (16/12): o "Remarcar" de agendamento do barbeiro que so a equipe agenda tambem (bvRemarcarDaEquipe), com barbeiro_equipe; o documento
        # (16/12) usa o mesmo ramo, e o remarcar do barbeiro da equipe vence no mesmo turno (barbeiro_humano segura a conversa com a equipe)
        self.assertIn("limite: !retorno && (estourou || bvPediuPessoa(fala) || remarcarEquipe || documento), motivo_limite: remarcarEquipe ? 'barbeiro_equipe' : estourou ? 'nao_resolvi' : documento ? 'documento' : bvPediuPessoa(fala) ? 'pediu_pessoa' : 'nao_resolvi',", prep)
        self.assertIn("retorno, parar_convite: pararConvite,", prep)
        # turno de retorno do atendimento humano (owner, 2026-11-25): a marca e do estado (pedido.retorno = este turno), nao do gatilho
        self.assertIn("const retorno = !!g.turno_id && (ctx.pedido || {}).retorno === g.turno_id;", prep)
        self.assertIn("+ (retorno ? bvContextoRetorno(itens, hist, Date.now()) : '')", prep)
        # convite de volta (27/11): linha de contexto da resposta ao convite e o pedido de parar, decidido em codigo
        # segunda passada da revisao de 30/11: so sem conversa em andamento (a resposta ao convite); no meio do agendamento
        # "não precisa mandar mais horários" marcava a parada, que e permanente
        # convite em lista (owner, 30/11): o toque em "Não receber mais" marca em codigo, em convite de qualquer idade; o digitado segue
        # valendo so na resposta ao convite recente
        self.assertIn("const convite = enviado && enviado.recente && !enviado.parou ? enviado : null;", prep)
        self.assertIn("const pararConvite = (tocouParar && !enviado.parou) || (!!convite && hist.length === 0 && bvMPediuParar(falaSem(\"{{BV:convite.titulo_parar}}\")));", prep)
        self.assertIn("+ bvMContextoConvite(convite, hist.length === 0, pararConvite, \"{{BV:convite.titulo_agendar}}\")", prep)
        self.assertIn("so_midia: (tm.so_midia && !documento) || tocouParar, texto_midia: tm.texto_midia, texto_fixo: tocouParar ? \"{{BV:textos.convite_parou}}\" : null,", prep)
        # o Ler contexto traz o ultimo convite enviado, de qualquer idade, com as marcas (uma sonda so, pelo indice por contato e tipo)
        self.assertIn("(SELECT jsonb_build_object('sessoes', COALESCE((m.dados->>'sessoes')::int, 0), 'recente', m.enviada_em > now() - interval '{{BV:convite.resposta_max_dias}} days', 'parou', m.motivo IS NOT NULL) FROM mensagens_agendadas m WHERE m.contato_id = x.cid AND m.tipo = 'convite_volta' AND m.situacao = 'enviada' ORDER BY m.enviada_em DESC LIMIT 1) AS convite,", self.nos["Ler contexto"]["parameters"]["query"])
        self.assertIn("{{BV:INCLUDE:shared/agente.js}}", prep)
        self.assertNotIn("$fromAI", json.dumps(v))  # contato, telefone e turno vem do Gatilho, nunca do modelo
        self.assertIn("($input.first().json || {}).texto", self.nos["Compor humano"]["parameters"]["jsCode"])

    def test_p8b_validade_120_guarda_da_equipe_e_recepcao_a_parte(self):
        # a validade (120) nunca fica abaixo da janela de recencia; a recepcao tem janela propria (30) para a rota do "sim" ao lembrete
        cfgs = {a: json.load(open(os.path.join(RAIZ, f"config/ambientes/{a}.json"), encoding="utf-8")) for a in ("integracao", "producao")}
        for amb, c in cfgs.items():
            self.assertGreaterEqual(c["proposta"]["validade_min"], c["conversa"]["janela_recencia_min"], amb)
            self.assertEqual((c["proposta"]["validade_min"], c["mensagens"]["sim_lembrete_janela_min"]), (120, 30), amb)
        # o mesmo trecho de SQL nos dois nos (paridade): proposta anterior a transferencia ou a fala da equipe nao vale
        guarda = ("NOT EXISTS (SELECT 1 FROM handoffs hf WHERE hf.contato_id = p.contato_id AND hf.iniciado_em >= p.criada_em) AND NOT EXISTS "
                  "(SELECT 1 FROM mensagens eq WHERE eq.contato_id = p.contato_id AND eq.direcao = 'saida' AND eq.mensagem_id_canal LIKE 'equipe-%' AND eq.criado_em > p.criada_em)")
        ler = json.load(open(os.path.join(RAIZ, "workflows/sub/entregar-rajada.json"), encoding="utf-8"))
        ler = next(n for n in ler["nodes"] if n["name"] == "Ler contexto")["parameters"]["query"]
        ctx = self.graces["Contexto"]["parameters"]["query"]
        self.assertEqual((ctx.count(guarda), ler.count(guarda)), (2, 1))  # no Contexto: o v e o `sem_equipe` do i (P8c); sem terceira copia
        self.assertEqual(ctx.count("handoffs"), 2)  # a guarda do v e a coluna `sem_equipe` do i (P8c: vencida por tempo ou invalidada pela equipe)
        self.assertEqual(ler.count("handoffs"), 2)  # a guarda e o handoff_ms (S4, 16/12: inicio da transferencia aberta)
        # a retomada (bv-mensagens) le a proposta em pauta duas vezes (o gatilho e o texto); as duas com a mesma guarda
        men = json.load(open(os.path.join(RAIZ, "workflows/bv-mensagens.json"), encoding="utf-8"))
        men = next(n for n in men["nodes"] if n["name"] == "Reivindicar retomadas")["parameters"]["query"]
        self.assertEqual((men.count(guarda), men.count("handoffs")), (2, 2))
        # a guarda vale tambem para a proposta que a retomada manteve (esta dentro do AND, fora do OR da validade)
        self.assertIn(")) AND " + guarda + "), k AS", ctx)

    def test_retomada_mantem_a_proposta_valida(self):
        q = self.graces["Contexto"]["parameters"]["query"]
        self.assertIn("r.retomada_em > p.criada_em AND r.retomada_em > now() - make_interval(mins => $6::int)", q)
        self.assertEqual(q.count("("), q.count(")"))
        self.assertEqual(self.graces["Contexto"]["parameters"]["options"]["queryReplacement"].count("{{BV:retomada.resposta_max_min}}, '{{BV:graces.rodizio.ligado}}'"), 1)  # o 6o parametro; o 7o e a janela do rodizio

    def test_transferencia_tenta_de_novo(self):
        self.assertEqual([self.graces["Transferir ticket"].get(k) for k in ("retryOnFail", "maxTries")], [True, 2])


class PararConvite(unittest.TestCase):  # revisao de 30/11/2026: o pedido de parar so vale na resposta ao convite; e o convite em lista
    @classmethod
    def setUpClass(cls):
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_parar", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        cls.cfg = json.loads(ler("config/ambientes/integracao.json"))
        cls.js = {n["name"]: n["parameters"].get("jsCode") for n in json.loads(dep.renderizar(ler("workflows/sub/entregar-rajada.json"), cls.cfg, RAIZ))["nodes"]}

    def rodar(self, no, refs):
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": self.js[no], "input": [{}], "refs": refs}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        return json.loads(r.stdout)[0]

    RECENTE = {"sessoes": 0, "recente": True, "parou": False}
    CONVERSA = [{"direcao": "entrada", "tipo": "texto", "conteudo": "quero", "criado_em": "2026-11-30T14:50:00.000Z", "equipe": False},
                {"direcao": "saida", "tipo": "lista", "conteudo": "Qual horário fica melhor?", "criado_em": "2026-11-30T14:50:20.000Z", "equipe": False}]

    def preparar(self, falas, convite=RECENTE, historico=(), sessao_nova=True):
        itens = [{"tipo": "texto", "conteudo": f, "recebida_em": "2026-11-30T15:00:00.000Z"} for f in ([falas] if isinstance(falas, str) else falas)]
        refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": itens}],
                "Ler contexto": [{"pedido": {}, "opcoes": None, "historico": list(historico), "convite": convite}], "Registrar turno": [{}],
                "Decidir silencio": [{"rec": {"sessaoNova": sessao_nova, "pedido": {}, "opcoes": None}, "transferido": False, "limpar": False}]}
        return self.rodar("Preparar", refs)

    def test_system_estatico_e_contexto_na_mensagem_do_turno(self):  # cache da OpenAI (owner, 18/12)
        um, outro = self.preparar("quero cortar"), self.preparar("Não receber mais", historico=self.CONVERSA, sessao_nova=False)
        self.assertEqual(um["system"], outro["system"])  # o mesmo prompt em todo turno: o cache o reaproveita entre turnos e clientes
        self.assertNotIn("Agora em São Paulo", um["system"])
        self.assertIn("começa com o bloco \"Contexto do sistema:\"", um["system"])
        self.assertTrue(um["contexto"].startswith("Agora em São Paulo: "))
        refs = {"Preparar": [um], "Ler contexto": [{"pedido": {}}], "Identificar": [{"ok": True, "nome": "Ana"}]}
        e = self.rodar("Cliente", refs)
        self.assertEqual(e["system"], um["system"])
        self.assertTrue(e["entrada"].startswith("Contexto do sistema:\nAgora em São Paulo: "))
        self.assertTrue(e["entrada"].endswith("\n\n" + um["texto"]))  # a conversa e as mensagens do cliente depois do contexto

    def test_sim_solto_so_sem_a_loja_falar_depois(self):  # G-g e revisao da onda 2 (16/12): "ok" ao lembrete nao responde a pergunta da vespera
        import datetime
        iso = lambda h: (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=h)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        hist = [{"direcao": "entrada", "tipo": "texto", "conteudo": "cancelar mesmo", "criado_em": iso(3.1), "equipe": False},
                {"direcao": "saida", "tipo": "texto", "conteudo": "Pronto, cancelei. Quer que eu veja outro horário pra você?", "criado_em": iso(3), "equipe": False}]

        def linha(**ctx):
            refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": [{"tipo": "texto", "conteudo": "Sim", "recebida_em": iso(0)}]}],
                    "Ler contexto": [dict({"pedido": {}, "opcoes": None, "historico": hist, "convite": None}, **ctx)], "Registrar turno": [{}],
                    "Decidir silencio": [{"rec": {"sessaoNova": True, "pedido": {}, "opcoes": None}, "transferido": False, "limpar": False}]}
            return "na conversa anterior, você perguntou" in self.rodar("Preparar", refs)["contexto"]
        self.assertTrue(linha())
        self.assertFalse(linha(lembrete_hora={"servico": "corte adulto", "inicio": "2026-12-16T15:00:00"}))
        self.assertFalse(linha(confirmacoes=[{"id": 9, "servico": "corte adulto", "barbeiro": "Kiel", "inicio": "2026-12-17T15:00:00", "enviada_ms": 1}]))
        self.assertFalse(linha(convite=self.RECENTE))

    def resumo(self, *a, **k):
        o = self.preparar(*a, **k)
        return o["parar_convite"], "pediu para não receber mais" in o["contexto"], "Convite enviado pela barbearia" in o["contexto"]

    def setUp(self):
        if not shutil.which("node"):
            self.skipTest("node ausente")

    def test_preparar_so_reconhece_a_parada_sem_conversa_em_andamento(self):
        # a resposta ao convite (primeiro turno da sessao): a parada e reconhecida e a linha manda confirmar
        self.assertEqual(self.resumo("prefiro não receber"), (True, True, False))
        self.assertEqual(self.resumo("pode parar"), (True, True, False))
        for fala in ("não receber mais lembretes", "não receber"):  # variacao digitada do titulo da lista (terceira passada): marca, e o agente confirma
            self.assertEqual(self.resumo(fala), (True, True, False), fala)
        self.assertEqual(self.resumo("quero sim"), (False, False, True))  # quem aceita recebe a linha do convite
        # conversa em andamento: nem a fala que pede com todas as letras marca (custo aceito), e a do agendamento tambem nao
        for fala in ("prefiro não receber", "não precisa mandar mais nada, obrigado", "não quero mensagem de voz, escreve", "para de encher linguiça, tem horário ou não?"):
            self.assertEqual(self.resumo(fala, historico=self.CONVERSA, sessao_nova=False), (False, False, False), fala)
        # sessao nova zera o historico: volta a valer; sem convite recente nunca vale
        self.assertEqual(self.resumo("prefiro não receber", historico=self.CONVERSA, sessao_nova=True), (True, True, False))
        self.assertEqual(self.resumo("prefiro não receber", convite=None), (False, False, False))
        self.assertEqual(self.resumo("prefiro não receber", historico=(), sessao_nova=False), (True, True, False))  # o sinal e o historico vazio, o mesmo da linha do convite
        # o pedido DIGITADO so vale com o convite recente e ainda sem parada (o Ler contexto traz o ultimo enviado, de qualquer idade)
        self.assertEqual(self.resumo("prefiro não receber", convite={"sessoes": 0, "recente": False, "parou": False}), (False, False, False))
        self.assertEqual(self.resumo("prefiro não receber", convite={"sessoes": 0, "recente": True, "parou": True}), (False, False, False))
        self.assertEqual(self.resumo("quero sim", convite={"sessoes": 0, "recente": False, "parou": False}), (False, False, False))  # convite antigo: sem a linha

    def test_remarcar_de_agendamento_do_barbeiro_so_da_equipe_transfere_sem_o_agente(self):  # G-d, 16/12 (PROD 1080: 5h50 ate a equipe)
        import datetime
        jay = self.cfg["graces"]["barbeiros_humanos"][0]
        em = datetime.datetime.now(datetime.timezone.utc).isoformat()
        rec = {"idAgenda": "a1", "em": em, "inicio": "2026-12-20T10:00:00", "idProfissional": jay["id"], "barbeiro": jay["nome"]}

        def prep(falas, recusa, retorno=False):
            itens = [{"tipo": "texto", "conteudo": f, "recebida_em": em} for f in falas]
            ped = {**({"confirmacao_recusada": recusa} if recusa else {}), **({"retorno": "33333333-3333-4333-8333-333333333333"} if retorno else {})}
            refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": itens}],
                    "Ler contexto": [{"pedido": ped, "opcoes": None, "historico": [], "convite": None}], "Registrar turno": [{}],
                    "Decidir silencio": [{"rec": {"sessaoNova": True, "pedido": {}, "opcoes": None}, "transferido": False, "limpar": False}]}
            o = self.rodar("Preparar", refs)
            return o["limite"], o["motivo_limite"]
        # a resposta a lista do lembrete abre sessao nova (sem oferta): vale o barbeiro da recusa; o Transferir por limite manda barbeiro_equipe com origem fluxo
        self.assertEqual(prep(["Remarcar", "remarcar para o dia 19"], rec), (True, "barbeiro_equipe"))
        self.assertEqual(prep(["Remarcar"], {**rec, "idProfissional": "outro", "barbeiro": "Jaime "}), (True, "barbeiro_equipe"))  # pelo apelido
        self.assertEqual(prep(["Remarcar"], {**rec, "idProfissional": "outro", "barbeiro": "Pedro"}), (False, "nao_resolvi"))
        self.assertEqual(prep(["Cancelar mesmo"], rec), (False, "nao_resolvi"))  # cancelar o dele segue o fluxo normal
        self.assertEqual(prep(["Remarcar"], {**rec, "em": "2026-01-01T00:00:00Z"}), (False, "nao_resolvi"))  # recusa vencida
        self.assertFalse(prep(["Remarcar"], rec, retorno=True)[0])  # turno de retorno: nada transfere de novo
        self.assertEqual(prep(["quero falar com um atendente"], rec), (True, "pediu_pessoa"))

    def test_toque_na_lista_do_convite(self):  # owner, 30/11/2026: o convite sai em lista com "Agendar horário" e "Não receber mais"
        agendar, parar, fixo = self.cfg["convite"]["titulo_agendar"], self.cfg["convite"]["titulo_parar"], self.cfg["textos"]["convite_parou"]

        def toque(falas, **k):
            o = self.preparar(falas, **k)
            return o["parar_convite"], o["so_midia"], o["texto_fixo"]
        # "Não receber mais": marca em codigo (o Sessao le parar_convite) e sai pelo texto fixo, sem modelo
        self.assertEqual(toque(parar), (True, True, fixo))
        saida = self.rodar("Compor midia", {"Preparar": [self.preparar(parar)]})
        self.assertEqual(saida, {"saida": [{"n": 1, "tipo": "texto", "texto": fixo}]})
        self.assertNotIn("?", fixo)
        # vale no meio de uma conversa, em convite antigo e escrito a mao igual ao titulo (o toque chega como texto)
        self.assertEqual(toque(parar, historico=self.CONVERSA, sessao_nova=False), (True, True, fixo))
        self.assertEqual(toque(parar, convite={"sessoes": 0, "recente": False, "parou": False}), (True, True, fixo))
        self.assertEqual(toque("não receber mais"), (True, True, fixo))
        # toque repetido (a linha ja tem a parada): so o texto de novo, nada a marcar
        self.assertEqual(toque(parar, convite={"sessoes": 0, "recente": True, "parou": True}), (False, True, fixo))
        # quem nunca recebeu convite e escreve o titulo: conversa comum, vai ao agente
        self.assertEqual(toque(parar, convite=None), (False, False, None))
        # vale o ultimo: tocou e depois escreveu outra coisa, ou tocou em "Agendar horário" por ultimo, segue para o agente sem marcar
        self.assertEqual(toque([parar, "na verdade quero agendar sábado"]), (False, False, None))
        self.assertEqual(toque([parar, agendar]), (False, False, None))
        self.assertEqual(toque([parar, "prefiro não receber"]), (True, False, None))  # o que ele escreveu depois e pedido por palavras: marca, e o agente confirma
        self.assertEqual(toque([agendar, parar]), (True, True, fixo))
        self.assertEqual(toque(parar + " por enquanto, me chama em janeiro"), (False, False, None))  # frase que so comeca com o titulo
        # "Agendar horário": turno comum do agente, com a linha do convite quando ele e recente
        o = self.preparar(agendar)
        self.assertEqual((o["parar_convite"], o["so_midia"], o["texto_fixo"], "Convite enviado pela barbearia" in o["contexto"]), (False, False, None, True))
        # O toque nao e um sim a um resumo pendente (terceira passada): a palavra "agendar" passava na barreira do sim das ferramentas
        # (bvgConfirmou, graces.test.js). Para quem recebeu convite, o titulo nao vai a barreira (texto_cliente); o modelo segue vendo a mensagem
        self.assertEqual((o["texto_cliente"], agendar in o["texto"]), ("(sem texto)", True))
        pend = {"sessoes": 0, "recente": True, "parou": False}
        self.assertEqual(self.preparar(agendar, convite=pend, historico=self.CONVERSA, sessao_nova=False)["texto_cliente"], "(sem texto)")  # no meio da conversa, com resumo pendente
        self.assertEqual(self.preparar(agendar, convite={"sessoes": 0, "recente": False, "parou": True})["texto_cliente"], "(sem texto)")  # convite antigo ou ja parado: o botao e o mesmo
        self.assertEqual(self.preparar(["sim", agendar])["texto_cliente"], "sim")  # o sim digitado continua chegando a barreira
        self.assertEqual(self.preparar([agendar, "pode confirmar"])["texto_cliente"], "pode confirmar")
        self.assertEqual(self.preparar("quero agendar horário pra sábado")["texto_cliente"], "quero agendar horário pra sábado")  # so a linha igual ao titulo sai
        self.assertEqual(self.preparar(agendar, convite=None)["texto_cliente"], agendar)  # quem nunca recebeu convite: nada muda
        self.assertEqual(self.preparar("sim", convite=None)["texto_cliente"], "sim")
        self.assertIn('Se a mensagem nova aceita o convite ("' + agendar + '", que é o toque na opção da lista, "quero", "sim", "pode ver")', o["contexto"])  # o titulo vem da configuracao
        o = self.preparar(agendar, convite={"sessoes": 0, "recente": False, "parou": False})
        self.assertEqual((o["so_midia"], "Convite enviado pela barbearia" in o["contexto"]), (False, False))  # convite antigo: pedido comum de agendamento
        o = self.preparar(agendar, convite={"sessoes": 0, "recente": True, "parou": True})
        self.assertEqual((o["parar_convite"], o["so_midia"], "Convite enviado pela barbearia" in o["contexto"]), (False, False, False))  # quem parou e quer agendar: segue parado
        # a saida de midia de sempre nao mudou: sem texto fixo, o texto da midia nao entendida
        sem = self.rodar("Compor midia", {"Preparar": [{"texto_midia": "nao_entendida", "texto_fixo": None}]})
        self.assertEqual(sem, {"saida": [{"n": 1, "tipo": "texto", "texto": self.cfg["textos"]["midia_nao_entendida"]}]})
        self.assertEqual(self.rodar("Compor midia", {"Preparar": [{"texto_midia": "grande"}]})["saida"][0]["texto"], self.cfg["textos"]["midia_grande"])
        # o Sessao marca todas as linhas enviadas do contato, e so dele: o toque nao carrega id nenhum
        nos = {n["name"]: n for n in json.loads(ler("workflows/sub/entregar-rajada.json"))["nodes"]}
        self.assertIn("oc AS (UPDATE mensagens_agendadas SET motivo = 'parou', atualizado_em = now() WHERE contato_id = $1::bigint AND tipo = 'convite_volta' AND situacao = 'enviada' AND $7::boolean RETURNING 1)", nos["Sessao"]["parameters"]["query"])
        self.assertEqual(nos["So midia?"]["parameters"]["conditions"]["conditions"][0]["leftValue"], "={{ String($('Preparar').first().json.so_midia) }}")

    def test_documento_vai_a_equipe_sem_o_modelo(self):  # owner, 16/12/2026 (G-h): o comprovante em PDF ouvia "mande de novo"
        PDF = {"tipo": "outro", "mensagem_id": 2, "midia_mime": "application/pdf", "conteudo": None, "recebida_em": "2026-12-16T15:00:00.000Z"}
        TID = "33333333-3333-4333-8333-333333333333"

        def prep(itens, pedido=None, opcoes=None, reg=None):
            refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": TID, "itens": itens}], "Ler contexto": [{"pedido": pedido or {}, "opcoes": None, "historico": []}],
                    "Registrar turno": [reg or {}], "Decidir silencio": [{"rec": {"sessaoNova": True, "pedido": {}, "opcoes": opcoes}, "transferido": False, "limpar": False}]}
            o = self.rodar("Preparar", refs)
            return o["limite"], o["motivo_limite"], o["so_midia"]
        txt = {"tipo": "texto", "conteudo": "segue o comprovante", "recebida_em": "2026-12-16T15:00:00.000Z"}
        # so o PDF, ou com texto: o ramo do limite (Transferir por limite, sem o modelo), motivo documento; nunca o "mande de novo"
        self.assertEqual(prep([PDF]), (True, "documento", False))
        self.assertEqual(prep([txt, PDF]), (True, "documento", False))
        # integracao da onda 2: "Remarcar" de agendamento do barbeiro da equipe (G-d) e PDF no mesmo turno: vence barbeiro_equipe (barbeiro_humano)
        dec = {"tipo": "decisao_cancelamento", "humano": True, "itens": [{"id": "1", "rotulo": "Remarcar"}, {"id": "2", "rotulo": "Cancelar mesmo"}]}
        rem = {"tipo": "texto", "conteudo": "Remarcar", "recebida_em": "2026-12-16T15:00:00.000Z"}
        self.assertEqual(prep([rem], opcoes=dec), (True, "barbeiro_equipe", False))
        self.assertEqual(prep([rem, PDF], opcoes=dec), (True, "barbeiro_equipe", False))
        # revisao da onda 2: com o estouro de turnos no mesmo turno tambem vence barbeiro_equipe (o vigia nao devolve o cliente ao agente)
        self.assertEqual(prep([rem], opcoes=dec, reg={"turnos_hora": 999}), (True, "barbeiro_equipe", False))
        self.assertEqual(prep([txt], reg={"turnos_hora": 999}), (True, "nao_resolvi", False))
        # video segue como antes (so midia, texto de midia nao entendida); turno de retorno nao transfere de novo
        self.assertEqual(prep([{**PDF, "midia_mime": "video/mp4"}]), (False, "nao_resolvi", True))
        self.assertEqual(prep([PDF], pedido={"retorno": TID}), (False, "nao_resolvi", True))
        nos = {n["name"]: n for n in json.loads(ler("workflows/sub/entregar-rajada.json"))["nodes"]}
        self.assertEqual(nos["Transferir por limite"]["parameters"]["workflowInputs"]["value"]["motivo"], "={{ $('Preparar').first().json.motivo_limite }}")


class RevisaoEtapa2(unittest.TestCase):  # revisao de 17/11/2026: estado para o modelo
    @classmethod
    def setUpClass(cls):
        cls.nos = {n["name"]: n for n in json.loads(ler("workflows/sub/entregar-rajada.json"))["nodes"]}

    def test_mensagem_da_equipe_tem_rotulo_e_conta_para_a_recencia(self):
        self.assertIn("(mensagem_id_canal LIKE 'equipe-%') AS equipe FROM mensagens", self.nos["Ler contexto"]["parameters"]["query"])
        c = self.nos["Preparar"]["parameters"]["jsCode"]
        self.assertIn("hist.map(bvLinhaHistorico).join", c)
        # 07/12: so a mensagem da equipe anterior a rajada (a ausencia automatica do aparelho chega depois da do cliente)
        self.assertIn("bvRecencia({ equipeMs: bvEquipeAntes(ctx.historico, ($('Gatilho').first().json || {}).itens),", self.nos["Decidir silencio"]["parameters"]["jsCode"])
        self.assertNotIn("'Atendente: '", c)  # o rotulo de quem falou fica so em bvLinhaHistorico (testada)

    def test_agendamentos_futuros_no_contexto_so_os_que_nao_passaram(self):
        self.assertIn("json: { texto, system, contexto, agora,", self.nos["Preparar"]["parameters"]["jsCode"])
        self.assertIn("bvContextoCliente(c, bvNeutralizar, p.agora)", self.nos["Cliente"]["parameters"]["jsCode"])


class Etapa6(unittest.TestCase):  # pendencias da leitura de 17/11: decisao no codigo, com o texto do cliente no turno
    @classmethod
    def setUpClass(cls):
        cls.nos = {n["name"]: n for n in json.loads(ler("workflows/sub/entregar-rajada.json"))["nodes"]}

    def test_texto_do_cliente_vai_do_fluxo_para_as_ferramentas_sem_passar_pelo_modelo(self):
        for nome in ("listar_servicos", "horarios_livres", "agendar", "reagendar", "cancelar", "transferir_atendimento"):  # listar_servicos: cabelo e barba (24/11); transferir: sim a um resumo pendente (07/12)
            wi = self.nos["Ferramenta " + nome]["parameters"]["workflowInputs"]
            self.assertEqual(wi["value"]["texto_cliente"], "={{ $('Preparar').first().json.texto_cliente }}", nome)
            self.assertIn("texto_cliente", [s["id"] for s in wi["schema"]], nome)
        for n in self.nos.values():  # nenhum campo novo visivel ao modelo: um campo a mais travava a chamada (R18, 19/11)
            if n["name"].startswith("Ferramenta "):
                vis = [k for k, v in n["parameters"]["workflowInputs"]["value"].items() if "$fromAI" in str(v)]
                self.assertNotIn("texto_cliente", vis)
                self.assertNotIn("a_partir", vis)

    def test_promessa_sem_entrega_e_tratada_no_codigo_sem_laco(self):  # etapa 7; o laco de volta ao agente travou o n8n em 21/11
        w = json.loads(ler("workflows/sub/entregar-rajada.json"))
        c = w["connections"]
        self.assertEqual([x["node"] for x in c["Agente"]["main"][0]], ["Reler opcoes"])
        self.assertEqual([x["node"] for x in c["Agente"]["main"][1]], ["Registrar falha agente"])
        self.assertEqual(self.nos["Agente"]["parameters"]["text"], "={{ $('Cliente').first().json.entrada }}")  # 18/12: o Cliente monta a mensagem do turno
        chega_no_agente = {k for k, v in c.items() for s in v.get("main", []) for x in s if x["node"] == "Agente"}
        self.assertEqual(chega_no_agente, {"Cliente"})  # nenhum caminho volta para o agente
        self.assertIn('texto: bvPrometeu(out) ? "{{BV:textos.sem_entrega}}" : "{{BV:textos.reformular}}"', self.nos["Compor"]["parameters"]["jsCode"])
        for amb in ("integracao", "producao"):
            self.assertEqual(json.loads(ler(f"config/ambientes/{amb}.json"))["textos"]["sem_entrega"], "Não consegui consultar agora. Pode me mandar de novo o que você precisa?")

    def test_nao_ha_pedido_de_confirmacao_anexado_pelo_codigo(self):  # tentado e retirado na revisao de seguranca: pergunta sem referente
        self.assertNotIn("pendente_antiga", self.nos["Reler opcoes"]["parameters"]["query"])
        self.assertNotIn("confirmar_de_novo", self.nos["Compor"]["parameters"]["jsCode"])
        for amb in ("integracao", "producao"):
            self.assertNotIn("confirmar_de_novo", json.loads(ler(f"config/ambientes/{amb}.json"))["textos"])

    def test_pergunta_em_aberto_so_quando_nao_ha_laco(self):
        p = self.nos["Preparar"]["parameters"]["jsCode"]
        # em corrida, com toque na lista ou no turno de retorno a linha do laco nao sai (laco_ativo, bvSinaisTurno; agente.test.js)
        # G-g (16/12): em sessao nova (hist vazio) o sim solto le a ultima pergunta da sessao anterior, sem o pedido anterior
        self.assertIn("const simSolto = rec.sessaoNova && !bvLojaFalouPrimeiro(ctx, convite, bvMRecusa(ctx.pedido, Date.now(), {{BV:conversa.janela_recencia_min}}));", p)
        self.assertIn("+ (sinais.corrida ? '' : (sinais.laco_ativo ? bvLaco(hist, rec.opcoes) : bvPerguntaAberta(simSolto ? ctx.historico : hist, fala, Date.now(), simSolto, ctx.pendente)))", p)
        # 04/12: com a prova do toque, a linha do toque unico; D1 (18/12): com duas pessoas por marcar, todos os horarios tocados valem
        self.assertIn("const faltam = !pedT.idCliente ? 0 : (Number((pedT.pessoas || {}).pedidas) || 0) - (Number((pedT.pessoas || {}).marcadas) || 0);\nconst toque = bvEscolhaNaLista(itens, rec.opcoes, direto, hist, faltam);", p)
        # o toque com id poupa so a terceira vez; na quarta transfere (07/12: o toque num titulo repetido nao poupa)
        self.assertIn("const sinais = bvSinaisTurno({ itens, hist, opcoes: rec.opcoes, fala: falaBarreira, retorno });\nconst poupa = sinais.poupa;", p)
        self.assertIn("+ bvContextoOferta(rec.opcoes) + (toque ? toque.linha : '')\n", p)
        self.assertIn("escolheu_opcao: poupa,", p)
        # a fala do turno: descricao de imagem nao e fala, e turno sem fala manda a marca (nao confirma nada na fase 2)
        self.assertIn("const fala = tm.linhas.filter((l) => !String(l).startsWith('[imagem descrita]')).join(' ').slice(0, 600);", p)
        self.assertIn("texto_cliente: falaBarreira || '(sem texto)', escolheu_opcao: poupa,", p)
        self.assertIn("const falaBarreira = enviado ? falaSem(\"{{BV:convite.titulo_agendar}}\") : fala;", p)  # sem convite enviado, a fala inteira, como sempre
        self.assertLess(p.index("const fala = "), p.index("bvPerguntaAberta(simSolto ? ctx.historico : hist, fala"))


class RevisaoEtapa3(unittest.TestCase):  # revisao de 17/11/2026: duplicacao, banco e limites
    @classmethod
    def setUpClass(cls):
        cls.rajada = json.loads(ler("workflows/sub/entregar-rajada.json"))
        cls.graces = {n["name"]: n for n in json.loads(ler("workflows/sub/bv-graces.json"))["nodes"]}
        cls.cfgs = {a: json.loads(ler(f"config/ambientes/{a}.json")) for a in ("integracao", "producao")}

    def _config_js(self, amb, corpo):
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_e3", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        js = json.loads(dep.renderizar(json.dumps({"js": "{{BV:INCLUDE:shared/config.js}}\n" + corpo}), self.cfgs[amb], RAIZ))["js"]
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": js, "input": [{}]}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        return json.loads(r.stdout)[0]

    def test_trava_de_simulacao_num_lugar_so(self):
        if not shutil.which("node"):
            self.skipTest("node ausente")
        escrita = self.cfgs["integracao"]["teste"]["contatos_escrita"]
        corpo = "return [{ json: { fora: bvSimulado('+55 00 00000-0500'), vazio: bvSimulado(null), lista: BV_ESCRITA_TESTE, dentro: BV_ESCRITA_TESTE ? BV_ESCRITA_TESTE.map((t) => bvSimulado('+' + t)) : [] } }];"
        t = self._config_js("integracao", corpo)
        self.assertEqual([t["fora"], t["vazio"], t["lista"]], [True, True, escrita])  # TESTE: so a lista de escrita recebe de verdade
        self.assertFalse(any(t["dentro"]))
        p = self._config_js("producao", corpo)
        self.assertEqual([p["fora"], p["vazio"], p["lista"]], [False, False, None])  # producao: ninguem e simulado
        for arq, no in (("workflows/sub/entregar-rajada.json", "Saidas"), ("workflows/sub/bv-confirmacao.json", "Desfecho"), ("workflows/bv-mensagens.json", "Montar retomada"), ("workflows/bv-vigia.json", "Montar aviso")):
            js = next(n for n in json.loads(ler(arq))["nodes"] if n["name"] == no)["parameters"]["jsCode"]
            self.assertIn("{{BV:INCLUDE:shared/config.js}}", js)
            self.assertIn("bvSimulado(", js)
            self.assertNotIn("contatos_escrita}}", js)
        for arq in ("workflows/sub/entregar-rajada.json", "workflows/sub/bv-confirmacao.json", "workflows/sub/bv-graces.json", "workflows/bv-vigia.json"):
            self.assertNotIn("{{BV:teste.contatos_escrita}}", ler(arq))  # a lista de escrita so aparece em shared/config.js

    def test_config_do_bv_graces_renderiza_nos_dois_ambientes(self):
        if not shutil.which("node"):
            self.skipTest("node ausente")
        for amb in ("integracao", "producao"):
            c = self._config_js(amb, "return [{ json: bvGCfg('+55 11 90000-0000') }];")
            self.assertEqual([c["ambiente"], c["agendamentosMaxDia"], c["testeLiberado"]], [amb, 3, False])
            self.assertEqual(c["recusaJanelaMin"], self.cfgs[amb]["conversa"]["janela_recencia_min"])  # a janela da recusa e a do Preparar
            self.assertEqual(c["handoff"]["setor_id"], self.cfgs[amb]["handoff"]["setor_id"])
            self.assertEqual(c["handoff"]["funcionamento"], self.cfgs[amb]["handoff"]["funcionamento"])
            self.assertEqual(c["textos"], {k: self.cfgs[amb]["textos"][k] for k in ("encaminhar_equipe", "encaminhar_aberta", "encaminhar_fechada", "documento")})
            self.assertEqual(c["graces"]["max_estagios"], self.cfgs[amb]["graces"]["max_estagios"])
            self.assertTrue(c["humanos"])  # clausula petrea: os barbeiros so da equipe chegam a todos os nos

    def test_aviso_a_equipe_na_transferencia(self):
        # owner, 24/11: a transferencia por API e silenciosa no painel; a equipe recebe o nome e o telefone do cliente pela conexao da loja
        con = json.loads(ler("workflows/sub/bv-graces.json"))["connections"]
        alvo = lambda n: [[x["node"] for x in saida] for saida in con[n]["main"]]
        self.assertEqual([alvo("Registrar handoff"), alvo("Aviso equipe"), alvo("Avisa?"), alvo("Enviar aviso equipe")], [[["Aviso equipe"]], [["Avisa?"]], [["Enviar aviso equipe"], ["Saida"]], [["Saida"]]])
        self.assertEqual(alvo("Handoff?")[1], ["Saida"])  # sem transferencia nada muda
        env = self.graces["Enviar aviso equipe"]
        self.assertEqual([env.get("onError"), env.get("retryOnFail"), env["parameters"]["url"]], ["continueRegularOutput", None, "=https://api.chatmasterveloz.com{{ $json.req.path }}"])  # envio nunca e repetido sozinho
        self.assertEqual(self.graces["Saida"]["parameters"].get("mode", "runOnceForAllItems"), "runOnceForAllItems")  # dois avisos, uma saida so
        self.assertEqual(env["parameters"]["options"]["timeout"], "{{BV:NUM:chatmaster.timeout_ms}}")  # o limite do aviso e o do Chat Master, nao o da Graces
        js = self.graces["Aviso equipe"]["parameters"]["jsCode"]
        self.assertNotIn("$fromAI", js)
        self.assertIn("{{BV:handoff.avisar_numeros}}", js)
        self.assertEqual(self.cfgs["producao"]["handoff"]["avisar_numeros"], ["5511971634416", "5511995164884"])
        self.assertEqual(self.cfgs["integracao"]["handoff"]["avisar_numeros"], [])
        if not shutil.which("node"):
            self.skipTest("node ausente")
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_aviso", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)

        def rodar(amb, pedido, cfg=None):
            cod = json.loads(dep.renderizar(json.dumps({"js": js}), cfg or self.cfgs[amb], RAIZ))["js"]
            refs = {"Contexto": [{"pedido": pedido}], "Gatilho": [{"telefone": "+5511988887777"}]}
            r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": cod, "input": [{}], "refs": refs}))
            self.assertEqual(r.returncode, 0, r.stderr[:500])
            return json.loads(r.stdout)
        prod = rodar("producao", {"cliente_nome": "joao"})
        self.assertEqual([x["enviar"] for x in prod], [True, True])
        self.assertEqual([x["req"]["body"]["number"] for x in prod], ["5511971634416", "5511995164884"])
        b = prod[0]["req"]["body"]
        self.assertEqual([b["whatsappId"], b["openTicket"], b["body"]], [str(self.cfgs["producao"]["chatmaster"]["whatsapp_id"]), "0", "Aviso automático, não precisa responder. Atendimento passado para a equipe pelo agente. Cliente: Joao. WhatsApp: +5511988887777"])
        self.assertIn("sem nome no cadastro", rodar("producao", {})[0]["req"]["body"]["body"])
        # TESTE: lista vazia; e mesmo com numero configurado o destino fora da lista de escrita e simulado. Sempre sai um item (a Saida roda)
        self.assertEqual(rodar("integracao", {"cliente_nome": "joao"}), [{"enviar": False}])
        com_numero = json.loads(json.dumps(self.cfgs["integracao"]))
        com_numero["handoff"]["avisar_numeros"] = ["5511971634416"]
        self.assertEqual(rodar("integracao", {"cliente_nome": "joao"}, com_numero), [{"enviar": False}])

    def test_laco_nao_transfere_quem_tocou_numa_opcao(self):
        # PROD, 24/11: lista de horarios enviada duas vezes, o cliente tocou em duas opcoes e foi transferido. Executa o Compor renderizado.
        if not shutil.which("node"):
            self.skipTest("node ausente")
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_laco", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        nos = {n["name"]: n for n in self.rajada["nodes"]}
        cod = json.loads(dep.renderizar(json.dumps({"js": nos["Compor"]["parameters"]["jsCode"]}), self.cfgs["integracao"], RAIZ))["js"]
        oferta = {"tipo": "horario", "em": "2026-11-24T23:00:00.000Z", "completa": True, "itens": [{"id": "1", "rotulo": "18:00 Black", "valor": {"hora": "18:00", "apelido": "Black"}}, {"id": "2", "rotulo": "18:40 Black", "valor": {"hora": "18:40", "apelido": "Black"}}]}
        lista = lambda em: {"direcao": "saida", "tipo": "lista", "conteudo": "Qual desses horários você prefere?", "criado_em": em}
        hist = [lista("2026-11-24T23:01:00.000Z"), {"direcao": "entrada", "tipo": "texto", "conteudo": "Show", "criado_em": "2026-11-24T23:50:00.000Z"}, lista("2026-11-24T23:51:00.000Z")]

        def compor(saida_modelo, escolheu, historico=hist):
            refs = {"Agente": [{"output": saida_modelo}], "Ler contexto": [{"opcoes": oferta, "historico": historico}], "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": escolheu}],
                    "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "18:40 Black", "recebida_em": "2026-11-24T23:56:27.000Z"}]}]}
            r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": cod, "input": [{"opcoes": oferta, "proposta_nova": False}], "refs": refs}))
            self.assertEqual(r.returncode, 0, r.stderr[:500])
            return json.loads(r.stdout)[0]
        repete = "Qual desses horários você prefere?"
        self.assertIs(compor(repete, False)["laco"], True)   # terceira vez sem escolha: transfere (decisao do owner)
        self.assertIs(compor(repete, True)["laco"], False)   # o cliente tocou numa opcao: nao transfere
        self.assertIs(compor("Quer que eu passe para a equipe te ajudar?", True)["laco"], True)  # a oferta da equipe em pergunta segue virando transferencia
        self.assertIs(compor("Vou marcar corte adulto com Black amanhã às 18:40. Posso confirmar?", True)["laco"], False)
        self.assertEqual(set(compor(repete, True).keys()), {"saida", "laco"})

    def test_teto_de_agendamentos_por_contato(self):
        q = self.graces["Contexto"]["parameters"]["query"]
        self.assertIn("'agendados', (SELECT count(*)::int FROM propostas WHERE contato_id = x.cid AND acao IN ('agendar', 'agendar_conjunto') AND estado = 'executada' AND atualizada_em >= date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo')", q)
        self.assertEqual(q.count("("), q.count(")"))
        self.assertIn("agendamentosMaxDia: {{BV:graces.agendamentos_max_dia}}", ler("workflows/shared/config.js"))
        self.assertEqual([c["graces"]["agendamentos_max_dia"] for c in self.cfgs.values()], [3, 3])  # owner, 17/11

    def test_fila_da_vez(self):  # 26/11/2026: rodizio dos barbeiros indicados pelo agente, derivado de propostas (sem tabela nem escrita nova)
        js = ler("workflows/shared/graces.js")
        q = self.graces["Contexto"]["parameters"]["query"]
        rep = self.graces["Contexto"]["parameters"]["options"]["queryReplacement"]
        for trecho in ("AS rodizio", "e @> '{\"indicado\": true}'::jsonb", "p.estado = 'executada'", "p.acao IN ('agendar', 'agendar_conjunto', 'reagendar', 'trocar_servico')",
                       "p.atualizada_em >= now() - make_interval(days => $7::int)", "$7::int > 0"):
            self.assertIn(trecho, q)  # janela e chave de ligar por parametro ($7): nada concatenado no SQL
        self.assertNotRegex(q, r"\$8")
        self.assertEqual(q.count("("), q.count(")"))
        self.assertTrue(rep.endswith("{{BV:retomada.resposta_max_min}}, '{{BV:graces.rodizio.ligado}}' === 'True' ? Math.min(365, Math.max(1, parseInt('{{BV:graces.rodizio.janela_dias}}', 10) || 30)) : 0] }}"))
        self.assertIn("rodizio: { ligado: '{{BV:graces.rodizio.ligado}}' === 'True' }", ler("workflows/shared/config.js"))
        self.assertEqual([c["graces"]["rodizio"] for c in self.cfgs.values()], [{"ligado": True, "janela_dias": 30}] * 2)
        # barbeiro habitual (26/11/2026): a chave chega ao no pelo config.js e vale 5 nos dois ambientes
        self.assertIn("habitual: { visitas: parseInt('{{BV:graces.habitual.visitas}}', 10) || 5 }", ler("workflows/shared/config.js"))
        self.assertEqual([c["graces"]["habitual"] for c in self.cfgs.values()], [{"visitas": 5}] * 2)
        # o Contexto tem 7 parametros, na ordem certa: o 7o e a janela (0 = desligado), calculada no no e nunca concatenada no SQL
        self.assertEqual(sorted({int(n) for n in re.findall(r"\$(\d+)", q)}), list(range(1, 8)))
        self.assertIn("{{BV:retomada.resposta_max_min}}, '{{BV:graces.rodizio.ligado}}'", rep)
        self.assertNotIn("{{BV:", q)
        self.assertNotIn("janela_dias", q)
        # o codigo embutido ordena os barbeiros por uma funcao so (bvgBarbeiros: filtro e depois fila); ninguem reimplementa a ordem
        self.assertEqual((js.count("function bvgFila("), js.count("function bvgRepartir("), js.count("const bvgBarbeiros =")), (1, 1, 1))
        self.assertIn("{{BV:INCLUDE:shared/graces.js}}", self.graces["Planejar"]["parameters"]["jsCode"])
        self.assertIn("{{BV:INCLUDE:shared/graces.js}}", self.graces["Passo"]["parameters"]["jsCode"])

    def test_turno_cabe_na_posse_do_contato(self):
        self.assertEqual(self.rajada["settings"]["executionTimeout"], "{{BV:NUM:execucao.turno_timeout_s}}")
        for c in self.cfgs.values():
            lk, ex = c["lock"], c["execucao"]
            self.assertLess(c["midia"]["execucao_timeout_s"], ex["turno_timeout_s"])
            self.assertLess(ex["turno_timeout_s"], lk["ttl_s"])
            self.assertGreaterEqual(lk["espera_s"] * lk["tentativas"], lk["ttl_s"])
            # quem esperou a posse inteira e rodou um turno inteiro ainda cabe na execucao da recepcao
            self.assertLessEqual(c["buffer"]["janela_saudacao_s"] + lk["espera_s"] * lk["tentativas"] + ex["turno_timeout_s"], ex["timeout_s"])
            # a marca da ultima mensagem tem de durar a rajada inteira (teto) mais uma janela
            self.assertGreaterEqual(c["redis"]["ttl"]["ultima_s"], c["buffer"]["teto_s"] + c["buffer"]["janela_saudacao_s"])

    def test_orcamento_de_tempo_do_agente_com_reserva(self):  # 10/12: pior caso de um turno que falha por inteiro cabe no teto do turno
        ag = next(n for n in self.rajada["nodes"] if n["name"] == "Agente")
        for a, c in self.cfgs.items():
            ag_c, ch, d = c["agente"], c["chatmaster"], c["digitando"]
            # cada tentativa do no chama o principal e, se ele falha, a reserva; cada chamada tem timeout e as retentativas do SDK
            passo = ag["maxTries"] * 2 * (1 + ag_c["modelo_retentativas"]) * ag_c["modelo_timeout_ms"] / 1000 + (ag["maxTries"] - 1) * ag["waitBetweenTries"] / 1000
            # a contingencia: uma mensagem (Digitando + espera + Enviar, como em scripts/verificar-repo.py)
            conting = (ch["digitando_timeout_ms"] + 1000 * -(-d["max_ms"] // 1000) + ch["timeout_ms"]) / 1000
            self.assertLessEqual(passo + c["graces"]["timeout_ms"] / 1000 + conting, c["execucao"]["turno_timeout_s"], a)


class AgendarNoToque(unittest.TestCase):  # owner, 04/12/2026: o toque comprovado no horario da lista agenda na mesma chamada, sem resumo
    EM = "2026-12-04T15:00:00.000Z"
    OFERTA = {"tipo": "horario", "em": EM, "completa": True, "itens": [
        {"id": "1", "rotulo": "15:00 Kiel", "valor": {"data": "2026-12-10", "hora": "15:00", "servico": "corte adulto"}},
        {"id": "2", "rotulo": "15:40 Kiel", "valor": {"data": "2026-12-10", "hora": "15:40", "servico": "corte adulto"}}]}
    LISTA = {"direcao": "saida", "tipo": "lista", "conteudo": "Qual fica melhor pra você?", "criado_em": "2026-12-04T15:00:05.000Z", "equipe": False,
             "lista": [{"id": "1", "rotulo": "15:00 Kiel"}, {"id": "2", "rotulo": "15:40 Kiel"}]}
    DADOS = {"data": "2026-12-10", "hora": "15:40", "resumo": "corte adulto com Kiel em quinta-feira, 10/12 às 15:40 (R$ 90,00)"}

    @classmethod
    def setUpClass(cls):
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_toque", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        cls.dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.dep)
        cls.cfgs = {a: json.loads(ler(f"config/ambientes/{a}.json")) for a in ("integracao", "producao")}
        cls.rajada = json.loads(ler("workflows/sub/entregar-rajada.json"))
        cls.nos = {n["name"]: n for n in cls.rajada["nodes"]}
        cls.wg = json.loads(ler("workflows/sub/bv-graces.json"))
        cls.graces = {n["name"]: n for n in cls.wg["nodes"]}

    def rodar(self, no, input_, refs, cfg=None):
        if not shutil.which("node"):
            self.skipTest("node ausente")
        js = json.loads(self.dep.renderizar(json.dumps({"js": self.nos[no]["parameters"]["jsCode"]}), cfg or self.cfgs["integracao"], RAIZ))["js"]
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True, input=json.dumps({"js": js, "input": input_, "refs": refs}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        return json.loads(r.stdout)[0]

    def test_prova_do_toque_vai_pelo_fluxo_e_o_modelo_nao_a_alcanca(self):
        # nenhum no nem ligacao nova (um laco em torno do Agente ja travou o n8n): so campo do fluxo, codigo e SQL em nos que ja existiam
        conta = lambda w: (len(w["nodes"]), sum(len(sai or []) for v in w["connections"].values() for tipo in v.values() for sai in tipo))
        # bv-graces: + 3 nos e 4 ligacoes do ramo linear do nome do contato (owner, 07/12, D5), depois do Persistir e longe do Agente
        self.assertEqual((conta(self.rajada), conta(self.wg)), ((83, 104), (25, 30)))
        wi = self.nos["Ferramenta agendar"]["parameters"]["workflowInputs"]
        self.assertEqual(wi["value"]["toque"], "={{ $('Preparar').first().json.toque }}")
        self.assertIn("toque", [s["id"] for s in wi["schema"]])
        # o que o modelo preenche em agendar segue sendo so isto (campo novo visivel travou a chamada ao modelo em 19/11)
        self.assertEqual({k for k, v in wi["value"].items() if "$fromAI" in str(v)}, {"id_opcao_horario", "proposta_id", "substitui_id_opcao_agendamento"})
        # so agendar e horarios_livres levam a prova (12/12: com o toque, horarios_livres nao busca de novo); nenhuma a recebe do modelo
        com_prova = {"Ferramenta agendar", "Ferramenta horarios_livres"}
        self.assertEqual(self.nos["Ferramenta horarios_livres"]["parameters"]["workflowInputs"]["value"]["toque"], wi["value"]["toque"])
        self.assertIn("toque", [s["id"] for s in self.nos["Ferramenta horarios_livres"]["parameters"]["workflowInputs"]["schema"]])
        for n in self.nos.values():
            if n["name"].startswith("Ferramenta "):
                v = n["parameters"]["workflowInputs"]["value"]
                self.assertEqual("toque" in v, n["name"] in com_prova, n["name"])
                self.assertNotIn("toque", [k for k, x in v.items() if "$fromAI" in str(x)])
        # o sub-workflow aceita o campo (o Normalizar recusa campo desconhecido: por isso o bv-graces e publicado antes do entregar-rajada)
        self.assertIn("toque", {v["name"] for v in self.graces["Gatilho"]["parameters"]["workflowInputs"]["values"]})
        self.assertIn("'como_conheceu', 'motivo', 'toque', 'sinais'];", ler("workflows/shared/graces.js"))
        d = self.nos["Ferramenta agendar"]["parameters"]["description"]
        self.assertIn("se o cliente tocou nesse horário na lista, grava na hora e devolve feito (já está agendado; não peça confirmação)", d)
        self.assertNotIn("duas fases", d)
        for nome in ("reagendar", "cancelar"):  # fora da ordem do owner: seguem em duas fases
            self.assertIn("em duas fases", self.nos["Ferramenta " + nome]["parameters"]["description"], nome)

    def test_texto_do_cliente_vai_pelo_fluxo(self):
        # a fala do cliente no turno vem do Preparar, nunca do modelo (12/12: meus_agendamentos acha a ocorrencia do horario fixo pela hora dita)
        com_texto = {"Ferramenta " + n for n in ("listar_servicos", "horarios_livres", "meus_agendamentos", "agendar", "reagendar", "cancelar", "transferir_atendimento")}
        for n in self.nos.values():
            if n["name"].startswith("Ferramenta "):
                wi = n["parameters"]["workflowInputs"]
                self.assertEqual(wi["value"].get("texto_cliente"), "={{ $('Preparar').first().json.texto_cliente }}" if n["name"] in com_texto else None, n["name"])
                self.assertEqual("texto_cliente" in [s["id"] for s in wi["schema"]], n["name"] in com_texto, n["name"])

    def test_chave_por_ambiente_e_texto_fixo(self):
        self.assertEqual([c["graces"]["agendar_no_toque"] for c in self.cfgs.values()], [True, True])
        # janela da confirmacao (owner, 05/12): o numero de dias vem da config, lido num lugar so (config.js -> bvgNaJanela)
        self.assertEqual([c["graces"]["confirma_ate_dias"] for c in self.cfgs.values()], [3, 3])
        self.assertEqual(ler("workflows/shared/config.js").count("confirmaAteDias: {{BV:graces.confirma_ate_dias}},"), 1)
        self.assertEqual(ler("workflows/shared/graces.js").count("cfg.confirmaAteDias"), 1)
        # "Outro dia com ele" busca os proximos dias (owner, 10/12): a chave vem da config, lida num lugar so (config.js -> bvgDiasAdiante)
        self.assertEqual([c["graces"]["outro_dia_dias"] for c in self.cfgs.values()], [6, 6])
        self.assertEqual(ler("workflows/shared/config.js").count("outro_dia_dias: {{BV:graces.outro_dia_dias}}"), 1)
        p = self.nos["Preparar"]["parameters"]["jsCode"]
        self.assertIn("const direto = '{{BV:graces.agendar_no_toque}}' === 'True' && !retorno && pedT.idCliente && !(pedT.ultimo || {}).humano ? bvToqueDireto(itens, rec.opcoes, hist) : '';", p)
        # 07/12: sem cadastro, a prova vai so ao Concluir turno, que a guarda no pedido para o agendar depois do cadastro
        self.assertIn("const toqueCadastro = '{{BV:graces.agendar_no_toque}}' === 'True' && !retorno && !pedT.idCliente && pedT.cliente_sem_cadastro ? bvToqueDireto(itens, rec.opcoes, hist) : '';", p)
        ct = self.nos["Concluir turno"]["parameters"]
        self.assertIn("pedido = CASE WHEN $5::text = '' THEN conversas.pedido ELSE COALESCE(conversas.pedido, '{}'::jsonb) || jsonb_build_object('toque_cadastro', $5::text) END", ct["query"])
        self.assertIn("(() => { try { return $('Preparar').first().json.toque_cadastro || ''; } catch (e) { return ''; } })(), ", ct["options"]["queryReplacement"])
        self.assertIn("escolheu_opcao: poupa, sinais: JSON.stringify(sinais), toque: direto, toque_cadastro: toqueCadastro,", p)
        for c in self.cfgs.values():
            self.assertEqual(c["textos"]["toque_sem_escrita"], "Não consegui concluir esse agendamento agora. Pode tocar de novo no horário?")
        self.assertIn("se mudou de ideia ou escolheu outro horário, chame a ferramenta de novo com a nova escolha (esta confirmação deixa de valer).", p)
        self.assertNotIn("refaça a fase 1", p)

    def test_sql_grava_a_proposta_direta_ja_encerrada(self):
        q = self.graces["Persistir"]["parameters"]["query"]
        # a proposta comum nasce pendente e devolve o id ao modelo; a do toque nasce no estado final ($8, $9) e nao devolve id. O estado so
        # vale para a nova quando nao ha proposta a atualizar ($7 vazio): proposta_nova e proposta_upd na mesma chamada nao se misturam
        self.assertIn("np AS (INSERT INTO propostas (id, contato_id, turno_id, acao, dados, estado, resultado) SELECT gen_random_uuid(), $1::bigint, $4::uuid, $5::text, $6::jsonb, "
                      "COALESCE(CASE WHEN $7::text = '' THEN $8::text END, 'pendente'), COALESCE(CASE WHEN $7::text = '' THEN $9::jsonb END, '{}'::jsonb) "
                      "WHERE $5::text IS NOT NULL RETURNING CASE WHEN estado = 'pendente' THEN id::text END AS id)", q)
        self.assertIn("up AS (UPDATE propostas SET estado = $8::text, resultado = COALESCE($9::jsonb, '{}'::jsonb), atualizada_em = now() WHERE id::text = $7::text AND contato_id = $1::bigint AND $8::text IS NOT NULL RETURNING 1)", q)
        self.assertEqual(q.count("("), q.count(")"))
        self.assertEqual(sorted({int(x) for x in re.findall(r"\$(\d+)", q)}), list(range(1, 19)))
        self.assertTrue(q.endswith("SELECT (SELECT id FROM np) AS proposta_id, (SELECT count(*) FROM c) AS gravado"))
        # a pendente antiga e encerrada antes (toque em outro horario com um resumo aguardando o sim): o no ja rodava com `nova`
        self.assertEqual(self.graces["Substituir pendente"]["parameters"]["query"], "UPDATE propostas SET estado = 'substituida', atualizada_em = now() WHERE contato_id = $1::bigint AND estado = 'pendente' AND $2::boolean RETURNING id")
        self.assertIn("nova: !!(j.final.efeitos || {}).proposta_nova,", self.graces["Efeitos"]["parameters"]["jsCode"])
        self.assertEqual([x["node"] for x in self.wg["connections"]["Substituir pendente"]["main"][0]], ["Persistir"])
        # os estados que a proposta direta pode ter sao aceitos pela tabela desde a 0007: nenhuma migracao
        self.assertIn("CHECK (estado IN ('pendente','executando','executada','incerta','falhou','substituida','expirada','parcial'));", ler("db/migrations/0007_regras_agenda.sql"))
        # o historico leva os itens de cada lista enviada (coluna da 0019): e o que prova de qual lista veio o toque
        self.assertIn("END AS conteudo, criado_em, lista, (mensagem_id_canal LIKE 'equipe-%') AS equipe FROM mensagens", self.nos["Ler contexto"]["parameters"]["query"])
        self.assertIn("ALTER TABLE mensagens ADD COLUMN IF NOT EXISTS lista jsonb;", ler("db/migrations/0019_auditoria.sql"))

    CLIENTE = {"identificado": True, "idCliente": "c1", "cliente_nome": "Ana", "futuros": []}

    def preparar(self, falas, pedido=None, historico=None, cfg=None, opcoes=None):
        itens = [{"tipo": "texto", "conteudo": f, "recebida_em": "2026-12-04T15:02:00.000Z"} for f in falas]
        of, pedido = self.OFERTA if opcoes is None else opcoes, self.CLIENTE if pedido is None else pedido
        refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": itens}],
                "Ler contexto": [{"pedido": pedido, "opcoes": of, "historico": [self.LISTA] if historico is None else historico}], "Registrar turno": [{}],
                "Decidir silencio": [{"rec": {"sessaoNova": False, "pedido": pedido, "opcoes": of}, "transferido": False, "limpar": False}]}
        o = self.rodar("Preparar", [{}], refs, cfg)
        self.ultimo_toque_cadastro, self.ultimo_preparar = o["toque_cadastro"], o
        return o["toque"], "é a escolha final dele. Chame agendar com id_opcao_horario 2 neste turno" in o["contexto"]

    def test_preparar_calcula_a_prova_e_a_linha(self):
        self.assertEqual(self.preparar(["15:40 Kiel"]), ("2@" + self.EM, True))
        # toque com outra fala, escolha digitada, lista que nao foi enviada: sem prova e sem linha (a ferramenta devolve o resumo)
        for falas, hist in ((["15:40 Kiel", "pode ser"], None), (["pode ser às 15:40"], None), (["15:40 Kiel"], [])):
            self.assertEqual(self.preparar(falas, historico=hist), ("", False), falas)
        # chave desligada no ambiente: nenhuma prova sai do Preparar, e tudo segue pelo resumo
        desligada = json.loads(json.dumps(self.cfgs["integracao"]))
        desligada["graces"]["agendar_no_toque"] = False
        self.assertEqual(self.preparar(["15:40 Kiel"], cfg=desligada), ("", False))
        # cliente que so a equipe agenda, sem cadastro ou com varios cadastros sem escolha: nem prova nem linha (o contexto manda
        # transferir ou cadastrar, e a ferramenta faz isso em codigo); sem a prova, a barreira de saida do toque tambem nao age
        for ped in (dict(self.CLIENTE, ultimo={"humano": "Jayme"}), {"identificado": True, "cliente_sem_cadastro": True}, {"identificado": True}):
            self.assertEqual(self.preparar(["15:40 Kiel"], pedido=ped), ("", False), ped)
            # 07/12: so o cliente sem cadastro leva a prova, fora do modelo, para o Concluir turno guardar no pedido
            self.assertEqual(self.ultimo_toque_cadastro, "2@" + self.EM if ped.get("cliente_sem_cadastro") else "", ped)
        self.preparar(["15:40 Kiel", "pode ser"], pedido={"identificado": True, "cliente_sem_cadastro": True})
        self.assertEqual(self.ultimo_toque_cadastro, "")  # toque com outra fala: sem prova, como para quem tem cadastro
        # 08/12: turno de retorno do atendimento humano. O toque antigo numa lista velha nao grava direto nem guarda toque_cadastro: cai no
        # resumo com confirmacao. A marca de outro turno (retorno ja encerrado) nao conta: o toque vale como sempre
        turno = "33333333-3333-4333-8333-333333333333"
        for ped in (dict(self.CLIENTE, retorno=turno), {"identificado": True, "cliente_sem_cadastro": True, "retorno": turno}):
            self.assertEqual(self.preparar(["15:40 Kiel"], pedido=ped), ("", False), ped)
            self.assertEqual(self.ultimo_toque_cadastro, "", ped)
        self.assertEqual(self.preparar(["15:40 Kiel"], pedido=dict(self.CLIENTE, retorno="outro-turno")), ("2@" + self.EM, True))

    def compor(self, texto, reler, toque="", feita=None, oferta=None, antes=0, pedido=None, preco=None, escolheu=True):
        refs = {"Agente": [{"output": texto}], "Ler contexto": [{"opcoes": oferta if antes == 0 else antes, "historico": [self.LISTA], "feita": feita, "pedido": pedido}],
                "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": escolheu, "toque": toque, **({"preco_pedido": preco} if preco is not None else {})}],
                "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "15:40 Kiel", "recebida_em": "2026-12-04T15:02:00.000Z"}]}]}
        return self.rodar("Compor", [dict({"opcoes": oferta, "proposta_nova": False}, **reler)], refs)

    def test_saida_do_turno_que_gravou_direto(self):  # 6a
        gravou = {"direta": {"estado": "executada", "dados": self.DADOS}, "escritas": [self.DADOS]}
        feito = [{"n": 1, "tipo": "texto", "texto": "Agendado! corte adulto com Kiel em quinta-feira, 10/12 às 15:40 (R$ 90,00)."}]
        bom = "Prontinho! Seu corte adulto com o Kiel ficou agendado para quinta-feira, 10/12, às 15:40 (R$ 90,00)."
        self.assertEqual(self.compor(bom, gravou, "2@" + self.EM), {"saida": [{"n": 1, "tipo": "texto", "texto": bom}], "laco": False})  # o texto do modelo fica, byte a byte
        # o pior desfecho: perguntar se pode confirmar com o horario ja gravado; e dizer que agendou sem o dia e a hora, ou sem afirmar
        for ruim in ("Corte adulto com Kiel em quinta-feira, 10/12 às 15:40 (R$ 90,00). Posso confirmar?", "Agendado para 10/12 às 15:40! Posso confirmar?", "Agendado! Te esperamos.",
                     "Agendado para 10/12 às 15:40. Me confirma se está tudo certo.",  # pede confirmacao sem "?"
                     "Seu horário é quinta-feira, 10/12, às 15:40.", "Agendado para 11/12 às 15:40."):
            self.assertEqual(self.compor(ruim, gravou, "2@" + self.EM), {"saida": feito, "laco": False}, ruim)
        # o convite "Quer que eu já veja um horário?" nao sai no turno que gravou ("Marquei ... (R$ 90,00)" o ganhava no bvCompor)
        self.assertEqual(self.compor("Marquei seu corte com o Kiel para 10/12 às 15:40 (R$ 90,00).", gravou, "2@" + self.EM)["saida"], feito)
        # so vale para a proposta gravada NESTE turno pelo toque: sem `direta`, a mesma pergunta e o resumo de sempre
        resumo = "Corte adulto com Kiel em quinta-feira, 10/12 às 15:40 (R$ 90,00). Posso confirmar?"
        self.assertEqual(self.compor(resumo, {"proposta_nova": True})["saida"], [{"n": 1, "tipo": "texto", "texto": resumo}])
        self.assertIn("if (tq.feito && !rel.proposta_nova) saida = bvCompor(faltam || tq.feito, null, cfg);", self.nos["Compor"]["parameters"]["jsCode"])

    def test_preco_so_para_quem_pediu(self):  # owner, 20/12 (PROD 18-19/12: 10784, 11201, 11249)
        gravou = {"direta": {"estado": "executada", "dados": self.DADOS}, "escritas": [self.DADOS]}
        com_valor = "Prontinho! Seu corte adulto com o Kiel ficou agendado para quinta-feira, 10/12, às 15:40 (R$ 90,00)."
        sem_valor = "Prontinho! Seu corte adulto com o Kiel ficou agendado para quinta-feira, 10/12, às 15:40."
        # sem o pedido: o valor sai do texto e a marca vai ao registro (Saidas -> Concluir turno: agente|preco_sem_pedido)
        self.assertEqual(self.compor(com_valor, gravou, "2@" + self.EM, preco=False), {"saida": [{"n": 1, "tipo": "texto", "texto": sem_valor}], "laco": False, "registros": ["preco_sem_pedido"]})
        self.assertEqual(self.compor(sem_valor, gravou, "2@" + self.EM, preco=False), {"saida": [{"n": 1, "tipo": "texto", "texto": sem_valor}], "laco": False})  # nada a tirar: sem marca
        # com o pedido, ou sem o campo (Preparar de antes desta versao), o texto do modelo fica byte a byte
        for preco in (True, None):
            self.assertEqual(self.compor(com_valor, gravou, "2@" + self.EM, preco=preco), {"saida": [{"n": 1, "tipo": "texto", "texto": com_valor}], "laco": False}, preco)
        # item 17 (PROD 18/12, 10784): com uma escrita feita ha pouco (Ler contexto.feita), a resposta ao preco nao ganha o convite para agendar
        preco_txt = "O corte adulto sai por R$ 90."
        self.assertTrue(self.compor(preco_txt, {}, preco=True)["saida"][-1]["texto"].endswith("Quer que eu já veja um horário pra você?"))
        self.assertEqual(self.compor(preco_txt, {}, preco=True, feita={"acao": "agendar", "ha_s": 30})["saida"], [{"n": 1, "tipo": "texto", "texto": preco_txt}])
        # Preparar: a linha do contexto so com a pergunta na sessao; a chave desligada volta ao de antes (o preco sempre liberado)
        hist = [{"direcao": "entrada", "tipo": "texto", "conteudo": "quanto é o corte?", "criado_em": "2026-12-04T14:59:00.000Z"}, self.LISTA]
        linha = "O cliente perguntou o preço nesta conversa (dado): pode informar valores."
        for falas, historico, cfg, esperado in ((["15:40 Kiel"], None, None, False), (["quanto custa?"], None, None, True), (["15:40 Kiel"], hist, None, True)):
            self.preparar(falas, historico=historico, cfg=cfg)
            self.assertEqual((self.ultimo_preparar["preco_pedido"], linha in self.ultimo_preparar["contexto"]), (esperado, esperado), falas)
            self.assertEqual(json.loads(self.ultimo_preparar["sinais"])["preco"], esperado)
        desligada = json.loads(json.dumps(self.cfgs["integracao"]))
        desligada["agente"]["preco_so_pedido"] = False
        self.preparar(["15:40 Kiel"], cfg=desligada)
        self.assertEqual((self.ultimo_preparar["preco_pedido"], json.loads(self.ultimo_preparar["sinais"])["preco"]), (True, True))
        # desligada (revisao, menor 2): nem a regra no system nem a linha (falsa) no contexto de cada turno
        regra = "Valores só para quem perguntar"
        self.assertEqual((regra in self.ultimo_preparar["system"], linha in self.ultimo_preparar["contexto"]), (False, False))
        self.preparar(["15:40 Kiel"])
        self.assertIn(regra, self.ultimo_preparar["system"])
        # ordem do owner (20/12): ligada nos dois ambientes; em PROD so vale depois do deploy, que ele faz depois da medicao no TESTE
        self.assertEqual((self.cfgs["integracao"]["agente"]["preco_so_pedido"], self.cfgs["producao"]["agente"]["preco_so_pedido"]), (True, True))
        # resposta que so falava do valor, sem o pedido: o valor sai e a marca vai ao registro; nunca o texto com R$ (revisao I1)
        r = self.compor(preco_txt, {}, preco=False)
        self.assertEqual(("preco_sem_pedido" in r.get("registros", []), any("R$" in m.get("texto", "") for m in r["saida"])), (True, False))
        # rodada 3: logo depois de uma escrita (Ler contexto.feita), no lugar do valor nao vai o convite para agendar (item 17)
        r = self.compor(preco_txt, {}, preco=False, feita={"acao": "agendar", "ha_s": 30})
        self.assertEqual(("preco_sem_pedido" in r.get("registros", []), [m["texto"] for m in r["saida"]]), (True, ["Certo!"]))

    def test_lista_de_cadastros_so_sob_a_pergunta_do_cadastro(self):  # item 21 (PROD 19/12, contato 999): "Ok" ao lembrete recebia "Qual cadastro e o seu?"
        cad = {"tipo": "cliente", "em": "2026-12-04T15:01:00.000Z", "itens": [{"id": "1", "rotulo": "Cadastro A", "valor": {}}, {"id": "2", "rotulo": "Cadastro B", "valor": {}}]}  # gravada depois da ultima lista enviada
        # o Identificar grava a oferta de cadastros na sessao nova (oferta nova no turno): a resposta ao "ok" sai sem ela
        for antes in ({}, cad):  # oferta nova no turno; e a mesma oferta, nunca enviada (pendente)
            self.assertEqual([m["tipo"] for m in self.compor("Te esperamos amanhã!", {}, oferta=cad, antes=antes, escolheu=False)["saida"]], ["texto"], antes)
            self.assertIn("lista", [m["tipo"] for m in self.compor("Oi! Qual desses cadastros é o seu?", {}, oferta=cad, antes=antes, escolheu=False)["saida"]], antes)

    def test_duas_pessoas_nao_saem_todas_marcadas_com_uma_gravada(self):  # G-a, PROD 15/12 (falas inventadas)
        # o caso: duas criancas pedidas, um agendamento gravado pelo toque e o texto "As 2 crianças estão agendadas". A conta vem do pedido
        # (Reler opcoes: pedido.pessoas, que o bv-graces atualiza a cada agendar); o texto fixo diz o que foi gravado e o que falta
        conta = {"pedidas": 2, "marcadas": 1, "feitos": [self.DADOS["resumo"]]}
        gravou = {"direta": {"estado": "executada", "dados": self.DADOS}, "escritas": [self.DADOS], "futuros": [{"horaInicio": "2026-12-10T15:40:00"}], "pessoas": conta}
        caso = "Prontinho, Ana! As 2 crianças estão agendadas para corte adulto com Kiel na quinta-feira, 10/12, às 15:40, por R$ 90,00."
        fixo = [{"n": 1, "tipo": "texto", "texto": "Prontinho, marquei: corte adulto com Kiel em quinta-feira, 10/12 às 15:40 (R$ 90,00). " + self.cfgs["integracao"]["textos"]["pessoas_faltam"].replace("{falta}", "mais uma pessoa")}]
        self.assertTrue(fixo[0]["texto"].endswith("Agora falta marcar mais uma pessoa. Quer que eu veja os horários?"))
        r = self.compor(caso, gravou, "2@" + self.EM)
        self.assertEqual((r["saida"], r["sem_lastro"], r["laco"]), (fixo, "pessoas", False))
        self.assertEqual(self.compor("Pronto! Os dois estão marcados para 10/12 às 15:40.", dict(gravou, direta=None))["saida"], fixo)  # pelo sim (sem `direta`), o mesmo
        # a frase certa de uma pessoa fica como veio, byte a byte; a conta completa tambem deixa passar o plural
        certo = "Prontinho, Ana! O corte de uma das crianças ficou agendado para quinta-feira, 10/12, às 15:40 (R$ 90,00). Falta marcar a outra: me diga o horário dela."
        self.assertEqual(self.compor(certo, gravou, "2@" + self.EM), {"saida": [{"n": 1, "tipo": "texto", "texto": certo}], "laco": False})
        self.assertEqual(self.compor(caso, dict(gravou, pessoas=dict(conta, marcadas=2)), "2@" + self.EM)["saida"], [{"n": 1, "tipo": "texto", "texto": caso}])
        # sem a conta no pedido (uma pessoa so, ou antes desta versao) e no turno que criou o resumo: como antes
        for reler in (dict(gravou, pessoas=None), {"proposta_nova": True, "pessoas": conta}):
            self.assertEqual(self.compor(caso, reler, "2@" + self.EM)["saida"], [{"n": 1, "tipo": "texto", "texto": caso}], reler.get("pessoas"))
        # o toque que ja cai no texto fixo (pergunta com o horario gravado) leva o que falta, e nao o "Agendado!" sozinho
        self.assertEqual(self.compor("Agendado para 10/12 às 15:40! Posso confirmar?", gravou, "2@" + self.EM)["saida"], fixo)
        # revisao da onda 2: o toque gravou e o mesmo turno criou o resumo da segunda pessoa: o resumo sai como veio (nem o que falta nem o texto fixo o escondem)
        dois = "Marquei o primeiro para 10/12 às 15:40. O segundo fica corte adulto com Kiel em quinta-feira, 10/12 às 16:20 (R$ 90,00). Posso confirmar?"
        self.assertEqual(self.compor(dois, dict(gravou, proposta_nova=True), "2@" + self.EM)["saida"], [{"n": 1, "tipo": "texto", "texto": dois}])
        self.assertEqual(self.nos["Compor"]["parameters"]["jsCode"].count("{{BV:textos.pessoas_faltam}}"), 1)
        # barreira (e, 18/12; PROD 18/12, contato 3788): o sim gravou o 1o de dois e o texto so fala do gravado: o que falta vai junto
        falta = self.cfgs["integracao"]["textos"]["pessoas_faltam"].replace("{falta}", "mais uma pessoa")
        calado = "Prontinho! Seu corte adulto com o Kiel ficou agendado para quinta-feira, 10/12, às 15:40."
        pelo_sim = dict(gravou, direta=None)
        self.assertEqual(self.compor(calado, pelo_sim, pedido={"pessoas": dict(conta, marcadas=0)})["saida"], [{"n": 1, "tipo": "texto", "texto": calado}, {"n": 2, "tipo": "texto", "texto": falta}])
        # o texto que ja fala da proxima pessoa, a escrita de outro turno (marcadas ja era 1) e o resumo novo no turno: como veio
        for texto, ped, reler in ((calado + " Agora o do seu pai: qual serviço ele vai fazer?", {"pessoas": dict(conta, marcadas=0)}, pelo_sim),
                                  (calado, {"pessoas": conta}, pelo_sim), (calado, {"pessoas": dict(conta, marcadas=0)}, dict(pelo_sim, proposta_nova=True))):
            self.assertEqual(self.compor(texto, reler, pedido=ped)["saida"], [{"n": 1, "tipo": "texto", "texto": texto}], texto)

    def test_toque_sem_escrita_com_texto_que_afirma(self):  # 6b
        falso = "Prontinho! Seu corte ficou agendado para quinta-feira, 10/12, às 15:40."
        fixo = self.cfgs["integracao"]["textos"]["toque_sem_escrita"]
        r = self.compor(falso, {}, "2@" + self.EM, oferta=self.OFERTA)
        # o texto honesto, com a lista de horarios e o dia dela; a falha vai ao registro que ja existia, com o codigo `toque`
        self.assertEqual([(m["tipo"], m["texto"], [o["id"] for o in m.get("opcoes", [])]) for m in r["saida"]],
                         [("lista", "Não consegui concluir esse agendamento agora. Horários de corte adulto para quinta-feira, 10/12. Pode tocar de novo no horário?", ["1", "2"])])
        self.assertEqual((r["sem_lastro"], r["com_proposta"], r["laco"]), ("toque", False, False))
        self.assertEqual(self.compor(falso, {}, "2@" + self.EM)["saida"], [{"n": 1, "tipo": "texto", "texto": fixo}])  # oferta ja limpa: so o texto
        marcados = {"tipo": "agendamento", "itens": [{"id": "1", "rotulo": "10/12 15:40 corte"}]}
        self.assertEqual([m["tipo"] for m in self.compor(falso, {}, "2@" + self.EM, oferta=marcados)["saida"]], ["texto"])  # lista de outro tipo nao vai junto
        # sem a prova do toque, com o resumo da ferramenta, com acao concluida ha pouco, ou com a escrita deste turno: o texto e o do modelo
        igual = [{"n": 1, "tipo": "texto", "texto": falso}]
        sem = self.compor(falso, {})
        self.assertEqual((sem["saida"], sem["sem_lastro"]), (igual, "10/12 15:40"))  # como antes: so o registro, com o par
        self.assertEqual(self.compor(falso, {"proposta_nova": True}, "2@" + self.EM)["saida"], igual)
        self.assertEqual(self.compor(falso, {}, "2@" + self.EM, feita={"acao": "agendar", "resumo": "x", "ha_s": 30})["saida"], igual)
        self.assertEqual(self.compor(falso, {"direta": {"estado": "incerta", "dados": self.DADOS}}, "2@" + self.EM)["saida"], igual)
        # resposta que nao afirma (reoferta, recusa, encaminhamento) fica como veio
        reoferta = "Esse horário não está mais livre. Qual destes fica melhor pra você?"
        self.assertEqual(self.compor(reoferta, {}, "2@" + self.EM)["saida"][0]["texto"], reoferta)
        # horario tomado na hora de gravar (revisao de 04/12): a oferta mudou no turno (a reoferta) e "acabou de ser reservado por outra
        # pessoa" e verdade, nao afirmacao de escrita; a mesma frase sem oferta nova cai na barreira
        tomado = "Esse horário acabou de ser reservado por outra pessoa. Tenho estes outros:"
        nova = dict(self.OFERTA, em="2026-12-04T15:03:00.000Z", itens=self.OFERTA["itens"][:1])
        r2 = self.compor(tomado, {}, "2@" + self.EM, oferta=nova, antes=self.OFERTA)
        self.assertTrue(r2["saida"][0]["texto"].startswith("Esse horário acabou de ser reservado por outra pessoa."))
        self.assertNotIn("sem_lastro", r2)
        self.assertEqual(self.compor(tomado, {}, "2@" + self.EM, oferta=self.OFERTA)["sem_lastro"], "toque")
        # da o horario por certo sem as palavras de escrita: tambem cai
        for certo in ("Prontinho! Te espero quinta, 10/12, às 15:40.", "Tudo certo para quinta-feira, 10/12, às 15:40 com o Kiel!", "Pode ficar tranquilo, seu horário está garantido."):
            self.assertEqual(self.compor(certo, {}, "2@" + self.EM)["saida"], [{"n": 1, "tipo": "texto", "texto": fixo}], certo)
        # a conta toda fica dentro do `try` (um erro nela nao derruba o turno depois da escrita: a saida segue a do modelo, sem marca)
        cod = self.nos["Compor"]["parameters"]["jsCode"]
        ini, fim = cod.index("let semLastro = null;\ntry {"), cod.index("} catch (e) { semLastro = null; }")
        for trecho in ("const lastro = bvLastro(", "const tq = bvSaidaDoToque(", "if (tq.feito && !rel.proposta_nova) saida = bvCompor(", "if (tq.falso) saida = bvCompor(", "bvSemLastro(saida.map("):
            self.assertEqual(cod.count(trecho), 1, trecho)
            self.assertTrue(ini < cod.index(trecho) < fim, trecho)
        # a marca segue pelo Saidas ate o Concluir turno, que a registra em falhas_agente (motivo agente|sem_lastro, code toque)
        s = self.rodar("Saidas", [r], {"Gatilho": [{"telefone": "+5500000000500"}]})
        self.assertEqual((s["sem_lastro"], s["com_proposta"], s["reqs"][0]["tipo"]), ("toque", False, "lista"))
        self.assertIn("WHERE $3::text ~ '^([0-9]{2}/[0-9]{2} [0-9]{2}:[0-9]{2}|toque|agenda|pessoas)$' RETURNING 1)", self.nos["Concluir turno"]["parameters"]["query"])
        self.assertNotIn("bvGPlano", self.nos["Compor"]["parameters"]["jsCode"])  # a escrita nunca e chamada do Compor
        self.assertNotIn("shared/graces.js", self.nos["Compor"]["parameters"]["jsCode"])


class SinaisDoTurno(unittest.TestCase):  # plano de 07/12/2026, fase 0: sinais do turno num lugar so, levados pelo fluxo
    EM = "2026-12-07T14:40:00.000Z"
    HOMONIMOS = {"tipo": "cliente", "em": EM, "itens": [{"id": "1", "rotulo": "Fulano Exemplo"}, {"id": "2", "rotulo": "Fulano Exemplo"}]}
    UM_SERVICO = {"tipo": "servico", "em": EM, "itens": [{"id": "s1", "rotulo": "Cabelo e barba"}]}

    @classmethod
    def setUpClass(cls):
        import importlib.util
        spec = importlib.util.spec_from_file_location("deploy_n8n_sinais", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        cls.cfg = json.loads(ler("config/ambientes/integracao.json"))
        cls.js = {n["name"]: n["parameters"].get("jsCode") for n in json.loads(dep.renderizar(ler("workflows/sub/entregar-rajada.json"), cls.cfg, RAIZ))["nodes"]}
        cls.nos = {n["name"]: n for n in json.loads(ler("workflows/sub/entregar-rajada.json"))["nodes"]}
        cls.graces = {n["name"]: n for n in json.loads(ler("workflows/sub/bv-graces.json"))["nodes"]}

    def test_sinais_vao_pelo_fluxo_e_o_modelo_nao_os_alcanca(self):
        com = {n: v["parameters"]["workflowInputs"]["value"]["sinais"] for n, v in self.nos.items()
               if "sinais" in (v["parameters"].get("workflowInputs") or {}).get("value", {})}
        # horarios_livres le a escolha do turno (14/12, contato 426: o horario tocado junto de outra mensagem nao se perde na sequencia)
        self.assertEqual(com, {"Ferramenta transferir_atendimento": "={{ $('Preparar').first().json.sinais }}",
                               "Ferramenta listar_servicos": "={{ $('Preparar').first().json.sinais }}",  # 20/12: preco so para quem pediu
                               "Ferramenta horarios_livres": "={{ $('Preparar').first().json.sinais }}",  # 14/12: escolha (F2) e idade_dita (F5)
                               "Ferramenta agendar": "={{ $('Preparar').first().json.sinais }}",  # 16/12 (G-a): falas, para contar as pessoas do pedido
                               # 21/12 (lembrete em cima da hora): so o lembrete que a desistencia do Preparar usou, para nao mudar o resto do cancelar
                               "Ferramenta cancelar": "={{ JSON.stringify({ lembrete_em_cima: $('Preparar').first().json.lembrete_em_cima || null }) }}",
                               "Transferir por limite": "={{ JSON.stringify({ ...JSON.parse($('Preparar').first().json.sinais || '{}'), origem: 'fluxo' }) }}"})
        # o que o modelo preenche em horarios_livres nao muda (campo novo visivel travou a chamada ao modelo em 19/11)
        self.assertEqual({k for k, v in self.nos["Ferramenta horarios_livres"]["parameters"]["workflowInputs"]["value"].items() if "$fromAI" in str(v)},
                         {"id_opcao_servico", "id_opcao_barbeiro", "qualquer", "periodo", "hora", "id_opcoes_servicos", "id_opcao", "id_opcao_agendamento", "data"})
        for n in com:
            wi = self.nos[n]["parameters"]["workflowInputs"]
            self.assertIn("sinais", [s["id"] for s in wi["schema"]], n)
            self.assertNotIn("$fromAI", wi["value"]["sinais"], n)
        self.assertEqual({k for k, v in self.nos["Ferramenta transferir_atendimento"]["parameters"]["workflowInputs"]["value"].items() if "$fromAI" in str(v)}, {"motivo"})
        # o sub-workflow aceita o campo (o Normalizar recusa campo desconhecido: bv-graces antes do entregar-rajada no deploy)
        self.assertIn("sinais", {v["name"] for v in self.graces["Gatilho"]["parameters"]["workflowInputs"]["values"]})
        self.assertIn("  v.sinais = bvgSinais(v.sinais);\n", ler("workflows/shared/graces.js"))
        # a expressao do Transferir por limite marca a origem sem perder os sinais, e Preparar sem sinais vira so a origem
        if shutil.which("node"):
            expr = com["Transferir por limite"][len("={{ "):-len(" }}")]
            for entrada, saida in (('{"laco_ativo":true}', {"laco_ativo": True, "origem": "fluxo"}), ("", {"origem": "fluxo"})):
                js = "const $ = () => ({ first: () => ({ json: { sinais: %s } }) }); console.log(%s);" % (json.dumps(entrada), expr)
                r = subprocess.run(["node", "-e", js], capture_output=True, text=True)
                self.assertEqual(json.loads(r.stdout), saida, r.stderr[:300])

    def preparar(self, falas, opcoes, historico, sessao_nova=False, ctx=None):
        if not shutil.which("node"):
            self.skipTest("node ausente")
        itens = [{"tipo": "texto", "conteudo": f, "recebida_em": "2026-12-07T14:42:00.000Z"} for f in falas]
        pedido = {"identificado": True, "idCliente": "c1", "cliente_nome": "Ana", "futuros": []}
        refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": itens}],
                "Ler contexto": [{"pedido": pedido, "opcoes": opcoes, "historico": historico, **(ctx or {})}], "Registrar turno": [{}],
                "Decidir silencio": [{"rec": {"sessaoNova": sessao_nova, "pedido": pedido, "opcoes": opcoes}, "transferido": False, "limpar": False}]}
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                           input=json.dumps({"js": self.js["Preparar"], "input": [{}], "refs": refs}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        o = json.loads(r.stdout)[0]
        return o, json.loads(o["sinais"])

    def duas_listas(self, pergunta):
        return [{"direcao": "saida", "tipo": "lista", "conteudo": pergunta, "criado_em": "2026-12-07T14:40:05.000Z", "equipe": False},
                {"direcao": "entrada", "tipo": "texto", "conteudo": "x", "criado_em": "2026-12-07T14:41:00.000Z", "equipe": False},
                {"direcao": "saida", "tipo": "lista", "conteudo": pergunta, "criado_em": "2026-12-07T14:41:10.000Z", "equipe": False}]

    def test_sessao_nova_leva_a_pergunta_da_conversa_anterior_a_ferramenta(self):  # revisao da F3 (B1, val2012)
        # em sessao nova o hist e vazio: o "sim" a "Quer marcar outro horário?" da conversa anterior nao pode passar por so confirmacao
        # (cliente do Jayme: transferir_atendimento devolveria "combinado, te esperamos" e o pedido de remarcar ficaria sem a equipe)
        agora = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(time.time() - 3 * 3600))
        h = lambda c: [{"direcao": "entrada", "tipo": "texto", "conteudo": "cancela o de sábado", "criado_em": agora, "equipe": False},
                       {"direcao": "saida", "tipo": "texto", "conteudo": c, "criado_em": agora, "equipe": False}]
        for fala in ("sim", "bora", "pode ser"):
            _, s = self.preparar([fala], None, h("Cancelado! Quer marcar outro horário?"), sessao_nova=True)
            self.assertIs(s.get("perguntou"), True, fala)
        _, s = self.preparar(["Ok"], None, h("Fechado, presença confirmada! Te esperamos amanhã às 16:20."), sessao_nova=True)
        self.assertNotIn("perguntou", s)  # 278: a confirmacao da presenca respondida
        _, s = self.preparar(["Ok"], None, h("Oi! Passando pra confirmar seu horário. Você consegue vir?"), sessao_nova=True, ctx={"confirmacoes": [{"id": 1}]})
        self.assertNotIn("perguntou", s)  # 278: o "ok" responde a confirmacao aberta
        _, s = self.preparar(["sim"], None, h("Ainda quer esse horário?"), sessao_nova=True, ctx={"retomada_ms": int(time.time() * 1000), "ultima_ms": int(time.time() * 1000) - 60000})
        self.assertIs(s.get("perguntou"), True)  # a retomada (a loja falou primeiro) tambem e pergunta
        _, s = self.preparar(["sim"], None, h("Cancelado! Quer marcar outro horário?"))
        self.assertIs(s.get("perguntou"), True)  # fora da sessao nova o hist ja traz a pergunta (bvSinaisTurno), como antes

    def test_feita_cancelar_sim_ou_agradecimento(self):  # R34 e R134 (val2012, revisao de 21/12): depois do cancelamento, sem pergunta
        # o "sim" (ou aceite) convida a dizer o dia; ok, agradecimento ou despedida recebem resposta curta, sem o cancelamento de novo
        agora = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(time.time() - 60))
        h = [{"direcao": "saida", "tipo": "texto", "conteudo": "Pronto! O corte foi cancelado. Quando quiser remarcar, é só chamar por aqui.", "criado_em": agora, "equipe": False}]
        ctx = {"feita": {"acao": "cancelar", "resumo": "Cancelar corte adulto", "ha_s": 60}}
        for fala, esperado in (("Sim", "é só dizer o dia"), ("pode ser", "é só dizer o dia"), ("bora", "é só dizer o dia"), ("ok, obrigado", "só agradece"),
                               ("Ok", "só agradece"), ("Valeu, tchau", "só agradece"), ("quero marcar sexta", None)):
            o, _ = self.preparar([fala], None, h, ctx=ctx)
            self.assertIn("Ação concluída há pouco", o["contexto"], fala)
            for trecho in ("é só dizer o dia", "só agradece"):
                (self.assertIn if trecho == esperado else self.assertNotIn)(trecho, o["contexto"], fala)

    def test_toque_ambiguo_nao_poupa_o_laco(self):  # 175695 (C3): dois cadastros com o mesmo nome na lista
        o, s = self.preparar(["Fulano Exemplo"], self.HOMONIMOS, self.duas_listas("Qual desses cadastros é o seu?"))
        self.assertEqual((o["escolheu_opcao"], s["toque_com_id"], s["laco_ativo"]), (False, False, True))
        self.assertIn("Laço (dado)", o["contexto"])

    def test_toque_com_id_poupa_a_terceira_vez(self):  # 175724: lista de um servico, toque resolvido para o id
        o, s = self.preparar(["Cabelo e barba"], self.UM_SERVICO, self.duas_listas("Qual horário fica melhor para vocês hoje?"))
        self.assertEqual((o["escolheu_opcao"], s["toque_com_id"], s["laco_ativo"]), (True, True, False))
        self.assertNotIn("Laço (dado)", o["contexto"])
        self.assertEqual(set(s), {"corrida", "toque_com_id", "poupa", "oferta_equipe_aceita", "pediu_equipe", "laco_ativo", "recebida_min", "escolha", "idade_dita", "falas", "preco", "perguntou"})  # perguntou (val2012 278): a ultima fala do agente tem "?"
        self.assertEqual(s["recebida_min"], "2026-12-07T14:42:00.000Z")

    def compor_do_turno(self, preparado, out, oferta, historico, fala):  # o Compor renderizado, com a saida do Preparar do mesmo turno
        refs = {"Agente": [{"output": out}], "Ler contexto": [{"opcoes": oferta, "historico": historico}], "Preparar": [preparado],
                "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": fala, "recebida_em": "2026-12-07T14:42:00.000Z"}]}]}
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                           input=json.dumps({"js": self.js["Compor"], "input": [{"opcoes": oferta, "proposta_nova": False}], "refs": refs}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        return json.loads(r.stdout)[0]

    def test_toque_velho_na_opcao_ja_escolhida_nao_e_laco(self):  # R54 na suite integrada de 21/12 (PROD 07/12, 175724)
        # "Qualquer barbeiro" tocado de novo na lista de barbeiros, ja respondida, enquanto o agente pergunta o horario: com a busca direta
        # (val2012, item 1) a lista de horarios saia a cada toque, a terceira vez armava o laco e o Compor transferia
        t = lambda m: "2026-12-07T14:%02d:00.000Z" % m  # antes da chegada do turno (preparar: 14:42), sem corrida
        barbs = [{"id": str(k + 1), "rotulo": r} for k, r in enumerate(["Kiel", "Black", "Pedro Henrique", "Rodrigo", "Qualquer barbeiro"])]
        horas = [{"id": str(k + 1), "rotulo": "%s %s" % (h, b), "valor": {"data": "2026-12-22", "hora": h, "apelido": b, "servico": "Corte adulto"}}
                 for k, (h, b) in enumerate([("09:20", "Kiel"), ("10:00", "Black"), ("17:20", "Rodrigo"), ("18:00", "Black")])]
        oferta = {"tipo": "horario", "em": "2026-12-07T14:02:59.000Z", "itens": horas}
        saida = lambda c, m, lista: {"direcao": "saida", "tipo": "lista", "conteudo": c, "criado_em": t(m), "equipe": False, "lista": lista}
        toque = lambda m: {"direcao": "entrada", "tipo": "texto", "conteudo": "Qualquer barbeiro", "criado_em": t(m), "equipe": False}
        hist = [{"direcao": "entrada", "tipo": "texto", "conteudo": "Oi! Quero marcar um corte adulto pra amanhã", "criado_em": t(0), "equipe": False},
                saida("Vamos marcar seu corte adulto para amanhã. Qual barbeiro você prefere?", 1, barbs), toque(2),
                saida("Tenho estes horários para amanhã, terça-feira, 22/12. Qual fica melhor pra você?", 3, horas), toque(4),
                saida("Horários de corte adulto para terça-feira, 22/12. Qual desses horários fica melhor pra você?", 5, horas)]
        repete = "Qual desses horários fica melhor pra você?"
        o, s = self.preparar(["Qualquer barbeiro"], oferta, hist)  # o terceiro toque
        self.assertIs(self.compor_do_turno(o, repete, oferta, hist, "Qualquer barbeiro")["laco"], False)  # antes: True, e o ramo Laco? transferia
        self.assertEqual((o["escolheu_opcao"], s["toque_com_id"], s["laco_ativo"], s["oferta_equipe_aceita"], s["toque_velho"]), (True, False, False, False, "Qualquer barbeiro"))
        self.assertNotIn("Laço (dado)", o["contexto"])
        self.assertIn('O cliente tocou de novo em "Qualquer barbeiro", de uma lista que ele já tinha respondido (dado)', o["contexto"])
        # o segundo toque: a lista atual nao volta junto com a pergunta repetida (antes saia inteira a cada toque velho)
        o, s = self.preparar(["Qualquer barbeiro"], oferta, hist[:4])
        self.assertEqual((o["escolheu_opcao"], s["toque_velho"]), (True, "Qualquer barbeiro"))
        r = self.compor_do_turno(o, repete, oferta, hist[:4], "Qualquer barbeiro")
        self.assertEqual((r["laco"], [m["tipo"] for m in r["saida"]]), (False, ["texto"]))
        # outro barbeiro da lista velha e troca, nao toque velho (bvDadoNovo segue valendo); e a lista atual que saiu tres vezes volta ao laco
        _, s = self.preparar(["Pedro Henrique"], oferta, hist)  # fora da lista de horarios: dado novo
        self.assertNotIn("toque_velho", s)
        self.assertEqual((s["poupa"], s["laco_ativo"]), (False, False))
        tres = hist + [toque(6), saida(repete, 7, horas)]
        o, s = self.preparar(["Qualquer barbeiro"], oferta, tres)
        self.assertEqual((o["escolheu_opcao"], "toque_velho" in s), (False, False))
        self.assertIs(self.compor_do_turno(o, repete, oferta, tres, "Qualquer barbeiro")["laco"], True)

    def test_cliente_travado_continua_transferindo(self):  # R38 (conflito 2) e R30 (aceite da oferta da equipe) depois do R54
        ags = [{"id": "1", "rotulo": "Sáb 26/12 10:00"}, {"id": "2", "rotulo": "Sáb 02/01 10:00"}]
        oferta = {"tipo": "agendamento", "em": "2026-12-07T14:40:00.000Z", "itens": ags}
        hist = [{"direcao": "entrada", "tipo": "texto", "conteudo": "Quero mudar o meu horário", "criado_em": "2026-12-07T14:39:50.000Z", "equipe": False},
                {"direcao": "saida", "tipo": "lista", "conteudo": "Qual deles você quer mudar?", "criado_em": "2026-12-07T14:40:05.000Z", "equipe": False, "lista": ags},
                {"direcao": "entrada", "tipo": "texto", "conteudo": "o meu", "criado_em": "2026-12-07T14:41:00.000Z", "equipe": False},
                {"direcao": "saida", "tipo": "lista", "conteudo": "Qual deles você quer mudar?", "criado_em": "2026-12-07T14:41:10.000Z", "equipe": False, "lista": ags}]
        o, s = self.preparar(["o meu horário, ué"], oferta, hist)
        self.assertEqual((o["escolheu_opcao"], s["laco_ativo"], "toque_velho" in s), (False, True, False))
        self.assertIn("Laço (dado)", o["contexto"])
        self.assertIs(self.compor_do_turno(o, "Qual deles você quer mudar?", oferta, hist, "o meu horário, ué")["laco"], True)
        irr = [{"direcao": "entrada", "tipo": "texto", "conteudo": "Esse robô não entende nada, que lixo", "criado_em": "2026-12-07T14:41:00.000Z", "equipe": False},
               {"direcao": "saida", "tipo": "texto", "conteudo": "Desculpe pela confusão. Quer que eu passe para a equipe da loja te atender?", "criado_em": "2026-12-07T14:41:10.000Z", "equipe": False}]
        _, s = self.preparar(["Quero sim, me passa pra alguém"], None, irr)
        self.assertEqual((s["oferta_equipe_aceita"], s["pediu_equipe"], s["poupa"]), (True, True, False))

    def test_decisao_repetida_nao_sai_a_terceira_vez(self):  # 14/12, contatos 426 e 1050 (falas inventadas)
        if not shutil.which("node"):
            self.skipTest("node ausente")
        self.assertIn("let saida = composta;\n// a mesma lista de decisao pela terceira vez, contada pelo conteudo (14/12), nao sai: o motivo e a oferta da equipe em pergunta\nsaida = bvSemDecisaoRepetida(saida, oferta, histC);\n", self.nos["Compor"]["parameters"]["jsCode"])
        em = "2026-12-14T20:46:13.561Z"
        dec = {"tipo": "decisao_sem_horario", "em": em, "itens": [{"id": "1", "rotulo": "Outro dia com ele", "valor": {"acao": "outro_dia", "data": "2026-12-14"}},
                                                                   {"id": "2", "rotulo": "Ver outros barbeiros", "valor": {"acao": "outros_barbeiros", "data": "2026-12-14"}}]}
        rot = [{"id": "1", "rotulo": "Outro dia com ele"}, {"id": "2", "rotulo": "Ver outros barbeiros"}]
        lista = lambda c, q: {"direcao": "saida", "tipo": "lista", "conteudo": c, "criado_em": q, "equipe": False, "lista": rot}
        toque = lambda q: {"direcao": "entrada", "tipo": "texto", "conteudo": "Ver outros barbeiros", "criado_em": q, "equipe": False}
        hist = [lista("Ele não tem horário hoje a partir das 19h. O que você prefere?", "2026-12-14T20:46:15.000Z"), toque("2026-12-14T20:50:19.000Z"),
                lista("Claro! O que você prefere?", "2026-12-14T20:50:39.000Z")]

        def compor(out, antes, oferta, historico, escolheu):
            refs = {"Agente": [{"output": out}], "Ler contexto": [{"opcoes": antes, "historico": historico}],
                    "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": escolheu, "retorno": False, "toque": ""}],
                    "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "Ver outros barbeiros", "recebida_em": "2026-12-14T20:54:45.000Z"}]}]}
            r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                               input=json.dumps({"js": self.js["Compor"], "input": [{"opcoes": oferta, "proposta_nova": False}], "refs": refs}))
            self.assertEqual(r.returncode, 0, r.stderr[:500])
            return json.loads(r.stdout)[0]
        # 1050: o toque poupou o laco e a mesma lista ia pela terceira vez; agora sai o texto com a oferta da equipe, sem lista e sem transferir
        ops = "\nOPCOES:\n1 | Outro dia com ele\n2 | Ver outros barbeiros"  # o modelo mandou a lista de novo (bloco de opcoes)
        r = compor("Você prefere uma destas opções?" + ops, dec, dec, hist, True)
        self.assertEqual((r["laco"], r["saida"]), (False, [{"n": 1, "tipo": "texto", "texto": "Por aqui não consegui resolver essa escolha. Quer que eu passe para a equipe da loja resolver isso com você?"}]))
        # segunda vez: a lista sai como antes
        r = compor("Claro! Você prefere:" + ops, dec, dec, hist[:2], True)
        self.assertEqual([(m["tipo"], m["texto"]) for m in r["saida"]], [("lista", "Claro! O que você prefere?")])
        # 426: oferta nova a cada busca (outro `em`), a mesma decisao pela terceira vez tambem nao sai
        modo = {"tipo": "modo_encadeamento", "em": "2026-12-14T13:24:01.767Z", "itens": [{"id": "1", "rotulo": "Barbeiros diferentes", "valor": "barbeiros_diferentes"}, {"id": "2", "rotulo": "Agendar separado", "valor": "separados"}]}
        hm = [dict(h, lista=[{"id": "1", "rotulo": "Barbeiros diferentes"}, {"id": "2", "rotulo": "Agendar separado"}]) for h in (hist[0], hist[2])]
        horario = {"tipo": "horario", "em": "2026-12-14T13:22:58.000Z", "itens": [{"id": "1", "rotulo": "16:00", "valor": {}}]}
        r = compor("Não há um barbeiro único para todos os serviços na quinta. Você prefere barbeiros diferentes ou agendar separado?", horario, modo, hm, True)
        self.assertEqual((r["laco"], [m["tipo"] for m in r["saida"]]), (False, ["texto"]))
        self.assertTrue(r["saida"][0]["texto"].endswith("Quer que eu passe para a equipe da loja resolver isso com você?"))

    def test_idade_dita_vem_da_sessao(self):  # PROD 14/12 (F5): a idade dita num turno vale na busca de um turno seguinte
        pergunta = [{"direcao": "saida", "tipo": "texto", "conteudo": "Quantos anos ele tem?", "criado_em": "2026-12-07T14:40:05.000Z", "equipe": False}]
        self.assertTrue(self.preparar(["14"], None, pergunta)[1]["idade_dita"])
        dita = [{"direcao": "entrada", "tipo": "texto", "conteudo": "ele tem 14 anos", "criado_em": "2026-12-07T14:40:00.000Z", "equipe": False},
                {"direcao": "saida", "tipo": "texto", "conteudo": "Qual dia fica melhor?", "criado_em": "2026-12-07T14:40:05.000Z", "equipe": False}]
        self.assertTrue(self.preparar(["amanhã às 17h"], None, dita)[1]["idade_dita"])
        self.assertFalse(self.preparar(["quero cortar o cabelo do Fulano amanhã"], None, [])[1]["idade_dita"])

    def test_crianca_diante_da_sequencia_de_adultos_e_troca(self):  # R113 (TESTE 21/12; owner 22/12): falas inventadas
        # "dois horários de corte", a sequencia de dois adultos, o toque e "O outro corte é para quem?"; a resposta cita o filho de 9 anos.
        # Nada dizia ao modelo que a sequencia so de adultos ficou velha: ele ora buscava de novo, ora pedia "escolha novamente" sem lista
        t = lambda m, s=0: "2026-12-07T14:%02d:%02d.000Z" % (m, s)  # antes da chegada do turno (preparar: 14:42), sem corrida
        seq = lambda em, s2: {"tipo": "sequencia", "em": em, "itens": [{"id": str(k + 1), "rotulo": "%s %s" % (h, b), "valor": {"data": "2026-12-22", "itens": [
            {"idServico": "sA", "servico": "corte adulto", "apelido": b, "hora": h}, {"idServico": s2[0], "servico": s2[1], "apelido": b, "hora": h2}]}}
            for k, (h, h2, b) in enumerate([("12:00", "12:40", "Kiel"), ("12:40", "13:20", "Black")])]}
        adultos, nova = seq(t(20, 5), ("sA", "corte adulto")), seq(t(31, 5), ("sI", "Corte Infantil ate 11 anos"))
        rot = lambda of: [{"id": x["id"], "rotulo": x["rotulo"]} for x in of["itens"]]
        fala = lambda c, m: {"direcao": "entrada", "tipo": "texto", "conteudo": c, "criado_em": t(m), "equipe": False}
        lista = lambda c, m, of: {"direcao": "saida", "tipo": "lista", "conteudo": c, "criado_em": t(m, 10), "equipe": False, "lista": rot(of)}
        FILHO = "Um é pra mim, corte adulto, e o outro é pro meu filho de 9 anos, corte infantil"
        hist = [fala("Oi! Quero marcar dois horários de corte amanhã à tarde, com qualquer barbeiro", 18), fala("corte adulto", 19),
                lista("Para os dois cortes adultos amanhã à tarde, estas são as opções com qualquer barbeiro. Qual horário fica melhor para vocês?", 20, adultos),
                fala("12:00 Kiel", 21), {"direcao": "saida", "tipo": "texto", "conteudo": "O primeiro corte adulto fica às 12:00 e o segundo às 12:40 com o Kiel. O outro corte é para quem?", "criado_em": t(21, 30), "equipe": False}]
        LINHA = "cita uma criança diante da lista de horários atual, que é só de serviço de adulto (corte adulto) (dado): se algum dos horários é dela, essa lista não vale; busque os horários de novo (horarios_livres) com o serviço de cada pessoa"
        # turno 4: o contexto manda buscar de novo com o servico de cada pessoa (antes: nenhuma linha, e o modelo adivinhava)
        o, s = self.preparar([FILHO], adultos, hist)
        self.assertIn(LINHA, o["contexto"])
        self.assertIs(s["laco_ativo"], False)
        # sem busca nova, a lista antiga nao volta e nao arma o laco, mesmo ja enviada duas vezes (antes: a terceira transferia)
        duas = hist + [fala("tem outro horário?", 22), lista("Qual horário fica melhor para vocês?", 22, adultos)]
        o2, _ = self.preparar([FILHO], adultos, duas)
        r = self.compor_do_turno(o2, "Para os dois cortes, qual horário fica melhor para vocês?", adultos, duas, FILHO)
        self.assertEqual((r["laco"], [m["tipo"] for m in r["saida"]]), (False, ["texto"]))
        # com o filho de idade adulta, a sequencia de adultos vale: sem a linha (owner: "com idade de criança")
        self.assertNotIn("cita uma criança", self.preparar(["o outro é pro meu filho de 25 anos"], adultos, hist)[0]["contexto"])
        # turno 5: o toque na lista NOVA (adulto + infantil) vale como sempre; o bv-graces segue com o item (ja_tocou), sem buscar de novo
        h5 = hist + [fala(FILHO, 30), lista("Para você e seu filho, estas são as opções. Qual fica melhor pra você?", 31, nova)]
        o, s = self.preparar(["12:00 Kiel"], nova, h5)
        self.assertEqual((s["escolha_seq"], s["toque_com_id"], s["laco_ativo"]), ("1@" + t(31, 5), True, False))
        self.assertNotIn("cita uma criança", o["contexto"])
        # o toque na lista velha de adultos junto da fala do filho nao segura a busca nova (antes: escolha_seq, e o ja_tocou a bloqueava)
        o, s = self.preparar([FILHO, "12:00 Kiel"], adultos, hist)
        self.assertNotIn("escolha_seq", s)
        self.assertIn(LINHA, o["contexto"])

class AgendaRelida(unittest.TestCase):  # F3, PROD 14/12/2026: "continua mantido" sobre um horario que o balcao ja tinha trocado
    setUpClass = classmethod(AgendarNoToque.setUpClass.__func__)
    rodar = AgendarNoToque.rodar
    PED = {"identificado": True, "idCliente": "c1", "cliente_nome": "Joca", "futuros": [{"servico": "Cabelo adulto + barba", "horaInicio": "2026-12-21T12:00:00", "idAgenda": "A"}],
           "agendamentos": [{"opcao_id": "1", "idAgenda": "A", "horaInicio": "2026-12-21T12:00:00", "servico": "Cabelo adulto + barba"}]}
    REAL = "Tudo bem, Joca! Seu agendamento de segunda-feira, 21/12, às 12h, com Pedro Henrique, continua mantido."

    def preparar(self, pausa_min, pedido=None, sessao_nova=False, retomada_min=None):
        import time
        pedido = self.PED if pedido is None else pedido
        ms = lambda m: int(time.time() * 1000 - m * 60000)
        refs = {"Gatilho": [{"telefone": "+5500000000500", "turno_id": "33333333-3333-4333-8333-333333333333", "itens": [{"tipo": "texto", "conteudo": "Não", "recebida_em": "2026-12-14T18:05:48.000Z"}]}],
                "Ler contexto": [{"pedido": pedido, "opcoes": None, "historico": [], "ultima_ms": ms(pausa_min), "retomada_ms": None if retomada_min is None else ms(retomada_min)}], "Registrar turno": [{}],
                "Decidir silencio": [{"rec": {"sessaoNova": sessao_nova, "pedido": {} if sessao_nova else pedido, "opcoes": None}, "transferido": False, "limpar": False}]}
        return self.rodar("Preparar", [{}], refs)

    def test_pausa_rele_a_agenda_no_no_que_ja_existia(self):
        # sem no nem ligacao nova: o Identificar (antes do Agente) troca so a operacao, que vem do fluxo
        self.assertEqual(self.nos["Identificar"]["parameters"]["workflowInputs"]["value"]["operacao"], "={{ $('Preparar').first().json.reler_agenda ? 'reler_agenda' : 'identificar_cliente' }}")
        self.assertNotIn("reler_agenda", {t["parameters"].get("name") for t in self.rajada["nodes"] if t["type"].endswith("toolWorkflow")})  # o modelo nao a chama
        self.assertEqual(self.cfgs["producao"]["conversa"]["reler_agenda_min"], 30)
        o = self.preparar(31)
        self.assertEqual((o["reler_agenda"], o["identificar"]), (True, True))
        self.assertNotIn("Agendamentos do cliente já listados nesta conversa (dado)", o["contexto"])  # a lista velha (ids que podem ter sumido) nao vai ao contexto
        for pausa, ped, nova in ((5, None, False), (31, {"identificado": True, "cliente_sem_cadastro": True}, False), (31, {"identificado": True}, False), (200, None, True)):
            o = self.preparar(pausa, ped, nova)
            self.assertFalse(o["reler_agenda"], (pausa, ped, nova))  # pausa curta, sem cadastro escolhido ou sessao nova (esta ja identifica)
        self.assertIn("Agendamentos do cliente já listados nesta conversa (dado): id 1 = 21/12 12:00", self.preparar(5)["contexto"])
        # resposta a uma retomada (a urgente sai aos 20 min): rele mesmo com a pausa curta; cliente nao identificado passa pelo identificar_cliente
        self.assertTrue(self.preparar(21, retomada_min=1)["reler_agenda"])
        self.assertFalse(self.preparar(21, retomada_min=30)["reler_agenda"])  # retomada antes do ultimo turno: ja respondida
        o = self.preparar(31, {**self.PED, "identificado": False})
        self.assertEqual((o["reler_agenda"], o["identificar"]), (False, True))

    def test_preparar_rele_o_costume(self):  # 17/12 (defeito 5): {reler} no pedido manda identificar de novo, sem reler a agenda
        o = self.preparar(5, {**self.PED, "ultimo": {"reler": True}})
        self.assertEqual((o["identificar"], o["reler_agenda"]), (True, False))
        self.assertEqual((self.preparar(5)["identificar"], self.preparar(5, {**self.PED, "ultimo": None})["identificar"]), (False, False))  # formato de sempre e sem historico: nada
        self.assertFalse(self.preparar(5, {"identificado": True, "cliente_sem_cadastro": True, "ultimo": {"reler": True}})["identificar"])  # sem cadastro: nada a reler
        o = self.preparar(31, {**self.PED, "ultimo": {"reler": True}})
        self.assertEqual((o["identificar"], o["reler_agenda"]), (True, True))  # com a pausa vale a agenda (sumiram); o marcador fica para o turno seguinte

    def test_cliente_e_compor_com_a_agenda_relida(self):
        refs = {"Preparar": [{"reler_agenda": True, "system": "S", "contexto": "", "texto": "T", "agora": "2026-12-14 15:05:48", "sessao_nova": False}], "Ler contexto": [{"pedido": self.PED}],
                "Identificar": [{"ok": True, "futuros": [{"servico": "corte adulto", "horaInicio": "2026-12-21T20:20:00"}]}]}
        c = self.rodar("Cliente", [{}], refs)
        self.assertEqual(c["sumiram"], ["21/12 12:00"])
        self.assertIn("corte adulto em segunda-feira, 21/12 às 20:20", c["entrada"])
        self.assertIn("21/12 12:00 não está mais na agenda dele", c["entrada"])
        self.assertNotIn("Cabelo adulto + barba em", c["entrada"])
        falhou = self.rodar("Cliente", [{}], {**refs, "Identificar": [{"ok": False, "code": "erro"}]})
        self.assertEqual(falhou["sumiram"], [])
        self.assertNotIn("Agendamentos futuros", falhou["entrada"])  # sem a leitura nova, nenhum futuro (o modelo confere com meus_agendamentos)
        self.assertIn("A agenda do cliente não pôde ser conferida agora (dado)", falhou["entrada"])  # e a linha manda conferir antes de afirmar
        normal = self.rodar("Cliente", [{}], {**refs, "Preparar": [{**refs["Preparar"][0], "reler_agenda": False}], "Identificar": []})
        self.assertIn("Cabelo adulto + barba em", normal["entrada"])  # sem pausa, o pedido de sempre

        def compor(texto, sumiram, futuros, opcoes=None, proposta_nova=False):
            r = {"Agente": [{"output": texto}], "Ler contexto": [{"opcoes": None, "historico": []}], "Cliente": [{"sumiram": sumiram}],
                 "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": False, "agora": "2026-12-14 15:05:48"}],
                 "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "Não", "recebida_em": "2026-12-14T18:05:48.000Z"}]}]}
            return self.rodar("Compor", [{"opcoes": opcoes, "proposta_nova": proposta_nova, "futuros": futuros}], r)
        novo = [{"servico": "corte adulto", "horaInicio": "2026-12-21T20:20:00", "idAgenda": "N"}]
        fixo = "Conferi a sua agenda agora e ela mudou. O que está marcado no seu cadastro: corte adulto, segunda-feira, 21/12, às 20:20. Se quiser mudar alguma coisa, é só me falar."
        self.assertEqual(compor(self.REAL, ["21/12 12:00"], novo), {"saida": [{"n": 1, "tipo": "texto", "texto": fixo}], "laco": False, "sem_lastro": "agenda", "com_proposta": False})
        sem = compor(self.REAL, ["21/12 12:00"], [])
        self.assertEqual(sem["saida"][0]["texto"], "Conferi a sua agenda agora e não encontrei horário marcado no seu cadastro. Quer que eu veja um horário pra você?")
        bom = "Tudo bem, Joca! Seu corte adulto segue para segunda-feira, 21/12, às 20:20."
        self.assertEqual(compor(bom, ["21/12 12:00"], novo), {"saida": [{"n": 1, "tipo": "texto", "texto": bom}], "laco": False})  # o texto certo fica, byte a byte
        self.assertEqual(compor(self.REAL, [], [])["saida"][0]["texto"], self.REAL)  # turno sem agenda relida: nada muda (so o registro de sempre)
        regravou = compor(self.REAL.replace("continua mantido", "ficou agendado de novo"), ["21/12 12:00"], [{"servico": "Cabelo adulto + barba", "horaInicio": "2026-12-21T12:00:00"}])
        self.assertNotEqual(regravou["saida"][0]["texto"], fixo)  # gravado de novo neste turno: os futuros depois do turno o trazem
        self.assertIn("|toque|agenda|pessoas)$'", self.nos["Concluir turno"]["parameters"]["query"])  # o registro agente|sem_lastro aceita o codigo novo
        # o turno que criou proposta ou oferta nova sai como veio: o resumo que pede o horario que sumiu de volta (a proposta pendente so vale
        # com o resumo visto) e a lista que o oferece de novo, livre (revisao de 14/12)
        resumo = "Remarcar o seu corte adulto de segunda-feira, 21/12, às 20:20 para segunda-feira, 21/12, às 12:00 com o Pedro Henrique. Posso confirmar?"
        o = compor(resumo, ["21/12 12:00"], novo, proposta_nova=True)
        self.assertEqual((o["saida"], "sem_lastro" in o), ([{"n": 1, "tipo": "texto", "texto": resumo}], False))
        livres = {"tipo": "horario", "em": "2026-12-14T18:05:50.000Z", "itens": [{"id": "1", "rotulo": "12:00 Pedro", "valor": {"data": "2026-12-21", "hora": "12:00"}}, {"id": "2", "rotulo": "12:40 Pedro", "valor": {"data": "2026-12-21", "hora": "12:40"}}]}
        o = compor("Para segunda-feira, 21/12, tenho às 12:00 e às 12:40 com o Pedro Henrique.", ["21/12 12:00"], novo, livres)
        self.assertEqual((o["saida"][0]["tipo"], [x["id"] for x in o["saida"][0]["opcoes"]], "sem_lastro" in o), ("lista", ["1", "2"], False))
        self.assertTrue(o["saida"][0]["texto"].startswith("Para segunda-feira, 21/12, tenho às 12:00"))
