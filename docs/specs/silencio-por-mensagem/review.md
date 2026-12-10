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

## Pergunta ao owner (decisão de produto)

"Remarcar" e "Cancelar mesmo" do lembrete com o contato segurado pela equipe: so o sim e o nao (ids `bvc:<id>:s|n`) passam pelo `bv-confirmacao`. O toque em "Remarcar" ou "Cancelar mesmo" volta ao agente como texto igual ao titulo (`bvMReconhecer` so aceita `bvc:`) e o `Decidir silencio` cala pelo `contatos.fila_id`: o proprio toque fica sem resposta (o agendamento segue na Graces e o chamado nao aparece na fila humana do painel). Duas saidas, para o owner: (a) a equipe responde, com aviso a ela; (b) o toque numa lista de decisao do lembrete solta o contato (mais cara). Sem decisao, a chave fica desligada em PROD; cobrir com teste o caminho escolhido antes de liga-la.

Achado da revisao adversarial (10/12), a decidir com o owner: o `R28` ("quando a conversa volta, responde o preco") devolve o chamado da fila humana para a do agente. Agora a marca vence em `handoff.encerrar_apos_min` (`fila_interacao_em`), mas dentro do prazo o contato segue segurado e o R28 reprova no TESTE com a chave ligada. Ajustar o R28 (ou aceitar que a D13 vale tambem aí) antes de publicar no TESTE.

## Nós a validar pela sessão principal

`Normalizar`, `Upsert contato`, `Registrar equipe` (bv-recepcao); `Filas paradas`, `Gravar encerramento` (bv-vigia): `validate_node_config` antes do deploy.
