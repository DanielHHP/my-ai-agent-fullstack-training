#!/bin/sh
set -eu

: "${LITELLM_MASTER_KEY:?LITELLM_MASTER_KEY is required}"

umask 077
mkdir -p /tmp/prometheus
printf '%s' "$LITELLM_MASTER_KEY" > /tmp/prometheus/gateway-token

exec /bin/prometheus \
  --config.file=/etc/prometheus/prometheus.yml \
  --storage.tsdb.path=/prometheus \
  --web.listen-address=0.0.0.0:9090 \
  --web.enable-lifecycle
