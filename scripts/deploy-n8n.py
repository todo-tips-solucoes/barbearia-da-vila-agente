"""Publica workflows/<nome>.json no n8n pela API publica: GET -> PUT -> publish por id do config (nunca POST no deploy).
Uso: deploy-n8n.sh integracao [--so NOME] | integracao --criar NOME (uma vez por workflow)
     deploy-n8n.sh producao --confirmar-id ID [--so NOME] | producao --criar NOME (exigem BV_DEPLOY_PRODUCAO_AUTORIZADO=sim)
N8N_API_URL/N8N_API_KEY do ambiente ou de .env.n8n (worktree, senao checkout principal; fora do git); nunca impressos.
Exit 0 ok, 1 falha de execucao, 2 uso invalido/alvo recusado."""
import argparse
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARQ = {"integracao": "integracao.json", "producao": "producao.json"}


class Falha(Exception):
    pass


class Api:
    def __init__(self, url, chave):
        self.url, self.chave = url.rstrip("/"), chave

    def __call__(self, metodo, rota, corpo=None):
        req = urllib.request.Request(
            self.url + "/api/v1" + rota, method=metodo,
            data=json.dumps(corpo).encode() if corpo is not None else None,
            headers={"X-N8N-API-KEY": self.chave, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:  # sem corpo: pode conter dados sensiveis
            raise Falha(f"{metodo} {rota} -> HTTP {e.code}") from None
        except (urllib.error.URLError, OSError) as e:
            raise Falha(f"{metodo} {rota} -> {type(e).__name__}") from None


def renderizar(texto, cfg, raiz):
    """Troca {{BV:a.b}} pelo valor do config, {{BV:INCLUDE:shared/x.js}} pelo arquivo (com os {{BV:a.b}} de dentro dele trocados
    tambem, um nivel so: config que varios nos usam fica num arquivo) e {{BV:TOKEN_SHA256}} por
    BV_WEBHOOK_TOKEN_SHA256 (PROD: BV_WEBHOOK_TOKEN_SHA256_PRODUCAO), de .env.n8n, nunca versionado.
    A linha `// BV:REQUIRE shared/x.js` (agente.js, mensagens.js) vira o conteudo do arquivo (shared/texto.js); no Node e um require. Valores entram escapados como conteudo de string JSON.
    "{{BV:NUM:a.b}}" (com aspas) vira o numero cru, para campos que o n8n exige numericos (ex.: executionTimeout)."""
    def num(m):
        v = cfg
        for p in m.group(1).split("."):
            if not isinstance(v, dict) or p not in v:
                raise Falha(f"placeholder {{{{BV:NUM:{m.group(1)}}}}} sem valor no config")
            v = v[p]
        if isinstance(v, bool) or not isinstance(v, int):
            raise Falha(f"placeholder NUM:{m.group(1)} nao e inteiro")
        return str(v)
    texto = re.sub(r'"\{\{BV:NUM:([^}]+)\}\}"', num, texto)

    def do_config(k):
        v = cfg
        for p in k.split("."):
            if not isinstance(v, dict) or p not in v:
                raise Falha(f"placeholder {{{{BV:{k}}}}} sem valor no config")
            v = v[p]
        return str(v)

    def sub(m):
        k = m.group(1)
        if k == "TOKEN_SHA256":
            # PROD na conexao 159, de outra conta do Chat Master (2026-11-15): o token_origin dos eventos e outro e o
            # hash tambem; com o hash do TESTE a recepcao de PROD recusava todo evento (401) e o agente ficava mudo
            var = "BV_WEBHOOK_TOKEN_SHA256_PRODUCAO" if cfg.get("ambiente") == "producao" else "BV_WEBHOOK_TOKEN_SHA256"
            v = os.environ.get(var, "")
            if not v:
                raise Falha(f"{var} ausente no .env.n8n")
        elif k.startswith("INCLUDE:"):
            with open(os.path.join(raiz, "workflows", k[8:]), encoding="utf-8") as f:
                # o INCLUDE citado em comentario do proprio arquivo fica como esta (um nivel so)
                v = re.sub(r"\{\{BV:([^}]+)\}\}", lambda i: i.group(0) if i.group(1).startswith("INCLUDE:") else do_config(i.group(1)), f.read())
            # "// BV:REQUIRE shared/x.js" no fim de uma linha: a linha vira o arquivo (so declaracoes repetiveis; ver shared/texto.js)
            def requer(i):
                with open(os.path.join(raiz, "workflows", i.group(1)), encoding="utf-8") as g:
                    return g.read().rstrip("\n")
            v = re.sub(r"^.*// BV:REQUIRE (\S+)[ \t]*$", requer, v, flags=re.M)
        else:
            v = do_config(k)
        return json.dumps(str(v), ensure_ascii=False)[1:-1]
    return re.sub(r"\{\{BV:([^}]+)\}\}", sub, texto)


def corpo_put(wf):
    return {k: wf[k] for k in ("name", "nodes", "connections")} | {"settings": wf.get("settings", {})}


def etapa(nome, fn, *a):
    try:
        return fn(*a)
    except Falha as e:
        raise Falha(f"etapa {nome}: {e}") from None


def implantar(api, nome, wid, wf):
    """GET -> guarda copia -> PUT -> publish. Falha no publish tenta restaurar o JSON anterior."""
    if not wid:
        raise Falha(f"etapa GET: workflow '{nome}' sem id no config (use --criar na primeira vez)")
    anterior = etapa("GET", api, "GET", f"/workflows/{wid}")
    fd, copia = tempfile.mkstemp(prefix=f"bv-{nome}-", suffix=".json")  # 600, fora do git
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(anterior, f)
    etapa("PUT", api, "PUT", f"/workflows/{wid}", corpo_put(wf))
    try:
        api("POST", f"/workflows/{wid}/publish", {})
    except Falha as e:
        try:
            api("PUT", f"/workflows/{wid}", corpo_put(anterior))
            estado = f"JSON anterior restaurado (copia em {copia})"
        except Falha:
            estado = f"restauracao FALHOU; JSON anterior em {copia}"
        raise Falha(f"etapa publish: {e}; {estado}") from None
    os.unlink(copia)
    return wid


def criar(api, cfg, arq_cfg, nome, wf):
    secao = "workflows_sub" if nome in cfg.get("workflows_sub", {}) else "workflows"  # mesmo criterio de main()
    if cfg.get(secao, {}).get(nome):
        raise Falha(f"'{nome}' ja tem id no config; --criar recusado")
    existentes = api("GET", "/workflows?" + urllib.parse.urlencode({"name": wf["name"], "limit": 250})).get("data", [])
    if any(w["name"] == wf["name"] for w in existentes):
        raise Falha(f"ja existe workflow com o nome '{wf['name']}' na instancia; --criar recusado")
    wid = api("POST", "/workflows", corpo_put(wf))["id"]
    cfg.setdefault(secao, {})[nome] = wid
    with open(arq_cfg, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return wid


def migracoes_pendentes(ambiente):
    """Migracoes de db/migrations ainda nao aplicadas (ou editadas depois de aplicadas) no banco do ambiente."""
    import _vps
    import migrar
    try:
        novas, div = migrar.planejar(migrar.BANCO["teste" if ambiente == "integracao" else "producao"], _vps.psql)
    except (RuntimeError, _vps.Recusado) as e:
        raise Falha(f"nao consegui conferir as migracoes do banco: {e}") from e
    return [n for _, n, _, _ in novas] + div


def main(argv=None, raiz=RAIZ, api=None, pendentes=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("ambiente", choices=list(ARQ))
    ap.add_argument("--confirmar-id")
    ap.add_argument("--so")
    ap.add_argument("--criar")
    a = ap.parse_args(argv)
    arq_cfg = os.path.join(raiz, "config", "ambientes", ARQ[a.ambiente])
    with open(arq_cfg, encoding="utf-8") as f:
        cfg = json.load(f)
    if a.ambiente == "producao":
        ids = [i for i in {**cfg.get("workflows_sub", {}), **cfg["workflows"]}.values() if i]
        # --criar nasce sem id (nao ha o que confirmar); atualizar exige --confirmar-id de um id de PROD do config
        if os.environ.get("BV_DEPLOY_PRODUCAO_AUTORIZADO") != "sim" or not (a.criar or (a.confirmar_id and a.confirmar_id in ids)):
            print("producao recusada: exige BV_DEPLOY_PRODUCAO_AUTORIZADO=sim e --confirmar-id igual ao id de PROD do config"
                  " (ou --criar).", file=sys.stderr)
            return 2
    try:
        sys.path.insert(0, os.path.join(RAIZ, "scripts"))  # python -I nao poe o diretorio do script no path
        import _smoke  # carregar_env unico: raiz da worktree e, em fallback, checkout principal
        _smoke.carregar_env(".env.n8n")
        api = api or Api(os.environ["N8N_API_URL"], os.environ["N8N_API_KEY"])
        subs = cfg.get("workflows_sub", {})
        todos = {**subs, **cfg["workflows"]}  # sub-workflows primeiro: o principal os referencia
        nomes = [a.criar] if a.criar else [n for n in todos if not a.so or n == a.so]
        if not nomes or (a.so and a.so not in todos):
            raise Falha("nenhum workflow para implantar")
        if a.ambiente == "producao":
            if "bv-captura" in nomes:
                print("producao recusada: bv-captura e so do TESTE.", file=sys.stderr)
                return 2
            # bv-mensagens nao consulta mensagens.ativo: a reconciliacao programa envios para todo contato com agenda na
            # Graces (tasks 2.7). So vai para PROD com mensagens.ativo true, depois do ok do owner; ate la fica fora.
            if cfg.get("mensagens", {}).get("ativo") is not True:
                if a.so == "bv-mensagens":
                    print("producao recusada: bv-mensagens so com mensagens.ativo true (ok do owner).", file=sys.stderr)
                    return 2
                nomes = [n for n in nomes if n != "bv-mensagens"]
            if "bv-recepcao" in nomes and not (cfg.get("webhook", {}).get("path") and cfg.get("chatmaster", {}).get("whatsapp_id")):
                print("producao recusada: webhook.path e chatmaster.whatsapp_id devem estar preenchidos.", file=sys.stderr)
                return 2
        # migracao antes do deploy (P10, 10/12): sem a tabela nova, o SQL do Falha envio N falha inteiro e a barreira do P3 cai
        falta = [] if a.criar else (pendentes or migracoes_pendentes)(a.ambiente)
        if falta:
            print(f"{a.ambiente} recusada: migracao pendente no banco ({', '.join(falta)}); aplique antes com scripts/migrar.py"
                  f" --alvo {'teste' if a.ambiente == 'integracao' else 'producao'}.", file=sys.stderr)
            return 2
        for nome in nomes:
            arq = os.path.join(raiz, "workflows", ("sub/" + nome.replace("_", "-") if nome in subs else nome) + ".json")
            with open(arq, encoding="utf-8") as f:
                bruto = f.read()
            # teste.* em PROD so com as chaves conhecidas e inertes (o codigo as usa atras de ambiente === 'integracao')
            # as chaves usadas dentro dos arquivos incluidos contam tambem (shared/config.js guarda a lista de escrita do TESTE)
            incluidos = "".join(open(os.path.join(raiz, "workflows", i), encoding="utf-8").read() for i in sorted(set(re.findall(r"\{\{BV:INCLUDE:([^}]+)\}\}", bruto))))
            usadas = set(re.findall(r"\{\{BV:(?:NUM:)?teste\.([a-z_]+)\}\}", bruto + incluidos))
            t = cfg.get("teste", {})
            # contato_nome_ids (D5, 08/12): a trava do nome do contato no Chat Master, so no TESTE; em PROD tem de ser []
            if a.ambiente == "producao" and usadas and (usadas - {"contatos_escrita", "redirecionar_escrita", "contato_nome_ids"}
                                                        or t.get("redirecionar_escrita") is not False or t.get("contatos_escrita") != []
                                                        or ("contato_nome_ids" in usadas and t.get("contato_nome_ids") != [])):
                print(f"producao recusada: {nome} usa chave teste.* fora das inertes (redirecionar_escrita false, contatos_escrita [],"
                      " contato_nome_ids []).",
                      file=sys.stderr)
                return 2
            wf = json.loads(renderizar(bruto, cfg, raiz))
            if a.criar:
                print(f"{nome} -> {criar(api, cfg, arq_cfg, nome, wf)}")
            else:
                wid = implantar(api, nome, todos.get(nome), wf)
                print(f"Workflow {wid} ({a.ambiente}, {nome}) atualizado e publicado.")
    except KeyError as e:
        print(f"variavel ausente: {e.args[0]} (defina em .env.n8n)", file=sys.stderr)
        return 1
    except (Falha, OSError) as e:
        print(f"falha: {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
