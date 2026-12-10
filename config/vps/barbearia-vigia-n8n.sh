#!/bin/sh
# Barbearia da Vila (PROD): vigia fora do n8n. Se o /healthz nao responde, avisa o owner pelo Chat Master (mesmo destino do bv-alerta),
# no maximo 1 vez por hora. Roda no mesmo servidor do n8n: nao cobre queda do servidor, do Docker ou da rede. Instalar em /root/barbearia_vila/.
# Tokens (CHATMASTER_TOKEN_PRODUCAO, e a reserva CHATMASTER_TOKEN_TESTE, opcional) vem do infra.env; nunca vao ao argv nem ao log.
# Os literais abaixo sao conferidos contra config/ambientes/producao.json por tests/test_producao.py.
set -eu
umask 077
D=${BV_VIGIA_DIR:-/root/barbearia_vila}
[ -f "$D/infra.env" ] && . "$D/infra.env"
URL=https://n8nv.todo-tips.com/healthz
NUMERO=5511967296849
REPETIR_MIN=60
TEXTO='[Barbearia da Vila PROD] Alerta: o n8n não respondeu (healthz). TESTE e PROD estão parados: clientes sem resposta e o bv-alerta não roda. Confira o serviço bv_n8n.'
EST="$D/vigia-n8n.estado"

curl -fsS -o /dev/null --max-time 8 --retry 2 --retry-delay 15 --retry-all-errors "$URL" && exit 0
echo "$(date -u +%FT%TZ) n8n sem resposta em $URL" >&2

agora=$(date +%s)
ultimo=$(cat "$EST" 2>/dev/null || echo 0)
case $ultimo in ''|*[!0-9]*) ultimo=0 ;; esac  # estado corrompido nao derruba o aviso
[ $((agora - ultimo)) -ge $((REPETIR_MIN * 60)) ] || exit 0

# $1 token, $2 whatsappId, $3 queueId. Entregue = HTTP 2xx (criterio do Enviado N? do entregar-rajada); a reserva so entra com erro HTTP.
enviar() {
  [ -n "$1" ] || return 1
  corpo=$(printf '{"number":"%s","openTicket":"0","queueId":"%s","whatsappId":"%s","body":"%s"}' "$NUMERO" "$3" "$2" "$TEXTO")
  printf 'header = "Authorization: Bearer %s"\n' "$1" | curl -fsS -K - --max-time 20 -X POST -H 'Content-Type: application/json' -d "$corpo" https://api.chatmasterveloz.com/api/messages/send >/dev/null
}

if enviar "${CHATMASTER_TOKEN_PRODUCAO:-}" 159 107 || enviar "${CHATMASTER_TOKEN_TESTE:-}" 145 0; then
  echo "$agora" > "$EST"
else
  echo "$(date -u +%FT%TZ) aviso nao entregue; tenta na proxima rodada" >&2
fi
