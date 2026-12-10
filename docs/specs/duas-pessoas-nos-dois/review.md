# Revisão

- Falso positivo: "nos dois" sem acento pode ser a contração; a prova só é lida quando o modelo chama `transferir_atendimento`, e o efeito é
  orientar a marcar por aqui. Nenhuma escrita nova; filtro do Jayme e barreiras de escrita intactos.
- Mutações cobertas pelo teste: sem o ramo do colega cai "meu filho e o amigo dele"; sem "dele|dela" no ramo geral liga "a mãe dele";
  sem o `(?!\s+[a-z]+s\b)` ligam "nos dois horários" e "nós dois vamos pensar".
- Performance: regex sobre até 600 caracteres, sem chamada externa.
- Pendente do owner: R83 e varredura de rajadas reais.
