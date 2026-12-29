#!/bin/bash
# Makes requirements.lock and requirements-test.lock from the unchanged
# pyproject.toml and uv.lock of upstream plus overrides.txt (work list 8.361).
# Run it by hand after a change in overrides.txt or in the upstream commit,
# and commit the result. Needs docker only.
#
# The versions of upstream are the starting point: a package moves only when
# overrides.txt asks for it, directly or through a dependency.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
docker build --quiet --target lock --tag medxpert-retrieval-dva-mock:lock "$here" >/dev/null
for name in requirements.lock requirements-test.lock; do
    docker run --rm medxpert-retrieval-dva-mock:lock cat "/lock/$name" >"$here/$name.new"
    mv "$here/$name.new" "$here/$name"
done
