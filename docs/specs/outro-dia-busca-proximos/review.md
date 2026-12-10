# Revisão

- Deduplicação: as barreiras por dia reusam os predicados `jaTem` e `comHumano` extraídos da busca de um dia; o fim da frase de período reusa `bvgQuando`; o passo reentra em `bvgPassoUm` em vez de copiar a cauda.
- Segurança: serviço, barbeiro e período saem do item guardado no servidor; Jayme, barbeiro de teste e cliente da equipe seguem pelo mesmo plano (testes na seção 8 de `tests/outro-dia.test.js`).
- Performance: 2 consultas por dia, em paralelo, no teto de `max_consultas_estagio`; sem consulta quando as barreiras tiram todos os dias.
- Limite conhecido: falha parcial (5xx) antes do dia achado pula esse dia e registra a falha; o `agendar` revalida o horário.
