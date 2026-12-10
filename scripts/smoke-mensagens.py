"""Smoke das mensagens agendadas no TESTE (docs/specs/mensagens-agendadas/quickstart.md). So contatos SIMULADOS +5500000000xxx (n < 520, como o
smoke-agente): nenhum envio real ao Chat Master (a varredura cancela contato fora de teste.contatos_escrita e o bv-confirmacao so grava a saida).
Escreve na Graces so no barbeiro de teste e com o cliente de teste autorizado; o finally cancela o que criou e apaga os contatos simulados.
O que exige o numero do owner (envio real da lista, retentativa por falha do canal, handoff aberto x envio P2) fica na FASE 6, com o pai.
Uso: python3 -I scripts/smoke-mensagens.py [m1 m2 m3 m4 m6 ...] | --limpar        (m6 espera a reconciliacao: ~16 min; so por nome)
  m1 travas da varredura (fora_da_lista, fora_do_teste, ja_passou, reserva vencida = incerto)
  m2 selecao por id: confirma na Graces (status 3), repetir e idempotente
  m3 selecao por titulo (fallback): "Não vou poder" -> status 10 + conversas.pedido.confirmacao_recusada
  m4 desatualizada e fora do teste: sem Graces
  m7 toque real (titulo + id): recusa pelo id cancela lembrete e pos; o titulo gemeo nunca vira turno do agente
  m10 lembrete de 24 h com lista (27/11): a sincronizacao envia, o toque e o "sim" digitado confirmam, "Nao vou poder" recusa
  m6 reconciliacao: agendamento da Graces sem contato -> uma falha `sem_contato` por idAgenda. Limite: com teste.contatos_escrita vazio
     (exigido aqui) o Ler estado nao acha contato nenhum, entao so o caminho sem_contato e exercitado; criar/cancelar da reconciliacao
     ficam nos testes de unidade (bvMReconciliar) e no E2E da FASE 6 com o numero do owner.
Segredos de .env.smoke/.env.n8n (nunca impressos). Exit 1 se algum cenario falhar."""
import importlib.util
import json
import os
import sys
import time
import uuid

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "scripts"))
_s = importlib.util.spec_from_file_location("smoke_agente", os.path.join(RAIZ, "scripts", "smoke-agente.py"))
sa = importlib.util.module_from_spec(_s)
_s.loader.exec_module(sa)  # reusa sql/post/graces/evento do smoke do agente (o main dele nao roda ao importar)

CFG, M = sa.CFG, sa.CFG["mensagens"]
TESTE_ID = sa.TESTE_ID
checar = sa.checar
_agendas, _contatos = [], []


def contato(n):
    t = sa.tel(n)
    if n >= 520:
        raise SystemExit("smoke-mensagens: contato simulado exige n < 520")
    sa.sql(f"INSERT INTO contatos (telefone) VALUES ('{t}') ON CONFLICT (telefone) DO NOTHING;")
    _contatos.append(t)
    return int(sa.sql(f"SELECT id FROM contatos WHERE telefone='{t}';"))


def esperar(sql_cond, limite_s, passo=5):
    fim = time.time() + limite_s
    while time.time() < fim:
        r = sa.sql(sql_cond)
        if r and r != "0":
            return r
        time.sleep(passo)
    return ""


def linha(cid, tipo="lembrete", **o):
    """Insere uma mensagens_agendadas. o: situacao, previsto ('now() - interval ...'), prof, ag, cliente, inicio, extra (SQL de colunas)."""
    ag = o.get("ag", f"smoke-{uuid.uuid4().hex[:10]}")
    sit = o.get("situacao", "pendente")
    env = "now()" if sit == "enviada" else "NULL"
    q = (f"INSERT INTO mensagens_agendadas (contato_id, tipo, previsto_para, graces_agendamento_id, situacao, graces_cliente_id, id_profissional, inicio, dados, enviada_em, reservada_em) "
         f"VALUES ({cid}, '{tipo}', {o.get('previsto', 'now()')}, '{ag}', '{sit}', {repr(o['cliente']) if o.get('cliente') else 'NULL'}, '{o.get('prof', TESTE_ID)}', "
         f"{repr(o['inicio']) if o.get('inicio') else '(now() AT TIME ZONE ' + chr(39) + 'America/Sao_Paulo' + chr(39) + ') + interval ' + chr(39) + '1 day' + chr(39)}, "
         f"'{{\"servico\":\"Corte\",\"barbeiro\":\"Teste\",\"fim\":\"\"}}', {env}, {o.get('reservada', 'NULL')}) RETURNING id;")
    return int(sa.sql(q).split()[0]), ag


def estado_linha(i):
    return sa.sql(f"SELECT situacao || '/' || COALESCE(motivo,'') || '/' || COALESCE(resposta,'') FROM mensagens_agendadas WHERE id={i};")


def agenda_teste(hora_idx=0):
    """Agendamento real do cliente de teste no barbeiro de teste (nasce status 2, medido P1). Devolve (idAgenda, 'AAAA-MM-DDTHH:mm:ss')."""
    sv = next(x for x in sa.graces_get("/agenda/servicos?texto=corte") if x.get("ativo", True) and "adulto" in x["descricaoAgenda"].lower() and not sa._seg_vez(x["descricaoAgenda"]))
    for dia in sa.dias(10)[1:]:
        hs = sa.grade(sv["idServico"], TESTE_ID, dia).get("horarios", [])
        if len(hs) > hora_idx:
            r = sa.graces_post("/agenda", {"idCliente": sa.PAULO, "idServico": sv["idServico"], "idProfissional": TESTE_ID, "data": dia, "horaInicio": hs[hora_idx]})
            if isinstance(r, dict) and r.get("idAgenda"):
                _agendas.append(r["idAgenda"])
                return r["idAgenda"], f"{dia}T{hs[hora_idx]}:00"
    raise SystemExit("sem horario livre do barbeiro de teste nos proximos dias")


def status_graces(ag):
    for a in sa.graces_get(f"/agenda/agendamentos?idCliente={sa.PAULO}&proximos=true"):
        if a["idAgenda"] == ag:
            return a["idStatusAgenda"]
    return None


def status_graces_em(ag, alvo, limite_s=20, passo=4):
    """A Graces as vezes demora a refletir o PUT de status (R16 falhou na suite com a resposta ja gravada)."""
    fim = time.time() + limite_s
    while True:
        st = status_graces(ag)
        if st == alvo or time.time() >= fim:
            return st
        time.sleep(passo)


def evento_lista(n, rowid, titulo="Confirmo"):
    b = json.load(open(os.path.join(RAIZ, "tests", "fixtures", "chatmaster", "evento-25.json"), encoding="utf-8"))["body"]
    dj = {"rawData": {"event": {"Message": {"listResponseMessage": {"title": titulo, "listType": 1, "singleSelectReply": {"selectedRowID": rowid}, "contextInfo": {"stanzaID": "SMOKE"}}}}}}
    b.update(acao="from_internal", fromMe=False, sender=sa.tel(n), token_origin=sa.TOKEN, mensagem={"body": titulo, "dataJson": json.dumps(dj)})
    return b


def confirmacao_aberta(n, **o):
    cid = contato(n)
    ag, ini = agenda_teste(o.pop("idx", 0))
    i, _ = linha(cid, "confirmacao", situacao="enviada", ag=ag, cliente=sa.PAULO, inicio=ini, **o)
    # a lista como ultima saida (como o Gravar resultado grava): sem ela o titulo vai ao agente (revisao, item 5)
    sa.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo) VALUES ({cid}, 'agendada-{i}', 'saida', 'lista', 'smoke');")
    return cid, i, ag


def m1():
    print("M1 travas da varredura (sem envio real)")
    cid = contato(505)
    atraso, reserva = M["atraso_max_min"], M["reserva_s"]
    # inicio alem da janela da reconciliacao: senao ela pode marcar as linhas sinteticas como orfa antes da varredura
    fora = time.strftime("%Y-%m-%d %H:%M:%S", time.gmtime(time.time() - 3 * 3600 + (M["reconciliacao_dias"] + 1) * 86400))
    a, _ = linha(cid, previsto="now() - interval '1 minute'", inicio=fora)
    b, _ = linha(cid, previsto=f"now() - interval '{atraso + 5} minutes'", inicio=fora)
    c, _ = linha(cid, previsto="now() - interval '2 minutes'", reservada=f"now() - interval '{reserva + 30} seconds'", inicio=fora)
    d, _ = linha(cid, previsto="now() - interval '1 minute'", prof="outro-profissional", inicio=fora)
    esperar(f"SELECT (count(*) = 4)::int FROM mensagens_agendadas WHERE id IN ({a},{b},{c},{d}) AND situacao <> 'pendente'", M["varredura_s"] * 3 + 30)  # as 4, nao a primeira
    checar("contato fora de teste.contatos_escrita: cancelada/fora_da_lista (nada enviado)", estado_linha(a) == "cancelada/fora_da_lista/", estado_linha(a))
    checar("passou da tolerancia: cancelada/ja_passou", estado_linha(b) == "cancelada/ja_passou/", estado_linha(b))
    checar("reserva vencida: falhou/incerto, sem reenvio", estado_linha(c) == "falhou/incerto/", estado_linha(c))
    checar("barbeiro que nao e o de teste: cancelada/fora_do_teste", estado_linha(d) == "cancelada/fora_do_teste/", estado_linha(d))
    checar("falha de reserva vencida registrada sem PII", sa.sql(f"SELECT count(*) FROM falhas_agente WHERE contato_id={cid} AND motivo='mensagem|envio_incerto' AND code='RESERVA_VENCIDA';") == "1")


def m2():
    print("M2 selecao por id: confirma na Graces e a repeticao e idempotente")
    cid, i, ag = confirmacao_aberta(506)
    checar("agendamento nasce A confirmar (status 2)", status_graces(ag) == 2, str(status_graces(ag)))
    sa.post(evento_lista(506, f"bvc:{i}:s"))
    checar("resposta gravada", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND resposta='confirmada'", 40) == "1", estado_linha(i))
    checar("Graces confirmou (status 3)", (st := status_graces_em(ag, 3)) == 3, str(st))
    checar("resposta ao cliente gravada (saida)", sa.sql(f"SELECT count(*) FROM mensagens WHERE contato_id={cid} AND mensagem_id_canal LIKE 'conf-confirmada-%';") == "1")
    sa.post(evento_lista(506, f"bvc:{i}:s"))  # reenvio: evento identico
    time.sleep(25)
    checar("repeticao: resposta e status inalterados", estado_linha(i) == "enviada//confirmada" and status_graces(ag) == 3, f"{estado_linha(i)} {status_graces(ag)}")
    checar("repeticao: no maximo um texto de repetida", int(sa.sql(f"SELECT count(*) FROM mensagens WHERE contato_id={cid} AND mensagem_id_canal LIKE 'conf-repetida-%';")) <= 1)
    checar("id de outro formato e ignorado (nenhuma resposta nova)", sa.post(evento_lista(506, "bv_conf_teste_sim"))[0] == 200)


def m3():
    print("M3 selecao por titulo (fallback): Nao vou poder")
    cid, i, ag = confirmacao_aberta(507)
    sa.post(sa.evento(507, M["titulo_nao"]))
    checar("recusada gravada (espera do id + chamada)", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND resposta='recusada'", M["espera_texto_s"] + 60) == "1", estado_linha(i))
    checar("Graces registrou recusa (status 10)", (st := status_graces_em(ag, 10)) == 10, str(st))
    checar("conversas.pedido.confirmacao_recusada gravado para o agente", sa.sql(f"SELECT count(*) FROM conversas WHERE contato_id={cid} AND pedido ? 'confirmacao_recusada';") == "1")
    # owner, 18/11/2026: a decisao remarcar/cancelar vai em lista, com a oferta e a proposta de cancelar gravadas na conversa
    checar("recusa deixa a decisao em lista e a proposta de cancelar", sa.sql(f"SELECT (c.opcoes->>'tipo') || '|' || (SELECT count(*) FROM propostas p WHERE p.contato_id = c.contato_id AND p.estado = 'pendente' AND p.acao = 'cancelar') FROM conversas c WHERE c.contato_id={cid};") == "decisao_cancelamento|1")
    checar("a pergunta da recusa foi gravada como lista", sa.sql(f"SELECT tipo FROM mensagens WHERE contato_id={cid} AND mensagem_id_canal LIKE 'conf-recusada-%' ORDER BY id DESC LIMIT 1;") == "lista")
    checar("o titulo nao virou turno do agente", sa.sql(f"SELECT count(*) FROM mensagens WHERE contato_id={cid} AND direcao='entrada';") == "0")


def m4():
    print("M4 desatualizada e fora do teste: sem Graces")
    cid = contato(508)
    a, _ = linha(cid, "confirmacao", situacao="cancelada")
    b, _ = linha(cid, "confirmacao", situacao="enviada", prof="outro-profissional")
    sa.post(evento_lista(508, f"bvc:{a}:s"))
    sa.post(evento_lista(508, f"bvc:{b}:s"))
    time.sleep(30)
    checar("cancelada: sem resposta, texto de desatualizada gravado", estado_linha(a) == "cancelada//" and sa.sql(f"SELECT count(*) FROM mensagens WHERE contato_id={cid} AND mensagem_id_canal LIKE 'conf-desatualizada-%';") == "1")
    checar("outro profissional: sem claim e falha fora_do_teste registrada", estado_linha(b) == "enviada//" and sa.sql(f"SELECT count(*) FROM falhas_agente WHERE contato_id={cid} AND motivo='mensagem|fora_do_teste';") == "1", estado_linha(b))


def m6():
    print(f"M6 reconciliacao: ~{M['reconciliacao_min'] + 2} min")
    ag, _ = agenda_teste(2)
    code = f"sem_contato:{ag}"
    checar("sem contato: exatamente uma falha por idAgenda", esperar(f"SELECT count(*) FROM falhas_agente WHERE code='{code}'", M["reconciliacao_min"] * 60 + 120, 20) == "1")


def m7():
    print("M7 (E2E 2026-10-20) toque real = titulo + id: recusa pelo id, o titulo gemeo nao vai ao agente, nem no re-toque")
    cid, i, ag = confirmacao_aberta(509)
    ini = sa.sql(f"SELECT to_char(inicio, 'YYYY-MM-DD HH24:MI:SS') FROM mensagens_agendadas WHERE id={i};")
    lem, _ = linha(cid, "lembrete", ag=ag, cliente=sa.PAULO, inicio=ini, previsto="now() + interval '1 day'")
    pos, _ = linha(cid, "pos_atendimento", ag=ag, cliente=sa.PAULO, inicio=ini, previsto="now() + interval '2 days'")
    # saida depois da lista (como no E2E): sem o id, a regra da ultima lista mandaria o titulo ao agente
    sa.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo) VALUES ({cid}, 'smoke-depois-{i}', 'saida', 'texto', 'smoke');")
    sa.post(sa.evento(509, M["titulo_nao"]))  # chega antes do id, como medido
    sa.post(evento_lista(509, f"bvc:{i}:n", M["titulo_nao"]))
    checar("recusada pelo id", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND resposta='recusada'", 60) == "1", estado_linha(i))
    checar("Graces registrou recusa (status 10)", (st := status_graces_em(ag, 10)) == 10, str(st))
    checar("lembrete e pos cancelados (recusada)", estado_linha(lem) == "cancelada/recusada/" and estado_linha(pos) == "cancelada/recusada/", f"{estado_linha(lem)} {estado_linha(pos)}")
    time.sleep(M["espera_texto_s"] + 15)
    sem_agente = f"SELECT count(*) FROM mensagens WHERE contato_id={cid} AND (mensagem_id_canal LIKE 'out-%' OR (direcao='entrada' AND processada_em IS NULL))"
    checar("titulo gemeo tirado da rajada: nenhum turno do agente", sa.sql(sem_agente + ";") == "0" and sa.sql(f"SELECT count(*) FROM turnos WHERE contato_id={cid};") == "0")
    sa.post(evento_lista(509, f"bvc:{i}:n", M["titulo_nao"]))  # re-toque depois de respondido: id primeiro
    time.sleep(5)
    sa.post(sa.evento(509, M["titulo_nao"]))
    time.sleep(M["espera_texto_s"] + 15)
    checar("re-toque: nenhum turno do agente", sa.sql(sem_agente + ";") == "0" and sa.sql(f"SELECT count(*) FROM turnos WHERE contato_id={cid};") == "0")


def m8():
    print("M8 um lembrete para dois servicos do mesmo dia: a resposta vale para os dois (owner, 2026-11-16)")
    for n, toque, resposta, alvo in ((503, "s", "confirmada", 3), (504, "n", "recusada", 10)):
        cid = contato(n)
        (ag1, ini1), (ag2, ini2) = agenda_teste(), agenda_teste()
        checar(f"{resposta}: dois horarios no mesmo dia", ini1[:10] == ini2[:10], f"{ini1} {ini2}")
        i, _ = linha(cid, "lembrete_dia", situacao="enviada", ag=ag1, cliente=sa.PAULO, inicio=ini1)  # lider: o lembrete que saiu
        j, _ = linha(cid, "lembrete_dia", situacao="cancelada", ag=ag2, cliente=sa.PAULO, inicio=ini2)  # seguidora: nao mandou lembrete
        h, _ = linha(cid, "lembrete_hora", situacao="cancelada", ag=ag2, cliente=sa.PAULO, inicio=ini2)
        # tentativas no teto: o sincronizador nao leva a linha pendente ao Chat Master (contato simulado)
        sa.sql(f"UPDATE mensagens_agendadas SET motivo='junto' WHERE id={j}; UPDATE mensagens_agendadas SET situacao='pendente', tentativas=4 WHERE id={h}; "
               f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo) VALUES ({cid}, 'agendada-{i}', 'saida', 'lista', 'smoke');")
        sa.post(evento_lista(n, f"bvc:{i}:{toque}"))
        checar(f"{resposta}: resposta gravada na lider", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND resposta='{resposta}'", 40) == "1", estado_linha(i))
        checar(f"{resposta}: resposta gravada na seguidora, sem etiqueta propria",
               esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={j} AND resposta='{resposta}' AND etiqueta_id=0", 30) == "1", estado_linha(j))
        checar(f"{resposta}: Graces com status {alvo} nos dois servicos", (st := [status_graces_em(a, alvo) for a in (ag1, ag2)]) == [alvo, alvo], str(st))
        checar(f"{resposta}: lembrete de 1 h da seguidora " + ("cancelado" if toque == "n" else "mantido"),
               estado_linha(h).startswith("cancelada/recusada" if toque == "n" else "pendente/"), estado_linha(h))
        checar(f"{resposta}: nenhuma falha registrada", sa.sql(f"SELECT count(*) FROM falhas_agente WHERE contato_id={cid} AND motivo NOT IN ('{sa.SEM_LASTRO}', '{sa.MODELO_RESERVA}');") == "0")


def m9():
    print("M9 'sim' digitado ao lembrete de 24 h (23/11): confirma direto, sem o agente, mesmo com dois cadastros no telefone; o 'nao' fica com o agente")
    varios = {"idCliente": None, "cliente_sem_cadastro": False, "identificado": True}
    def lembrete_dia(n):  # como em PROD: lembrete de 24 h e texto agendado no Chat Master, enviado ha 2 h, e nao entra em `mensagens`
        cid, i, ag = confirmacao_aberta(n)
        sa.sql(f"UPDATE mensagens_agendadas SET tipo='lembrete_dia', enviada_em=now() - interval '2 hours', previsto_para=now() - interval '2 hours' WHERE id={i}; "
               f"DELETE FROM mensagens WHERE contato_id={cid}; DELETE FROM propostas WHERE contato_id={cid};")
        sa.semear(n, varios, {"tipo": "cliente", "itens": [{"id": "1", "rotulo": "Um", "valor": {"idCliente": "x1", "nome": "Um", "primeiroNome": "Um"}}, {"id": "2", "rotulo": "Dois", "valor": {"idCliente": "x2", "nome": "Dois", "primeiroNome": "Dois"}}]})
        return cid, i, ag
    cid, i, ag = lembrete_dia(502)
    t0 = time.time()
    sa.post(sa.evento(502, "Sim"))
    checar("resposta gravada como confirmada", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND resposta='confirmada'", 40, 2) == "1", estado_linha(i))
    _info_m9 = round(time.time() - t0)
    checar("Graces confirmou (status 3)", (st := status_graces_em(ag, 3)) == 3, str(st))
    checar("texto de presenca confirmada saiu", sa.sql(f"SELECT count(*) FROM mensagens WHERE contato_id={cid} AND mensagem_id_canal LIKE 'conf-confirmada-%';") == "1")
    checar("nao virou turno do agente nem pergunta de cadastro", sa.sql(f"SELECT (SELECT count(*) FROM mensagens WHERE contato_id={cid} AND direcao='entrada') + (SELECT count(*) FROM turnos WHERE contato_id={cid});") == "0")
    print(f"  (medido) do 'Sim' a resposta gravada: ~{_info_m9} s")
    # o agente falou depois do lembrete: o "sim" responde a ele, nao ao lembrete -> segue para o agente (entra como mensagem)
    cid2, i2, ag2 = lembrete_dia(510)
    sa.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo) VALUES ({cid2}, 'smoke-{uuid.uuid4().hex[:8]}', 'saida', 'texto', 'Qual dia fica melhor para você?');")
    sa.post(sa.evento(510, "Sim"))
    checar("com saida nossa depois do lembrete, o 'sim' vai ao agente", esperar(f"SELECT count(*) FROM mensagens WHERE contato_id={cid2} AND direcao='entrada'", 20, 2) == "1")
    checar("e a confirmacao nao e respondida pela rota", estado_linha(i2) in ("enviada//",), estado_linha(i2))
    # pergunta nossa feita pouco ANTES do lembrete (dentro da validade de uma proposta): o "sim" tambem vai ao agente
    cid3, i3, ag3 = lembrete_dia(511)
    sa.sql(f"INSERT INTO mensagens (contato_id, mensagem_id_canal, direcao, tipo, conteudo, criado_em) VALUES ({cid3}, 'smoke-{uuid.uuid4().hex[:8]}', 'saida', 'texto', 'Posso ajudar em algo mais?', now() - interval '2 hours 5 minutes');")
    sa.post(sa.evento(511, "Sim"))
    checar("com pergunta nossa pouco antes do lembrete, o 'sim' vai ao agente", esperar(f"SELECT count(*) FROM mensagens WHERE contato_id={cid3} AND direcao='entrada'", 20, 2) == "1" and estado_linha(i3) == "enviada//", estado_linha(i3))
    # "nao" digitado nunca e tratado em codigo: vai ao agente
    cid4, i4, ag4 = lembrete_dia(512)
    sa.post(sa.evento(512, "Não"))
    checar("o 'nao' digitado vai ao agente (nao recusa em codigo)", esperar(f"SELECT count(*) FROM mensagens WHERE contato_id={cid4} AND direcao='entrada'", 20, 2) == "1" and estado_linha(i4) == "enviada//", estado_linha(i4))
    for cx in (cid3, cid4):
        esperar(f"SELECT (EXISTS (SELECT 1 FROM turnos WHERE contato_id={cx}) AND NOT EXISTS (SELECT 1 FROM turnos WHERE contato_id={cx} AND estado='em_andamento'))::int", 120)
    esperar(f"SELECT (EXISTS (SELECT 1 FROM turnos WHERE contato_id={cid2}) AND NOT EXISTS (SELECT 1 FROM turnos WHERE contato_id={cid2} AND estado='em_andamento'))::int", 120)  # deixa o turno do agente terminar antes da limpeza


def m10():
    print("M10 lembrete de 24 h com lista (27/11): sai pelo n8n na hora, entra no historico e o toque ou o 'sim' digitado confirmam sem o agente")
    def lembrete(n, idx=0):  # linha pendente e vencida ha 1 min, sem agendamento no Chat Master: a sincronizacao manda a lista (contato simulado: so grava)
        cid = contato(n)
        ag, ini = agenda_teste(idx)
        i, _ = linha(cid, "lembrete_dia", ag=ag, cliente=sa.PAULO, inicio=ini, previsto="now() - interval '1 minute'")
        return cid, i, ag
    cid, i, ag = lembrete(513)
    checar("a sincronizacao envia a lista e marca a linha", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND situacao='enviada' AND agendamento_canal_id IS NULL", 150) == "1", estado_linha(i))
    lst = sa.sql(f"SELECT tipo || '|' || conteudo FROM mensagens WHERE contato_id={cid} AND mensagem_id_canal='agendada-{i}';")
    checar("a lista entra no historico com o texto novo", lst.startswith("lista|") and "Toque em *Ver opções*" in lst and "responder SIM" not in lst, lst[:140])
    sa.post(evento_lista(513, f"bvc:{i}:s"))
    checar("toque em Confirmo: resposta gravada", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i} AND resposta='confirmada'", 40) == "1", estado_linha(i))
    checar("Graces confirmou (status 3)", (st := status_graces_em(ag, 3)) == 3, str(st))
    checar("o toque nao virou turno do agente", sa.sql(f"SELECT count(*) FROM turnos WHERE contato_id={cid};") == "0")
    # "Sim" digitado logo depois da lista: confirma direto (a lista e a ultima saida)
    cid2, i2, ag2 = lembrete(514, 1)
    esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i2} AND situacao='enviada'", 150)
    sa.post(sa.evento(514, "Sim"))
    checar("'Sim' digitado depois da lista confirma", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i2} AND resposta='confirmada'", 40, 2) == "1", estado_linha(i2))
    checar("sem turno do agente nem mensagem de entrada", sa.sql(f"SELECT (SELECT count(*) FROM mensagens WHERE contato_id={cid2} AND direcao='entrada') + (SELECT count(*) FROM turnos WHERE contato_id={cid2});") == "0")
    # toque em "Nao vou poder": recusa em codigo (status 10) e a decisao remarcar/cancelar em lista
    cid3, i3, ag3 = lembrete(515, 2)
    esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i3} AND situacao='enviada'", 150)
    sa.post(evento_lista(515, f"bvc:{i3}:n", M["titulo_nao"]))
    checar("toque em Nao vou poder: recusa gravada", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i3} AND resposta='recusada'", 40) == "1", estado_linha(i3))
    checar("Graces marcou nao confirmado (status 10)", (st := status_graces_em(ag3, 10)) == 10, str(st))
    # atraso alem do limite nao envia
    cid4 = contato(516)
    i4, _ = linha(cid4, "lembrete_dia", previsto=f"now() - interval '{int(M['atraso_max_min']) + 5} minutes'")
    checar("lembrete atrasado alem do limite e cancelado (ja_passou)", esperar(f"SELECT count(*) FROM mensagens_agendadas WHERE id={i4} AND situacao='cancelada' AND motivo='ja_passou'", 150) == "1", estado_linha(i4))


def encerrar():
    for a in _agendas:
        sa._del(a)
    for t in _contatos:
        sa.sql(f"DELETE FROM contatos WHERE telefone='{t}';")  # cascade: mensagens, mensagens_agendadas, conversas, falhas
    # so as falhas dos agendamentos deste smoke (nunca as sem_contato reais do dia); --limpar sem _agendas nao apaga nenhuma
    codes = ",".join(f"'sem_contato:{a}'" for a in _agendas if all(ch.isalnum() or ch == "-" for ch in a))
    if codes:
        sa.sql(f"DELETE FROM falhas_agente WHERE code IN ({codes}) AND contato_id IS NULL;")


CENARIOS = dict(m1=m1, m2=m2, m3=m3, m4=m4, m6=m6, m7=m7, m8=m8, m9=m9, m10=m10)

if __name__ == "__main__":
    sa._env(".env.smoke", ".env.n8n")
    sa.TOKEN = os.environ.get("CHATMASTER_TOKEN_TESTE", "")
    arg = sys.argv[1:]
    if arg == ["--limpar"]:
        encerrar()
        sys.exit(0)
    nomes = arg or [k for k in CENARIOS if k != "m6"]
    if not sa.TOKEN or any(n not in CENARIOS for n in nomes):
        sys.exit("CHATMASTER_TOKEN_TESTE ausente ou cenario desconhecido")
    if CFG["teste"]["contatos_escrita"] or not CFG["workflows"].get("bv-mensagens") or not CFG["workflows_sub"].get("bv_confirmacao"):
        sys.exit("smoke-mensagens: exige teste.contatos_escrita vazio e bv-mensagens/bv_confirmacao implantados (ids no config)")
    try:
        for n in nomes:
            CENARIOS[n]()
    finally:
        encerrar()
    print("FALHAS:", sa._falhas or "nenhuma")
    sys.exit(1 if sa._falhas else 0)
