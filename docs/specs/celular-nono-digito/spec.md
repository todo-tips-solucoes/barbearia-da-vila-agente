# Celular sem o nono dígito

Frente F3 do plano de correções das transferências evitáveis (análise dos atendimentos de PROD de 2026-12-07, aprovada pelo
owner em 07/12), causa C4. Trilha completa.

## O quê

O agente acha na Graces o cadastro de quem escreve com o número no formato antigo, sem o nono dígito.

- A busca do cadastro pelo celular (`identificar_cliente` e a identificação dentro de `meus_agendamentos`) vai sem o DDI e com o
  9 depois do DDD quando o número é de celular antigo (55 + DDD + 8 dígitos começando de 6 a 9). **Só se o 55 saiu (P2, 08/12):** o
  número que nunca teve o 55 (10 dígitos, ex.: estrangeiro) fica como veio; `bvMCom9` é a regra do 9 e `bvMCelular` a aplica depois de tirar o 55.
- Se essa busca vier vazia e o número foi mudado (ganhou o 9), há uma segunda busca, só nesse caso, com o número como veio, sem o
  DDI: acha o cadastro antigo gravado sem o 9. No máximo 1 GET a mais.
- O cadastro novo (`cadastrar_cliente`) grava o celular com 11 dígitos. Número sem o 55 não cadastra (o DDI gravado é 55 fixo): vai para a equipe (`encaminhar_equipe`, motivo `ddi_fora_do_brasil`; D11 de 08/12).
- A comparação de homônimo do cadastro (mesmo nome com outro celular) compara os dois celulares na mesma forma.

## Por quê

Caso 174158 (07/12): o canal entregou o número com 12 dígitos. `GET /agenda/clientes?celular=` com 12 ou 10 dígitos devolveu 0
cadastros; com o 9 (11 dígitos) devolveu o cadastro, que já recebia lembretes. O agente disse "Não achei cadastro com este
número" a um cliente antigo, pediu cadastro novo (duplicaria) e, quando ele disse que já era cliente, transferiu. Cerca de 10%
dos contatos chegam assim (4 de 42 no dia).

Medição de formato em 07/12, só GET na Graces de PROD, com o cadastro fictício de teste (`11900000017`): 11 e 13 dígitos acham;
12 (`55` + DDD + 8) e 10 não acham.

## Regras

- Só o celular antigo (6 a 9 depois do DDD) ganha o 9. Um fixo com WhatsApp (2 a 5) viraria o número de outra pessoa, que
  poderia ter cadastro: o agente mostraria os agendamentos dela.
- DDD inválido (o `00` dos contatos simulados da suíte) e número fora do padrão brasileiro seguem só em dígitos, sem tirar o
  `55`: busca igual à do develop (sem o DDI ficaria `00000000xxx`, e a Graces responderia 400).
- A segunda busca que falha (erro da Graces) não conclui "sem cadastro": devolve a falha, como a primeira.
- Fora do escopo: o convite de volta (`Pedir cliente` do `bv-mensagens`) e a conciliação dos lembretes seguem como estão (ver
  `review.md`).

## Critérios de aceite

- Número `+55 DD 8xxx-xxxx`: a primeira busca vai com `DD98xxxxxxx`; vazia, a segunda vai com `DD8xxxxxxx`; vazia de novo,
  "sem cadastro", sem terceira busca.
- Número já com o 9: uma busca só, como antes (a Graces acha igual com ou sem DDI).
- Cadastro novo de número de 12 dígitos: `celular` com 11 dígitos.
- Testes unitários com respostas no formato gravado da Graces, sem telefone real.
