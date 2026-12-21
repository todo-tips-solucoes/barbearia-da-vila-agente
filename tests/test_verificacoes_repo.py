import json
import importlib.util
import os
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def carregar(nome):
    s = importlib.util.spec_from_file_location(nome, os.path.join(RAIZ, "scripts", nome.replace("_", "-") + ".py"))
    m = importlib.util.module_from_spec(s)
    s.loader.exec_module(m)
    return m


vr, vs = carregar("verificar_repo"), carregar("varrer_segredos")


MIDIA = {"hosts_audio": ["a.example.com"], "hosts_imagem": [], "mimes_audio": ["audio/ogg"], "mimes_imagem": ["image/png"],
         "prefixos_audio": [], "prefixos_imagem": [], "descricao_max_chars": 600, "audio_max_s": 120, "audio_max_mb": 10,
         "imagem_max_mb": 10, "max_por_turno": 2, "download_timeout_s": 10, "openai_timeout_s": 25, "execucao_timeout_s": 75,
         "transcricao_modelo": "whisper-1", "imagem_detalhe": "auto", "retencao_h": 23.9}


REENVIO = {"ativo": False, "validade_min": 5, "varredura_min": 1, "max_tentativas": 3, "reserva_min": 2, "max_por_varredura": 5, "retencao_dias": 7, "espera_s": 60}
MENS = {"ativo": True, "lembretes": [{"tipo": "lembrete_dia", "antes_min": 1440}, {"tipo": "lembrete_hora", "antes_min": 60}], "confirmacao_hora": "18:00", "lembrete_antes_min": 120, "pos_depois_min": 60, "varredura_s": 60, "reserva_s": 120,
        "atraso_max_min": 30, "retentativas_min": [1, 5, 15], "reconciliacao_min": 15, "reconciliacao_dias": 7, "espera_texto_s": 10,
        "titulo_sim": "Confirmo", "titulo_nao": "Nao vou", "repetida_max_por_hora": 2, "max_por_varredura": 20, "max_por_contato_dia": 6}
TXT_M = {k: "x" for k in vr.TEXTOS_MENSAGENS}
CONVITE = {"ativo": False, "dias_min": 25, "dias_max": 28, "hora_inicio": "10:00", "hora_fim": "18:00", "dias_semana": [2, 3, 4, 5, 6], "intervalo_min": 5, "max_por_dia": 30,
           "rampa": [10, 20], "dias_sem_envio": ["2026-12-25"], "falhas_max_hora": 3, "sem_conversa_dias": 3, "resposta_max_dias": 3, "titulo_agendar": "Agendar horário", "titulo_parar": "Não receber mais"}
TXT_CONVITE = {"convite": "Oi, {nome}! Faz quase um mês.{pacote} É só chamar.", "convite_pacote": "Tem {sessoes} sessões.", "convite_pacote_uma": "Tem 1 sessão.", "convite_parou": "Pronto, você não recebe mais."}


def cfg(prefixo, banco, db=2, **extra):
    base = {"redis": {"prefixo": prefixo, "db": db}, "postgres": {"database": banco, "credencial_id": ""},
            "midia": dict(MIDIA), "workflows_sub": {"interpretar_midia": ""},
            "handoff": {"funcionamento": {"1": ["12:00", "22:00"]}, "encerrar_apos_min": 60, "segundo_aviso_min": 180, "espera_resposta_min": 0, "encerrado_painel": False}, "textos": {"midia_nao_entendida": "x", "midia_grande": "y", "encaminhar_equipe": "a", "encaminhar_aberta": "b", "encaminhar_fechada": "c", "reaviso_equipe": "{nome} {telefone}", "documento": "d", **TXT_M, **TXT_CONVITE}, "convite": dict(CONVITE), "mensagens": {**MENS, "ativo": banco.endswith("_teste")}, "reenvio": dict(REENVIO), "alerta": {"reenvio_vencido_limiar": 1}, "graces": {"timeout_ms": 15000, "rodizio": {"ligado": True, "janela_dias": 30}, "habitual": {"visitas": 5}, "outro_dia_dias": 6}}
    return {**base, **extra}


OK = {"integracao": cfg("bv:teste:", "barbearia_vila_teste"), "producao": cfg("bv:prod:", "barbearia_vila")}


class T(unittest.TestCase):
    def test_regras_do_reenvio(self):  # P10
        def erros(**k):
            c = {"reenvio": {**REENVIO, **k}, "alerta": {"reenvio_vencido_limiar": 1}}
            return "\n".join(vr.regras_reenvio("integracao", c))
        self.assertEqual(erros(), "")
        for ruim in ({"ativo": "true"}, {"validade_min": "5"}, {"espera_s": 0}, {"reserva_min": 5}):
            self.assertTrue(erros(**ruim), ruim)

    def test_regras_do_rodizio(self):  # fila da vez, 26/11/2026
        import copy
        def erros(**r):
            c = copy.deepcopy(OK["integracao"])
            c["graces"]["rodizio"].update(r)
            return "\n".join(vr.regras_rodizio("integracao", c))
        self.assertEqual(erros(), "")
        self.assertEqual(erros(ligado=False, janela_dias=1), "")
        for ruim in ("sim", 1, None):
            self.assertIn("ligado deve ser boolean", erros(ligado=ruim))
        for ruim in (0, 366, "30", 3.5, True):
            self.assertIn("janela_dias", erros(janela_dias=ruim))
        self.assertIn("rodizio ausente", "\n".join(vr.regras_rodizio("producao", {"graces": {}})))

    def test_regras_do_convite(self):  # convite de volta, 27/11/2026
        def erros(conv=None, txt=None):
            c = {"convite": {**CONVITE, **(conv or {})}, "textos": {**TXT_CONVITE, **(txt or {})}}
            return "\n".join(vr.regras_convite("producao", c))
        self.assertEqual(erros(), "")
        self.assertIn("convite ausente", "\n".join(vr.regras_convite("producao", {})))
        for conv in ({"ativo": "sim"}, {"dias_min": 3}, {"dias_min": 30}, {"max_por_dia": 0}, {"max_por_dia": True}, {"hora_inicio": "10h"}, {"dias_semana": []}, {"dias_semana": [0]}, {"intervalo_min": 0}):
            self.assertNotEqual(erros(conv), "", conv)
        # o texto do convite nao pergunta (retomada e laco) nem cita barbeiro (clausula petrea), e leva {nome} e {pacote}
        for txt in ({"convite": "Oi, {nome}!{pacote} Quer marcar?"}, {"convite": "Oi, {nome}!{pacote} Seu {barbeiro} espera."}, {"convite": "Oi!{pacote}"}, {"convite": "Oi, {nome}!"}, {"convite_pacote": "Tem sessões."}, {"convite_pacote_uma": ""}, {"convite_parou": ""}, {"convite_parou": "Parei. Quer agendar?"}):
            self.assertNotEqual(erros(txt=txt), "", txt)
        # em lista (owner, 30/11/2026): titulos com o limite do WhatsApp, diferentes entre si e dos da confirmacao de presenca (o toque
        # volta como texto igual ao titulo); e o botao citado no texto e o da lista
        for conv in ({"titulo_agendar": ""}, {"titulo_parar": "x" * 25}, {"titulo_agendar": " Agendar"}, {"titulo_parar": "Agendar horário"}, {"titulo_parar": None}):
            self.assertNotEqual(erros(conv), "", conv)
        def com(conv=None, txt=None, mens=None):
            return "\n".join(vr.regras_convite("producao", {"convite": {**CONVITE, **(conv or {})}, "textos": {**TXT_CONVITE, "lista_botao": "Ver opções", **(txt or {})}, "mensagens": {"titulo_sim": "Confirmo", "titulo_nao": "Não vou poder", **(mens or {})}, "lista": {"max_titulo": 24}}))
        self.assertEqual(com(), "")
        self.assertEqual(com(txt={"convite": "Oi, {nome}!{pacote} Toque em *Ver opções* para agendar."}), "")
        self.assertIn("botao diferente", com(txt={"convite": "Oi, {nome}!{pacote} Toque em *Abrir menu* para agendar."}))
        self.assertIn("todos diferentes", com(conv={"titulo_parar": "Não vou poder"}))
        self.assertIn("todos diferentes", com(conv={"titulo_agendar": "confirmo"}))
        self.assertIn("lista.max_titulo", "\n".join(vr.regras_convite("producao", {"convite": {**CONVITE, "titulo_agendar": "Agendar um horário"}, "textos": TXT_CONVITE, "lista": {"max_titulo": 10}})))
        # fila atrasada (owner, 02/12/2026): rampa do teto diario (cada degrau de 1 a max_por_dia) e dias sem envio; listas vazias valem
        for conv in ({"rampa": []}, {"rampa": [1, 30]}, {"dias_sem_envio": []}, {"dias_sem_envio": ["2028-02-29", "2027-01-01"]}):
            self.assertEqual(erros(conv), "", conv)
        for conv in ({"rampa": None}, {"rampa": 10}, {"rampa": "10,20"}, {"rampa": [0]}, {"rampa": [10, 31]}, {"rampa": [10.5]}, {"rampa": [True]}, {"rampa": ["10"]}, {"rampa": [10], "max_por_dia": 5}):
            self.assertIn("convite.rampa", erros(conv), conv)
        for conv in ({"dias_sem_envio": None}, {"dias_sem_envio": "2026-12-25"}, {"dias_sem_envio": ["25/12/2026"]}, {"dias_sem_envio": ["2026-02-30"]}, {"dias_sem_envio": ["20261225"]}, {"dias_sem_envio": [20261225]}, {"dias_sem_envio": ["2026-12-25 "]}):
            self.assertIn("convite.dias_sem_envio", erros(conv), conv)
        for amb in ("integracao", "producao"):
            c = json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "config", "ambientes", amb + ".json"), encoding="utf-8"))
            self.assertEqual(vr.regras_convite(amb, c), [])
            # o ritmo prudente do envio: mudar qualquer um destes e decisao, nao ajuste
            v = c["convite"]
            self.assertEqual((v["rampa"], v["dias_sem_envio"], v["max_por_dia"], v["intervalo_min"], v["dias_semana"], v["hora_inicio"], v["hora_fim"], v["sem_conversa_dias"]),
                             ([10, 20], ["2026-12-25", "2027-01-01"], 30, 5, [2, 3, 4, 5, 6], "10:00", "18:00", 3))
            self.assertEqual((c["convite"]["titulo_agendar"], c["convite"]["titulo_parar"]), ("Agendar horário", "Não receber mais"))
            self.assertIs(c["convite"]["ativo"], True)  # ligado nos dois: em producao nasceu desligado e o owner ligou em 30/11/2026, com o texto aprovado

    def test_regras_do_encaminhamento(self):  # transferencia com a loja fechada, 10/12/2026
        txt = {"encaminhar_equipe": "a", "encaminhar_aberta": "b", "encaminhar_fechada": "c", "documento": "d"}
        def erros(f=None, **t):
            return vr.regras_encaminhar("integracao", {"handoff": {"funcionamento": f if f is not None else {"1": ["12:00", "22:00"], "7": ["08:00", "18:00"]}}, "textos": {**txt, **t}})
        self.assertEqual(erros(), [])
        for ruim in ({"0": ["08:00", "22:00"]}, {"8": ["08:00", "22:00"]}, {"1": ["8:00", "22:00"]}, {"1": ["22:00", "08:00"]}, {"1": ["08:00", "08:00"]}, {"1": ["08:00"]}, {"1": "08:00"}, {"1": ["08:00", "24:00"]}):
            self.assertTrue(erros(ruim), ruim)
        self.assertTrue(vr.regras_encaminhar("producao", {"handoff": {}, "textos": txt}))
        self.assertTrue(erros(encaminhar_fechada="d'agua"))
        self.assertTrue(erros(encaminhar_aberta=""))
        self.assertTrue(erros(documento="o recibo d'agua"))  # 16/12: o texto do documento vai entre aspas simples no bv-graces
        for ruim in ('diz "oi"', "barra \\ aqui", "duas\nlinhas"):
            self.assertTrue(erros(encaminhar_equipe=ruim), ruim)
        self.assertTrue(vr.regras_encaminhar("producao", {"handoff": {"funcionamento": {"1": ["08:00", "22:00"]}}, "textos": {"encaminhar_equipe": "a"}}))

    def test_regras_do_segundo_aviso(self):  # segundo aviso do vigia ao barbeiro da equipe ja reavisado, 16/12/2026
        TXT = {"reaviso_equipe": "Lembrete: {nome} ({telefone}) sem resposta."}
        def erros(v, prazo=60, txt=TXT):
            return vr.regras_segundo_aviso("integracao", {"handoff": {"segundo_aviso_min": v, "encerrar_apos_min": prazo, "espera_resposta_min": 0, "encerrado_painel": False}, "textos": txt})
        for bom in (61, 180, 1440):
            self.assertEqual(erros(bom), [])
        for ruim in (60, 30, 1441, "180", 180.5, True, None):
            self.assertIn("handoff.segundo_aviso_min", "\n".join(erros(ruim)), ruim)
        self.assertTrue(vr.regras_segundo_aviso("producao", {"handoff": {}}))
        h = lambda **k: vr.regras_segundo_aviso("integracao", {"handoff": {"segundo_aviso_min": 180, "encerrar_apos_min": 60, "espera_resposta_min": 0, "encerrado_painel": False, **k}, "textos": TXT})
        for bom in (0, 60, 1440):
            self.assertEqual(h(espera_resposta_min=bom), [])
        for ruim in (-1, 1441, 2880, "1440", 1.5, True, None):  # revisao M4: a consulta so le a fala da equipe das ultimas 24 h
            self.assertIn("handoff.espera_resposta_min", "\n".join(h(espera_resposta_min=ruim)), ruim)
        for ruim in ("True", 1, None):
            self.assertIn("handoff.encerrado_painel", "\n".join(h(encerrado_painel=ruim)), ruim)
        for ruim in ({}, {"reaviso_equipe": ""}, {"reaviso_equipe": "Lembrete: {nome} sem resposta."}, {"reaviso_equipe": "Lembrete: {telefone}"},
                     {"reaviso_equipe": 'diz "oi" {nome} {telefone}'}, {"reaviso_equipe": "d'agua {nome} {telefone}"}, {"reaviso_equipe": "duas\nlinhas {nome} {telefone}"}):
            self.assertIn("textos.reaviso_equipe", "\n".join(erros(180, txt=ruim)), ruim)
        for amb in ("integracao", "producao"):  # a chave existe e vale 180 nos dois ambientes
            c = json.load(open(os.path.join(RAIZ, "config", "ambientes", amb + ".json"), encoding="utf-8"))
            self.assertEqual(c["handoff"]["segundo_aviso_min"], 180)
            self.assertNotEqual(c["textos"]["reaviso_equipe"], c["textos"]["aviso_equipe"])  # o reaviso diz que o cliente segue sem resposta
            self.assertEqual(vr.regras_segundo_aviso(amb, c), [])

    def test_regras_do_habitual(self):  # barbeiro habitual pelos ultimos atendimentos, 26/11/2026
        def erros(v):
            return vr.regras_habitual("integracao", {"graces": {"habitual": {"visitas": v}}})
        for bom in (1, 5, 20):
            self.assertEqual(erros(bom), [])
        for ruim in (0, 21, "5", 2.5, True, None):
            self.assertIn("graces.habitual.visitas", "\n".join(erros(ruim)))
        self.assertTrue(vr.regras_habitual("producao", {"graces": {}}))

    def test_regras_do_outro_dia(self):  # 'Outro dia com ele' busca os proximos dias, 10/12/2026
        def erros(v, teto=20):
            return vr.regras_outro_dia("integracao", {"graces": {"outro_dia_dias": v, "max_consultas_estagio": teto}})
        for bom in (0, 6, 10):
            self.assertEqual(erros(bom), [])
        for ruim in (-1, 11, "6", 2.5, True, None):
            self.assertIn("graces.outro_dia_dias", "\n".join(erros(ruim)))
        self.assertTrue(erros(6, 10))  # 12 consultas > teto 10
        self.assertTrue(vr.regras_outro_dia("producao", {"graces": {}}))

    def test_regras_de_mensagens(self):  # 5.1.3
        import copy
        def erros(amb="integracao", **m):
            c = copy.deepcopy(OK)
            c[amb]["mensagens"].update(m)
            return "\n".join(vr.regras_mensagens(amb, c[amb]))
        self.assertEqual(erros(), "")
        self.assertIn("reserva_s deve ser maior", erros(reserva_s=30))
        self.assertIn("confirmacao_hora", erros(confirmacao_hora="6pm"))
        self.assertIn("retentativas_min", erros(retentativas_min=[]))
        self.assertIn("reconciliacao_dias", erros(reconciliacao_dias=8))
        self.assertIn("diferentes", erros(titulo_nao="Confirmo"))
        self.assertIn("titulo_sim", erros(titulo_sim="x" * 25))
        self.assertEqual(erros("producao", ativo=True), "")  # ok do owner, 2026-11-15: lembretes ligados em PROD
        self.assertIn("mensagens.lembretes", erros("producao", ativo=True, lembretes=[]))
        self.assertEqual(erros("producao"), "")  # ativo false passa
        c = copy.deepcopy(OK)  # ids de bv-mensagens/bv_confirmacao em PROD nao falham mais (publicadas desligadas)
        c["producao"].update(workflows={"bv-mensagens": "wfM"}, workflows_sub={"bv_confirmacao": "wfC"})
        self.assertEqual(vr.regras_mensagens("producao", c["producao"]), [])
        c = copy.deepcopy(OK)
        del c["integracao"]["mensagens"]["atraso_max_min"]
        del c["integracao"]["textos"]["lembrete"]
        e = "\n".join(vr.regras_mensagens("integracao", c["integracao"]))
        self.assertIn("mensagens.atraso_max_min ausente", e)
        self.assertIn("textos.lembrete ausente", e)

    def test_config_valida(self):
        self.assertEqual(vr.verificar(OK, ""), [])

    def test_regras_de_midia(self):  # 6.2.3
        def com(**m):
            c = cfg("bv:teste:", "barbearia_vila_teste", lock={"ttl_s": 120, "espera_s": 3, "tentativas": 45})
            c["midia"].update(m)
            return {"integracao": c, "producao": OK["producao"]}
        self.assertEqual(vr.verificar(com(), ""), [])
        for m, trecho in ((dict(hosts_audio=["https://a.com"]), "so o host"), (dict(hosts_imagem=["a.com/"]), "so o host"),
                          (dict(prefixos_audio=["b/"]), "comecar com '/'"), (dict(descricao_max_chars=0), "descricao_max_chars"),
                          (dict(execucao_timeout_s=120), "menor que lock.ttl_s")):
            self.assertIn(trecho, " ".join(vr.verificar(com(**m), "")), m)
        c = com()
        del c["integracao"]["midia"]["retencao_h"]
        c["integracao"]["textos"]["midia"] = "velho"
        del c["integracao"]["workflows_sub"]["interpretar_midia"]
        e = " ".join(vr.verificar(c, ""))
        for t in ("midia.retencao_h ausente", "textos.midia foi substituido", "workflows_sub.interpretar_midia ausente"):
            self.assertIn(t, e)

    def test_workflows_de_midia_sem_execucao_salva(self):  # 6.2.3
        self.assertEqual(vr.verificar_workflows(RAIZ), [])

    def test_lock_e_paths(self):
        ok = {"integracao": cfg("bv:teste:", "barbearia_vila_teste", lock={"ttl_s": 120, "espera_s": 3, "tentativas": 45},
                                webhook={"path": "a"}),
              "producao": cfg("bv:prod:", "barbearia_vila", webhook={"path": ""})}
        self.assertEqual(vr.verificar(ok, ""), [])
        ruim = {"integracao": cfg("bv:teste:", "barbearia_vila_teste", lock={"ttl_s": 120, "espera_s": 3, "tentativas": 10},
                                  webhook={"path": "a"}),
                "producao": cfg("bv:prod:", "barbearia_vila", webhook={"path": "a"})}
        e = " ".join(vr.verificar(ruim, ""))
        self.assertIn("lock.espera_s", e)
        self.assertIn("webhook.path", e)
        # turno maior que a posse do contato: resposta em dobro (revisao de 17/11)
        lk = {"ttl_s": 150, "espera_s": 3, "tentativas": 50}
        for turno, erro in ((140, False), (150, True), (300, True)):
            c = {"integracao": cfg("bv:teste:", "barbearia_vila_teste", lock=lk, execucao={"timeout_s": 300, "turno_timeout_s": turno}, webhook={"path": "a"}),
                 "producao": cfg("bv:prod:", "barbearia_vila", webhook={"path": ""})}
            self.assertEqual("execucao.turno_timeout_s" in " ".join(vr.verificar(c, "")), erro, turno)

    def test_prefixo_nao_disjunto(self):
        c = {"integracao": cfg("bv:teste:", "barbearia_vila_teste"), "producao": cfg("bv:", "barbearia_vila")}
        self.assertTrue(any("disjuntos" in e for e in vr.verificar(c, "")))

    def test_prefixo_sem_dois_pontos_e_db_reservado(self):
        c = {"integracao": cfg("bv:teste", "barbearia_vila_teste", db=1)}
        e = " ".join(vr.verificar(c, ""))
        self.assertIn("terminar em ':'", e)
        self.assertIn("reservado", e)

    def test_banco_errado(self):
        self.assertTrue(vr.verificar({"integracao": cfg("bv:teste:", "barbearia_vila")}, ""))

    def test_id_fora_do_infra(self):
        c = {"integracao": cfg("bv:teste:", "barbearia_vila_teste", workflows={"w": "abc123"})}
        self.assertTrue(any("abc123" not in e and "ausente" in e for e in vr.verificar(c, "")))
        self.assertEqual(vr.verificar(c, "id abc123"), [])

    def test_chave_com_nome_de_segredo(self):
        c = {"integracao": cfg("bv:teste:", "barbearia_vila_teste", api_key="x")}
        self.assertTrue(any("segredo" in e for e in vr.verificar(c, "")))

    def test_segredo_plantado_detectado(self):
        import tempfile
        with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False) as f:
            f.write("ok\nPASSWORD=" + "abcdefghijklmnopqrstuvwx\n")  # concatenado para o varredor nao acusar o proprio fixture
            f.write("POSTGRES_PASSWORD_FILE: /run/secrets/" + "bv_pg_n8n_password\n")  # caminho de docker secret: nao acusa
        try:
            achados = vs.varrer([f.name])
        finally:
            os.unlink(f.name)
        self.assertEqual(len(achados), 1)
        self.assertTrue(achados[0].endswith(":2: possivel atribuicao de segredo"))
        self.assertNotIn("abcdefgh", achados[0])


if __name__ == "__main__":
    unittest.main()
