# Proposta vale 120 minutos e não sobrevive à passagem pela equipe

Frente F2 (P8b) do plano de correções pós-deploy de 08/12 (D3 do owner: sim; D4: a renovação vem no P8c). Trilha completa.

## O quê

1. `proposta.validade_min` passa de 30 para 120, nos dois ambientes.
2. Guarda da equipe, no mesmo PR: a proposta anterior a uma transferência (`handoffs.iniciado_em >= propostas.criada_em`) ou a uma fala da equipe (saída `equipe-%` posterior) não vale. Entra na CTE `v` do `Contexto` (bv-graces) e no `pendente` do `Ler contexto` (entregar-rajada), como o mesmo trecho de SQL.
3. A recepção não muda de comportamento: `Confirmacao aberta?` troca `proposta.validade_min` por `mensagens.sim_lembrete_janela_min` (30).
4. `proposta_expirada` diz para refazer a fase 1 sem `proposta_id` e registra `graces|proposta_expirada`; a proposta válida chamada por outra ferramenta sai como `proposta_outra_ferramenta`.
5. Runner: passo `passar_minutos`, que envelhece a conversa sem esperar a retomada (mesmo SQL do `passar_horas`).

## Fora do escopo

Renovação da proposta vencida (P8c). Conversa devolvida pelo vigia sem transferência do agente e sem fala da equipe.

## Ordem

Só vai à `develop` depois do P3 (a resposta não entregue encerra a proposta): a validade de 120 alargaria o furo do resumo não entregue.
