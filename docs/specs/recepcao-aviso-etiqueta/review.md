# Revisão: aviso de etiqueta autenticado

| # | Achado | Tratamento |
|---|---|---|
| 1 | A fixture 24 (`closed`) traz `ticketData.whatsapp.token`, ao contrário do que o plano supunha ("sem token nenhum"). | Sem efeito: com o token válido o `closed` passa pela checagem normal e sai descartado, igual à exceção; sem token segue pela exceção. O teste usa um `closed` sem `ticketData` para o caso sem token. |
| 2 | O caminho do token no corpo real não foi baixado com token. | Conferido pelo contrato documentado (`ticketData.whatsapp.token`) e pelas fixtures existentes (02, 24, 26, 27). A prova dos 5 POSTs no TESTE confirma. |
| 3 | `chatmasterveloz-api/` não foi sincronizado. | `_tools/sync.py` reescreve mais de 80 arquivos e acrescenta pastas inteiras, sem relação com o token; fica fora desta PR e vai em PR própria. |
| 4 | Verificação adversarial (baixo): o caminho `ticketData.whatsapp.token` de tag-sync e open não foi conferido contra corpo real; as fixtures 28 e 29 são montadas à mão. | Corrigido na medida do possível: a documentação oficial já versionada em `chatmasterveloz-api/15-webhooks/` lista `ticketData.whatsapp.token` como campo de todos os avisos da conexão e do setor; o teste `test_caminho_do_token_do_ticket_vem_da_doc_do_fornecedor_e_das_fixtures` amarra doc e fixtures. Prova de corpo real só a leitura das entregas de PROD depois do deploy (sessão principal); nada piora se o campo faltar, pois o fallback só atua com `token_origin` vazio. |
| 5 | Verificação adversarial (baixo): `chatmasterveloz-api/` não sincronizado, embora o plano o liste. | Discordo, com evidência: a doc já versionada contém o campo (ver item 4), então o sync não acrescentaria nada ao token; reescreveria mais de 80 arquivos. Fica para PR própria, se o owner quiser. |

Segurança: mesmo segredo, mesma comparação por SHA-256; token errado continua 401; nenhum dado de cliente em fixture ou teste.
Escalabilidade: nenhum nó, ligação, ciclo ou migração.

## Nós a validar pela sessão principal

- `bv-recepcao`, nó "Hash do token" (Crypto), parâmetro `value`: a nova expressão com o fallback `ticketData.whatsapp.token`.
