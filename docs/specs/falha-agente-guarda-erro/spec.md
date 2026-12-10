# Falha do Agente guarda a causa

Correção pequena do diagnóstico de 09/12. Em PROD as execuções do n8n não ficam salvas, e a contingência das 08:02 (nó `Agente` falhou duas vezes) não pôde ser explicada.

## O quê

1. O `Registrar falha agente` (`workflows/sub/entregar-rajada.json`) grava a mensagem do erro em `falhas_agente.code`, cortada em 300 caracteres. A mensagem vem de `$json.error` da saída de erro do `Agente` (string ou objeto com `message`); sem nada, `code` fica `NULL` (`NULLIF`).
2. O texto entra como parâmetro (`$2::text` no `queryReplacement`, em array), nunca concatenado no SQL, como no `Falha envio N`.

## Por quê

`code` e `trace_id` existiam e ficavam vazios nessa linha. Sem migração e sem consulta nova.

## Segurança

A mensagem nunca vai ao cliente: ele continua recebendo só o texto de contingência. O único leitor do `agente_falhou` (`bv-alerta`) só conta linhas.

## Fora

Configuração do nó `Agente` (onError, tentativas, prompt) e topologia em torno dele.
