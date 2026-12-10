# Revisão: fala da equipe em qualquer fila cala o agente

Revisão do próprio diff contra os pilares. Revisor independente e provas no TESTE vêm depois (sessão principal).

| # | Achado | Tratamento |
|---|---|---|
| 1 | Evento repetido da equipe renovava `fila_interacao_em` mesmo sem inserir a mensagem. | Com a chave, a fila só é marcada para quem teve a mensagem inserida (`ins`); teste no Postgres. Com a chave desligada, a consulta marca como antes. |
| 2 | Contato novo (a equipe fala primeiro) não existia e a fala se perdia. | `nv` cria o contato já marcado (só com a chave). Custo: contato novo para qualquer número que a loja escreva, sem cliente. |
| 3 | A ausência automática do aparelho viraria fala da equipe e calaria o agente. | Trava de 5 s por tempo, sem lista de textos (I2: ausência desligada). Registro sem texto, fora do histórico. Limite: fala humana real até 5 s depois do cliente também não segura. |
| 4 | O `Upsert contato` desfaz a fila humana marcada a cada mensagem do cliente. | Mantém a fila humana quando o contato já está nela e o evento vem em outra fila. Limite: chamado devolvido de propósito à fila do agente só volta quando o vigia encerrar (60 min sem interação). |
| 5 | Vazão do vigia: com `ultima_de = 'cliente'` todo segurado cairia no limite de 1 por rodada. | `retorna` (cliente por último e handoff aberto) separa a conta; teste com 5 segurados + 2 com transferência: saem 6 (5 + 1). Sem a chave: 1, como antes. |
| 6 | O vigia devolveria o turno de retorno a contato segurado sem nunca ter sido transferido. | `Gravar encerramento` exige handoff aberto fechado (`hf`). Efeito: o cliente que escreveu enquanto o contato estava segurado e ficou sem resposta não recebe retorno do agente ao fim dos 60 min; quem tem de responder é a equipe, que estava na conversa. |
| 7 | Eco do próprio agente contado como fala da equipe. | Só conta `fromApp` ou `userId` de gente diferente do agente; a checagem de texto do agente e a de eco recente (5 min) seguem. Depende do passo 0 (o eco das respostas do agente não pode trazer `fromApp`). |

Segurança: o token do webhook continua sendo conferido antes de tudo; o registro da ausência não guarda texto nem telefone; sem SQL montado por concatenação (parâmetros posicionais). Jayme, barbeiro de teste e as barreiras de escrita intactos. Performance: um `EXISTS` indexado por `contato_id` a mais no `Registrar equipe`, e o `Upsert` sem consulta nova. Escalabilidade: sem nó, ligação, ciclo, migração ou estado novo; o vigia processa até 5 segurados por rodada.

## Decisões da rodada 2 (recomendação aplicada, aguarda confirmação do owner)

1. **Devolução explícita libera na hora.** A origem da marca vai em `fila_ultima_de`, sem migração: `fala` (a fala da equipe com o evento fora da fila humana, o chamado nunca saiu da fila do agente) ou `equipe`/`cliente` (marca de evento da fila humana, como antes do P9). O `Upsert contato` só segura `fala`; chamado que estava na fila humana real e volta à fila do agente solta na hora (R28 passa com a chave ligada). Fala fora da fila com o contato já na fila humana real não rebaixa a marca; cliente que reabre na fila humana troca `fala` por `cliente`. Marca vencida (`encerrar_apos_min`) solta como antes. Limite: o chamado passado à fila humana pelo painel, sem fala da equipe fora dela, também libera na devolução (é fila real). Substitui o achado do R28 e o item 4 da tabela.
2. **Lista do sistema passa com o contato segurado.** O toque volta como texto igual ao título. O `Normalizar` marca `toqueSistema` só quando o texto é exatamente um título do sistema ("Remarcar", "Cancelar mesmo", "Agendar horário", "Não receber mais"; `bvMToqueSistema`), e o `Upsert contato` só o aceita se o título está na última lista enviada ao contato nas últimas 24 h (`mensagens.lista`); então não segura: o contato volta à fila do agente e o turno segue (a prova é do código, o modelo não decide). Texto livre segue calado enquanto a marca valer. Limite: o título digitado a mão, exato e sozinho, vale como o toque (o canal entrega os dois iguais). A lista do sistema só é achada se foi gravada com os itens em `mensagens.lista`: a decisão do lembrete já gravava; o convite de volta passou a gravar (`Gravar retomada`, bv-mensagens). O lembrete de 24 h (sim/não, ids `bvc:`) vai ao `bv-confirmacao` e não passa por aqui.

## Nós a validar pela sessão principal

`Normalizar`, `Upsert contato`, `Registrar equipe` (bv-recepcao); `Filas paradas`, `Gravar encerramento` (bv-vigia): `validate_node_config` antes do deploy.
