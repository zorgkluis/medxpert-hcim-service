#!/bin/bash
# Start of the retrieval service in the medxpert PGO.
#
# Makes the keys the service reads, with the tools of upstream, but only those
# that are missing: a key that is mounted from outside is never overwritten.
# The same keys and paths as docker/bootstrap.sh upstream, without its reload.
# Then hands over to the runtime entrypoint of upstream, unchanged.
#
# The two keys of the target token live in secrets/dva_target: jwe.pub and
# placeholder_jwt_signing.key are what the caller needs to build the header
# X-MGO-DVA-TARGET. Mount that directory to share them with the caller.
set -euo pipefail

cd /app
mkdir -p secrets/dva_target

if [ ! -f secrets/oauth_state_signing_key.key ]; then
    python3 tools/generate_oauth_state_signing_key.py secrets/oauth_state_signing_key.key
fi
if [ ! -f secrets/oidc-state.key ]; then
    python3 tools/generate-oidc-state-secret.py secrets
fi
if [ ! -f secrets/client_assertion_jwt.key ]; then
    python3 tools/generate-key-pair.py --name=client_assertion_jwt --path=secrets
fi
if [ ! -f secrets/dva_target/jwe.key ]; then
    python3 tools/generate-key-pair.py --name=jwe --path=secrets/dva_target
fi
if [ ! -f secrets/dva_target/placeholder_jwt_signing.key ]; then
    python3 tools/generate-key-pair.py --type=ec --name=placeholder_jwt_signing --path=secrets/dva_target
fi

exec proxy-entrypoint "$@"
