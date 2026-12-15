"""F3 (PROD 14/12/2026): a retomada saiu ("A gente não terminou de marcar o seu ...") 2 h depois de o balcao trocar o agendamento de que a
conversa falava, e a resposta a ela afirmou o horario que ja nao existia. A consulta `Reivindicar retomadas` nao reivindica a conversa cuja
agenda mudou na sessao: lembrete cancelado pela reconciliacao como `orfa` ou `reagendada`, ou lembrete novo de agendamento feito fora da
conversa. E diz `remarcar` quando o servico do pedido veio de um agendamento que ja existe (busca de remarcacao, opcao `ag`).
Contra um Postgres descartavel (docker, imagem local postgres:17.10); sem docker ou sem a imagem o teste e pulado. Telefones ficticios."""
import json, unittest
from _pg_descartavel import PgDescartavel

# ativo, janela do dia inteira, apos 120 min, ate 1080, acoes, ofertas, ate 10 por varredura, urgente 20, fila humana 106
ARGS = [True, "00:00", "23:59:59", 120, 1080, "agendar,reagendar", "barbeiro,horario", 10, 20, 106]
AG = {"nome": "Cabelo adulto + barba", "opcao_id": "ag", "idServico": "s1"}


class RetomadaComAgendaMudada(PgDescartavel):
    def setUp(self):
        self.sql("TRUNCATE contatos CASCADE;")

    def conversa(self, tel, servico=AG):
        # sessao de 3 h; a ultima fala e do agente, com pergunta, ha 130 min (passou do apos_min)
        self.sql(f"INSERT INTO contatos (telefone) VALUES ('{tel}');")
        self.sql(f"INSERT INTO conversas (contato_id, sessao_iniciada_em, ultima_entrada_em, pedido, opcoes) SELECT id, now() - interval '3 hours', now() - interval '130 minutes', "
                 f"'{json.dumps({'servico': servico})}'::jsonb, '{{}}'::jsonb FROM contatos WHERE telefone = '{tel}';")
        self.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo, criado_em) SELECT id, 'out-{tel}', 'saida', 'texto', "
                 f"'Prefere outro dia com ele?', now() - interval '130 minutes' FROM contatos WHERE telefone = '{tel}';")

    def lembrete(self, tel, situacao, motivo, criado, atualizado, id_="A", tipo="lembrete_dia"):
        m = "NULL" if motivo is None else f"'{motivo}'"
        self.sql(f"INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, inicio, motivo, criado_em, atualizado_em) "
                 f"SELECT id, '{tipo}', now() + interval '6 days', '{id_}', '{situacao}', (now() AT TIME ZONE 'America/Sao_Paulo') + interval '7 days', {m}, "
                 f"now() - interval '{criado}', now() - interval '{atualizado}' FROM contatos WHERE telefone = '{tel}';")

    def reivindicar(self):
        out = self.run_q("bv-mensagens", "Reivindicar retomadas", ARGS)
        return {l.split("|")[1]: l.split("|")[4] for l in out.splitlines() if l.strip()}  # telefone -> remarcar

    def test_agenda_mudada_na_sessao_segura_a_retomada(self):
        self.conversa("5500000000901")  # o caso de 14/12: o lembrete do horario da conversa cancelado como orfa 1 h antes
        self.lembrete("5500000000901", "cancelada", "orfa", "2 days", "60 minutes")
        self.conversa("5500000000902")  # agendamento novo, feito no balcao durante a sessao (lembrete nasceu agora)
        self.lembrete("5500000000902", "pendente", None, "50 minutes", "50 minutes", id_="N")
        self.conversa("5500000000903")  # remarcado fora da conversa
        self.lembrete("5500000000903", "cancelada", "reagendada", "2 days", "30 minutes", tipo="lembrete_hora")
        self.conversa("5500000000904")  # mudanca antes da sessao e lembrete antigo ainda pendente: a agenda nao mudou na conversa
        self.lembrete("5500000000904", "cancelada", "orfa", "3 days", "5 hours")
        self.lembrete("5500000000904", "pendente", None, "2 days", "2 days", id_="B")
        self.conversa("5500000000905")  # convite de volta e motivo que nao e da reconciliacao nao contam
        self.lembrete("5500000000905", "cancelada", "ja_passou", "2 days", "20 minutes")
        self.lembrete("5500000000905", "pendente", None, "20 minutes", "20 minutes", id_="C", tipo="convite_volta")
        self.assertEqual(self.reivindicar(), {"5500000000904": "t", "5500000000905": "t"})
        self.assertEqual(self.reivindicar(), {})  # uma vez por sessao (as seguradas tambem nao saem depois)

    def test_remarcar_so_com_o_servico_de_agendamento_que_existe(self):
        self.conversa("5500000000911")
        self.conversa("5500000000912", {"nome": "corte adulto", "opcao_id": "s1", "idServico": "s1"})
        self.assertEqual(self.reivindicar(), {"5500000000911": "t", "5500000000912": "f"})


if __name__ == "__main__":
    unittest.main()
