# Revisão
- Pareamento: `Montar aviso` passa a ter duas entradas e o `Resultado aviso` lê `$('Montar aviso').item`; sem prova local, conferir a primeira execução em PROD (`get_workflow_details` e execução com linha).
- `handoff.encerrar_ativo` é false no TESTE: o ramo só roda de verdade em PROD.
- Marca antes do envio: envio que falha não repete (fica em `falhas_agente`, `mensagem|aviso_vigia_falhou`).
- Cláusula do Jayme intocada: nenhum filtro ou barreira muda; o agente fala menos, não mais.
