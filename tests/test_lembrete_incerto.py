"""G-b (PROD 15/12/2026): o envio do lembrete de 24 h voltou sem resposta (HTTP 0) e a linha ficou `falhou/incerto`, mas a lista chegou;
o cliente tocou em "Confirmo" e ouviu "esse horario nao esta mais valendo". O `Reivindicar` do bv-confirmacao aceita a incerta so pelo
toque com id ($4) e limpa o motivo; a remarcacao e o cancelamento pelo agente (`Persistir` do bv-graces) encerram a incerta como a enviada.
Contra um Postgres descartavel (docker, imagem local postgres:17.10); sem docker ou sem a imagem o teste e pulado. Telefones ficticios."""
import json, unittest
from _pg_descartavel import PgDescartavel

TEL = "5500000000931"


class LembreteIncerto(PgDescartavel):
    def setUp(self):
        self.sql("TRUNCATE contatos CASCADE;")
        self.sql(f"INSERT INTO contatos (telefone) VALUES ('{TEL}');")
        self.cid = int(self.sql(f"SELECT id FROM contatos WHERE telefone = '{TEL}'"))

    def lembrete(self, situacao, motivo, ag="A"):
        m = "NULL" if motivo is None else f"'{motivo}'"
        env = "now() - interval '1 minute'" if situacao == "enviada" else "NULL"
        return int(self.sql(f"INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, motivo, enviada_em) "
                            f"VALUES ({self.cid}, 'lembrete_dia', now() - interval '1 minute', '{ag}', '{situacao}', (now() AT TIME ZONE 'America/Sao_Paulo') + interval '1 day', {m}, {env}) RETURNING id;"))

    def estado(self, id_):
        return self.sql(f"SELECT situacao || '/' || coalesce(motivo, '-') || '/' || coalesce(resposta, '-') FROM mensagens_agendadas WHERE id = {id_}")

    def reivindicar(self, id_, por_id):
        return self.run_q("sub/bv-confirmacao", "Reivindicar", [id_, self.cid, "confirmada", por_id])

    def test_incerta_so_pelo_toque_com_id(self):
        a = self.lembrete("falhou", "incerto")
        self.assertEqual(self.reivindicar(a, False), "")  # titulo ou sim digitado: nada muda
        self.assertEqual(self.estado(a), "falhou/incerto/-")
        self.assertEqual(self.reivindicar(a, True), f"{a}|A")
        self.assertEqual(self.estado(a), "enviada/-/confirmada")  # o toque provou a entrega: vira enviada respondida, sem o motivo
        self.assertEqual(self.reivindicar(a, True), "")  # claim atomico: o segundo toque nao reivindica
        for motivo in ("recusada_canal", "reagendada"):  # outra falha de envio, ou incerta encerrada pela remarcacao: nunca
            b = self.lembrete("falhou", motivo, ag="B" + motivo)
            self.assertEqual(self.reivindicar(b, True), "", motivo)
        c = self.lembrete("enviada", None, ag="C")  # a enviada segue igual, com ou sem id
        self.assertEqual(self.reivindicar(c, False), f"{c}|C")

    def test_remarcacao_encerra_a_incerta(self):
        a = self.lembrete("falhou", "incerto")
        e = self.lembrete("enviada", None, ag="E")
        f = self.lembrete("falhou", "recusada_canal", ag="F")
        canc = json.dumps([{"idAgenda": x, "motivo": "reagendada", "inicio": None} for x in ("A", "E", "F")])
        # Persistir: contato, nada de conversa, proposta ou falha; so a lista de cancelamento das mensagens ($16)
        self.run_q("sub/bv-graces", "Persistir", [self.cid, None, None, None, None, None, "", None, None, None, None, None, None, None, None, canc, None, None])
        self.assertEqual([self.estado(a), self.estado(e), self.estado(f)], ["falhou/reagendada/-", "enviada/reagendada/-", "falhou/recusada_canal/-"])
        self.assertEqual(self.reivindicar(a, True), "")  # o toque na lista antiga nao confirma o horario que mudou


if __name__ == "__main__":
    unittest.main()
