"""Horario de hoje que ja passou (owner, 21/12; val2012 C10, contato 2413): o vigia devolveu "chego em 2 minutos" ao agente 1 h depois e
ele respondeu "Te esperamos!" 1h12 depois do horario marcado. Os nos do entregar-rajada, renderizados: o Ler contexto traz os inicios de
hoje com lembrete (a Graces so devolve os agendamentos que nao comecaram), o Cliente poe a linha do contexto e o Compor barra a
confirmacao de chegada, com o texto fixo e o registro. Chave agente.horario_passado (ligada nos dois ambientes desde 22/12; "desligada" e uma copia do PROD com ela em false).
As funcoes estao em tests/horario-passado.test.js; aqui, a ligacao delas no fluxo e a consulta contra um Postgres descartavel."""
import importlib.util
import json
import os
import shutil
import subprocess
import unittest

from _pg_descartavel import PgDescartavel

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGORA = "2026-12-21 12:32:10"  # o caso: horario das 11:20, resposta 1h12 depois
CORTE = {"idAgenda": "a1", "servico": "corte adulto", "horaInicio": "2026-12-21T11:20:00"}


def ler(caminho):
    with open(os.path.join(RAIZ, caminho), encoding="utf-8") as f:
        return f.read()


def renderizados():
    spec = importlib.util.spec_from_file_location("deploy_n8n_horario_passado", os.path.join(RAIZ, "scripts", "deploy-n8n.py"))
    dep = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(dep)
    cfgs = {a: json.loads(ler(f"config/ambientes/{a}.json")) for a in ("integracao", "producao")}
    cfgs["desligada"] = {**cfgs["producao"], "agente": {**cfgs["producao"]["agente"], "horario_passado": False}}
    texto = ler("workflows/sub/entregar-rajada.json")
    return cfgs, {a: {n["name"]: n for n in json.loads(dep.renderizar(texto, c, RAIZ))["nodes"]} for a, c in cfgs.items()}


def no(js, refs, entrada=({},)):
    r = subprocess.run(["node", os.path.join(RAIZ, "tests", "harness_code_node.js")], capture_output=True, text=True,
                       input=json.dumps({"js": js, "input": list(entrada), "refs": refs}))
    if r.returncode:
        raise AssertionError(r.stderr[:500])
    return json.loads(r.stdout)[0]


@unittest.skipUnless(shutil.which("node"), "node ausente")
class HorarioPassado(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cfgs, cls.wf = renderizados()

    def test_chave_e_texto(self):
        self.assertEqual([c["agente"]["horario_passado"] for c in self.cfgs.values()], [True, True, False])  # PROD ligada pelo owner em 22/12 (R141-R143 medidos)
        for c in self.cfgs.values():
            self.assertEqual(c["textos"]["horario_passado"], "Seu horário de hoje era às {hora} e já passou. Quer que eu veja outro horário pra você?")
            self.assertEqual(c["textos"]["horario_passado_neutro"], "Se precisar de outro horário, é só me falar por aqui.")  # R2-C1
        # o registro do Compor chega ao banco (Concluir turno so grava os nomes conhecidos)
        self.assertIn("'preco_sem_pedido', 'horario_passado')", self.wf["integracao"]["Concluir turno"]["parameters"]["query"])

    def cliente(self, amb="integracao", pedido=None, inicios=(), reler=False, relidos=None, fala="chego em 2 minutos", historico=(), confirmacoes=(), pendente=None):
        prep = {"system": "s", "contexto": "C", "texto": "T", "agora": AGORA, "reler_agenda": reler, "sessao_nova": False, "desistiu": None, "texto_cliente": fala}
        ped = dict({"identificado": True, "idCliente": "c1", "cliente_nome": "", "futuros": []}, **(pedido or {}))
        refs = {"Preparar": [prep], "Ler contexto": [{"pedido": ped, "inicios_hoje": list(inicios), "historico": list(historico), "confirmacoes": list(confirmacoes), "pendente": pendente}],
                "Identificar": [{"ok": True, "futuros": relidos}] if relidos is not None else []}
        return no(self.wf[amb]["Cliente"]["parameters"]["jsCode"], refs)

    def test_linha_do_contexto(self):
        linha = "Horário de hoje que já passou (dado): o agendamento de hoje às 11:20 neste cadastro (corte adulto) começou há 72 min"
        # o caso: o pedido da sessao ainda tem o horario das 11:20 (a linha "Agendamentos futuros" ja o tira, pelo relogio)
        r = self.cliente(pedido={"futuros": [CORTE]})
        self.assertIn(linha, r["entrada"])
        self.assertNotIn("Agendamentos futuros do cliente", r["entrada"])
        self.assertEqual(r["passou"], "2026-12-21T11:20:00")
        # a agenda relida depois da pausa (a Graces nao devolve o que ja comecou): vale o que o pedido guardava
        self.assertIn(linha, self.cliente(pedido={"futuros": [CORTE]}, reler=True, relidos=[])["entrada"])
        # sessao nova ou pedido sem ele: o lembrete de hoje (Ler contexto) basta
        self.assertIn(linha, self.cliente(inicios=[{"servico": "corte adulto", "horaInicio": "2026-12-21T11:20:00", "idProfissional": "kiel"}])["entrada"])
        # nada: outro horario dele hoje ainda por vir (relido agora); fala que nao e de chegada (R142) ou que cita outro dia (R143);
        # confirmacao de presenca aberta; o barbeiro que so a equipe agenda (I2: id do lembrete ou cliente dele); a equipe falou depois do
        # resumo pendente (R2-I1: o "confirmo" e dele); chave desligada (PROD no commit)
        jay = self.cfgs["integracao"]["graces"]["barbeiros_humanos"][0]["id"]
        for kw in ({"pedido": {"futuros": [CORTE]}, "reler": True, "relidos": [{"servico": "barba", "horaInicio": "2026-12-21T15:00:00"}]},
                   {"pedido": {"futuros": [CORTE]}, "fala": "valeu, ficou ótimo o corte"}, {"pedido": {"futuros": [CORTE]}, "fala": "confirmo o de amanhã, estarei aí"},
                   {"pedido": {"futuros": [CORTE]}, "fala": "confirmo", "confirmacoes": [{"id": 9, "inicio": "2026-12-22T10:00:00"}]},
                   {"pedido": {"futuros": [CORTE]}, "inicios": [{"servico": "corte adulto", "horaInicio": "2026-12-21T11:20:00", "idProfissional": jay}]},
                   {"pedido": {"futuros": [CORTE], "ultimo": {"humano": "Jayme"}}},
                   {"pedido": {"futuros": [CORTE]}, "fala": "Confirmo", "pendente": {"id": 1, "acao": "agendar", "resumo": "corte hoje 15:00"}},
                   {"amb": "desligada", "pedido": {"futuros": [CORTE]}}):
            r = self.cliente(**kw)
            self.assertNotIn("Horário de hoje que já passou", r["entrada"], kw)
            self.assertIsNone(r["passou"], kw)
        # R2-C1, o proprio C10: a equipe falou depois do inicio (11:30 em SP): a linha fica neutra, e a hora vai ao Compor com a marca
        r = self.cliente(pedido={"futuros": [CORTE]}, historico=[{"direcao": "saida", "equipe": True, "conteudo": "ok", "criado_em": "2026-12-21T14:30:00.000Z"}])
        self.assertNotIn("Horário de hoje que já passou", r["entrada"])
        self.assertIn("Horário de hoje já começado (dado): a equipe já falou com o cliente depois do início do agendamento de hoje às 11:20", r["entrada"])
        self.assertEqual((r["passou"], r["passou_equipe"]), ("2026-12-21T11:20:00", True))
        self.assertIs(self.cliente(pedido={"futuros": [CORTE]})["passou_equipe"], False)

    def compor(self, out, passou="2026-12-21T11:20:00", reler=None, amb="integracao", retorno=False, historico=(), fala="chego em 2 minutos", equipe=False):
        refs = {"Agente": [{"output": out}], "Ler contexto": [{"opcoes": None, "historico": list(historico)}], "Cliente": [{"passou": passou, "passou_equipe": equipe, "sumiram": []}],
                "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": False, "retorno": retorno, "toque": "", "texto_cliente": fala, "agora": AGORA}],
                "Gatilho": [{"telefone": "+5500000000500", "itens": [{"tipo": "texto", "conteudo": fala, "recebida_em": "2026-12-21T15:30:00.000Z"}]}]}
        return no(self.wf[amb]["Compor"]["parameters"]["jsCode"], refs, [dict({"opcoes": None, "proposta_nova": False, "mexeu": False}, **(reler or {}))])

    def test_barreira_do_compor(self):
        fixo = [{"n": 1, "tipo": "texto", "texto": "Seu horário de hoje era às 11:20 e já passou. Quer que eu veja outro horário pra você?"}]
        neutro = [{"n": 1, "tipo": "texto", "texto": "Se precisar de outro horário, é só me falar por aqui."}]
        hist_fixo = [{"direcao": "saida", "tipo": "texto", "conteudo": fixo[0]["texto"], "criado_em": "2026-12-21T15:00:00.000Z", "equipe": False}]
        # R2-I2: a pergunta de atraso ("ainda dá?") nao solta a barreira; R2-C1: com a equipe depois do inicio, ou o fixo ja enviado, o neutro
        for out, ret, fala, equipe, hist, esperado in (("Te esperamos!", True, "chego em 2 minutos", False, (), fixo), ("Combinado, estamos te esperando 😊", False, "chego em 2 minutos", False, (), fixo),
                                                      ("Pode vir tranquilo!", False, "chego em 2 minutos", False, (), fixo), ("Pode vir, te esperamos!", False, "tô atrasado, ainda dá?", False, (), fixo),
                                                      ("Te esperamos!", True, "chego em 2 minutos", True, (), neutro), ("Que bom! Te esperamos!", False, "to chegando", False, hist_fixo, neutro)):
            r = self.compor(out, retorno=ret, fala=fala, equipe=equipe, historico=hist)
            self.assertEqual((r["saida"], r["registros"]), (esperado, ["horario_passado"]), (out, fala, equipe))
        # a resposta certa sai como veio
        certo = "Seu horário era às 11:20 e já passou. Quer que eu veja outro horário pra você?"
        r = self.compor(certo)
        self.assertEqual(([m["texto"] for m in r["saida"]], "registros" in r), ([certo], False))
        # a sonda da revisao (C1, casos a-d): a confirmacao certa de outro dia sai intacta, sem registro
        for out in ("Por nada! Te esperamos amanhã às 10:00 😊", "Fechado, presença confirmada! Te esperamos terça-feira (22/12) às 10:00.",
                    "Que bom! Te esperamos na próxima", "Seu corte adulto com o Kiel já está confirmado para segunda, 28/12, às 11:20. Te esperamos!"):
            r = self.compor(out)
            self.assertEqual(([m["texto"] for m in r["saida"]], "registros" in r), ([out], False), out)
        # sem horario passado (o Cliente so o da com a fala de chegada), turno que escreveu ou transferiu, lista nova: sai como veio
        for passou, reler, fala in ((None, None, "valeu"), ("2026-12-21T11:20:00", {"mexeu": True}, "chego em 2 minutos"),
                                    ("2026-12-21T11:20:00", {"opcoes": {"tipo": "horario", "itens": [{"id": "1", "rotulo": "15:00 Kiel", "valor": {"data": "2026-12-21", "hora": "15:00"}}]}}, "chego em 2 minutos")):
            r = self.compor("Te esperamos!", passou, reler, fala=fala)
            self.assertEqual("registros" in r, False, (passou, reler, fala))
            self.assertIn("Te esperamos!", " ".join(m["texto"] for m in r["saida"]))
        # fluxo antigo sem o Cliente nas referencias: nada muda
        refs = {"Agente": [{"output": "Te esperamos!"}], "Ler contexto": [{"opcoes": None, "historico": []}],
                "Preparar": [{"sessao_nova": False, "primeira_da_sessao": False, "escolheu_opcao": False, "retorno": False, "toque": ""}],
                "Gatilho": [{"telefone": "+5500000000500", "itens": []}]}
        r = no(self.wf["integracao"]["Compor"]["parameters"]["jsCode"], refs, [{"opcoes": None, "proposta_nova": False, "mexeu": False}])
        self.assertEqual([m["texto"] for m in r["saida"]], ["Te esperamos!"])


class LerContextoIniciosDeHoje(PgDescartavel):
    """A consulta do Ler contexto (renderizada) traz os inicios de hoje com lembrete, ja comecados ou nao, sem os encerrados."""

    def test_inicios_de_hoje(self):
        _, wf = renderizados()
        q = wf["integracao"]["Ler contexto"]["parameters"]["query"]
        self.sql("TRUNCATE contatos CASCADE; INSERT INTO contatos (telefone) VALUES ('5500000000941'), ('5500000000942');")
        c1, c2 = (self.sql(f"SELECT id FROM contatos WHERE telefone = '550000000094{k}';") for k in (1, 2))
        hoje = "date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo')"

        def lembrete(c, tipo, situacao, motivo, inicio, ag="A"):
            m = "NULL" if motivo is None else f"'{motivo}'"
            env = "now()" if situacao == "enviada" else "NULL"
            self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, dados, motivo, enviada_em, id_profissional) "
                     f"VALUES ({c}, '{tipo}', now(), '{ag}', '{situacao}', {inicio}, '{{\"servico\":\"corte adulto\"}}', {m}, {env}, 'kiel');")
        lembrete(c1, "lembrete_hora", "enviada", None, f"{hoje} + interval '11 hours 20 minutes'")  # o caso: o de 1 h, enviado (com o barbeiro: I2)
        lembrete(c1, "lembrete_dia", "enviada", "reagendada", f"{hoje} + interval '9 hours'", "B")  # remarcado: nao conta
        lembrete(c1, "lembrete_hora", "cancelada", "orfa", f"{hoje} + interval '10 hours'", "C")  # sumiu da agenda: nao conta
        lembrete(c1, "lembrete_dia", "enviada", None, f"{hoje} - interval '1 hour'", "D")  # ontem: nao conta
        lembrete(c1, "convite_volta", "enviada", None, f"{hoje} + interval '8 hours'", "E")  # convite nao e agendamento
        lembrete(c2, "lembrete_hora", "enviada", None, f"{hoje} + interval '12 hours'", "F")  # de outro contato
        # EXECUTE nao vai em subconsulta: a linha vai para uma tabela temporaria
        out = self.sql(f"PREPARE q AS {q}; CREATE TEMP TABLE r AS EXECUTE q({c1}, NULL, 20); SELECT inicios_hoje FROM r;")
        dia = self.sql("SELECT to_char(date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD');")
        self.assertEqual(json.loads(out), [{"servico": "corte adulto", "horaInicio": f"{dia}T11:20:00", "idProfissional": "kiel"}])


if __name__ == "__main__":
    unittest.main()
