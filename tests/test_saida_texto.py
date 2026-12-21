"""Saida do texto (val2012, frente 4): o no Compor do entregar-rajada, renderizado, com o filtro de alfabeto (item 23) e a resposta
superada (item 22). As funcoes estao em tests/saida-texto.test.js; aqui, a ligacao delas no fluxo e a chave de cada ambiente."""
import importlib.util
import json
import os
import shutil
import subprocess
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def ler(caminho):
    with open(os.path.join(RAIZ, caminho), encoding="utf-8") as f:
        return f.read()


@unittest.skipUnless(shutil.which("node"), "node ausente")
class ComporSaidaTexto(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("deploy_n8n_saida_texto", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
        dep = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(dep)
        texto = ler("workflows/sub/entregar-rajada.json")
        cls.cfgs = {a: json.loads(ler(f"config/ambientes/{a}.json")) for a in ("integracao", "producao")}
        # as duas chaves desligadas (0 e false), para provar que desligar volta ao comportamento anterior
        desl = json.loads(json.dumps(cls.cfgs["producao"]))
        desl["saida"]["resposta_superada"], desl["graces"]["cancelar_direto_min"] = False, 0
        cls.wf = {a: {n["name"]: n for n in json.loads(dep.renderizar(texto, c, RAIZ))["nodes"]} for a, c in dict(cls.cfgs, desligada=desl).items()}

    def compor(self, out, reler=None, historico=(), amb="integracao", retorno=False, antes=None):
        refs = {"Agente": [{"output": out}], "Ler contexto": [{"opcoes": antes, "historico": list(historico)}],
                "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": False, "retorno": retorno, "toque": ""}],
                "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": "x", "recebida_em": "2026-12-19T12:00:40.000Z"}]}]}
        js = self.wf[amb]["Compor"]["parameters"]["jsCode"]
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                           input=json.dumps({"js": js, "input": [dict({"opcoes": None, "proposta_nova": False}, **(reler or {}))], "refs": refs}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        return json.loads(r.stdout)[0]

    def test_chaves(self):
        # ligadas nos dois ambientes pelo owner em 21/12, depois da medicao no TESTE (R131 4/4; R132 e R133 6/6)
        self.assertEqual([c["saida"]["resposta_superada"] for c in self.cfgs.values()], [True, True])
        self.assertEqual([c["graces"]["cancelar_direto_min"] for c in self.cfgs.values()], [120, 120])

    def test_texto_degenerado(self):  # item 23, PROD 19/12, contato 941
        r = self.compor("Prontinho! Seu corte ficou agendado para domingo, 20/12, às 10:00. nos министир")
        self.assertEqual((r["saida"], r["registros"]), ([{"n": 1, "tipo": "texto", "texto": "Prontinho! Seu corte ficou agendado para domingo, 20/12, às 10:00."}], ["texto_degenerado"]))
        r = self.compor("министир 天気")
        # o texto seguro (textos.contingencia); no meio da conversa o bvSaudar tira o "Opa," da abertura
        self.assertEqual((len(r["saida"]), r["registros"]), (1, ["texto_degenerado"]))
        self.assertTrue(self.cfgs["integracao"]["textos"]["contingencia"].lower().endswith(r["saida"][0]["texto"].lower()), r["saida"])
        self.assertNotIn("registros", self.compor("Tudo certo! Até sábado 😊"))  # portugues: nada muda, nada registra
        # o turno gravou (I6, revisao de 21/12): sem resposta util, o texto seco da escrita, nunca o "tive um probleminha"
        feita = {"feita": {"acao": "cancelar", "resumo": "Cancelar corte adulto em segunda-feira, 21/12 às 14:00"}, "mexeu": True}
        r = self.compor("Pronto! министир 天気", feita)
        self.assertEqual((r["saida"], r["registros"]), ([{"n": 1, "tipo": "texto", "texto": "Cancelado: corte adulto em segunda-feira, 21/12 às 14:00."}], ["texto_degenerado"]))
        # e a confirmacao sem ponto antes do lixo fica, sem a palavra degenerada
        r = self.compor("Prontinho, seu corte ficou agendado para sábado às 15h nos министир")
        self.assertEqual([m["texto"] for m in r["saida"]], ["Prontinho, seu corte ficou agendado para sábado às 15h nos"])

    def test_reler_opcoes(self):  # I1 e I6 (revisao de 21/12)
        q = self.wf["integracao"]["Reler opcoes"]["parameters"]["query"]
        # so a mensagem de texto do cliente supera a resposta: audio, imagem e PDF seguem rotas sem modelo e a resposta sumiria
        self.assertIn("m.direcao = 'entrada' AND m.tipo = 'texto' AND m.processada_em IS NULL AND m.turno_id IS NULL) AS cliente_depois", q)
        self.assertIn("p.estado = 'executada' AND p.atualizada_em >= (SELECT t.iniciado_em FROM turnos t WHERE t.turno_id = $2::uuid) ORDER BY p.atualizada_em DESC LIMIT 1) AS feita", q)

    def cliente(self, amb, desistiu, futuros):
        refs = {"Preparar": [{"system": "s", "contexto": "C", "texto": "T", "agora": "2026-12-21 13:00:00", "reler_agenda": False, "sessao_nova": False, "desistiu": desistiu}],
                "Ler contexto": [{"pedido": {"identificado": True, "idCliente": "c1", "cliente_nome": "", "futuros": futuros}}], "Identificar": []}
        js = self.wf[amb]["Cliente"]["parameters"]["jsCode"]
        r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                           input=json.dumps({"js": js, "input": [{}], "refs": refs}))
        self.assertEqual(r.returncode, 0, r.stderr[:500])
        return json.loads(r.stdout)[0]["entrada"]

    def test_cancelar_direto_contexto(self):  # I5 (revisao de 21/12): o prompt fica neutro; a linha do turno, so no caso elegivel
        for amb in ("integracao", "producao"):
            prep = self.wf[amb]["Preparar"]["parameters"]["jsCode"]
            self.assertIn("const desistiu = %d > 0 && !retorno" % self.cfgs[amb]["graces"]["cancelar_direto_min"], prep)
        fut = [{"idAgenda": "a1", "servico": "corte adulto", "horaInicio": "2026-12-21T14:00:00"}]
        self.assertIn("Desistência em cima da hora (dado): o cliente desistiu de corte adulto às 14:00", self.cliente("integracao", {"horas": []}, fut))
        self.assertIn("Desistência em cima da hora (dado): o cliente desistiu de corte adulto às 14:00", self.cliente("producao", {"horas": []}, fut))
        # chave em 0: nada muda, mesmo com a desistencia vista; sem desistencia, nada no TESTE
        self.assertNotIn("Desistência em cima da hora", self.cliente("desligada", {"horas": []}, fut))
        self.assertNotIn("Desistência em cima da hora", self.cliente("integracao", None, fut))

    def test_resposta_superada(self):  # item 22, D14
        resp = {"direcao": "saida", "tipo": "texto", "conteudo": "Oi! Como posso ajudar?", "criado_em": "2026-12-19T12:00:00.000Z", "equipe": False}
        cli = {"direcao": "entrada", "tipo": "texto", "conteudo": "quero cortar", "criado_em": "2026-12-19T12:00:20.000Z", "equipe": False}
        pergunta = "Para qual dia você quer o corte?"
        r = self.compor(pergunta, {"cliente_depois": True, "mexeu": False}, [cli, resp])
        self.assertEqual((r["saida"], r["registros"], r["laco"]), ([], ["resposta_superada"], False))
        # chave desligada, turno que mexeu, sem fala nova, turno de retorno ou resposta ja superada antes: sai como hoje
        for reler, hist, amb, ret in (({"cliente_depois": True, "mexeu": False}, [cli, resp], "desligada", False), ({"cliente_depois": True, "mexeu": True}, [cli, resp], "integracao", False),
                                      ({"cliente_depois": False, "mexeu": False}, [cli, resp], "integracao", False), ({"cliente_depois": True, "mexeu": False}, [cli, resp], "integracao", True),
                                      ({"cliente_depois": True, "mexeu": False}, [resp, cli], "integracao", False)):
            r = self.compor(pergunta, reler, hist, amb, ret)
            self.assertEqual([m["texto"] for m in r["saida"]], [pergunta], (reler, amb, ret))
            self.assertNotIn("registros", r)
        # a fala que supera ja estava no historico (gravada antes do Ler contexto; suite R131, 21/12): a resposta nao sai
        depois = dict(cli, criado_em="2026-12-19T12:00:45.000Z")
        r = self.compor(pergunta, {"cliente_depois": True, "mexeu": False}, [resp, depois])
        self.assertEqual((r["saida"], r["registros"]), ([], ["resposta_superada"]))
        # lista nova do turno (a oferta mudou): sai, porque o turno seguinte a daria por mostrada (bvContextoOferta)
        of = {"tipo": "horario", "itens": [{"id": "1", "rotulo": "14:00 Kiel", "valor": {"data": "2026-12-20", "hora": "14:00"}}]}
        r = self.compor("Tenho estes horários.", {"cliente_depois": True, "mexeu": False, "opcoes": of}, [cli, resp], antes={})
        self.assertEqual(([m["tipo"] for m in r["saida"]], "registros" in r), (["lista"], False))


if __name__ == "__main__":
    unittest.main()
