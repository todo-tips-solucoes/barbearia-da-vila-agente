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
        for _ in range(60):
            if subprocess.run(["docker", "exec", cls.nome, "pg_isready", "-U", "postgres", "-d", "t"], capture_output=True).returncode == 0 and \
               subprocess.run(["docker", "exec", cls.nome, "psql", "-U", "postgres", "-d", "t", "-Atc", "select 1"], capture_output=True).returncode == 0:
                break
            subprocess.run(["sleep", "1"])
        for f in sorted(glob.glob(os.path.join(RAIZ, "db", "migrations", "*.sql"))):
            cls.sql(open(f, encoding="utf-8").read())

    @classmethod
    def tearDownClass(cls):
        subprocess.run(["docker", "stop", cls.nome], capture_output=True)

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

    def cliente(self, tel, fila, flag):
        self.run_q("bv-recepcao", "Upsert contato", [tel, 1, None, fila, H, flag])

    def equipe(self, tel, id_, flag, aparelho=False, texto="oi da equipe"):
        return self.run_q("bv-recepcao", "Registrar equipe", [tel, H, id_, texto, 9, flag, aparelho])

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
        self.assertEqual(self.estado("551"), f"{H}|equipe")
        self.cliente("551", A, True)  # o chamado segue na fila do agente no evento do cliente
        self.assertEqual(self.estado("551"), f"{H}|cliente")
        self.cliente("551", A, False)  # chave desligada: como antes
        self.assertEqual(self.estado("551"), f"{A}|-")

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
        self.equipe("553", "a4", True, False)  # painel (gente) logo depois do cliente conta
        self.assertEqual(self.estado("553"), f"{H}|equipe")

    def test_equipe_que_fala_primeiro_cria_o_contato_so_com_a_chave(self):
        self.equipe("554", "a5", True, True)
        self.assertEqual(self.estado("554"), f"{H}|equipe")
        self.equipe("555", "a6", False)
        self.assertEqual(self.sql("SELECT count(*) FROM contatos WHERE telefone='555'"), "0")

    def test_eco_do_proprio_agente_nao_conta(self):
        self.cliente("556", A, True)
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo) SELECT id,'out-1','saida','texto','eco' FROM contatos WHERE telefone='556'")
        self.equipe("556", "a7", True, False, "eco")
        self.assertEqual(self.estado("556"), f"{A}|-")

    def test_vigia_vazao_com_cinco_segurados(self):
        for i in range(1, 8):
            self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('56{i}',{100 + i},{H},'cliente',now()-interval '{70 + i} min')")
        self.sql("INSERT INTO handoffs(contato_id,motivo) SELECT id,'x' FROM contatos WHERE telefone IN ('566','567')")
        def rodada(flag):
            out = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, flag])
            return [l.split("|")[1] for l in out.splitlines()]
        com = rodada(True)  # os 5 segurados sem transferencia saem juntos; so 1 dos 2 com transferencia aberta (vira turno do agente)
        self.assertEqual(len(com), 6)
        self.assertEqual(len({"566", "567"} & set(self.sql(f"SELECT telefone FROM contatos WHERE ticket_id IN ({','.join(com)})").split())), 1)
        self.assertEqual(len(rodada(False)), 1)  # chave desligada: 1 por rodada para quem tem o cliente por ultimo, como antes

    def test_encerramento_so_devolve_retorno_de_transferencia_aberta(self):
        for flag, esperado in ((True, ["572"]), (False, ["571", "572"])):
            self.sql("TRUNCATE contatos CASCADE;")
            for t in ("571", "572"):
                self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('{t}',1,{H},'cliente',now())")
            self.sql("INSERT INTO handoffs(contato_id,motivo) SELECT id,'x' FROM contatos WHERE telefone='572'")
            achados = []
            for t in ("571", "572"):
                cid = int(self.sql(f"SELECT id FROM contatos WHERE telefone='{t}'"))
                if self.run_q("bv-vigia", "Gravar encerramento", [cid, 200, "cliente", H, False, "[]", flag]).count("|") >= 2:
                    achados.append(t)
            self.assertEqual(achados, esperado, flag)


if __name__ == "__main__":
    unittest.main()
