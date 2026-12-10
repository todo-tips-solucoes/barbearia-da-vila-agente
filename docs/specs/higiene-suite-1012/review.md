# Revisão

- Segurança: o teste unitário deixa de escrever no TESTE; nenhuma barreira de escrita tocada.
- Performance: o `discover` não espera mais o turno do modelo (até 40 s).
- Escalabilidade: contatos do smoke não colidem; o 502 não está em `CONTATOS_LIVRES` (510 a 519).
- Risco: R76 não foi rodado (proibido nesta frente); o ajuste do m9 é inferido do código (contato reaproveitado), sem medição do smoke completo.
- Lacuna registrada: a prova `cita_duas_pessoas` não cobre "nós dois" nem "meu filho e o amigo dele"; decisão de produto, não mudada aqui.
