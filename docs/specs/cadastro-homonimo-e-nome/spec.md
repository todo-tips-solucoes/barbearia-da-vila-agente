# Cadastros homônimos sem lista e nome do contato da Graces

Frente F2 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, aprovada pelo owner
em 07/12, com o ajuste do item 1: o nome do contato no Chat Master passa a ser o cadastrado na Graces). Causas C3, D1 e D5.
Trilha completa.

## O quê

1. **Homônimos (C3, D1).** Quando o telefone tem mais de um cadastro na Graces e todos têm o mesmo nome (normalizado por
   `bvgNomeNorm`), é a mesma pessoa duplicada: o `identificar_cliente` não mostra lista. Num estágio só, lê em paralelo o
   histórico e os agendamentos futuros de até 3 cadastros (as mesmas 2 leituras do cadastro único) e escolhe o que tem agendamento
   futuro visível, senão o da visita mais recente, senão o primeiro. Daí segue o caminho do cadastro único (último atendimento,
   habitual, futuros). O `meus_agendamentos` sem cliente identificado faz a mesma escolha. `falhas_agente` recebe só o código
   `cliente|homonimo` (tipo `graces`), para a equipe unificar os cadastros. Falha numa das leituras não desfaz a identificação.
2. **Lista de nomes diferentes** (telefone de família) continua lista. Títulos que ficam iguais depois do corte de
   `lista.max_titulo` ganham um número (`Maria Aparecida dos (1)`, `(2)`), e cada toque resolve um id certo.
3. **Nome do contato (D5).** Com um cadastro só, com homônimos, ou logo depois do `cadastrar_cliente` aceito pela Graces, o
   contato no Chat Master passa a ter o nome da Graces (`nomeCliente` + `sobrenomeCliente`, por `bvMNomeProprio`). Nunca depois
   do `escolher_cliente` numa lista de nomes diferentes (o telefone é de mais de uma pessoa). O nome vem só da resposta da Graces
   (ou do que foi gravado nela no cadastro), nunca do modelo nem do texto do cliente. No máximo uma vez por sessão e só quando
   difere do nome gravado na sessão anterior (`conversas.pedido.contato_nome`).
4. **TESTE.** Os eventos simulados da suíte apontam para um contato real da conta de teste. Por isso, no TESTE, só os ids de
   `teste.contato_nome_ids` (o contato simulado do R58, número fictício) têm o nome trocado. Em PROD a lista não vale.

## Medição no Chat Master do TESTE (07/12)

Contato simulado criado para isso (id 242273, número fictício `5500000009999`, nome `ZZ BV MEDICAO ...`), com e-mail, cidade,
estado, referência, endereço, gênero, aniversário e um campo extra preenchidos. Lido por `GET /api/contacts/single` antes e
depois de cada passo:

| Passo | Resposta | Campos que mudaram |
|---|---|---|
| `POST /api/contact/update` `{id, name, number}` | 200 | só `name` |
| `POST /api/contact/update` `{id, name}` | 200 | só `name` (o número ficou) |
| `DELETE /api/contacts/{id}` e `/api/contact/{id}` | 403 (rota do painel) | nenhum |

Conclusão: o update é parcial e não apaga os outros campos. O agente manda só `{id, name}`, para nunca sobrescrever o número de
ninguém. A API não apaga contato: o 242273 fica na conta do TESTE, reaproveitado pelo R58 (o owner pode apagá-lo pelo painel).

## Critérios

- `CMD_LINT` verde. Testes com os casos reais (175695: dois cadastros com o mesmo nome; lista com títulos que o corte iguala;
  cadastro novo; trava do TESTE), sem telefone nem nome reais.
- Nenhuma rodada do modelo a mais. Graces: só os homônimos leem mais (2 GETs por cadastro, até 3, num estágio, dentro de
  `graces.max_consultas_estagio`). Chat Master: uma chamada por sessão, no máximo.
- Ramo linear depois do `Persistir`, sem ciclo e sem tocar o nó `Agente`. Falha do Chat Master não quebra o turno: grava o código
  `chatmaster|contato_nome_falhou` e permite nova tentativa na sessão seguinte. Nenhuma migração.
- Roteiro R58 (mínimo 7 de 8): cliente com um cadastro segue sem ser perguntado e o nome do contato simulado no Chat Master fica o
  da Graces (conferido pela suíte, determinístico). Homônimos não têm roteiro: no TESTE só se reproduzem criando cadastro na Graces,
  o que é proibido; ficam nos testes de unidade.
