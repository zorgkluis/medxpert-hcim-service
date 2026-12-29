#!/bin/bash
# Builds the three retrieval images, starts them together and runs smoke.py,
# whitelist.py and services.py inside the retrieval service. Used by the pipelines and by hand.
# First runs the tests of upstream on the environment of the retrieval image and
# of the test provider, because their packages are ours and not those of
# upstream (story PGO-135).
# Always cleans up its containers and volume.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$here/.."

for part in certs dvp-proxy dva-mock; do
    docker build --quiet --tag "medxpert-retrieval-$part:test" "$root/$part" >/dev/null
done

for part in dvp-proxy dva-mock; do
    docker build --progress plain --target test --tag "medxpert-retrieval-$part:unittest" "$root/$part"
done

compose=(docker compose --file "$here/compose.yaml")
trap '"${compose[@]}" logs --no-color proxy mock | tail -n 40 || true; "${compose[@]}" down --volumes >/dev/null 2>&1 || true' EXIT

"${compose[@]}" up --detach --wait proxy
"${compose[@]}" exec -T proxy python /test/smoke.py
"${compose[@]}" exec -T proxy python /test/whitelist.py
# The searches and the test data come from the image of the test provider, so they always match its commit.
"${compose[@]}" exec -T mock tar --create --directory /src app/hcim/endpoints.json fhir/resources static |
    "${compose[@]}" exec -T proxy sh -c 'mkdir /tmp/mock && tar --extract --no-same-owner --directory /tmp/mock'
"${compose[@]}" exec -T proxy python /test/services.py
