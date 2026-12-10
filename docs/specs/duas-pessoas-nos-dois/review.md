# Revisão

- Falso positivo: "nos dois" sem acento pode ser a contração; a prova só é lida quando o modelo chama `transferir_atendimento`, e o efeito é
  orientar a marcar por aqui. Nenhuma escrita nova; filtro do Jayme e barreiras de escrita intactos.
- Mutações cobertas pelo teste: sem o ramo do colega cai "meu filho e o amigo dele"; sem "dele|dela" no ramo geral liga "a mãe dele";
  sem o `(?!\s+[a-z]+s\b)` ligam "nos dois horários" e "nós dois vamos pensar".
- Performance: regex sobre até 600 caracteres, sem chamada externa.
- Pendente do owner: R83 e varredura de rajadas reais.

## Revisão adversarial (10/12), achados e destino

1. Importante, "nós N" perdia o uso comum: corrigido. "nós" com acento (texto cru, `BVG_NOS_ACENTO`) conta sempre; o "nos" sem acento
   segue heurístico, mas verbo em -mos (menos próximos/últimos/mesmos/primos) e "as/mais/depois/antes/juntos" deixam de bloqueá-lo. As falas
   saíram de `nao` e `lacunas` para `devem`. Risco aceito: "nós dois vamos pensar" agora liga a prova (só orienta a marcar; nada é escrito).
2. Menor, "dele/dela" no meio afrouxava a exclusão do acompanhante: corrigido (`(?:del[ea]\s+)?` antes do verbo de levar), falas em `nao`.
3. Menor, variações do colega: corrigido para amiguinho, colega, priminho, irmãozinho. Não feito: plural ("os amigos dele"), "outro/mais
   um amigo", "eu e um amigo", "meu marido e o filho dele" e "meu pai e um amigo me indicaram" (a barreira só orienta; custo de falso
   positivo maior que o ganho), seguem em `lacunas`.
4. Menor, R83: corrigido o verbo ("cabem em sequência") e "os dois cortes juvenis". R83 segue sem provar o código (só os testes unitários provam);
   "nós dois" sem roteiro próprio, pois só havia um id reservado.
5. Menor, limite do prompt: a prova só age quando o modelo chama `transferir_atendimento` no turno da fala; se o modelo pedir o número por
   conta própria, ou chamar a ferramenta num turno sem a fala (ex.: só "corte juvenil"), a prova não liga. Registrado como limite; o R83 mede.
