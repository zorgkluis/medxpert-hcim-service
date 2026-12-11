# The retrieval service of the ministry, nl-mgo-dvp-proxy, for the medxpert
# PGO (story PGO-58, SRS E73, SRS E171).
#
# Built from the public code of minvws at one pinned commit. The code of the
# ministry is not changed and not copied into this repository: the build fetches
# it, and only the files of its own runtime stage go into the image, the same
# ones as in services/proxy/docker/Dockerfile upstream. Two differences with that
# Dockerfile: every base image is pinned on its exact version and its digest
# (SRS E100), and the key tools of upstream are included, so the container makes
# its own keys on its first start (entrypoint.sh next to this file).
#
# Upstream licence: EUPL-1.2 (REUSE.toml of the repository, path "**").

FROM ghcr.io/astral-sh/uv:0.9.30-python3.11-bookworm-slim@sha256:4f5d923c9dcea037f57bda425dd209f3ec643da2f0b74227f68d09dab0b3bb36 AS build
ENV UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0 \
    PYTHONDONTWRITEBYTECODE=1
# Two packages of minvws come from git, each pinned on a commit in uv.lock
# (nl-mgo-package-healthchecker, nl-mgo-keystore-repository). Git is needed in
# this build stage only; it does not reach the image.
RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates git && \
    rm -rf /var/lib/apt/lists/*
# The commit of minvws/nl-mgo-dvp-proxy, of 10 December 2026.
ADD --keep-git-dir=false https://github.com/minvws/nl-mgo-dvp-proxy.git#31366b494a0b70f7a901a9664ec187215ee63669 /upstream
WORKDIR /app
RUN cp /upstream/services/proxy/pyproject.toml /upstream/services/proxy/uv.lock ./ && \
    uv sync --locked --no-default-groups --no-install-project --compile-bytecode

FROM docker.io/library/python:3.11.18-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1
LABEL org.opencontainers.image.source="https://github.com/zorgkluis/medxpert-hcim-service" \
      org.opencontainers.image.licenses="EUPL-1.2" \
      org.opencontainers.image.description="nl-mgo-dvp-proxy of minvws at commit 31366b494a0b70f7a901a9664ec187215ee63669, unchanged, for the medxpert PGO" \
      org.opencontainers.image.revision.upstream="31366b494a0b70f7a901a9664ec187215ee63669"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    PATH=/app/.venv/bin:$PATH
RUN groupadd --system app --gid=1000 && \
    adduser --disabled-password --gecos "" --uid 1000 --gid 1000 app
WORKDIR /app
COPY --from=build --chown=app:app /app/.venv ./.venv
COPY --from=build --chown=app:app /upstream/services/proxy/app ./app
COPY --from=build --chown=app:app /upstream/services/proxy/public ./public
COPY --from=build --chown=app:app /upstream/services/proxy/resources ./resources
COPY --from=build --chown=app:app /upstream/services/proxy/static ./static
COPY --from=build --chown=app:app /upstream/services/proxy/tools ./tools
COPY --from=build --chown=app:app /upstream/services/proxy/app.conf.example ./
COPY --from=build --chown=app:app --chmod=0755 /upstream/services/proxy/docker/entrypoint.runtime.sh /usr/local/bin/proxy-entrypoint
COPY --chmod=0755 entrypoint.sh /usr/local/bin/medxpert-entrypoint
RUN mkdir -p secrets/dva_target && chown -R app:app secrets
USER app
EXPOSE 8001
# The configuration is not in the image: mount it as /app/app.conf.
ENTRYPOINT ["medxpert-entrypoint"]
