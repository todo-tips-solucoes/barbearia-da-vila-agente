"""P9 (D13, 2026-12-10): as consultas do silencio por mensagem contra um Postgres descartavel (docker, imagem local postgres:17.10).
Sem docker ou sem a imagem o teste e pulado. Nao toca em TESTE, PROD nem em rede: o container nasce e morre aqui."""
import glob, json, os, subprocess, unittest, uuid

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = "postgres:17.10"
H, A = 106, 107  # fila humana e fila do agente


def _tem_imagem():
    try:
        return subprocess.run(["docker", "image", "inspect", IMG], capture_output=True).returncode == 0
    except OSError:
        return False


def _lit(v):
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"


@unittest.skipUnless(_tem_imagem(), "docker com " + IMG + " indisponivel")
class SilencioPorMensagem(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nome = "bvp9-" + uuid.uuid4().hex[:8]
        subprocess.run(["docker", "run", "-d", "--rm", "--name", cls.nome, "-e", "POSTGRES_PASSWORD=x", "-e", "POSTGRES_DB=t", IMG], check=True, capture_output=True)
        cls.addClassCleanup(subprocess.run, ["docker", "stop", cls.nome], capture_output=True)  # morre mesmo se a migracao falhar
        # pela rede: o servidor provisorio do init da imagem so escuta o socket e cai antes do definitivo (1 em 4 rodadas falhava)
        for _ in range(60):
            if subprocess.run(["docker", "exec", cls.nome, "psql", "-h", "127.0.0.1", "-U", "postgres", "-d", "t", "-Atc", "select 1"], capture_output=True).returncode == 0:
                break
            subprocess.run(["sleep", "1"])
        for f in sorted(glob.glob(os.path.join(RAIZ, "db", "migrations", "*.sql"))):
            cls.sql(open(f, encoding="utf-8").read())

    @classmethod
    def sql(cls, s):
        r = subprocess.run(["docker", "exec", "-i", cls.nome, "psql", "-U", "postgres", "-d", "t", "-At", "-F", "|", "-v", "ON_ERROR_STOP=1", "-q"], input=s, capture_output=True, text=True)
        if r.returncode:
            raise AssertionError(r.stderr[:800])
        return r.stdout.strip()

    def no(self, wf, nome):
        with open(os.path.join(RAIZ, "workflows", wf + ".json"), encoding="utf-8") as f:
            w = json.load(f)
        return next(n for n in w["nodes"] if n["name"] == nome)["parameters"]["query"]

    def run_q(self, wf, nome, args):
        return self.sql(f"PREPARE q AS {self.no(wf, nome)}; EXECUTE q({','.join(_lit(a) for a in args)}); DEALLOCATE q;")

    def cliente(self, tel, fila, flag, toque=None):
        self.run_q("bv-recepcao", "Upsert contato", [tel, 1, None, fila, H, flag, 60, toque])

    def equipe(self, tel, id_, flag, aparelho=False, texto="oi da equipe", fora=None):
        # fora: o evento veio fora da fila humana (bvEquipe `fora`); por padrao acompanha o aparelho
        return self.run_q("bv-recepcao", "Registrar equipe", [tel, H, id_, texto, 9, flag, aparelho, aparelho if fora is None else fora])

    def estado(self, tel):
        return self.sql(f"SELECT coalesce(fila_id::text,'-'), coalesce(fila_ultima_de,'-') FROM contatos WHERE telefone='{tel}'")

    def setUp(self):
        self.sql("TRUNCATE contatos CASCADE;")

    def entrada(self, tel, id_, antes="0 s"):
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'{id_}','entrada','texto','oi',now()-interval '{antes}' FROM contatos WHERE telefone='{tel}'")

    def test_equipe_segura_o_contato_e_o_cliente_nao_desfaz(self):
        self.cliente("551", A, True)
        self.entrada("551", "in-1", "30 s")
        self.equipe("551", "a1", True, True)
        self.assertEqual(self.estado("551"), f"{H}|fala")
        self.cliente("551", A, True)  # o chamado segue na fila do agente no evento do cliente
        self.assertEqual(self.estado("551"), f"{H}|fala")
        self.cliente("551", A, False)  # chave desligada: como antes
        self.assertEqual(self.estado("551"), f"{A}|-")

    def test_marca_vence_com_o_prazo_e_chamado_que_volta_da_fila_humana_real(self):
        self.cliente("558", A, True)
        self.sql("UPDATE contatos SET fila_id = %d, fila_ultima_de = 'fala', fila_interacao_em = now() WHERE telefone='558'" % H)
        self.cliente("558", A, True)  # fala do aparelho dentro do prazo (60 min): segura
        self.assertEqual(self.estado("558"), f"{H}|fala")
        self.sql("UPDATE contatos SET fila_interacao_em = now() - interval '61 minutes' WHERE telefone='558'")
        self.cliente("558", A, True)  # marca vencida (e contato sem ticket no vigia): libera o agente
        self.assertEqual(self.estado("558"), f"{A}|-")

    def test_devolucao_explicita_da_fila_humana_real_libera_na_hora(self):
        # R28: a equipe respondeu na fila humana (evento da fila, nao fala fora dela) e o chamado volta a fila do agente
        self.cliente("580", H, True)
        self.equipe("580", "d1", True, False)  # fala na fila humana: marca de fila real
        self.assertEqual(self.estado("580"), f"{H}|equipe")
        self.cliente("580", A, True)
        self.assertEqual(self.estado("580"), f"{A}|-")
        # fila real -> devolucao -> fala do aparelho fora da fila: marca da fala, o cliente na fila do agente segue segurado
        self.cliente("581", H, True)
        self.equipe("581", "d2", True, False)
        self.cliente("581", A, True)
        self.assertEqual(self.estado("581"), f"{A}|-")
        self.equipe("581", "d2b", True, False, texto="outra fala", fora=True)
        self.assertEqual(self.estado("581"), f"{H}|fala")
        self.cliente("581", A, True)
        self.assertEqual(self.estado("581"), f"{H}|fala")
        # chamado assumido (fila do agente no evento, mas fila humana para o codigo: fora=False) -> devolucao libera
        self.cliente("583", A, True)
        self.equipe("583", "d4", True, True, fora=False)
        self.assertEqual(self.estado("583"), f"{H}|equipe")
        self.cliente("583", A, True)
        self.assertEqual(self.estado("583"), f"{A}|-")
        # fila real que o cliente reabre na fila humana vence a fala
        self.cliente("582", A, True)
        self.equipe("582", "d3", True, True)
        self.assertEqual(self.estado("582"), f"{H}|fala")
        self.cliente("582", H, True)
        self.assertEqual(self.estado("582"), f"{H}|cliente")
        self.cliente("582", A, True)
        self.assertEqual(self.estado("582"), f"{A}|-")

    def lista_do_sistema(self, tel, itens):
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,lista) SELECT id,'lst-{tel}','saida','lista','oi',{_lit(json.dumps(itens))}::jsonb FROM contatos WHERE telefone='{tel}'")

    def test_toque_em_lista_do_sistema_passa_e_solta_a_marca(self):
        itens = [{"id": "1", "rotulo": "Remarcar"}, {"id": "2", "rotulo": "Cancelar mesmo"}]
        for tel, toque in (("590", "Remarcar"), ("591", "Cancelar mesmo")):
            self.cliente(tel, A, True)
            self.lista_do_sistema(tel, itens)
            self.equipe(tel, "t" + tel, True, True)
            self.assertEqual(self.estado(tel), f"{H}|fala")
            self.cliente(tel, A, True, "texto livre")  # texto sem ser titulo (a recepcao manda null): segue segurado
            self.cliente(tel, A, True)
            self.assertEqual(self.estado(tel), f"{H}|fala")
            self.cliente(tel, A, True, toque)  # toque no titulo da ultima lista: libera
            self.assertEqual(self.estado(tel), f"{A}|-")
        # titulo que nao esta na ultima lista enviada ao contato nao solta
        self.cliente("592", A, True)
        self.lista_do_sistema("592", [{"id": "x", "rotulo": "Agendar horário"}])
        self.equipe("592", "t592", True, True)
        self.cliente("592", A, True, "Remarcar")
        self.assertEqual(self.estado("592"), f"{H}|fala")

    def test_aparelho_ate_5_s_com_contato_ja_segurado_conta(self):
        self.cliente("559", A, True)
        self.equipe("559", "b1", True, True)  # segura (sem entrada recente)
        self.entrada("559", "in-9")
        self.equipe("559", "b2", True, True, "outra fala")  # o contato ja esta na fila humana: nao e ausencia
        self.assertEqual(self.sql("SELECT count(*) FROM mensagens WHERE mensagem_id_canal = 'equipe-b2'"), "1")

    def test_fala_da_equipe_sem_texto_renova_a_fila_humana_com_a_chave(self):
        self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('560',1,{H},'cliente',now()-interval '30 minutes')")
        self.run_q("bv-recepcao", "Registrar equipe", ["560", H, None, None, 9, True, False, False])
        self.assertEqual(self.estado("560"), f"{H}|equipe")
        self.assertEqual(self.sql("SELECT fila_interacao_em > now() - interval '1 minute' FROM contatos WHERE telefone='560'"), "t")

    def test_evento_repetido_nao_renova_a_fila(self):
        self.cliente("552", A, True)
        self.equipe("552", "a2", True)
        self.sql("UPDATE contatos SET fila_interacao_em = now() - interval '2 hours' WHERE telefone='552'")
        self.equipe("552", "a2", True)  # mesmo id: a mensagem nao entra, a fila nao e marcada
        self.assertEqual(self.sql("SELECT fila_interacao_em < now() - interval '1 hour' FROM contatos WHERE telefone='552'"), "t")

    def test_ausencia_do_aparelho_ate_5_s_nao_segura(self):
        self.cliente("553", A, True)
        self.entrada("553", "in-3")
        self.equipe("553", "a3", True, True)
        self.assertEqual(self.estado("553"), f"{A}|-")
        self.assertEqual(self.sql("SELECT count(*) FROM mensagens WHERE mensagem_id_canal = 'equipe-a3'"), "0")
        self.assertEqual(self.sql("SELECT tipo || '|' || motivo FROM falhas_recepcao"), "gravacao|ausencia_por_tempo")
        self.equipe("553", "a4", True, False, fora=True)  # painel (gente) logo depois do cliente conta
        self.assertEqual(self.estado("553"), f"{H}|fala")

    def test_equipe_que_fala_primeiro_cria_o_contato_so_com_a_chave(self):
        self.equipe("554", "a5", True, True)
        self.assertEqual(self.estado("554"), f"{H}|fala")
        self.equipe("555", "a6", False)
        self.assertEqual(self.sql("SELECT count(*) FROM contatos WHERE telefone='555'"), "0")

    def test_eco_do_proprio_agente_nao_conta(self):
        self.cliente("556", A, True)
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo) SELECT id,'out-1','saida','texto','eco' FROM contatos WHERE telefone='556'")
        self.equipe("556", "a7", True, False, "eco")
        self.assertEqual(self.estado("556"), f"{A}|-")

    def test_vigia_solta_contato_segurado_com_marca_fala_calado(self):
        self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('591',591,{H},'fala',now()-interval '70 min')")
        self.sql("INSERT INTO handoffs(contato_id,motivo) SELECT id,'x' FROM contatos WHERE telefone='591'")
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-f1','saida','texto','oi',now()-interval '80 min' FROM contatos")
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'in-f1','entrada','texto','oi',now()-interval '75 min' FROM contatos")
        l = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True]).split("|")
        self.assertEqual(l[5], "f")  # marca fala nunca vira turno de retorno

    def test_vigia_vazao_com_cinco_segurados(self):
        for i in range(1, 8):
            self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('56{i}',{100 + i},{H},'cliente',now()-interval '{70 + i} min')")
        self.sql("INSERT INTO handoffs(contato_id,motivo) SELECT id,'x' FROM contatos WHERE telefone IN ('566','567')")
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-v'||id,'saida','texto','oi',now()-interval '80 min' FROM contatos")
        def rodada(flag):
            out = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, flag])
            return [l.split("|")[1] for l in out.splitlines()]
        com = rodada(True)  # os 5 segurados sem transferencia saem juntos; so 1 dos 2 com transferencia aberta (vira turno do agente)
        self.assertEqual(len(com), 6)
        self.assertEqual(len({"566", "567"} & set(self.sql(f"SELECT telefone FROM contatos WHERE ticket_id IN ({','.join(com)})").split())), 1)
        self.assertEqual(len(rodada(False)), 1)  # chave desligada: 1 por rodada para quem tem o cliente por ultimo, como antes

    def test_retorna_so_com_transferencia_aberta_ou_equipe_que_nunca_falou(self):
        for t, hf, fala, retorna in (("571", False, True, False), ("572", True, True, True), ("573", False, False, True)):
            self.sql("TRUNCATE contatos CASCADE;")  # um por vez: 1 retorno por rodada
            self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('{t}',{t},{H},'cliente',now()-interval '70 min')")
            if hf:
                self.sql(f"INSERT INTO handoffs(contato_id,motivo) SELECT id,'x' FROM contatos WHERE telefone='{t}'")
            if fala:
                self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-r{t}','saida','texto','oi',now()-interval '80 min' FROM contatos WHERE telefone='{t}'")
            l = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True]).split("|")
            self.assertEqual(l[5], "t" if retorna else "f", t)
            r = self.run_q("bv-vigia", "Gravar encerramento", [int(l[0]), 200, "cliente", H, False, "[]", retorna])  # mesmo retorna
            self.assertEqual(bool(r), retorna, t)


    # M14 (10/12): barbeiro que so a equipe agenda nao volta ao agente; a equipe e reavisada uma vez
    def parado(self, t, motivo, ultima="cliente", mins=70, hmin=90, equipe=None, texto="oi, tudo certo"):
        self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('{t}',{t},{H},'{ultima}',now()-interval '{mins} min')")
        self.sql(f"INSERT INTO handoffs(contato_id,motivo,iniciado_em) SELECT id,'{motivo}',now()-interval '{hmin} min' FROM contatos WHERE telefone='{t}'")
        if equipe:
            self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-m{t}','saida','texto','{texto}',now()-interval '{equipe} min' FROM contatos WHERE telefone='{t}'")

    def vigia(self, flag=True):
        return [l.split("|") for l in self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, flag]).splitlines()]

    def test_vigia_barbeiro_da_equipe_fica_e_reavisa_ate_a_equipe_responder(self):
        for flag in (True, False):
            for motivo, equipe, texto, esperado in (
                ("barbeiro_humano", None, "", ("f", "t")),           # sem fala da equipe: fica e reavisa
                ("barbeiro_humano", 100, "oi", ("f", "t")),          # fala anterior ao handoff nao conta
                ("barbeiro_humano", 80, "vou verificar", ("f", "t")),  # promessa pendente nao e resposta
                ("barbeiro_humano", 80, "oi, tudo certo", ("t", "f")),  # equipe respondeu depois do handoff: volta como hoje
                ("nao_resolvi", None, "", ("t", "f")),               # outro motivo: volta como hoje
            ):
                self.sql("TRUNCATE contatos CASCADE;")
                self.parado("5500000000901", motivo, equipe=equipe, texto=texto)
                l = self.vigia(flag)
                self.assertEqual(len(l), 1, (motivo, equipe, flag))
                self.assertEqual((l[0][5], l[0][6]), esperado, (motivo, equipe, flag))

    def test_vigia_barbeiro_da_equipe_ja_reavisado_ou_no_prazo_nao_aparece_e_equipe_por_ultimo_encerra(self):
        self.parado("5500000000901", "barbeiro_humano_reavisado")
        self.parado("5500000000902", "barbeiro_humano", mins=30, hmin=40)  # dentro do prazo
        self.assertEqual(self.vigia(), [])
        self.sql("TRUNCATE contatos CASCADE;")
        self.parado("5500000000903", "barbeiro_humano", ultima="equipe", equipe=76)
        self.assertEqual([(l[5], l[6]) for l in self.vigia()], [("f", "f")])  # encerra calado, sem reaviso

    def test_marcar_reaviso_vale_uma_vez_e_a_conversa_segue_na_fila_humana(self):
        self.parado("5500000000901", "barbeiro_humano")
        self.sql("UPDATE contatos SET fila_ultima_de='cliente' WHERE telefone='5500000000901'")
        cid = int(self.sql("SELECT id FROM contatos WHERE telefone='5500000000901'"))
        a = self.run_q("bv-vigia", "Marcar reaviso", [cid]).split("|")
        self.assertEqual((a[0], a[1], a[3]), (str(cid), "5500000000901", "t"))
        self.assertEqual(self.run_q("bv-vigia", "Marcar reaviso", [cid]), "")  # rodada sobreposta: nao avisa de novo
        self.assertEqual(self.vigia(), [])  # nao encerra, nao volta, nao reavisa
        self.assertEqual(self.sql("SELECT situacao, motivo, (SELECT fila_id FROM contatos WHERE id=contato_id) FROM handoffs"), f"aberto|barbeiro_humano_reavisado|{H}")

    def test_vigia_reavisos_nao_ocupam_a_vaga_de_retorno(self):
        for flag in (True, False):
            self.sql("TRUNCATE contatos CASCADE;")
            for i in range(1, 7):
                self.parado(f"550000000090{i}", "barbeiro_humano", mins=70 + i)  # 6 parados: 5 por rodada
            self.parado("5500000000910", "nao_resolvi", mins=90)
            l = self.vigia(flag)
            self.assertEqual(sorted((x[5], x[6]) for x in l), [("f", "t")] * 5 + [("t", "f")], flag)


if __name__ == "__main__":
    unittest.main()
