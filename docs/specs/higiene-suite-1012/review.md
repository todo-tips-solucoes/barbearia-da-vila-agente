# Revisão

- Segurança: o teste unitário deixa de escrever no TESTE; nenhuma barreira de escrita tocada.
- Performance: o `discover` não espera mais o turno do modelo (até 40 s).
- Escalabilidade: contatos do smoke não colidem; o 502 não está em `CONTATOS_LIVRES` (510 a 519); o m9 e o m10 seguem usando 510 a 516, que estão na lista (já era assim; nunca rodam junto da suíte).
- O `lembrete_dia` do m9 também apaga as propostas do contato, então o m9 não depende mais da ordem nem de sobra do `smoke-agente` (c5).
- Risco: R76 (terceira fala "o primeiro da lista" não é toque exato e não reproduz a medição de 24/11, que escolheu pelo nome do item; medir 6 a 8 vezes antes do merge e trocar a fala se oscilar). R76 não foi rodado (proibido nesta frente); o ajuste do m9 é inferido do código (contato reaproveitado), sem medição do smoke completo.
- Lacuna registrada: a prova `cita_duas_pessoas` não cobre "nós dois" nem "meu filho e o amigo dele"; decisão de produto, não mudada aqui.
