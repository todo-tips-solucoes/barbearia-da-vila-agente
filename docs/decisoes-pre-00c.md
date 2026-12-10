# Decisões do owner antes do `/agente-00c` (2026-10-18)

Insumo do briefing e da constituição. Tudo aqui foi respondido pelo owner nesta data; o que não está aqui **não foi decidido**.

## Infraestrutura

| Tema | Decisão |
|---|---|
| Referência | Rodar **igual ao `goldincision_licienciados`**: nó AI Agent do n8n + sub-workflows, Postgres e Redis da stack n8n, deploy pela API pública do n8n, MCP nativo do n8n. |
| Instância n8n | `https://n8n2.todo-tips.com` (a mesma do Gold). |
| Servidor | Tudo na VPS do n8n2, `178.156.134.167`; acesso SSH com a mesma chave do Gold (`/root/.ssh/id_ed25519_n8n_vps`, root). *O `srv1726158`/`2.25.163.213` citado antes foi descartado pelo owner.* Mexer só na stack `n8n`. |
| Banco | Postgres próprio na stack n8n: database e dono **`barbearia_vila`** (PROD) e **`barbearia_vila_teste`** (TESTE). |
| Ambientes | Igual ao Gold: workflows `[TESTE]` e `[PROD]` na mesma instância, banco `_teste` separado e prefixos Redis distintos. **Novidade:** cada ambiente tem path e webhookId próprios (corrige a pendência do Gold). |
| Uso do MCP do n8n | **Meio-termo** (owner, 2026-10-19): a publicação dos workflows continua pelo script de deploy (API REST do n8n com `.env.n8n`, JSON versionado como fonte, parâmetros por ambiente), por ser repetível e igual ao Gold. O **MCP nativo** é a ferramenta oficial de leitura, validação e diagnóstico: `validate_node_config` nos nós de todo workflow **antes** de publicar (o `validate_workflow` só aceita código do SDK do n8n, não o nosso JSON; conferido em 2026-10-19), conferência do publicado **depois** (`get_workflow_details`) e leitura das execuções (`get_workflow_execution`/`search_workflow_executions`) quando um teste falhar. |

## Canal (Chat Master Veloz)

| Tema | Decisão |
|---|---|
| Biblioteca | **QR Code, Pro.** *Não usar a API Oficial da Meta* (decisão revista na mesma sessão). Tem "digitando…" e botão Quick Reply. |
| Conexão de TESTE | **`whatsappId` 145**, "Atendimento Chat Master Veloz", canal `whatsapp_whatsmeow_pro` (QR Pro). É a conexão padrão da empresa no Chat Master. *Revisto em 2026-10-18: o `55 11 95213-4521` é a conexão 138, API Oficial Meta (`whatsapp_meta`), e por isso foi descartado para o teste.* |
| Número de PROD | Ainda não informado. |
| Token | `CHATMASTER_TOKEN_TESTE` em `.env.smoke`. É **token da empresa** (lista as 8 conexões), então toda chamada precisa informar a conexão (`whatsappId`). Validado em 2026-10-18 (`POST /api/whatsapp-status` → 200). |
| Entrada | Texto, **áudio** (transcrição) e **imagem** (interpretação). |
| Handoff | Transferir para o setor **78 "Atendimento Humano"** e parar de responder. Já existe a etiqueta **521 "BARBEARIA - AGUARDANDO ATENDENTE"**. |
| Usuário das mensagens agendadas | **`userId` 100, "Agente IA"** (campo obrigatório de `POST /api/schedules`). |

## Agente

| Tema | Decisão |
|---|---|
| LLM | OpenAI **`gpt-5.6-luna`**, com **chave própria da barbearia** (credencial n8n separada da do Gold). |
| Persona | **Assume que é IA** (assistente virtual da Barbearia da Vila), com tom muito humanizado. |
| Cadência | Igual ao Gold, mais "digitando": buffer de 15 s para juntar rajadas (8 s até 23/11), até 4 mensagens curtas, "digitando…" proporcional entre elas, uma pergunta por mensagem. |
| Múltipla escolha | **Sempre botão de lista** (mensagem de lista da biblioteca Pro) quando o agente oferecer opções: horários, barbeiros, serviços etc. Decisão do owner em 2026-10-18; **prevalece** sobre "conversa em vez de menus" e "botão só na confirmação" do feedback abaixo. A confirmação de presença continua com botão Quick Reply. Se o cliente responder escrevendo em vez de tocar, o agente entende a resposta do mesmo jeito. |
| Feedback do dono | `alteracoes_clientes/transcricoes.md` é requisito, exceto onde a linha acima prevalece: sugerir remarcar ao cancelar, contexto da conversa, áudio, todos os inícios em que o serviço cabe, não retomar coleta antiga, esconder o barbeiro de teste. |

## Regras de negócio

| Tema | Decisão |
|---|---|
| Fonte da verdade | **Graces**, inclusive para faixas de idade e preços (não `informacaoes_barbearia.txt`). |
| Testes | Só em produção da Graces, **sempre com o barbeiro de teste** (o que tem "TESTE" no nome). |
| Pacotes | ~~Perguntar antes se quer usar a sessão do pacote ou pagar avulso.~~ **Revisto em 2026-10-19:** o agente **não trata de pacote**. Informações e abatimento de pacote ficam com a equipe da barbearia, dentro da Graces; o agente agenda o serviço normalmente (constituição 3.0.0, princípio XI). **Revisto em 2026-11-23 (item 12 das melhorias):** o agente consulta o pacote do cliente na Graces e agenda abatendo dele, dizendo isso no resumo antes da confirmação; continua sem perguntar "pacote ou avulso", e quando a Graces não mostra pacote ele agenda pelo valor avulso e a equipe confere (constituição 4.0.0, princípio XI). |
| Serviços "2º vez" | **Nunca** oferecer nem agendar. |
| Terceiros | **Permitido** agendar para outra pessoa (filho, amigo): pedir o nome e buscar ou cadastrar a pessoa na Graces. |
| Vários serviços | **Permitido**: um agendamento por serviço, com horários encadeados. |
| Confirmação antes de agendar (owner, 2026-12-04) | O toque do cliente em um horário da lista é a última etapa: o agendamento sai na mesma resposta, **sem resumo e sem pedido de confirmação** (constituição 5.0.0, princípio XI). Vale como toque o título exato do item, sozinho, em resposta à lista (o canal entrega o toque assim; digitado igual, também vale). Mantêm o resumo com a confirmação: escolha escrita com outras palavras ou por áudio, cliente que já tem agendamento no mesmo dia do novo ou nos 3 dias seguintes (owner, 2026-12-05; `graces.confirma_ate_dias`; fora dessa janela o toque grava, sem aviso; a agenda dele é relida na hora de gravar), horário que a busca achou sozinha, troca de serviço, remarcar e cancelar. Cliente sem cadastro (owner, 2026-12-07; constituição 5.1.0): o toque vale depois do cadastro, sem resumo, na mesma opção e oferta. Com pacote, a mensagem de agendado diz o abatimento. Chave `graces.agendar_no_toque` (desligada, tira a gravação direta e a linha de contexto do toque; os textos novos do prompt e o dia na lista seguem); detalhes em `docs/melhorias-atendimento.md`, "Toque no horário agenda sem resumo". |
| Follow-up | **No MVP**: 1 retomada gentil 2 h depois da última mensagem, só se o cliente parou no meio de um agendamento. |
| Follow-up (implementado em 2026-11-16) | Como decidido: 1 retomada, 2 h depois da última mensagem do agente, só para quem parou no meio de um agendamento. Detalhes escolhidos na implementação: só entre 08:00 e 20:00 (quem para à noite recebe às 08:00, até 18 h depois); não vale para quem só perguntou preço; quem responde em até 2 h continua de onde parou. Textos em `textos.retomada_confirmar` e `textos.retomada_continuar`. |

## Mensagens agendadas (módulo de agendamento do Chat Master, `POST/DELETE /api/schedules`)

Criadas ao agendar na Graces; apagadas ao cancelar e recriadas ao reagendar.

| Mensagem | Quando |
|---|---|
| Confirmação (com botão Quick Reply) | Véspera, às 18:00. A resposta vira `POST /agenda/confirmacao` na Graces. |
| Lembrete | 2 h antes do horário. |
| Pós-atendimento | 1 h depois do término. |

## CRM e etiquetas (Chat Master)

| Tema | Decisão |
|---|---|
| Funil | **Usar o funil já existente "Funil Agendamento Barbearia" (id 5)**, por decisão do owner em 2026-10-18. Raias: 25 Novo Contato → 26 Em Atendimento → 27 Agendado → 28 Confirmação → 29 Atendido (WON); 30 Cancelado e 31 Não compareceu (LOST). Não há raia "Humano": o handoff é marcado por etiqueta e setor. |
| Etiquetas | Por **categoria de serviço** (Corte, Barba, Combo, Estética, Depilação), por **barbeiro** e **Cliente novo** (cadastrado pelo agente). |

## Processo

| Tema | Decisão |
|---|---|
| Repositório | Novo, **privado**: `todo-tips-solucoes/barbearia-da-vila-agente`, com `develop`/`main`, CI e rito do cockpit (`configurar.sh`). |
| Pipeline | `/agente-00c` de ponta a ponta. |
| Autonomia | Igual ao Gold: o 00c implementa, valida, faz deploy **só no TESTE** e roda a suíte. Push, PR e PROD só com aprovação do owner. |
| Credenciais | n8n API: reusar o `.env.n8n` do Gold. Graces: `GRACES_API_KEY` vira credencial Header Auth no n8n. OpenAI: chave nova, ainda pendente. |

## Pendências (bloqueiam partes da pipeline)

1. ~~`CHATMASTER_TOKEN_TESTE` e `OPENAI_API_KEY` no `.env.smoke`~~ — incluídos em 2026-10-18.
   - `OPENAI_API_KEY`: **válida**; `gpt-5.6-luna` e `whisper-1` disponíveis (`GET /v1/models/gpt-5.6-luna` → 200).
   - `CHATMASTER_TOKEN_TESTE`: **recusado** pela API. `POST /api/whatsapp-status` (a chamada indicada pela documentação para testar) → `401 {"error":"Acesso não permitido"}`; `GET` → `403 "Expired Session - New token generated!"`; `/api/company/queues|users`, `/api/tags` e `/api/crm/v2/funis` → 401. O token tem 40 caracteres alfanuméricos, sem espaços nem aspas. Causas possíveis, segundo `chatmasterveloz-api/00-introducao/pre-requisitos-apis.md`: o token da conexão foi regenerado, ou a **API Externa** não está habilitada no plano. **Resolvido em 2026-10-18:** o owner atualizou o token, e ele foi validado (ver tabela Canal).
2. Número e conexão de **PROD**: **adiado** por decisão do owner (2026-10-18). Cada feature entrega o TESTE completo e deixa PROD parametrizado (`whatsappId`, path/webhookId de PROD) até a conexão existir. Isso não bloqueia nenhuma feature.
4. **Captura de payload real (owner, 2026-10-18):** autorizado **trocar temporariamente o webhook da conexão 145** para o webhook de captura no n8n TESTE. Antes da troca, registrar a URL atual; ao final da captura, restaurá-la. Nunca versionar dados pessoais dos eventos.
3. ~~A descobrir: `whatsappId`, `userId`, setor do handoff, funil~~: resolvido (conexão 145, usuário 100, setor 78, funil 5).

## Decisões durante a execução (2026-10-18)

| Tema | Decisão do owner |
|---|---|
| Merge em `develop` | **Automático** quando CI e commitlint passarem (o `aprovacao-de-dono` falha porque o autor do PR é a própria conta CODEOWNER). Promoção para `main`/PROD continua **só com aprovação explícita**. |
| Retenção (CHK026) | **Confirmada:** mídia recebida fica guardada por 24 h; eventos brutos são apagados depois de virar fixtures. |
| Duplicadas de texto (dec-031) | **Dedupe por conteúdo:** descartar a mensagem igual (mesmo contato e mesmo texto) recebida em até ~10 s. Risco aceito: um "ok" repetido de propósito pode ser descartado. |
| Robustez da recepção | **Corrigir antes da feature 3:** (a) não responder 200 antes de gravar no Postgres, ou alertar a falha; (b) Redis indisponível não pode travar o nó e precisa registrar a falha em `falhas_recepcao`. |
| Cliente de teste na Graces (feature 3, P1) | Usar o cliente **Paulo, 5511967296849**: buscar na Graces e cadastrar só se não existir (o cadastro não tem exclusão pela API). Agendamentos de teste sempre com o barbeiro de teste, cancelando o que criar. |
| WhatsApp de teste (P2) | **5511967296849** pode receber envios de teste pela conexão 145. |
| LGPD (base legal e retenção do histórico) | **Fora do escopo por agora**, por decisão do owner. Sem expurgo do histórico até nova decisão. |
| Terceiro sem celular próprio (feature 4, FR-007) | **Cadastrar com o celular de quem pede**, depois de confirmação explícita do cliente na conversa. |
| Vários serviços sem barbeiro que faça todos (FR-012) | **Perguntar ao cliente** se prefere barbeiros diferentes (com resumo único) ou agendar cada serviço separado. |
| Terceiro já cadastrado com celular diferente do de quem pede (block-003) | **Encaminhar para a equipe da barbearia**, que cadastra o número correto para os próximos agendamentos. O agente não vê, não remarca, não cancela e não usa o pacote dessa pessoa. Mesmo celular (ex.: pai e filho no mesmo número) = acesso total. |
| Primeiro contato | Buscar o número do WhatsApp na Graces; se não existir, pedir o nome e cadastrar com esse número (acesso total ao próprio cadastro). Se o nome já existir na Graces com outro celular, **não mesclar nem duplicar**: encaminhar para a equipe atualizar o número. |
| Primeiro contato (revisto pelo owner em 2026-11-14) | A conversa identifica o cliente pelo telefone **antes do modelo**, no início de cada sessão. Cliente cadastrado: chamado pelo nome; para agendar, o agente propõe repetir o **último atendimento** (serviço e barbeiro do histórico da Graces) e pergunta dia e horário de uma vez; horário pedido livre vai direto ao resumo com serviço, data e horário. Cliente sem cadastro: **antes de atender**, pede nome completo e data de nascimento e pergunta como conheceu; cadastra com nome e sobrenome em campos separados (a loja pesquisa pelo sobrenome), celular do WhatsApp e sexo sempre masculino (`M`); depois responde o pedido original. Exceções sem cadastro: pedido de falar com pessoa e atraso. A agenda de PROD segue limitada aos contatos de teste (decisão de 2026-10-22). |
| Barbeiro e Jayme (owner, 2026-11-14; **cláusula pétrea** no Jayme) | Sem barbeiro dito, sem "tanto faz" e sem barbeiro do último atendimento, o agente pergunta o barbeiro por lista antes dos horários. **O Jayme nunca é listado nem agendado pelo agente.** Quem quer cortar com o Jayme, ou teve o último atendimento com ele, é avisado e transferido para o atendimento humano (setor 78); cliente sem cadastro também é transferido na hora, sem pedir dado (owner, 10/12: a equipe cadastra). Depois da transferência o agente fica em silêncio até a sessão expirar. |
| Agenda real em PROD (owner, 2026-11-15) | O agente agenda, remarca e cancela de verdade com todos os barbeiros, menos o Jayme (cláusula pétrea). O barbeiro de teste fica fora de PROD. |
| Lembretes (owner, 2026-11-15) | 24 h e 1 h antes, no módulo de Agendamentos do Chat Master, para agendamentos do agente e do balcão. Cancelou: o lembrete sai; remarcou: o lembrete muda de horário. Usuário 234 (agente), sem abrir ticket. Textos aprovados em `textos.lembrete_dia` e `textos.lembrete_hora`. Confirmação (owner, 2026-11-15): vai junto com o lembrete de 24 h ("responda SIM ou NÃO"); a resposta confirma ou recusa na Graces, põe a etiqueta CONFIRMADO (534) ou CANCELADO (535) no ticket e ela sai no horário marcado; recusou, o lembrete de 1 h não sai. Filas: 107 do agente, 106 da equipe. |
| "Outro dia com ele" busca sozinho (owner, 2026-12-10, "sigo as recomendações") | No toque em "Outro dia com ele" (decisão sem horário), o agente procura os próximos dias do mesmo barbeiro e mostra o primeiro dia com horário, em vez de perguntar qual dia. 6 dias corridos por toque (`graces.outro_dia_dias`, 0 desliga; 2 consultas por dia, dentro de `max_consultas_estagio`); só período e "a partir de" da busca original seguem, a hora aproximada não; sem horário nos 6 dias o agente diz até que dia olhou e manda a lista de novo, e o próximo toque avança mais 6. O "Outro dia" genérico e o da sequência de serviços seguem perguntando o dia. |
