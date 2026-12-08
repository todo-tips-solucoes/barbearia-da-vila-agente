# Contrato: saída do agente para o Chat Master (QR Pro)

`[EXISTENTE]` endpoints e corpos são **reais** (fonte em `chatmasterveloz-api/`). A forma de informar a conexão
com token da empresa é **desconhecida** e será medida na sonda S1 (research Decision 6).

Base `https://api.chatmasterveloz.com`, header `Authorization: Bearer <token>` por credencial
Header Auth (C `README.md:8-10`). `number` = telefone do turno, só dígitos (C
`01-mensagem/api-mensagem-de-texto.md:48`).

## Do modelo ao `Compor`

O modelo devolve texto livre e, opcionalmente, um bloco final:

```text
OPCOES:
<id> | <título>
```

`[PROPOSTA]` (formato herdado do GOLD, `workflows/shared/funil.js:504`). O `Compor` devolve até
`saida.max_mensagens` itens `{n, tipo:"texto"|"lista", texto, opcoes?}`; só o último pode ser lista.

## Por mensagem `n` (1..4)

1. Gravar `mensagens` saída `out-<turno_id>-<n>` (`ON CONFLICT DO NOTHING RETURNING`); sem linha = já
   enviada, pula.
2. Contato em `teste.contatos_simulados` → envio simulado (status 200), sem chamada externa.
3. Digitando: `POST /api/messages/whatsmeow/sendComposingPRO`
   `{"number":"<n>","body":"composing","caption":""}` (C `api-digitando-pro.md:22, 40-51`).
4. Wait de `clamp(len(texto) × digitando.ms_por_char, digitando.min_ms, digitando.max_ms)`.
5. Envio:
   - texto: `POST /api/messages/send` `{"number","openTicket":"0","queueId":"0","body"}`
     (C `api-mensagem-de-texto.md:17-54`; `openTicket` 0 não abre ticket, :50; `queueId` só tem efeito com `openTicket` 1, :52);
   - lista: `POST /api/messages/whatsmeow/sendListPRO`
     `{"number","openTicket":"1","queueId":"0","body":{"Desc","ButtonText","TopText","List":[{"RowId","title","desc"}]}}`
     (C `api-mensagem-de-lista-pro.md:22, 40-93`; `openTicket` 1 + `queueId` 0 mantém o status do
     ticket, `0` encerraria o ticket).
   - Campo da conexão (`whatsappId` = `{{BV:chatmaster.whatsapp_id}}`): `[A MEDIR — sonda S1]`.
6. Resposta não 2xx ou sem resposta → `falhas_agente` (`chatmaster|envio_falhou`, `code` = causa reduzida a `[\w.-]` e 60
   caracteres, `status_http`; `operacao` termina em `|com_escrita` se o turno gravou na agenda) e as posições seguintes não
   são enviadas. Toda falha encerra a proposta pendente nascida no turno (o "sim" não executa um resumo que o cliente talvez
   não viu) e `Concluir falhou` atualiza `conversas.ultima_entrada_em`. A saída `out-<turno>-<N>` só é apagada de
   `mensagens` quando a falha é certa (HTTP fora de 2xx); sem resposta (status vazio) ela fica, porque pode ter chegado.
   Limite do `Enviar N`: `chatmaster.timeout_ms` (30000); o `Digitando N` segue em `graces.timeout_ms`.

`Desc` = texto humano da pergunta; `ButtonText` e `TopText` = `textos.lista_botao` e
`textos.lista_topo` (`[PROPOSTA]` de redação); `RowId` = `id` da opção; `title` = rótulo truncado a
`lista.max_titulo`; `desc` = detalhe curto (ex.: valor do serviço, barbeiro do horário).

## Resposta a uma lista

Chega pelo fluxo normal da recepção como mensagem de texto. A documentação diz só que "o título da
opção é a resposta devolvida" (C `api-mensagem-de-lista-pro.md:15`); o formato no webhook QR Pro é
`[A MEDIR — sonda S2]`. O agente casa título ou texto livre com `conversas.opcoes`.

## Nome do contato (2026-12-07, decisão D5)

Fora do envio de mensagens, o `bv-graces` grava no contato o nome cadastrado na Graces:
`POST /api/contact/update` `{"id","name"}` (C `04-contatos/api-atualizar-contato.md`).

- `id` = `contatos.chatmaster_contato_id`; `name` = `nomeCliente` + `sobrenomeCliente` por `bvMNomeProprio`, montado por
  `bvMContatoNome` (`shared/mensagens.js`). Sem `number`: o update é parcial (medido no TESTE em 07/12, não apaga outros
  campos) e nunca troca o telefone de ninguém.
- Quando: cadastro único, homônimos (D1) ou `cadastrar_cliente` aceito; nunca depois de `escolher_cliente` numa lista de
  nomes diferentes. No máximo uma vez por sessão e só quando difere de `conversas.pedido.contato_nome`.
- Ramo linear `Nome do contato?` → `Atualizar contato` → `Registrar nome`, entre o `Persistir` e o `Handoff?`
  (`neverError`, timeout `graces.timeout_ms`). Resposta não 2xx ou sem resposta: `falhas_agente`
  (`chatmaster|contato_nome_falhou`, `status_http`) e `pedido.contato_nome` zerado, para tentar na sessão seguinte; o turno segue.
- TESTE: só os ids de `teste.contato_nome_ids`.
