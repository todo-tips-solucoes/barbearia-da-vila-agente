"""P9 (D13, 2026-12-10): as consultas do silencio por mensagem contra um Postgres descartavel (docker, imagem local postgres:17.10).
Sem docker ou sem a imagem o teste e pulado. Nao toca em TESTE, PROD nem em rede: o container nasce e morre aqui."""
import json, unittest
from _pg_descartavel import PgDescartavel, _lit

H, A = 106, 107  # fila humana e fila do agente
ABERTA = json.dumps({str(d): ["00:00", "24:00"] for d in range(1, 8)})  # loja aberta o dia todo (a faixa real vem da config)


class SilencioPorMensagem(PgDescartavel):
    def cliente(self, tel, fila, flag, toque=None):
        self.run_q("bv-recepcao", "Upsert contato", [tel, 1, None, fila, H, flag, 60, toque])

    def equipe(self, tel, id_, flag, aparelho=False, texto="oi da equipe", fora=None):
        # fora: o evento veio fora da fila humana (bvEquipe `fora`); por padrao acompanha o aparelho
        return self.run_q("bv-recepcao", "Registrar equipe", [tel, H, id_, texto, 9, flag, aparelho, aparelho if fora is None else fora, None, None, None, False])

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
        self.run_q("bv-recepcao", "Registrar equipe", ["560", H, None, None, 9, True, False, False, None, None, None, False])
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
        # S5 (16/12): todo audio da equipe vira "[áudio]"; a trava de eco so compara com a saida do agente, nao com a fala da equipe
        self.cliente("557", A, True)
        self.equipe("557", "v1", True, False, "[áudio]")
        self.sql("UPDATE contatos SET fila_interacao_em = now() - interval '2 minutes' WHERE telefone='557'")
        self.equipe("557", "v2", True, False, "[áudio]")
        self.assertEqual(self.sql("SELECT count(*) FROM mensagens WHERE mensagem_id_canal IN ('equipe-v1', 'equipe-v2')"), "2")
        self.assertEqual(self.sql("SELECT fila_interacao_em > now() - interval '1 minute' FROM contatos WHERE telefone='557'"), "t")
        self.sql("INSERT INTO mensagens(contato_id,direcao,tipo,conteudo) SELECT id,'saida','texto','eco sem id' FROM contatos WHERE telefone='557'")
        self.equipe("557", "v3", True, False, "eco sem id")  # saida do agente sem id de canal segue travando
        self.assertEqual(self.sql("SELECT count(*) FROM mensagens WHERE mensagem_id_canal = 'equipe-v3'"), "0")

    def test_vigia_solta_contato_segurado_com_marca_fala_calado(self):
        self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('591',591,{H},'fala',now()-interval '70 min')")
        self.sql("INSERT INTO handoffs(contato_id,motivo,iniciado_em) SELECT id,'x',now()-interval '90 min' FROM contatos WHERE telefone='591'")
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-f1','saida','texto','oi',now()-interval '80 min' FROM contatos")
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'in-f1','entrada','texto','oi',now()-interval '75 min' FROM contatos")
        l = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True, ABERTA, "[]", 180, 0]).split("|")
        self.assertEqual(l[5], "f")  # marca fala nunca vira turno de retorno

    def test_vigia_vazao_com_cinco_segurados(self):
        for i in range(1, 8):
            self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('56{i}',{100 + i},{H},'cliente',now()-interval '{70 + i} min')")
        self.sql("INSERT INTO handoffs(contato_id,motivo,iniciado_em) SELECT id,'x',now()-interval '90 min' FROM contatos WHERE telefone IN ('566','567')")
        self.sql("INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-v'||id,'saida','texto','oi',now()-interval '80 min' FROM contatos")
        def rodada(flag):
            out = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, flag, ABERTA, "[]", 180, 0])
            return [l.split("|")[1] for l in out.splitlines()]
        # os 5 segurados sem transferencia saem juntos; os 2 com transferencia aberta (viram turno do agente) vem os dois desde 14/12: a vaga
        # de 1 por rodada e contada no Classificar parados (bvMRodadaParados), depois da classificacao, para a reavisada que so fica nao a tomar
        com = rodada(True)
        self.assertEqual(len(com), 7)
        self.assertEqual(len({"566", "567"} & set(self.sql(f"SELECT telefone FROM contatos WHERE ticket_id IN ({','.join(com)})").split())), 2)
        self.assertEqual(len(rodada(False)), 7)  # chave desligada: todos com o cliente por ultimo voltam da consulta; a vaga e do no seguinte

    def test_retorna_so_com_transferencia_aberta_ou_equipe_que_nunca_falou(self):
        for t, hf, fala, retorna in (("571", False, True, False), ("572", True, True, True), ("573", False, False, True)):
            self.sql("TRUNCATE contatos CASCADE;")  # um por vez: 1 retorno por rodada
            self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('{t}',{t},{H},'cliente',now()-interval '70 min')")
            if hf:
                self.sql(f"INSERT INTO handoffs(contato_id,motivo,iniciado_em) SELECT id,'x',now()-interval '90 min' FROM contatos WHERE telefone='{t}'")
            if fala:
                self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-r{t}','saida','texto','oi',now()-interval '80 min' FROM contatos WHERE telefone='{t}'")
            l = self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True, ABERTA, "[]", 180, 0]).split("|")
            self.assertEqual(l[5], "t" if retorna else "f", t)
            r = self.run_q("bv-vigia", "Gravar encerramento", [int(l[0]), 200, "cliente", H, False, "[]", retorna])  # mesmo retorna
            self.assertEqual(bool(r), retorna, t)

    def test_vigia_nao_encerra_com_a_loja_fechada_agora_ou_ha_60_min(self):
        # chamado parado ha 70 min; so encerra se a loja esta aberta agora E estava aberta 60 min atras (a equipe teve a hora dela)
        self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('581',581,{H},'cliente',now()-interval '70 min')")
        q = lambda func, fechados="[]": self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True, json.dumps(func), fechados, 180, 0])
        dias = lambda faixa: {str(d): faixa for d in range(1, 8)}
        self.assertTrue(q(dias(["00:00", "24:00"])))  # aberta o dia todo: encerra
        self.assertEqual(q(dias(["00:00", "00:01"])), "")  # fechada agora
        self.assertEqual(q({}), "")  # dia sem faixa = fechada
        hoje = self.sql("SELECT to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')")
        self.assertEqual(q(dias(["00:00", "24:00"]), json.dumps([hoje])), "")  # feriado
        self.assertTrue(q(dias(["00:00", "24:00"]), json.dumps(["2000-01-01"])))
        # abriu ha menos de 60 min: abre 30 min antes de agora (SP); o ponto de 60 min atras ainda estava fechado
        ab = self.sql("SELECT to_char((now() AT TIME ZONE 'America/Sao_Paulo') - interval '30 min', 'HH24:MI')")
        if ab < "23:30":  # evita a virada do dia no relogio do teste
            self.assertEqual(q(dias([ab, "24:00"])), "")


    # M14 (10/12): barbeiro que so a equipe agenda nao volta ao agente; a equipe e reavisada uma vez
    def parado(self, t, motivo, ultima="cliente", mins=70, hmin=90, equipe=None, texto="oi, tudo certo"):
        self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('{t}',{t},{H},'{ultima}',now()-interval '{mins} min')")
        self.sql(f"INSERT INTO handoffs(contato_id,motivo,iniciado_em) SELECT id,'{motivo}',now()-interval '{hmin} min' FROM contatos WHERE telefone='{t}'")
        if equipe:
            self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) SELECT id,'equipe-m{t}','saida','texto','{texto}',now()-interval '{equipe} min' FROM contatos WHERE telefone='{t}'")

    def vigia(self, flag=True):
        return [l.split("|") for l in self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, flag, ABERTA, "[]", 180, 0]).splitlines()]

    def test_vigia_barbeiro_da_equipe_fica_e_reavisa_ate_a_equipe_responder(self):
        for flag in (True, False):
            for motivo, equipe, texto, esperado in (
                ("barbeiro_humano", None, "", ("f", "t")),           # sem fala da equipe: fica e reavisa
                ("barbeiro_humano", 100, "oi", ("f", "t")),          # fala anterior ao handoff nao conta
                ("barbeiro_humano", 80, "vou verificar", ("f", "t")),  # promessa pendente nao e resposta
                ("barbeiro_humano", 80, "oi, tudo certo", ("t", "f")),  # equipe respondeu depois do handoff: volta como hoje
                ("nao_resolvi", None, "", ("f", "t")),               # 16/12: outro motivo sem fala da equipe tambem reavisa
                ("nao_resolvi", 80, "vou verificar", ("t", "f")),    # outro motivo com fala da equipe: volta como antes
            ):
                self.sql("TRUNCATE contatos CASCADE;")
                self.parado("5500000000901", motivo, equipe=equipe, texto=texto)
                l = self.vigia(flag)
                self.assertEqual(len(l), 1, (motivo, equipe, flag))
                self.assertEqual((l[0][5], l[0][6], l[0][7]), esperado + (motivo,), (motivo, equipe, flag))  # o motivo segue para o Classificar parados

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
        a = self.run_q("bv-vigia", "Marcar reaviso", [cid, "barbeiro_humano"]).split("|")
        self.assertEqual((a[0], a[1], a[3]), (str(cid), "5500000000901", "t"))
        self.assertEqual(self.run_q("bv-vigia", "Marcar reaviso", [cid, "barbeiro_humano"]), "")  # rodada sobreposta: nao avisa de novo
        self.assertEqual(self.sql("SELECT motivo FROM falhas_agente"), "handoff|reaviso")  # 16/12: um registro so, base do segundo aviso
        self.assertEqual(self.vigia(), [])  # nao encerra, nao volta, nao reavisa
        self.assertEqual(self.sql("SELECT situacao, motivo, (SELECT fila_id FROM contatos WHERE id=contato_id) FROM handoffs"), f"aberto|barbeiro_humano_reavisado|{H}")

    def test_vigia_reavisos_nao_ocupam_a_vaga_de_retorno(self):
        for flag in (True, False):
            self.sql("TRUNCATE contatos CASCADE;")
            for i in range(1, 7):
                self.parado(f"550000000090{i}", "barbeiro_humano", mins=70 + i)  # 6 parados: 5 por rodada
            self.parado("5500000000910", "nao_resolvi", mins=90, equipe=80, texto="vou verificar")  # a equipe falou depois da transferencia
            l = self.vigia(flag)
            self.assertEqual(sorted((x[5], x[6]) for x in l), [("f", "t")] * 5 + [("t", "f")], flag)


    # Owner, 16/12 (S2, S3): transferencia sem ninguem. Reaviso unico para qualquer motivo e segundo aviso ao barbeiro da equipe ja reavisado
    def transferir(self, t, motivo, status, hmin=None):
        """Registrar handoff do bv-graces: a transferencia aceita (2xx) grava a fila humana; o prazo (fila_interacao_em) nao e tocado."""
        cid = int(self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id) VALUES('{t}',{t},{A}) RETURNING id"))
        self.run_q("sub/bv-graces", "Registrar handoff", [cid, status, motivo, H])
        if hmin:
            self.sql(f"UPDATE handoffs SET iniciado_em = now() - interval '{hmin} min' WHERE contato_id = {cid}")
        return cid

    def marcar(self, cid, motivo):
        return self.run_q("bv-vigia", "Marcar reaviso", [cid, motivo])

    def test_transferencia_grava_a_fila_humana_so_com_2xx(self):
        self.transferir("5500000000920", "nao_resolvi", 200)
        self.transferir("5500000000921", "nao_resolvi", 500)
        self.transferir("5500000000922", "nao_resolvi", None)  # chamado sem ticket: nao houve updateAPI
        self.assertEqual(self.sql("SELECT telefone || ':' || fila_id || ':' || coalesce(fila_interacao_em::text, '-') || ':' || coalesce(fila_ultima_de, '-') FROM contatos ORDER BY telefone").split(),
                         [f"5500000000920:{H}:-:-", f"5500000000921:{A}:-:-", f"5500000000922:{A}:-:-"])
        self.assertEqual(self.sql("SELECT count(*) FROM handoffs WHERE situacao = 'aberto'"), "3")
        self.assertEqual(self.sql("SELECT count(*) FROM falhas_agente WHERE motivo = 'handoff_falhou'"), "2")

    def test_transferencia_silenciosa_reavisa_uma_vez_e_fica_com_a_equipe(self):
        cid = self.transferir("5500000000920", "nao_resolvi", 200, hmin=50)
        self.assertEqual(self.vigia(), [])  # dentro do prazo
        self.sql(f"UPDATE handoffs SET iniciado_em = now() - interval '70 min' WHERE contato_id = {cid}")
        l = self.vigia()
        self.assertEqual([(x[0], x[5], x[6], x[7]) for x in l], [(str(cid), "f", "t", "nao_resolvi")])  # ninguem escreveu e mesmo assim reavisa
        self.assertEqual(self.marcar(cid, "nao_resolvi").split("|")[3], "t")
        self.assertEqual(self.marcar(cid, "nao_resolvi"), "")  # rodada sobreposta
        self.assertEqual(self.sql("SELECT motivo FROM handoffs") + "|" + self.sql("SELECT motivo FROM falhas_agente WHERE motivo LIKE 'handoff|%'"), "nao_resolvi_reavisado|handoff|reaviso")
        self.assertEqual(self.vigia(), [])
        # o cliente nao escreveu depois da transferencia: fica com a equipe, sem segundo aviso nem terceiro
        self.sql("UPDATE falhas_agente SET criado_em = now() - interval '600 min'")
        self.assertEqual(self.vigia(), [])
        self.assertEqual(self.marcar(cid, "nao_resolvi_reavisado"), "")
        # so a mensagem que cruzou com a transferencia (ate 30 s depois do inicio) tambem nao conta como pendente
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em,processada_em) SELECT {cid},'in-x','entrada','texto','oi',iniciado_em + interval '10 seconds',now() FROM handoffs")
        self.sql(f"UPDATE contatos SET fila_ultima_de = 'cliente', fila_interacao_em = now() - interval '600 min' WHERE id = {cid}")
        self.assertEqual(self.vigia(), [])
        # a equipe falou depois da transferencia: o caminho de antes (devolucao ao agente com o cliente por ultimo)
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) VALUES({cid},'equipe-s2','saida','texto','vou verificar',now()-interval '65 min')")
        self.assertEqual([(x[5], x[6]) for x in self.vigia()], [("t", "f")])

    def reavisada_com_cliente(self, t, motivo, hmin=130, reaviso=65, escreveu=129):
        """Transferencia ja reavisada (registro `reaviso` min atras) e o cliente escreveu `escreveu` min atras, com a equipe calada."""
        cid = self.transferir(t, motivo, 200, hmin=hmin)
        self.sql(f"INSERT INTO conversas(contato_id, ultima_entrada_em) VALUES({cid}, now() - interval '{escreveu} min')")
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em,processada_em) VALUES({cid},'in-{t}','entrada','texto','e ai?',now() - interval '{escreveu} min',now())")
        self.sql(f"UPDATE contatos SET fila_ultima_de = 'cliente', fila_interacao_em = now() - interval '{escreveu} min' WHERE id = {cid}")
        self.sql(f"INSERT INTO falhas_agente(tipo,motivo,operacao,contato_id,criado_em) VALUES('chatmaster','handoff|reaviso','vigia',{cid},now() - interval '{reaviso} min')")
        self.sql(f"UPDATE handoffs SET motivo = motivo || '_reavisado' WHERE contato_id = {cid}")
        return cid

    def test_cliente_que_escreveu_depois_do_reaviso_volta_ao_agente(self):
        # revisao de 16/12: motivo de fora do barbeiro da equipe, a equipe nunca falou e o cliente escreveu 1 min depois da transferencia
        cid = self.reavisada_com_cliente("5500000000950", "pediu_pessoa", reaviso=50)
        self.assertEqual(self.vigia(), [])  # 50 min desde o reaviso: espera
        self.sql("UPDATE falhas_agente SET criado_em = now() - interval '65 min'")
        l = self.vigia()
        self.assertEqual([(x[0], x[5], x[6], x[7]) for x in l], [(str(cid), "t", "f", "pediu_pessoa_reavisado")])
        r = self.run_q("bv-vigia", "Gravar encerramento", [cid, 200, l[0][2], H, l[0][3] == "t", l[0][4], True]).split("|")
        self.assertEqual(r[:2], [str(cid), "5500000000950"])
        self.assertEqual(self.sql("SELECT situacao || ':' || encerrado_por FROM handoffs"), "encerrado:vigia")
        # o turno de retorno leva a mensagem de 129 min atras (fora da janela de 110) e a sessao segue viva
        t = self.run_q("bv-vigia", "Montar retorno", [cid, "5500000000950", 335, 120]).split("|")
        self.assertEqual(t[3], "1")
        self.assertIn('"conteudo" : "e ai?"', t[4])
        # a sessao segue viva (menos de 120 min) e a agenda ainda e relida (mais de 30 min, reler do Preparar)
        self.assertEqual(self.sql(f"SELECT ultima_entrada_em BETWEEN now() - interval '111 min' AND now() - interval '109 min' FROM conversas WHERE contato_id = {cid}"), "t")
        # a ultima entrada tambem conta: o cliente escreveu ha 50 min, espera
        self.sql("TRUNCATE contatos CASCADE;")
        self.reavisada_com_cliente("5500000000951", "atraso", escreveu=50)
        self.assertEqual(self.vigia(), [])

    def test_retorno_comum_nao_mexe_na_ultima_entrada_e_o_reler_segue(self):
        # segunda revisao de 16/12: o retorno comum (equipe respondeu e parou, cliente escreveu ha 70 min) mantem a pausa; o reler do Preparar
        # (ultima entrada ha mais de conversa.reler_agenda_min, 30) continua verdadeiro, e a sessao (120 min) continua viva
        cid = int(self.sql(f"INSERT INTO contatos(telefone,ticket_id,fila_id,fila_ultima_de,fila_interacao_em) VALUES('5500000000955',955,{H},'cliente',now()-interval '70 min') RETURNING id"))
        self.sql(f"INSERT INTO conversas(contato_id, ultima_entrada_em) VALUES({cid}, now() - interval '70 min')")
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em) VALUES({cid},'equipe-r1','saida','texto','oi, tudo certo',now()-interval '80 min')")
        self.sql(f"INSERT INTO mensagens(contato_id,mensagem_id_canal,direcao,tipo,conteudo,criado_em,processada_em) VALUES({cid},'in-r1','entrada','texto','e amanha?',now()-interval '70 min',now())")
        t = self.run_q("bv-vigia", "Montar retorno", [cid, "5500000000955", 335, 120]).split("|")
        self.assertEqual(t[3], "1")
        self.assertEqual(self.sql(f"SELECT ultima_entrada_em BETWEEN now() - interval '71 min' AND now() - interval '69 min' FROM conversas WHERE contato_id = {cid}"), "t")
        self.assertEqual(self.sql(f"SELECT ultima_entrada_em < now() - interval '30 min' AND ultima_entrada_em > now() - interval '120 min' FROM conversas WHERE contato_id = {cid}"), "t")

    def test_sem_fala_do_cliente_ou_barbeiro_da_equipe_fica_com_a_equipe(self):
        self.reavisada_com_cliente("5500000000952", "barbeiro_humano", reaviso=65)  # barbeiro da equipe: nada muda, fica (segundo aviso so em 3 h)
        self.assertEqual(self.vigia(), [])
        # retorno comum (sem transferencia reavisada) segue com a janela de 110 min: a mensagem velha nao entra
        self.sql("TRUNCATE contatos CASCADE;")
        cid = self.reavisada_com_cliente("5500000000953", "pediu_pessoa")
        self.sql(f"UPDATE handoffs SET situacao = 'encerrado', encerrado_em = now(), encerrado_por = 'retorno' WHERE contato_id = {cid}")
        self.assertEqual(self.run_q("bv-vigia", "Montar retorno", [cid, "5500000000953", 335, 120]), "")

    def test_cala_ve_a_fala_da_equipe_de_mais_de_24_h(self):
        # revisao de 16/12 (25/12 e 01/01 com a loja fechada): transferencia ha 40 h e a equipe falou ha 38 h; nao e transferencia silenciosa
        for ultima, mins, esperado in (("cliente", 70, ("t", "f")), ("equipe", 38 * 60, ("f", "f"))):
            self.sql("TRUNCATE contatos CASCADE;")
            self.parado("5500000000960", "nao_resolvi", ultima=ultima, mins=mins, hmin=40 * 60, equipe=38 * 60, texto="oi, tudo certo")
            self.assertEqual([(x[5], x[6]) for x in self.vigia()], [esperado], ultima)  # cliente por ultimo volta; equipe por ultimo encerra calado

    def test_mensagem_cruzada_atrasada_nao_tira_a_fila_humana(self):
        # revisao de 16/12: o evento da mensagem que cruzou com a transferencia chega depois do Registrar handoff, com a fila do agente
        cid = self.transferir("5500000000970", "nao_resolvi", 200)
        self.cliente("5500000000970", A, True)
        self.assertEqual(self.estado("5500000000970"), f"{H}|-")  # mantem a fila humana sem virar marca `fala`
        self.cliente("5500000000970", A, False)  # vale sem a chave do P9
        self.assertEqual(self.estado("5500000000970"), f"{H}|-")
        self.sql(f"UPDATE handoffs SET iniciado_em = now() - interval '31 seconds' WHERE contato_id = {cid}")
        self.cliente("5500000000970", A, True)  # passados 30 s, a fila do agente no evento e devolucao da equipe
        self.assertEqual(self.estado("5500000000970"), f"{A}|-")
        self.transferir("5500000000971", "nao_resolvi", 500)  # transferencia recusada: a fila humana nunca foi gravada
        self.cliente("5500000000971", A, True)
        self.assertEqual(self.estado("5500000000971"), f"{A}|-")

    def test_segundo_aviso_ao_barbeiro_da_equipe_ja_reavisado(self):
        self.parado("5500000000930", "barbeiro_humano_reavisado", mins=400, hmin=600)
        cid = int(self.sql("SELECT id FROM contatos"))
        reaviso = lambda m: self.sql(f"DELETE FROM falhas_agente; INSERT INTO falhas_agente(tipo,motivo,operacao,contato_id,criado_em) VALUES('chatmaster','handoff|reaviso','vigia',{cid},now()-interval '{m} min')")
        reaviso(170)
        self.assertEqual(self.vigia(), [])  # 3 h contadas do reaviso, nao do inicio da transferencia
        reaviso(190)
        self.assertEqual([(x[5], x[6], x[7]) for x in self.vigia()], [("f", "t", "barbeiro_humano_reavisado")])
        self.assertEqual(self.marcar(cid, "barbeiro_humano"), "")  # motivo visto antes do reaviso: nao repete
        self.assertEqual(self.marcar(cid, "barbeiro_humano_reavisado").split("|")[3], "t")
        self.assertEqual(self.marcar(cid, "barbeiro_humano_reavisado"), "")
        self.assertEqual((self.sql("SELECT motivo FROM handoffs"), self.sql("SELECT motivo FROM falhas_agente ORDER BY id DESC LIMIT 1")),
                         ("barbeiro_humano_reavisado_2", "handoff|segundo_aviso"))
        self.sql("UPDATE falhas_agente SET criado_em = now() - interval '900 min'")
        self.assertEqual(self.vigia(), [])  # sem terceiro aviso, e a conversa segue com a equipe
        self.assertEqual(self.sql("SELECT situacao FROM handoffs"), "aberto")
        # reavisada antes desta versao (sem registro): conta do inicio da transferencia
        self.sql("TRUNCATE contatos CASCADE;")
        self.parado("5500000000931", "barbeiro_humano_reavisado", mins=400, hmin=200)
        self.assertEqual(len(self.vigia()), 1)
        # a equipe respondeu depois do reaviso: sem segundo aviso
        self.sql("TRUNCATE contatos CASCADE;")
        self.parado("5500000000932", "barbeiro_humano_reavisado", ultima="equipe", mins=30, hmin=600, equipe=30, texto="oi, tudo certo")
        self.assertEqual(self.vigia(), [])

    def test_segundo_aviso_espera_a_loja_aberta_ha_3_horas(self):
        # abriu ha 2 h: aberta agora e 60 min atras, fechada 180 min atras, a qualquer hora. Por dia da semana: o dia de (agora - 120 min)
        # abre na hora dele; o de agora, se for outro (virada da meia-noite), abre o dia todo; os demais ficam fechados
        func = self.sql("SELECT jsonb_object_agg(d, w) FROM (SELECT DISTINCT ON (d) d, w FROM (SELECT extract(isodow FROM t)::int::text d, k, CASE WHEN k = 0 THEN jsonb_build_array(to_char(t, 'HH24:MI'), '24:00') ELSE '[\"00:00\",\"24:00\"]'::jsonb END w FROM (VALUES (0, now() - interval '120 min'), (1, now())) v(k, x), LATERAL (SELECT x AT TIME ZONE 'America/Sao_Paulo' t) s) y ORDER BY d, k) z")
        q = lambda: [(x[7], x[6]) for x in (l.split("|") for l in self.run_q("bv-vigia", "Filas paradas", [True, H, 60, False, True, func, "[]", 180, 0]).splitlines())]
        self.parado("5500000000940", "barbeiro_humano_reavisado", mins=400, hmin=600)
        self.assertEqual(q(), [])
        self.transferir("5500000000941", "pediu_pessoa", 200, hmin=70)
        self.assertEqual(q(), [("pediu_pessoa", "t")])  # o reaviso de 60 min sai; o segundo aviso espera


if __name__ == "__main__":
    unittest.main()
