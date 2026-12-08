# Revisão: aviso de etiqueta autenticado

| # | Achado | Tratamento |
|---|---|---|
| 1 | A fixture 24 (`closed`) traz `ticketData.whatsapp.token`, ao contrário do que o plano supunha ("sem token nenhum"). | Sem efeito: com o token válido o `closed` passa pela checagem normal e sai descartado, igual à exceção; sem token segue pela exceção. O teste usa um `closed` sem `ticketData` para o caso sem token. |
| 2 | O caminho do token no corpo real não foi baixado com token. | Conferido pelo contrato documentado (`ticketData.whatsapp.token`) e pelas fixtures existentes (02, 24, 26, 27). A prova dos 5 POSTs no TESTE confirma. |
| 3 | `chatmasterveloz-api/` não foi sincronizado. | `_tools/sync.py` reescreve mais de 80 arquivos e acrescenta pastas inteiras, sem relação com o token; fica fora desta PR e vai em PR própria. |

Segurança: mesmo segredo, mesma comparação por SHA-256; token errado continua 401; nenhum dado de cliente em fixture ou teste.
Escalabilidade: nenhum nó, ligação, ciclo ou migração.

## Nós a validar pela sessão principal

- `bv-recepcao`, nó "Hash do token" (Crypto), parâmetro `value`: a nova expressão com o fallback `ticketData.whatsapp.token`.
