# Plano: apelidos do barbeiro que só a equipe agenda

## Como

1. `config/ambientes/{integracao,producao}.json`: `"apelidos": ["Jaime", "Jaimão", "Jaimao"]` no item do Jayme. O
   `scripts/deploy-n8n.py` já injeta `graces.barbeiros_humanos` inteiro nos três pontos que o usam:
   - `shared/config.js` (`bvGCfg().humanos`, nós do `bv-graces`);
   - `Preparar` (`cfg.graces.humanos`, para o prompt);
   - `Compor` (turno de retorno).

   O literal sai como lista Python, que é JS válido, também com acento. Isso foi conferido renderizando os dois ambientes e
   compilando os nós no node.
2. `shared/agente.js`, `bvBarbeiroHumano`: `[h.nome, ...h.apelidos]`, cada um normalizado por `bvNomeBarb` e procurado como
   palavra inteira, como o nome já era. Apelido vazio é ignorado. Sem `apelidos`, o config antigo funciona como antes.
3. `shared/agente.js`, `bvRegraBarbeiros`: `Jayme (apelidos: Jaime, Jaimão, Jaimao)`, mais duas frases: "não é barbeiro
   desconhecido" e "o nome dito só para chamar alguém não é pedido de horário". O rótulo "apelidos" foi escolhido para não
   confundir com o "também chamado" do `listar_barbeiros`, que manda seguir com o id.
4. Suíte: a referência da avaliadora (`referencia_graces`) cita os apelidos do config, e entra o roteiro R60.

## Fora do escopo

- Atalho pela fala do cliente (caso 175066).
- O `nomeCompleto` da Graces na comparação, como já era.
- Mudança nos nós, nas ligações ou no `Preparar`.

## Deploy

Os três workflows que recebem o config (`bv-graces`, `entregar-rajada` e os que incluem `shared/agente.js`) seguem a ordem de
sempre: `bv-graces` antes do `entregar-rajada`. Não há migração nem parâmetro novo além da chave no config.
