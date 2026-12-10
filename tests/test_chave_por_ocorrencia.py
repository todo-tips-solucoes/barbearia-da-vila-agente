"""M17 (migracao 0022): as consultas da chave por ocorrencia contra um Postgres descartavel (docker, imagem local postgres:17.10).
Sem docker ou sem a imagem o teste e pulado. Nao toca em TESTE, PROD nem em rede: o container nasce e morre aqui.
Telefones ficticios (+55 11 0000-xxxx)."""
import glob, json, os, pathlib, subprocess, unittest, uuid

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = "postgres:17.10"
I1, I2, I3 = "2099-10-21T14:00:00", "2099-10-24T14:00:00", "2099-10-28T14:00:00"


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
    if isinstance(v, (list, dict)):
        v = json.dumps(v)
    return str(v) if isinstance(v, (int, float)) else "'" + str(v).replace("'", "''") + "'"


@unittest.skipUnless(_tem_imagem(), "docker com " + IMG + " indisponivel")
class ChavePorOcorrencia(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.nome = "bvm17-" + uuid.uuid4().hex[:8]
        subprocess.run(["docker", "run", "-d", "--rm", "--name", cls.nome, "-e", "POSTGRES_PASSWORD=x", "-e", "POSTGRES_DB=t", IMG], check=True, capture_output=True)
        cls.addClassCleanup(subprocess.run, ["docker", "stop", cls.nome], capture_output=True)
        for _ in range(60):  # pela rede: o servidor provisorio do init so escuta o socket
            if subprocess.run(["docker", "exec", cls.nome, "psql", "-h", "127.0.0.1", "-U", "postgres", "-d", "t", "-Atc", "select 1"], capture_output=True).returncode == 0:
                break
            subprocess.run(["sleep", "1"])
        cls.migs = sorted(glob.glob(os.path.join(RAIZ, "db", "migrations", "*.sql")))
        cls.nova = [f for f in cls.migs if os.path.basename(f).startswith("0022")][0]
        cls.sql("CREATE DATABASE pre;", "postgres")  # banco que fica na versao anterior (0001 a 0021) para ensaiar a 0022 sobre linhas existentes
        for f in cls.migs:
            sql = pathlib.Path(f).read_text(encoding="utf-8")
            if f != cls.nova:
                cls.sql(sql, "pre")
            cls.sql(sql)

    @classmethod
    def sql(cls, s, db="t"):
        r = subprocess.run(["docker", "exec", "-i", cls.nome, "psql", "-U", "postgres", "-d", db, "-At", "-F", "|", "-v", "ON_ERROR_STOP=1", "-q"], input=s, capture_output=True, text=True)
        if r.returncode:
            raise AssertionError(r.stderr[:800])
        return r.stdout.strip()

    def no(self, wf, nome):
        with open(os.path.join(RAIZ, "workflows", wf + ".json"), encoding="utf-8") as f:
            w = json.load(f)
        return next(n for n in w["nodes"] if n["name"] == nome)["parameters"]["query"]

    def run_q(self, wf, nome, args):
        return self.sql(f"PREPARE q AS {self.no(wf, nome)}; EXECUTE q({','.join(_lit(a) for a in args)}); DEALLOCATE q;")

    def setUp(self):
        self.sql("TRUNCATE contatos RESTART IDENTITY CASCADE;")
        self.sql("INSERT INTO contatos (telefone) VALUES ('5511900000001');")

    def pend(self, id_="S", tipo=None):
        c = f" AND tipo = '{tipo}'" if tipo else ""
        return self.sql(f"SELECT to_char(inicio,'YYYY-MM-DD\"T\"HH24:MI:SS') FROM mensagens_agendadas WHERE graces_agendamento_id = '{id_}' AND situacao = 'pendente'{c} ORDER BY inicio")

    def linha(self, ini, tipo="lembrete_dia", id_="S"):
        return {"contato_id": 1, "tipo": tipo, "previsto_para": ini.replace("T14", "T12") + "Z", "idAgenda": id_, "idProfissional": "p", "inicio": ini, "dados": {}}

    def aplicar(self, cancelar, criar):
        self.run_q("bv-mensagens", "Aplicar", [cancelar, criar, [], []])

    # a) migracao sobre linhas existentes, duas vezes
    def test_migracao_idempotente_e_so_troca_o_indice(self):
        pre = lambda q: self.sql(q, "pre")
        pre("INSERT INTO contatos (telefone) VALUES ('5511900000001');")
        pre("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio) VALUES "
            "(1,'lembrete_dia',now(),'A','pendente','2099-10-21 14:00'),"
            "(1,'lembrete_dia',now(),'B','cancelada','2099-10-21 14:00'),(1,'lembrete_dia',now(),'N','pendente',NULL);")
        pre("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, enviada_em) VALUES (1,'lembrete_hora',now(),'A','enviada','2099-10-21 14:00',now());")
        antes = pre("SELECT id, tipo, situacao, inicio FROM mensagens_agendadas ORDER BY id")
        sql = pathlib.Path(self.nova).read_text(encoding="utf-8")
        pre(sql)
        pre(sql)
        self.assertEqual(pre("SELECT id, tipo, situacao, inicio FROM mensagens_agendadas ORDER BY id"), antes)
        idx = pre("SELECT indexname FROM pg_indexes WHERE tablename = 'mensagens_agendadas' AND indexname LIKE 'mensagens_agendadas_pendente_%' ORDER BY 1")
        self.assertEqual(idx, "mensagens_agendadas_pendente_ocorrencia_idx")

    # g) inicio nulo continua colidindo
    def test_pendente_duplicada_sem_inicio_e_recusada(self):
        self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao) VALUES (1,'lembrete_dia',now(),'N','pendente');")
        with self.assertRaises(AssertionError):
            self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao) VALUES (1,'lembrete_dia',now(),'N','pendente');")

    # b) Aplicar: a serie gera uma linha por ocorrencia e a repeticao nao duplica
    def test_aplicar_serie_e_reagendada(self):
        criar = [self.linha(I1), self.linha(I2), self.linha(I1, "lembrete_hora"), self.linha(I2, "lembrete_hora")]
        self.aplicar([], criar)
        self.aplicar([], criar)
        self.assertEqual(self.sql("SELECT count(*) FROM mensagens_agendadas WHERE situacao = 'pendente'"), "4")
        # horario mudou: a antiga e cancelada e a nova nasce na mesma instrucao
        self.sql("TRUNCATE mensagens_agendadas;")
        self.aplicar([], [self.linha(I1)])
        vid = self.sql("SELECT id FROM mensagens_agendadas")
        self.aplicar([{"id": int(vid), "motivo": "reagendada"}], [self.linha(I3)])
        self.assertEqual(self.sql("SELECT situacao || ':' || coalesce(motivo,'') FROM mensagens_agendadas ORDER BY id"), "cancelada:reagendada\npendente:")
        self.assertEqual(self.pend(), I3)

    # ida e volta: remarcar e voltar ao horario original deixa o lembrete pendente (Aplicar e Persistir)
    def test_ida_e_volta_recria_o_lembrete(self):
        self.aplicar([], [self.linha(I1)])
        v = int(self.sql("SELECT id FROM mensagens_agendadas"))
        self.aplicar([{"id": v, "motivo": "reagendada"}], [self.linha(I2)])
        v2 = int(self.sql("SELECT id FROM mensagens_agendadas WHERE situacao = 'pendente'"))
        self.aplicar([{"id": v2, "motivo": "reagendada"}], [self.linha(I1)])
        self.assertEqual(self.pend(), I1)
        self.persistir([self.linha(I2)], [{"idAgenda": "S", "motivo": "reagendada", "inicio": I1}])
        self.persistir([self.linha(I1)], [{"idAgenda": "S", "motivo": "reagendada", "inicio": I2}])
        self.assertEqual(self.pend(), I1)

    def persistir(self, linhas, cancelar):
        self.run_q("sub/bv-graces", "Persistir", [1, None, None, None, None, None, "", None, None, None, None, None, None, None, linhas, cancelar, None, None])

    # c) Persistir: cancelar uma ocorrencia da serie nao apaga as outras; reagendar deixa uma so
    def test_persistir_por_ocorrencia(self):
        self.aplicar([], [self.linha(I1), self.linha(I2)])
        self.persistir([], [{"idAgenda": "S", "motivo": "cancelada_agente", "inicio": I1}])
        self.assertEqual(self.pend(), I2)
        self.persistir([self.linha(I3)], [{"idAgenda": "S", "motivo": "reagendada", "inicio": I2}])
        self.assertEqual(self.pend(), I3)
        self.persistir([], [{"idAgenda": "S", "motivo": "cancelada_agente"}])  # proposta antiga, sem inicio: por idAgenda
        self.assertEqual(self.pend(), "")
        # o mesmo agendamento escrito de novo no mesmo horario: o upsert substitui, sem cancelar nem duplicar
        self.persistir([self.linha(I1, id_="U")], [])
        self.persistir([self.linha(I1, id_="U")], [{"idAgenda": "U", "motivo": "reagendada", "inicio": I1}])
        self.assertEqual(self.pend("U"), I1)

    # d) Irmas: a recusa cancela so o lembrete_hora daquela ocorrencia
    def test_irmas_cancela_so_a_hora_da_ocorrencia(self):
        self.aplicar([], [self.linha(I1), self.linha("2099-10-21T14:30:00", id_="T"), self.linha("2099-10-21T14:30:00", "lembrete_hora", "T"),
                          self.linha(I2, "lembrete_hora", "T")])
        a = self.sql("SELECT id FROM mensagens_agendadas WHERE graces_agendamento_id = 'S'")
        self.run_q("sub/bv-confirmacao", "Irmas", [int(a), True, "recusada", 120, ""])
        self.assertEqual(self.pend("T", "lembrete_hora"), I2)  # a de 14:30 saiu; a outra ocorrencia da serie ficou

    # e) Ler estado: celular sem o 9 achado, primeiro quem falou por ultimo
    def test_ler_estado_nono_digito_e_ordem(self):
        self.sql("INSERT INTO contatos (telefone) VALUES ('551100000002'),('5511900000002'),('5511900000003');")
        self.sql("INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo, criado_em) "
                 "SELECT id, 'm' || id, 'entrada', 'texto', 'oi', now() FROM contatos WHERE telefone = '551100000002';")
        out = self.run_q("bv-mensagens", "Ler estado", ["2099-10-20", ["5511900000002"]]).rsplit("|", 1)[-1]
        tels = [c["telefone"] for c in json.loads(out)]
        self.assertEqual(tels, ["551100000002", "5511900000002"])  # o de 12 digitos falou por ultimo; o outro numero nao vem
        self.assertEqual(json.loads(self.run_q("bv-mensagens", "Ler estado", ["2099-10-20", ["551100"]]).rsplit("|", 1)[-1]), [])

    # f) Reivindicar convite: o gemeo que pediu para parar ou recebeu convite recente vem em `gemeos`
    def reivindicar(self):
        self.sql("DELETE FROM mensagens_agendadas WHERE contato_id = 1;")  # a visita do candidato (1); as linhas do gemeo (2) ficam
        self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio) "
                 "VALUES (1,'lembrete_dia',now(),'V','pendente', now() - interval '40 days');")
        args = [True, "1,2,3,4,5,6,7", "00:00", "23:59", 30, 3, 30, 60, 106, "", 0, "30", ""]
        return self.run_q("bv-mensagens", "Reivindicar convite", args)

    def test_reivindicar_convite_traz_os_gemeos(self):
        self.sql("INSERT INTO contatos (telefone) VALUES ('551100000001');")  # gemeo do 1 (5511900000001), sem o 9
        self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, motivo, enviada_em) "
                 "VALUES (2,'convite_volta',now(),'convite:2:x','enviada', now() - interval '2 days','parou', now() - interval '2 days');")
        self.assertIn('["551100000001"]', self.reivindicar())
        self.sql("TRUNCATE mensagens_agendadas;")
        self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, motivo) "
                 "VALUES (2,'convite_volta',now(),'convite:2:x','cancelada', now() - interval '2 days','gemeo');")  # cancelado como gemeo nao conta
        self.assertIn("[]", self.reivindicar().rsplit("|", 1)[-1])
        self.sql("TRUNCATE mensagens_agendadas;")
        self.sql("INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, enviada_em) "
                 "VALUES (2,'convite_volta',now(),'convite:2:x','enviada', now() - interval '90 days', now() - interval '90 days');")  # fora de dias_min
        self.assertIn("[]", self.reivindicar().rsplit("|", 1)[-1])


if __name__ == "__main__":
    unittest.main()
