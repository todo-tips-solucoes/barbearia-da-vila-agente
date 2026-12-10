import re, unittest

SQL = open("db/migrations/0001_esquema_inicial.sql").read()
TABELAS = {
    "contatos": ["id", "telefone", "nome", "graces_cliente_id", "criado_em", "atualizado_em"],
    "mensagens": ["id", "contato_id", "mensagem_id_canal", "direcao", "tipo", "conteudo", "criado_em"],
    "mensagens_agendadas": ["id", "contato_id", "tipo", "previsto_para", "graces_agendamento_id",
                            "agendamento_canal_id", "situacao", "criado_em", "atualizado_em"],
    "handoffs": ["id", "contato_id", "motivo", "situacao", "iniciado_em", "encerrado_em"],
    "schema_migrations": ["versao", "nome", "sha256", "aplicada_em"],
}


def corpo(t):
    return re.search(rf"CREATE TABLE IF NOT EXISTS {t} \((.*?)\n\);", SQL, re.S).group(1)


class Esquema(unittest.TestCase):
    def test_colunas_exatas(self):
        for t, cols in TABELAS.items():
            achadas = [l.split()[0] for l in corpo(t).splitlines()
                       if l.strip() and l.split()[0] not in ("UNIQUE", "CHECK")]
            self.assertEqual(achadas, cols, t)

    def test_checks_e_fks(self):
        for trecho in ("IN ('entrada','saida')", "IN ('confirmacao','lembrete','pos_atendimento')",
                       "IN ('pendente','enviada','cancelada')", "IN ('aberto','encerrado')",
                       "(situacao = 'aberto') = (encerrado_em IS NULL)", "UNIQUE (graces_agendamento_id, tipo)"):
            self.assertIn(trecho, SQL)
        self.assertEqual(SQL.count("REFERENCES contatos(id) ON DELETE CASCADE"), 3)

    def test_auditoria_0019(self):  # item 26: fim da transferencia e itens das listas
        m = open("db/migrations/0019_auditoria.sql").read()
        self.assertIn("ALTER TABLE handoffs ADD COLUMN IF NOT EXISTS encerrado_por text CHECK (encerrado_por IN ('vigia','retorno'));", m)
        self.assertIn("ALTER TABLE mensagens ADD COLUMN IF NOT EXISTS lista jsonb;", m)

    def test_chave_por_ocorrencia_0022(self):  # M17: serie recorrente, uma linha pendente por ocorrencia
        m = open("db/migrations/0022_chave_por_ocorrencia.sql").read()
        instrucoes = [l for l in m.splitlines() if l and not l.startswith("--")]
        self.assertEqual(instrucoes, [
            "CREATE UNIQUE INDEX IF NOT EXISTS mensagens_agendadas_pendente_ocorrencia_idx ON mensagens_agendadas (graces_agendamento_id, tipo, inicio) NULLS NOT DISTINCT WHERE situacao = 'pendente';",
            "DROP INDEX IF EXISTS mensagens_agendadas_pendente_unico_idx;"])  # cria antes de derrubar; sem dados mexidos (nem UPDATE nem DELETE)

    def test_saidas_pendentes_0021(self):  # P10: resposta que falhou, guardada para o reenvio conferido
        m = open("db/migrations/0021_saidas_pendentes.sql").read()
        for t in ("CREATE TABLE IF NOT EXISTS saidas_pendentes (", "contato_id bigint NOT NULL REFERENCES contatos(id) ON DELETE CASCADE",
                  "UNIQUE (turno_id, posicao)", "IN ('pendente','reenviada','ja_entregue','vencida','descartada')",
                  "CHECK ((situacao = 'pendente') = (encerrada_em IS NULL))", "CREATE INDEX IF NOT EXISTS saidas_pendentes_situacao_idx"):
            self.assertIn(t, m)
        self.assertNotIn("DROP", m)  # so aditiva e idempotente: aplicar de novo nao muda nada

    def test_indices(self):
        for trecho in ("mensagens (contato_id, criado_em)", "mensagens_agendadas (situacao, previsto_para)",
                       "UNIQUE INDEX IF NOT EXISTS handoffs_aberto_unico_idx ON handoffs (contato_id) WHERE situacao = 'aberto'"):
            self.assertIn(trecho, SQL)
        self.assertIn("telefone text NOT NULL UNIQUE", SQL)
        self.assertIn("mensagem_id_canal text UNIQUE", SQL)

    def test_sem_campos_sensiveis(self):
        for proibido in ("email", "e_mail", "documento", "cpf", "nascimento", "endereco"):
            self.assertNotIn(proibido, SQL.lower())


M2 = open("db/migrations/0002_recepcao_buffer.sql").read()


class Migracao0002(unittest.TestCase):
    def test_colunas_indice_e_check(self):
        for c in ("processada_em timestamptz", "midia_url text", "turno_id uuid", "turno_em timestamptz"):
            self.assertIn(c, M2)
        self.assertIn("mensagens_pendentes_idx ON mensagens (contato_id, criado_em, id)", M2)
        self.assertIn("WHERE direcao = 'entrada' AND processada_em IS NULL", M2)
        self.assertIn("tipo IN ('texto','audio','imagem')", M2)

    def test_idempotente(self):
        for l in M2.splitlines():
            if l.startswith(("ALTER TABLE mensagens ADD COLUMN", "CREATE INDEX")):
                self.assertIn("IF NOT EXISTS", l)
        self.assertIn("DROP CONSTRAINT IF EXISTS", M2)
        # backfill so na primeira aplicacao, dentro do guarda de coluna inexistente
        self.assertLess(M2.index("IF NOT EXISTS (SELECT 1"), M2.index("UPDATE mensagens SET processada_em"))


M3 = open("db/migrations/0003_falhas_recepcao.sql").read()


class Migracao0003(unittest.TestCase):
    def test_tabela_sem_pii_e_idempotente(self):
        self.assertIn("CREATE TABLE IF NOT EXISTS falhas_recepcao", M3)
        for c in ("tipo", "motivo", "contato_id", "ocorrida_em"):
            self.assertIn(c, M3)
        for proibido in ("telefone", "conteudo", "token"):
            self.assertNotIn(proibido, M3.lower().split("\n", 1)[1])


M4 = open("db/migrations/0004_recepcao_robustez.sql").read()


class Migracao0004(unittest.TestCase):
    def test_check_gravacao_e_marcas(self):
        self.assertIn("DROP CONSTRAINT IF EXISTS falhas_recepcao_tipo_check", M4)
        self.assertIn("'redis_indisponivel','payload_invalido','entrega','gravacao'", M4)
        self.assertIn("CREATE TABLE IF NOT EXISTS marcas_conteudo", M4)
        self.assertIn("PRIMARY KEY (contato_id, hash_conteudo)", M4)
        self.assertIn("REFERENCES contatos(id) ON DELETE CASCADE", M4)
        self.assertIn("CREATE INDEX IF NOT EXISTS marcas_conteudo_visto_em_idx ON marcas_conteudo (visto_em)", M4)

    def test_marca_sem_texto_nem_telefone(self):
        corpo = M4.split("CREATE TABLE IF NOT EXISTS marcas_conteudo", 1)[1].split(");", 1)[0]
        for proibido in ("telefone", "texto", "conteudo ", "token"):
            self.assertNotIn(proibido, corpo.replace("hash_conteudo", ""))



M9 = open("db/migrations/0009_midia.sql").read()


class Migracao0009(unittest.TestCase):
    def test_colunas_e_checks_idempotentes(self):
        for c in ("midia_mime text", "midia_segundos integer", "midia_bytes bigint", "conteudo_derivado text", "midia_falha text"):
            self.assertIn("ADD COLUMN IF NOT EXISTS " + c, M9)
        self.assertIn("tipo IN ('texto','audio','imagem','outro')", M9)
        self.assertIn("tipo IN ('graces','chatmaster','agente','turno','midia')", M9)
        self.assertEqual(M9.count("DROP CONSTRAINT IF EXISTS"), 2)  # reaplicar nao falha
        self.assertNotIn("CREATE TABLE", M9)

M10 = open("db/migrations/0010_mensagens_agendadas.sql").read()


class Migracao0010(unittest.TestCase):
    def test_indice_parcial_situacao_e_colunas(self):
        self.assertIn("DROP CONSTRAINT IF EXISTS mensagens_agendadas_graces_agendamento_id_tipo_key", M10)
        self.assertIn("UNIQUE INDEX IF NOT EXISTS mensagens_agendadas_pendente_unico_idx ON mensagens_agendadas (graces_agendamento_id, tipo) WHERE situacao = 'pendente'", M10)
        self.assertIn("IN ('pendente','enviada','cancelada','falhou')", M10)
        self.assertIn("(situacao = 'enviada') = (enviada_em IS NOT NULL)", M10)
        self.assertIn("tipo IN ('graces','chatmaster','agente','turno','midia','mensagem')", M10)
        for c in ("graces_cliente_id text", "id_profissional text", "inicio timestamp", "dados jsonb", "tentativas smallint", "proxima_tentativa_em timestamptz",
                  "reservada_em timestamptz", "enviada_em timestamptz", "motivo text", "resposta text", "respondida_em timestamptz"):
            self.assertIn("ADD COLUMN IF NOT EXISTS " + c, M10)

    def test_idempotente(self):
        self.assertNotIn("CREATE TABLE", M10)
        for l in M10.splitlines():
            if l.startswith(("ALTER TABLE mensagens_agendadas ADD COLUMN", "CREATE")):
                self.assertRegex(l, "IF NOT EXISTS")
        self.assertEqual(M10.count("ADD CONSTRAINT"), M10.count("DROP CONSTRAINT IF EXISTS") - 1)  # a 1a DROP e do UNIQUE antigo


if __name__ == "__main__":
    unittest.main()


M6 = open("db/migrations/0006_agente.sql").read()


class Migracao0006(unittest.TestCase):
    def test_tabelas_checks_e_fks(self):
        for t in ("turnos", "conversas", "propostas", "falhas_agente"):
            self.assertIn(f"CREATE TABLE IF NOT EXISTS {t} (", M6)
        for trecho in ("IN ('em_andamento','concluido','falhou')", "IN ('agendar','reagendar','cancelar','trocar_servico')",
                       "IN ('pendente','executando','executada','incerta','falhou','substituida','expirada')",
                       "IN ('graces','chatmaster','agente','turno')",
                       "propostas (contato_id) WHERE estado = 'pendente'"):
            self.assertIn(trecho, M6)
        self.assertEqual(M6.count("REFERENCES contatos(id) ON DELETE CASCADE"), 4)

    def test_idempotente_e_sem_sensiveis(self):
        for l in M6.splitlines():
            if l.startswith(("CREATE TABLE", "CREATE INDEX", "CREATE UNIQUE")):
                self.assertIn("IF NOT EXISTS", l)
        for proibido in ("token", "payload", "telefone", "email", "cpf"):
            self.assertNotIn(proibido, "\n".join(l for l in M6.lower().splitlines() if not l.startswith("--")))


M7 = open("db/migrations/0007_regras_agenda.sql").read()


class Migracao0007(unittest.TestCase):
    def test_amplia_checks_de_forma_idempotente(self):
        for c in ("propostas_acao_check", "propostas_estado_check"):
            self.assertIn(f"DROP CONSTRAINT IF EXISTS {c}", M7)
            self.assertIn(f"ADD CONSTRAINT {c}", M7)
        for v in ("'agendar_conjunto'", "'cancelar_conjunto'", "'cadastrar_terceiro'", "'parcial'"):
            self.assertIn(v, M7)
        self.assertNotIn("CREATE TABLE", M7)


M8 = open("db/migrations/0008_ticket_contato.sql").read()


class Migracao0008(unittest.TestCase):
    def test_ticket_id_idempotente(self):
        self.assertIn("ADD COLUMN IF NOT EXISTS ticket_id bigint", M8)
        self.assertNotIn("CREATE TABLE", M8)


M18 = open("db/migrations/0018_revisao_etapa3.sql").read()


class Migracao0018(unittest.TestCase):  # revisao de 17/11, etapa 3
    def test_indices_funcao_e_tipo_idempotentes(self):
        self.assertIn("CREATE INDEX IF NOT EXISTS mensagens_agendadas_contato_idx ON mensagens_agendadas (contato_id, tipo, inicio);", M18)
        self.assertIn("CREATE INDEX IF NOT EXISTS propostas_contato_idx ON propostas (contato_id, atualizada_em);", M18)
        self.assertIn("CREATE OR REPLACE FUNCTION bv_respondivel(situacao text, tipo text, agendamento_canal_id text, previsto_para timestamptz)", M18)
        self.assertIn("LANGUAGE sql STABLE", M18)  # expressao unica e STABLE: o planejador expande a funcao e usa os indices
        self.assertIn("DROP CONSTRAINT IF EXISTS falhas_recepcao_tipo_check", M18)
        self.assertIn("('redis_indisponivel','payload_invalido','entrega','gravacao','taxa')", M18)
        self.assertNotIn("CREATE TABLE", M18)
