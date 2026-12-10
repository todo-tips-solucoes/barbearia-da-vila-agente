# Duas pessoas ou mais: o agente marca no cadastro de quem escreve

Frente P7 do plano de correções da leitura pós-deploy de 08/12 (decisões D1 e D2 do owner, 08/12 19h e 20h). Trilha completa.
Substitui o desenho do `docs/specs/ajuste-transferencias-r1/` (recuo de 07/12: pai e filho iam direto para a equipe) e, na parte das
duas pessoas, o do `docs/specs/leitura-duas-pessoas-indicado/`.

## O quê

1. **Regra do prompt "Duas pessoas ou mais no mesmo pedido"** (`workflows/shared/agente.js`, antes da "Outra pessoa"): titular e
   dependente, dois filhos, marido e filho, "para os 3", "2 cadeiras". O agente marca todas no cadastro deste número, sem
   transferir e sem pedir o número de ninguém:
   - pergunta numa mensagem só o que faltar (serviço de cada um, barbeiro);
   - mesmo barbeiro: `horarios_livres` com `id_opcoes_servicos` em sequência e um resumo só (`agendar_conjunto`, que já existe);
   - barbeiros diferentes ou horários separados: um agendamento de cada vez; no segundo, o aviso de que já tem horário no dia é
     esperado;
   - dia ou período já dito: busca, nunca pergunta o horário em texto;
   - número sem cadastro: o cadastro é o de quem escreve, feito na hora de marcar, e todos ficam nele.
   A "Outra pessoa" passa a valer para o pedido de uma pessoa só, adulta, com cadastro em outro número.
2. **`transferir_atendimento` com `duas_pessoas` deixa de transferir direto.** Sem sinal do fluxo (`bvSinaisTurno`: `pediu_equipe`,
   laço, oferta da equipe aceita, origem `fluxo`) devolve a recusa `marque_por_este_numero`, que orienta a marcar neste número; com
   sinal, transfere como os outros motivos.
3. **Barreira da D2:** `outra_pessoa` com a prova de duas pessoas (`cita_duas_pessoas`, derivada de `texto_cliente`, fora de
   `BVG_CAMPOS`) vira `duas_pessoas`, antes do ramo que pede o número do cadastro.
4. **Prova em duas camadas de parentes:** a base (`BVG_OUTRA_PESSOA` mais quem escreve) fica como estava, para não mexer no cabelo
   e barba; a estendida acrescenta marido, esposa, enteado, plurais de filhos, par ligado por "e", "mais" ou "+", "N cadeiras",
   "N pessoas" e "para os N" seguido de pontuação ou fim.
5. **Recusa sem afirmar o que não conferiu:** "cadastro do titular" só com `ctx.pedido.idCliente`; com `cliente_sem_cadastro`, "o
   cadastro é o de quem escreve, feito na hora de marcar"; com `duas_pessoas` sai o convite "se o motivo é outro, chame de novo com ele".

## Por quê

O recuo de 07/12 veio de uma regra do prompt ("a pergunta do horário vale para os dois e sai uma vez, em texto e sem lista": R61 em 6
de 8), não de limite da ferramenta. No 175794 a busca em sequência com o mesmo barbeiro já saiu; o defeito dali foi um envio marcado
como falho que tinha chegado (P3). A prova antiga só pegava titular mais filho; dois filhos, marido e filho e "os 3" nunca passavam,
e a recusa afirmava "cadastro do titular" sem conferir (contato sem cadastro em 08/12).

## Fora do escopo

Chamada nova à Graces, ao Chat Master ou ao modelo; nó, ligação ou ciclo em torno do `Agente`; migração; qualquer escrita sem o sim a um
resumo que o cliente viu (o toque direto e as barreiras da agenda não mudam).
