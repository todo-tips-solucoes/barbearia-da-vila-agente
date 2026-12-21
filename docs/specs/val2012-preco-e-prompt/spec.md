# Spec: preço só para quem pedir e regras do prompt (validação de 20/12, frente 1)

Decisão do owner (20/12/2026): o agente só informa valores para quem perguntar; sem a pergunta, nenhum valor em passo nenhum. Os demais itens seguem as recomendações da validação de 20/12 (itens 1, 9, 10, 11, 15, 16, 17, 18, 21 e 24), aceitas pelo owner.

## Preço (A; itens 10 e 18)
- **Sinal do código, nunca do modelo:** `sinais.preco` = alguma fala do cliente na sessão com vocabulário de preço (`bvPediuPreco`, calculado em `bvSinaisTurno`). Na dúvida conta como pedido: o pedido que escapa deixa o cliente sem o valor; o falso pedido só mostra o valor, como antes.
- **Sem o sinal:** `listar_servicos` não devolve `preco`; resumo e "agendado" saem sem R$ (`bvgValor`); "abatido do seu pacote" sai sempre. A barreira de saída (`bvSemPreco`, uma linha no `Compor`) tira só o valor e o que o liga à frase ("por R$ 50", "— R$ 50", "(R$ 50)"), mantendo serviço, barbeiro, dia, hora e o ponto final; a oração que só fala do valor, sem dia nem hora, sai inteira, e a resposta que só falava do valor vira o convite para agendar (nunca o texto com R$). O turno registra `agente|preco_sem_pedido` em `falhas_agente` (sem migração).
- **Com o sinal:** como antes (R2). A linha "O cliente perguntou o preço nesta conversa (dado)" vai no contexto do turno; o `bvPrompt` só ganha a regra fixa. Perguntou no meio do cadastro: responde e segue o cadastro.
- **Chave:** `agente.preco_so_pedido`, ligada nos dois ambientes (ordem do owner, 20/12; em PROD vale depois do deploy, que ele faz depois da medição no TESTE). Desligada, volta ao de antes: preço liberado, sem a regra no prompt e sem a linha no contexto.
- **Valor em reais:** uma regra só (`BV_REAIS`/`BV_TEM_REAIS`) para a opção com preço, o convite K5 e a barreira.

## Prompt e contexto
- **Item 1:** com o dia definido, busca e manda a lista no mesmo turno; nunca afirma disponibilidade antes da busca.
- **Item 15:** pergunta "Quer repetir X e Y com o Z?", sem lista, só para pedido de agendamento (cumprimento sozinho não); busca só com o sim (com o dia dito, diz que mostra os horários dele ao aceitar). Barreira em código: com o último corte de vários serviços, a sequência tocada vai ao resumo e ao sim (nunca grava direto).
- **Item 16:** filho ou dependente trazido por quem escreve, quem só pergunta o horário de outra pessoa e quem corrige o próprio nome não são "Outra pessoa".
- **Item 17:** sem o convite do K5 logo depois de uma escrita (`cfg.feita`), nem para "ok"/agradecimento.
- **Item 21:** a lista de cadastros só vai sob a pergunta do cadastro (`bvAssuntoPergunta` = `cliente`; a pergunta termina ali: "qual é o seu horário?" não é de cadastro), e a pendente sai quando a pergunta vier; nada de "cadastro atualizado".
- **Itens 9, 11 e 24:** recusa com orientação não é falha; "quais horários?" é agenda; nome depois de "pro/pra" é de quem vai ser atendido, salvo nome de barbeiro (é pedido dele; o Jayme, em qualquer forma, vai à equipe por barreira em `horarios_livres`); idade já dita não volta (linha de contexto); sem promessa de aviso de vaga; dia sem horário é só aquele dia.

## Fora do escopo
Sem nó, ligação ou migração novos. Texto da transferência `outra_pessoa` (frente 3) e orientação de remarcar que pede dia e horário (frente 4) ficam com as frentes donas.
