#!/bin/bash
# Builds the three retrieval images, starts them together and runs smoke.py
# inside the retrieval service. Used by the pipeline and by hand. Always cleans
# up its containers and volume.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$here/.."

for part in certs dvp-proxy dva-mock; do
    docker build --quiet --tag "medxpert-retrieval-$part:test" "$root/$part" >/dev/null
done

compose=(docker compose --file "$here/compose.yaml")
trap '"${compose[@]}" logs --no-color proxy mock | tail -n 40 || true; "${compose[@]}" down --volumes >/dev/null 2>&1 || true' EXIT

"${compose[@]}" up --detach --wait proxy
"${compose[@]}" exec -T proxy python /test/smoke.py
