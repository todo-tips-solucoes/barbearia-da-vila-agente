import importlib.util, unittest
_s = importlib.util.spec_from_file_location("gerar_carga_visitas", "scripts/gerar-carga-visitas.py")
gc = importlib.util.module_from_spec(_s)
_s.loader.exec_module(gc)


class CargaVisitas(unittest.TestCase):
    def test_autoteste(self):
        # ultima visita por celular, equipe, --desde, --excluir, contato gemeo, SQL, simulacao do plano e a trava da copia do no `Reivindicar convite`
        gc.autoteste()


if __name__ == "__main__":
    unittest.main()
