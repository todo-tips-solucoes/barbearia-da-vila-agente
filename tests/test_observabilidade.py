"""observabilidade-1012: limpeza de falhas_agente em 90 dias (Reter midia) e contagem do lembrete de 1 h (Checar banco),
contra um Postgres descartavel (ver _pg_descartavel.py). Telefones ficticios."""
from _pg_descartavel import PgDescartavel


class Observabilidade(PgDescartavel):
    def setUp(self):
        self.sql("TRUNCATE contatos CASCADE; TRUNCATE falhas_agente; TRUNCATE mensagens_agendadas;")
        self.cid = self.sql("INSERT INTO contatos(telefone) VALUES ('+55000000001') RETURNING id").splitlines()[0]

    def test_reter_midia_apaga_falhas_com_mais_de_90_dias(self):
        self.sql("INSERT INTO falhas_agente(contato_id, tipo, motivo, criado_em) VALUES "
                 f"({self.cid}, 'agente', 'velha', now() - interval '91 days'), ({self.cid}, 'agente', 'nova', now() - interval '89 days')")
        self.sql("INSERT INTO mensagens(contato_id, mensagem_id_canal, direcao, tipo, conteudo, criado_em) "
                 f"VALUES ({self.cid}, 'a1', 'entrada', 'audio', 'x', now() - interval '30 hours')")
        self.run_q("bv-vigia", "Reter midia", [23.9])
        self.assertEqual(self.sql("SELECT motivo FROM falhas_agente"), "nova")
        self.assertTrue(self.sql("SELECT mensagem_id_canal FROM mensagens").startswith("sha256:"))  # a retencao de midia segue

    def linha(self, tipo, situacao, min_atras=10, motivo=None, tentativas=0, canal=None, proxima=None):
        self.sql("INSERT INTO mensagens_agendadas(contato_id, tipo, previsto_para, graces_agendamento_id, situacao, motivo, tentativas, agendamento_canal_id, proxima_tentativa_em, criado_em, enviada_em) "
                 f"VALUES ({self.cid}, '{tipo}', now() - interval '{min_atras} minutes', 'g{self.sql('SELECT count(*)+1 FROM mensagens_agendadas')}', '{situacao}', "
                 f"{'NULL' if motivo is None else repr(motivo)}, {tentativas}, {'NULL' if canal is None else repr(canal)}, "
                 f"{'NULL' if proxima is None else 'now() + interval ' + repr(proxima)}, now() - interval '3 hours', "
                 f"{'now()' if situacao == 'enviada' else 'NULL'})")

    def conta(self):
        return self.run_q("bv-alerta", "Checar banco", [10, 60]).split("|")[1:3]  # lembretes, lembretes_hora

    def test_lembrete_de_1h_conta_so_o_que_nao_saiu(self):
        h = 'lembrete_hora'
        self.linha(h, "falhou")
        self.linha(h, "pendente")  # vencida ha 10 min, sem proxima tentativa
        self.linha(h, "cancelada", motivo="ja_passou", tentativas=1)
        self.assertEqual(self.conta(), ["0", "3"])
        # o que nao conta
        self.sql("TRUNCATE mensagens_agendadas")
        self.linha(h, "cancelada", motivo="ja_passou", tentativas=0)  # nasceu tarde por desenho
        self.linha(h, "pendente", proxima="10 minutes")  # espera a retentativa
        self.linha(h, "falhou", canal="c1")
        for m in ("junto", "cancelada_agente", "fora_da_lista", "carga_relatorio"):
            self.linha(h, "cancelada", motivo=m, tentativas=1)
        self.linha(h, "falhou", min_atras=70)
        self.linha(h, "falhou", min_atras=2)
        self.assertEqual(self.conta(), ["0", "0"])

    def test_lembrete_de_24h_segue_igual(self):
        self.linha("lembrete_dia", "cancelada", motivo="ja_passou", tentativas=0)  # criado antes do previsto: devida e nao saiu
        self.linha("lembrete_dia", "falhou")
        self.assertEqual(self.conta(), ["2", "0"])

    def test_lembrete_de_24h_que_nao_conta(self):
        self.linha("lembrete_dia", "cancelada", motivo="ja_passou", tentativas=1)
        self.sql("UPDATE mensagens_agendadas SET criado_em = previsto_para + interval '1 minute'")  # nasceu tarde por desenho
        self.assertEqual(self.conta(), ["0", "0"])
