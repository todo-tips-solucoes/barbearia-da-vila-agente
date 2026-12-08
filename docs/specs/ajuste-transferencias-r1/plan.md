# Plano: recuo da D2

## Como

- `workflows/shared/graces.js`:
  - `BVG_OUTRA_PESSOA`: o trecho "serviço de outra pessoa" que já existia dentro de `BVG_NAO_E_OS_DOIS` (filho, sobrinho, neto,
    criança, menino; "pro/para/do/da (meu/minha) pai/irmão/amigo") vira uma constante; `BVG_NAO_E_OS_DOIS` passa a ser montado
    com ela (mesma semântica de `.test`, conferida por comparação aleatória de 200 mil frases contra a regex antiga: nenhuma
    diferença). `bvgCitaOutraPessoa` aplica a constante à fala normalizada (`bvgNomeNorm`, até 600 caracteres).
  - `bvGNormalizar`: na transferência, `cita_outra_pessoa` é derivado de `texto_cliente`, como `confirma` e `cabelo_barba`; não
    está em `BVG_CAMPOS`, então não entra de fora (`campo_desconhecido`).
  - `BVG_MOTIVOS.duas_pessoas`: frase de abertura fixa ("A equipe marca os dois horários juntos por aqui.").
  - `case 'transferir_atendimento'`: a trava do `nao_resolvi` também segura `duas_pessoas` sem `cita_outra_pessoa`; com a prova,
    transfere por `bvgEncaminhar` (mesmo efeito de sempre: `handoff`, fila do config, `pediu_numero: null`, falha só com código), e
    a orientação manda resumir o pedido antes do texto, sem nome de barbeiro e sem perguntar o que falta.
- `workflows/shared/agente.js` (prompt): a regra "Duas pessoas no mesmo pedido" passa a ser a transferência com o resumo; a regra
  da resposta depois de transferir ganha a exceção do `duas_pessoas`.
- `workflows/sub/entregar-rajada.json`: `duas_pessoas` na descrição da ferramenta e na lista do `$fromAI('motivo')` (nenhum campo
  novo).
- Roteiro R61 reescrito (uma fala; `handoff: true`, `sem_lista`, `escritas: []`, `agenda: false`).

## Pilares

- Deduplicação: o vocabulário é o mesmo do cabelo e barba (uma constante só); a transferência é a `bvgEncaminhar` de sempre.
- Segurança: a decisão de transferir não fica só com o motivo do modelo (a prova vem da fala do turno, levada pelo fluxo); o
  pedido da equipe segue sem trava; nenhuma escrita na agenda; registro só com códigos; o resumo não cita barbeiro (cláusula do
  Jayme intacta, barreiras de escrita intocadas).
- Performance: nenhuma rodada do modelo nem chamada à Graces a mais; o caso troca três ou quatro turnos por um.
- Escalabilidade: nenhum nó, ligação ou ciclo novo; nenhuma migração; nada novo em `conversas.pedido`.

## Testes

- `tests/graces.test.js`: R61, 175724 e "eu e minha filha" transferem com a frase fixa, a orientação e o registro só de código;
  o toque do 175724 ("Corte adulto") e a chamada sem fala não transferem (`transferir_sem_sinal|duas_pessoas`); com o pedido da
  equipe, transfere; o indicado (175681) não cita outra pessoa; o campo derivado não entra de fora nem aparece em outra
  ferramenta; `bvgCabeloEBarba` com o filho, o pai e o juvenil segue falso.
- `tests/agente.test.js`: texto da regra nova, saída da regra do um de cada vez, exceção da resposta depois de transferir.
- `tests/test_suite_validacao.py`: R61 com transferência, sem lista e sem escrita, fora da fila serial.
