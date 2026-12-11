#!/bin/bash
# Start of the test healthcare provider in the medxpert PGO.
#
# The same command as docker/entrypoint.sh upstream, with mutual TLS on by
# default, but without --reload: the code in the image does not change, so the
# development server has nothing to watch.
set -euo pipefail

PORT="${PORT:-443}"
SSL_ENABLED="${SSL_ENABLED:-true}"
SSL_KEY_PATH="${SSL_KEY_PATH:-certs/out/server.key}"
SSL_CERT_PATH="${SSL_CERT_PATH:-certs/out/server.crt}"
SSL_CA_PATH="${SSL_CA_PATH:-certs/out/ca.crt}"

if [[ "${SSL_ENABLED}" == "true" ]]; then
  exec uvicorn \
    --factory app.main:create_app \
    --host 0.0.0.0 \
    --port "${PORT}" \
    --ssl-keyfile "${SSL_KEY_PATH}" \
    --ssl-certfile "${SSL_CERT_PATH}" \
    --ssl-ca-certs "${SSL_CA_PATH}" \
    --ssl-cert-reqs 1
fi

exec uvicorn --factory app.main:create_app --host 0.0.0.0 --port "${PORT}"
