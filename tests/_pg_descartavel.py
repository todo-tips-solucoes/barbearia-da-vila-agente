"""Base dos testes de SQL contra um Postgres descartavel (docker, imagem local postgres:17.10): o container nasce e morre na classe.
Sem docker ou sem a imagem os testes sao pulados. Nao toca em TESTE, PROD nem em rede."""
import glob, json, os, subprocess, unittest, uuid

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = "postgres:17.10"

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
class PgDescartavel(unittest.TestCase):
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

