# Revisão
- Pareamento: `Montar aviso` passa a ter duas entradas e o `Resultado aviso` lê `$('Montar aviso').item`; sem prova local, conferir a primeira execução em PROD (`get_workflow_details` e execução com linha).
- `handoff.encerrar_ativo` é false no TESTE: o ramo só roda de verdade em PROD.
- Marca antes do envio: envio que falha não repete (fica em `falhas_agente`, `mensagem|aviso_vigia_falhou`).
- Cláusula do Jayme intocada: nenhum filtro ou barreira muda; o agente fala menos, não mais.

## Revisão adversarial (10/12)
1. **Importante, motivo `barbeiro_humano` sem prova (`graces.js`)**: CORRIGIDO. `transferir_atendimento` só grava `barbeiro_humano` com `bvgDaEquipe(ctx)` ou fala que cita o barbeiro da equipe (`cita_barbeiro_humano`, derivado de `texto_cliente` por `bvBarbeiroHumano`, nunca do modelo); sem prova grava `barbeiro_equipe`, que o vigia trata como os demais motivos. Testes em `tests/graces.test.js` (quatro casos novos e três asserções ajustadas). As barreiras de `horarios_livres`/`agendar` já provam em código e não mudam. Efeito colateral aceito: fala que cita "Jaime" vale como prova mesmo de cliente de outro barbeiro (cai no lado seguro da cláusula: a conversa fica com a equipe e é reavisada).
2. **Menor, sem teto de permanência**: NÃO CORRIGIDO. Precisa de decisão do owner com número (teto em horas ou alerta diário de handoff `barbeiro_humano_reavisado` aberto há mais de N horas); inventar o teto muda o comportamento decidido.
3. **Menor, reaviso só para quem escreveu depois da transferência**: NÃO CORRIGIDO. Gravar `fila_id`/`fila_interacao_em` na transferência mexe no `bv-graces` (proibido nó novo) e na lógica da fila; fica como pergunta ao owner, antes do deploy.
4. **Menor, ordem de execução do ramo novo**: CORRIGIDO. `Marcar reaviso` desceu para y=520, abaixo de `Encerrar atendimento` (y=400); teste da posição em `test_workflows_mensagens.py`. Sem chave para desligar só o ramo novo (rollback = republicar o vigia anterior), como já constava.
5. **Menor, mensagem automática do setor conta como equipe**: NÃO CORRIGIDO. Exigir `userId`/`fromApp` mexe no `bvEquipe` (rajada.js, usado por toda a fila humana) e não há evidência de que a ausência do setor esteja ligada em PROD; verificar com o owner antes de mexer.
