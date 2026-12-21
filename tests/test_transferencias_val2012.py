"""Levantamento de 20/12 (val2012, frente de transferencias): o chamado encerrado no painel, a espera da resposta do cliente e o segundo
aviso, contra um Postgres descartavel (docker, imagem local postgres:17.10). Sem docker ou sem a imagem o teste e pulado."""
import json, unittest
from _pg_descartavel import PgDescartavel

H = 106  # fila humana
ABERTA = json.dumps({str(d): ["00:00", "24:00"] for d in range(1, 8)})
FECHADA = json.dumps({})


class TransferenciasVal2012(PgDescartavel):
    def setUp(self):
        self.sql("TRUNCATE contatos CASCADE;")

    def vigia(self, espera=0, func=ABERTA):
        return [l.split("|") for l in self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True, func, "[]", 180, espera]).splitlines()]

    def parado(self, t, motivo, ultima="cliente", mins=70, hmin=90, equipe=None, texto="oi, tudo certo"):
        cid = int(self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('{t}',{t},{H},'{ultima}',now()-interval '{mins} min') RETURNING id"))
        self.sql(f"INSERT INTO handoffs(contato_id,motivo,iniciado_em) VALUES({cid},'{motivo}',now()-interval '{hmin} min')")
        if equipe:
            self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) VALUES({cid},'equipe-m{t}','saida','texto','{texto}',now()-interval '{equipe} min')")
        return cid

    def painel(self, tel, ticket, fila=H, encerrado=True):
        """Registrar equipe com o aviso do painel (Normalizar: painel = { telefone, ticket, fila, encerrado }); a fala da equipe vazia."""
        return self.run_q("bv-recepcao", "Registrar equipe", [None, None, None, None, None, True, False, False, tel, ticket, fila, encerrado])

    def gravar(self, l):
        return self.run_q("bv-vigia", "Gravar encerramento", [int(l[0]), 200, l[2], H, l[3] == "t", l[4], l[5] == "t"])

    # item 12 (C1, C11): o aviso de chamado encerrado no painel marca o contato (guardando quem falou por ultimo) e o reaberto desfaz a marca (M3)
    def test_chamado_encerrado_no_painel_marca_o_contato_uma_vez(self):
        cid = self.parado("5500000001201", "barbeiro_humano", hmin=40, mins=40)
        self.painel("5500000001201", 999)  # outro chamado: nada
        self.painel("5500000001299", 5500000001201)  # outro telefone: nada
        self.painel("5500000001201", 5500000001201, encerrado=False)  # reaberto sem marca: nada
        self.assertEqual(self.sql(f"SELECT fila_ultima_de FROM contatos WHERE id = {cid}") + self.sql("SELECT count(*) FROM falhas_agente"), "cliente0")
        self.painel("5500000001201", 5500000001201)
        self.painel("5500000001201", 5500000001201)  # o aviso repetido nao registra de novo
        self.assertEqual(self.sql(f"SELECT fila_ultima_de || ':' || fila_id || ':' || (fila_interacao_em < now() - interval '39 min') FROM contatos WHERE id = {cid}"), f"painel:cliente:{H}:true")
        self.assertEqual(self.sql("SELECT motivo || ':' || operacao || ':' || contato_id FROM falhas_agente"), f"handoff|encerrado_painel:closed:{cid}")
        self.assertEqual(self.sql("SELECT situacao FROM handoffs"), "aberto")  # quem fecha e o vigia, no encerramento de sempre
        # M3: a equipe reabriu o chamado sem escrever: a marca sai e o contato volta a ser o de antes
        self.painel("5500000001201", 5500000001201, encerrado=False)
        self.painel("5500000001201", 5500000001201, encerrado=False)
        self.assertEqual(self.sql(f"SELECT fila_ultima_de FROM contatos WHERE id = {cid}"), "cliente")
        self.assertEqual(self.sql("SELECT string_agg(motivo, ',' ORDER BY id) FROM falhas_agente"), "handoff|encerrado_painel,handoff|reaberto_painel")
        self.sql(f"UPDATE contatos SET fila_ultima_de = NULL WHERE id = {cid}")  # sem ninguem por ultimo (transferencia calada)
        self.painel("5500000001201", 5500000001201)
        self.assertEqual(self.sql(f"SELECT fila_ultima_de FROM contatos WHERE id = {cid}"), "painel:")
        self.painel("5500000001201", 5500000001201, encerrado=False)
        self.assertEqual(self.sql(f"SELECT coalesce(fila_ultima_de, '-') FROM contatos WHERE id = {cid}"), "-")
        # fora da fila humana (o vigia ja devolveu, ou a fala da equipe fora dela) nada muda
        self.sql("TRUNCATE contatos CASCADE;")
        self.sql("INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de) VALUES('5500000001202',5500000001202,107,NULL)")
        self.painel("5500000001202", 5500000001202)
        self.assertEqual(self.sql("SELECT coalesce(fila_ultima_de, '-') FROM contatos") + self.sql("SELECT count(*) FROM falhas_agente"), "-0")

    def test_vigia_devolve_o_encerrado_no_painel_sem_aviso(self):
        # 278: transferencia sem fala da equipe ha 70 min (seria reavisada) e o chamado ja encerrado no painel, com a equipe por ultimo
        cid = self.parado("5500000001203", "barbeiro_humano", ultima="equipe", hmin=70, mins=70)
        self.assertEqual([(x[5], x[6]) for x in self.vigia()], [("f", "t")])  # antes do aviso: reaviso
        self.painel("5500000001203", 5500000001203)
        for func in (ABERTA, FECHADA):  # sem esperar o prazo nem a loja aberta; painel (M2: o Encerrar atendimento so move o chamado)
            l = self.vigia(func=func)
            self.assertEqual([(x[0], x[2], x[5], x[6], x[8]) for x in l], [(str(cid), "equipe", "f", "f", "t")], func)
        self.assertEqual(self.gravar(l[0]), "")  # a equipe por ultimo: sem turno de retorno
        self.assertEqual(self.sql("SELECT situacao || ':' || encerrado_por FROM handoffs") + self.sql(f"SELECT ':' || coalesce(fila_id::text, '-') FROM contatos WHERE id = {cid}"), "encerrado:vigia:-")
        # I1: o cliente por ultimo (a equipe encerrou sem responder): o agente retoma pelo turno de retorno, ja na rodada seguinte
        self.sql("TRUNCATE contatos CASCADE;")
        cid = self.parado("5500000001205", "nao_resolvi", mins=5, hmin=40, equipe=30)
        self.painel("5500000001205", 5500000001205)
        l = self.vigia()
        self.assertEqual([(x[2], x[5], x[6], x[8]) for x in l], [("cliente", "t", "f", "t")])
        self.assertEqual(self.gravar(l[0]).split("|")[0], str(cid))
        # 11041: reavisada do barbeiro da equipe (ficaria para sempre) encerrada no painel: sem segundo aviso; com o cliente por ultimo, o retorno
        self.sql("TRUNCATE contatos CASCADE;")
        self.parado("5500000001204", "barbeiro_humano_reavisado", mins=400, hmin=600)
        self.painel("5500000001204", 5500000001204)
        self.assertEqual([(x[5], x[6]) for x in self.vigia()], [("t", "f")])
        # a mensagem do cliente depois do encerramento (o chamado reabre na fila humana) tira a marca: o caminho de antes (o segundo aviso)
        self.sql("UPDATE contatos SET fila_ultima_de = 'cliente', fila_interacao_em = now() - interval '10 min'")
        self.assertEqual([(x[5], x[6], x[8]) for x in self.vigia()], [("f", "t", "f")])
        # P9: sem transferencia, com a fala da equipe nas ultimas 24 h, o cliente por ultimo segue a regra de sempre (encerra calado)
        self.sql("TRUNCATE contatos CASCADE;")
        cid = self.parado("5500000001206", "x", mins=5, equipe=30)
        self.sql(f"DELETE FROM handoffs WHERE contato_id = {cid}")
        self.painel("5500000001206", 5500000001206)
        self.assertEqual([(x[5], x[6], x[8]) for x in self.vigia()], [("f", "f", "t")])

    # item 13 (C7): com a equipe por ultimo na transferencia, o vigia espera a resposta do cliente ate handoff.espera_resposta_min
    def test_vigia_espera_a_resposta_do_cliente_com_a_equipe_por_ultimo(self):
        self.parado("5500000001301", "barbeiro_humano", ultima="equipe", mins=70, hmin=120, equipe=70, texto="[áudio]")
        self.assertEqual([(x[5], x[6]) for x in self.vigia(0)], [("f", "f")])  # chave desligada: encerra calado aos 60 min, como antes
        self.assertEqual(self.vigia(1440), [])  # espera
        self.assertEqual(self.vigia(60), [[*x] for x in self.vigia(0)])  # passou a espera: encerra
        # sem transferencia aberta (fala da equipe fora dela, P9) ou com o cliente por ultimo: nada muda
        self.sql("TRUNCATE contatos CASCADE;")
        cid = self.parado("5500000001302", "x", ultima="equipe", mins=70, equipe=70)
        self.sql(f"DELETE FROM handoffs WHERE contato_id = {cid}")
        self.assertEqual(len(self.vigia(1440)), 1)
        self.sql("TRUNCATE contatos CASCADE;")
        self.parado("5500000001303", "nao_resolvi", ultima="cliente", mins=70, equipe=80)
        self.assertEqual([(x[5], x[6]) for x in self.vigia(1440)], [("t", "f")])
        # a equipe falou antes da transferencia (a marca e de outra conversa): nao espera
        self.sql("TRUNCATE contatos CASCADE;")
        self.parado("5500000001304", "nao_resolvi", ultima="equipe", mins=70, hmin=65, equipe=70)
        self.assertEqual([(x[5], x[6]) for x in self.vigia(1440)], [("f", "t")])  # sem fala depois da transferencia: o reaviso de sempre

    def test_segundo_aviso_espera_com_a_equipe_por_ultimo(self):  # revisao M8 (1299): a equipe perguntou e espera o cliente
        cid = self.parado("5500000001308", "barbeiro_humano_reavisado", ultima="equipe", mins=200, hmin=300, equipe=200, texto="Pode ser amanhã?")
        self.assertEqual([(x[5], x[6]) for x in self.vigia(0)], [("f", "t")])  # sem a espera: o segundo aviso, como antes
        self.assertEqual(self.vigia(1440), [])

    def test_retorno_leva_a_conversa_desde_a_transferencia(self):
        # o cliente respondeu a equipe 3 h depois (sessao nova no turno calado) e ninguem respondeu: o turno de retorno ve a pergunta da equipe
        cid = self.parado("5500000001305", "nao_resolvi_reavisado", mins=70, hmin=300, equipe=240, texto="Pode ser amanhã às 10h?")
        self.sql(f"INSERT INTO conversas(contato_id, sessao_iniciada_em, ultima_entrada_em) VALUES({cid}, now() - interval '70 min', now() - interval '70 min')")
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em,processada_em) VALUES({cid},'in-1305','entrada','texto','pode sim',now()-interval '70 min',now())")
        self.sql(f"UPDATE handoffs SET situacao = 'encerrado', encerrado_em = now(), encerrado_por = 'vigia' WHERE contato_id = {cid}")
        t = self.run_q("bv-vigia", "Montar retorno", [cid, "5500000001305", 335, 120]).split("|")
        self.assertEqual(t[3], "1")
        self.assertEqual(self.sql(f"SELECT sessao_iniciada_em <= (SELECT iniciado_em FROM handoffs WHERE contato_id = {cid}) FROM conversas WHERE contato_id = {cid}"), "t")
        # M1: o recuo tem teto de 24 h (transferencia antiga ainda aberta nao puxa a sessao dias para tras)
        self.sql(f"UPDATE handoffs SET iniciado_em = now() - interval '3 days' WHERE contato_id = {cid}")
        self.sql(f"UPDATE conversas SET sessao_iniciada_em = now() - interval '70 min', pedido = '{{}}' WHERE contato_id = {cid}")
        self.sql(f"UPDATE mensagens SET processada_em = now() WHERE contato_id = {cid}; UPDATE turnos SET estado = 'concluido' WHERE contato_id = {cid}")
        self.run_q("bv-vigia", "Montar retorno", [cid, "5500000001305", 335, 120])
        self.assertEqual(self.sql(f"SELECT sessao_iniciada_em BETWEEN now() - interval '24 hours 1 minute' AND now() - interval '23 hours 59 minutes' FROM conversas WHERE contato_id = {cid}"), "t")
        # sem transferencia encerrada agora pelo vigia, a sessao nao muda
        self.sql("TRUNCATE contatos CASCADE;")
        cid = self.parado("5500000001306", "nao_resolvi", mins=70, hmin=300, equipe=240)
        self.sql(f"INSERT INTO conversas(contato_id, sessao_iniciada_em, ultima_entrada_em) VALUES({cid}, now() - interval '70 min', now() - interval '70 min')")
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em,processada_em) VALUES({cid},'in-1306','entrada','texto','pode sim',now()-interval '70 min',now())")
        self.run_q("bv-vigia", "Montar retorno", [cid, "5500000001306", 335, 120])
        self.assertEqual(self.sql(f"SELECT sessao_iniciada_em BETWEEN now() - interval '71 min' AND now() - interval '69 min' FROM conversas WHERE contato_id = {cid}"), "t")

    # C2: o segundo aviso nao sai porque a fala da equipe depois da transferencia passou de 24 h (a conversa ja tinha terminado)
    def test_segundo_aviso_nao_sai_com_a_fala_da_equipe_de_mais_de_24_h(self):
        cid = self.parado("5500000001307", "barbeiro_humano_reavisado", mins=25 * 60, hmin=30 * 60, equipe=25 * 60)
        self.sql(f"INSERT INTO falhas_agente(tipo,motivo,operacao,contato_id,criado_em) VALUES('chatmaster','handoff|reaviso','vigia',{cid},now() - interval '26 hours')")
        self.assertEqual(self.vigia(), [])
        self.sql("UPDATE contatos SET fila_interacao_em = now() - interval '70 min'")  # o cliente escreveu de novo agora: o segundo aviso segue, como antes
        self.assertEqual([(x[5], x[6]) for x in self.vigia()], [("f", "t")])
        self.sql("UPDATE contatos SET fila_interacao_em = now() - interval '25 hours'")
        self.sql("DELETE FROM mensagens")  # a equipe nunca falou: o segundo aviso segue
        self.assertEqual([(x[5], x[6]) for x in self.vigia()], [("f", "t")])


if __name__ == "__main__":
    unittest.main()
