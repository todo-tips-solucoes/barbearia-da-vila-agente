# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## O que é

Workspace do **agente de atendimento WhatsApp da Barbearia da Vila** (São Paulo). O agente conversa com os clientes de forma muito humanizada e agenda, reagenda e cancela serviços direto na **Graces**, o sistema de agenda da loja. Toda a documentação é em português.

Estado atual: briefing (`docs/briefing.md`), constituição 1.1.0 (`docs/constitution.md`, com princípios próprios IX–XVI) e roadmap de 9 features (`docs/roadmap.md`) prontos pelo `/agente-00c` em modo roadmap. Cada feature é executada com `/feature-00c`, seguindo o rito em `docs/rito-dev.md`. Não presuma o que não está decidido: pergunte.

## Decisões do owner (2026-10-18)

A lista completa, e as pendências, estão em **`docs/decisoes-pre-00c.md`**. O essencial:

- **Roda no n8n, igual ao projeto `/home/projetos/goldincision_licienciados`.** Ele é a referência de arquitetura, deploy, testes e processo; leia o `CLAUDE.md`, `docs/infra.md`, `workflows/README.md` e `docs/constitution.md` de lá antes de projetar. Instância `https://n8nv.todo-tips.com`, no próprio servidor, em Docker Swarm (stack `bv`, ver `docs/infra.md`). TESTE e PROD rodam aqui desde a F6 (2026-10-24, `docs/migracao-vps.md`). A origem `https://n8n2.todo-tips.com` (VPS `178.156.134.167`) foi desativada na F8 (2026-10-27); lá só se mexe nos 17 workflows e nos bancos da Barbearia, nunca no Gold nem nos outros projetos. Publicação dos workflows pelo script de deploy (API REST, como no Gold); o **MCP nativo do n8n** valida os nós antes de publicar (`validate_node_config`; o `validate_workflow` só aceita código do SDK), confere depois (`get_workflow_details`) e diagnostica execuções.
- **Banco próprio:** `barbearia_vila` (PROD) e `barbearia_vila_teste` (TESTE), no Postgres da stack `bv`.
- **Canal:** Chat Master Veloz por **QR Code (Pro)**, **sem API Oficial da Meta**. O token é da empresa, então informe o `whatsappId` em cada chamada. A conexão de teste é a `145` (QR Pro); o `95213-4521` é API Oficial e foi descartado. Funil 5, setor 78 e usuário 100 estão em `docs/decisoes-pre-00c.md`.
- **LLM do atendimento:** OpenAI, modelo **`gpt-5.6-luna`**, com chave própria. A persona assume que é IA, com tom muito humanizado.
- **Graces só funciona em produção.** A chave de `.env.smoke` responde `401` em staging. Os testes rodam em dados reais, **sempre com o barbeiro de teste** (o que tem "TESTE" no nome: `ZZ TESTE INTEGRACAO - NAO AGENDAR`, id `1cee0bb9-e58b-4428-9e9b-1db184db7943`). Ele nunca pode ser oferecido a um cliente. Cancele tudo o que um teste criar.
- **Divergências de serviço, idade e preço: vale a Graces**, não `informacaoes_barbearia.txt`.
- **Cláusula pétrea (owner, 2026-11-14): o agente nunca mostra nem agenda o barbeiro Jayme** (`graces.barbeiros_humanos`, id `b623cd84-6068-4a57-9ce6-2f7d9a37a11e`), nem para contato de teste. Quem pede o Jayme ou é cliente dele vai para o atendimento humano (`transferir_atendimento`). Não remova o filtro nem as barreiras de escrita sem ordem expressa do owner.

## Fontes de referência

- `docs/referencia.md` (**só local, no `.gitignore`: contém credenciais, nunca versionar**): parâmetros de desenvolvimento num só lugar (VPS, stack n8n, bancos, Redis, credenciais, ids do Chat Master e dos workflows). Consulte antes de usar qualquer endereço. A instância é `n8nv.todo-tips.com` (TESTE e PROD; o `n8n2.todo-tips.com` é a origem, desativada na F8); o `n8n.todo-tips.com` não é do projeto.
- `graces-api/README.md`: API da Graces, com endpoints, divergências entre portal e API real e lacunas. Os fluxos de agendar, reagendar e cancelar estão em `graces-api/05-fluxos-do-agente.md`, e os IDs reais de serviços e barbeiros em `graces-api/06-dados-da-loja.md` (snapshot; em runtime, leia da API).
- `chatmasterveloz-api/README.md`: API do WhatsApp (Chat Master Veloz). Para gerar código, use `endpoints.json`; para atualizar, `python3 -I _tools/sync.py`.
- `alteracoes_clientes/transcricoes.md`: feedback do dono sobre a **versão anterior** do agente. São requisitos de produto:
  - ~~conversa em vez de menus; botão só na confirmação~~: revisto pelo owner em 2026-10-18. Toda múltipla escolha vai como **botão de lista** (constituição 2.0.0, princípio X);
  - sempre sugerir remarcar quando o cliente pedir cancelamento;
  - entender o contexto ("cancelei, vamos marcar outro");
  - entender áudio;
  - oferecer todos os inícios em que o serviço cabe;
  - não retomar uma coleta antiga num "Oi";
  - não mostrar o barbeiro de teste.
- `docs/melhorias-atendimento.md`: análise dos atendimentos reais de PROD, com o que já foi corrigido (itens 1 a 11), as pendências da segunda análise (itens 12 a 26) e a revisão de 17/11 (etapas 1 a 4), a leitura dos atendimentos de 17/11 (etapa 5) as pendências dela (etapa 6), as barreiras em código (etapa 7) e a resposta ao lembrete de 1 hora (etapa 8), todas feitas. Em 25/11: chamado assumido pela equipe cala o agente (em PROD, assumir não muda a fila do chamado). Em 26/11: fila da vez entre os barbeiros indicados pelo agente (`graces.rodizio`). Em 26/11: barbeiro habitual pelas últimas visitas (`graces.habitual.visitas`). Em 27/11: volta do atendimento humano sem texto fixo (turno de retorno) e lembrete de 24 horas em lista, enviado pelo n8n; convite de volta em lista para quem completou 30 dias sem cortar (`convite`, ligado em PROD pelo owner em 30/11; exige a migração 0020 aplicada antes do deploy). Em 27/11: remarcar depois de recusar o lembrete (o agendamento recusado é a opção `rec`, assumida por `horarios_livres` e `reagendar`); cancelar só o que o cliente pediu (a proposta da lista "Remarcar / Cancelar mesmo" só executa com o cancelamento dito, e a fase 2 apaga só a ocorrência confirmada, sempre com `?data=` do dia dela). Em 28/11: `cancelar` de outro agendamento com um `agendar` aguardando o sim vira remarcação ou troca num resumo só (nada é cancelado antes do sim), e o aviso de duplicidade vale para qualquer agendamento futuro. Em 02/12: fila atrasada do convite de volta, com envio escalonado (janela de 30 a 60 dias, `convite.rampa` de 10 e 20 antes do teto de 30 por dia, `convite.dias_sem_envio` para feriados; o teto do dia conta também o envio que falhou; a carga das visitas da planilha é gerada por `scripts/gerar-carga-visitas.py`, com as saídas em `relatorios/convite/`, fora do git, e rodada pelo owner depois do deploy). Em 03/12: cliente do barbeiro que só a equipe agenda também recebe o convite e, ao pedir horário novo (no convite ou fora dele), é transferido por barreira em código (`bvgDaEquipe`, em `horarios_livres` e no `agendar`). Em 04/12: o toque no horário da lista agenda na mesma resposta, sem resumo e sem pedido de confirmação (`graces.agendar_no_toque`, ligada; a prova do toque é do código, `bvToqueDireto` no fluxo e `bvgTocou` na ferramenta, nunca do modelo; vale como toque o título exato do item, sozinho, em resposta à lista, inclusive digitado; escolha com outras palavras ou falada, cliente que já tem agendamento no mesmo dia do novo ou nos 3 dias seguintes (decisão de 05/12, `graces.confirma_ate_dias`; revê a de 28/11 só para o toque: fora da janela grava sem aviso; a agenda dele é relida na hora de gravar), troca de serviço, remarcar e cancelar seguem com o resumo e a confirmação; a chave desligada tira só a gravação direta e a linha de contexto do toque, não os textos novos do prompt nem o dia na lista; constituição 5.0.0, princípio XI; no deploy, `bv-graces` antes do `entregar-rajada`). Em 05/12: barbeiro pedido pelo nome de registro da Graces é o do apelido (`tambem_chamado` em `listar_barbeiros`, primeiro nome do `nomeCompleto` quando difere do apelido: "Ezequiel" é o Kiel; sem cadastro manual). Em 07/12: cliente sem cadastro que toca no horário faz o cadastro e o agendamento sai direto depois dele (`pedido.toque_cadastro`, guardado pelo `Concluir turno`; mesma opção e mesma oferta; constituição 5.1.0); mensagem da equipe que chega depois da do cliente (a ausência automática do aparelho da loja) não segura a sessão antiga (`bvEquipeAntes`), e "Oii"/"oie" contam como saudação. Consulte antes de mexer no atendimento.
- `informacaoes_barbearia.txt`: endereço, contatos, CNPJ e preços de referência humana (o horário de funcionamento já foi alinhado à Graces).
- Versão anterior (Python/FastAPI, abandonada): repositório `todo-tips-solucoes/agente-barbearia-da-vila`, que só contém briefing e mapas de API. Serve como histórico de decisões, não como base de código.

## Armadilha do n8n já verificada

- **TESTE e PROD rodam no mesmo processo do n8n** (`bv_n8n`). Em 2026-11-21 um laço de volta ao nó `Agente`, publicado só no TESTE, travou o processo inteiro quando a execução salva foi lida pela API. Não publique ciclo nem topologia nova em torno do `Agente` sem combinar com o owner; prefira decidir no código de `workflows/shared/`.

## Armadilhas da Graces já verificadas

- Base URL: `https://<host>/public/v1`. Em `.env.smoke`, `GRACES_BASE_URL_*` guarda **só o host**.
- Datas no fuso de São Paulo, **sem offset**. O `POST /agenda` usa `data` + `horaInicio` (`HH:mm`); o `PUT` usa `AAAA-MM-DDTHH:mm:ss`.
- `tempoPadrao` vem em minutos inteiros e `dia` vem por extenso (`"Segunda-Feira"`), ao contrário do portal. O `apelido` pode ter espaço no final.
- Use `GET /agenda/horarios-livres` para oferecer horários: a grade já vem calculada.
- O agente não usa webhooks (o portal passou a documentá-los em 2026-11-24; em outubro eram "em breve"): o estado da agenda só se obtém consultando a API. Erros vêm em ProblemDetails; decida pelo campo `code`.
