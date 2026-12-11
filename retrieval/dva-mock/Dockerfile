# The test healthcare provider of the ministry, nl-mgo-dva-mock, for developing
# and testing the medxpert PGO (story PGO-58). Never for acceptance or
# production: it serves made-up FHIR data and no real person.
#
# Built from the public code of minvws at one pinned commit, unchanged, in the
# place of the private mock that the compose of nl-mgo-dvp-proxy names as a
# submodule. Two differences with docker/Dockerfile upstream: every base image is
# pinned on its exact version and its digest (SRS E100), and the service starts
# without the reload of the development server (entrypoint.sh next to this file).
# The tests, the git history and the build files of upstream stay out.
#
# Upstream licence: EUPL-1.2 (REUSE.toml of the repository, path "**").

FROM ghcr.io/astral-sh/uv:0.9.30-python3.11-bookworm-slim@sha256:4f5d923c9dcea037f57bda425dd209f3ec643da2f0b74227f68d09dab0b3bb36 AS build
ENV UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0 \
    PYTHONDONTWRITEBYTECODE=1 \
    UV_PROJECT_ENVIRONMENT=/opt/venv
# The commit of minvws/nl-mgo-dva-mock, of 10 December 2026.
ADD --keep-git-dir=false https://github.com/minvws/nl-mgo-dva-mock.git#7eb0123e864d695edfbd48363d6998217861dcdf /upstream
WORKDIR /build
RUN cp /upstream/pyproject.toml /upstream/uv.lock ./ && \
    uv sync --locked --no-default-groups --no-install-project --compile-bytecode

FROM docker.io/library/python:3.11.18-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1
LABEL org.opencontainers.image.source="https://github.com/zorgkluis/medxpert-hcim-service" \
      org.opencontainers.image.licenses="EUPL-1.2" \
      org.opencontainers.image.description="nl-mgo-dva-mock of minvws at commit 7eb0123e864d695edfbd48363d6998217861dcdf, unchanged, test provider for the medxpert PGO" \
      org.opencontainers.image.revision.upstream="7eb0123e864d695edfbd48363d6998217861dcdf"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/src \
    PATH=/opt/venv/bin:$PATH
RUN groupadd --system app --gid=1000 && \
    adduser --disabled-password --gecos "" --uid 1000 --gid 1000 app
WORKDIR /src
COPY --from=build --chown=app:app /opt/venv /opt/venv
COPY --from=build --chown=app:app /upstream/app ./app
COPY --from=build --chown=app:app /upstream/fhir ./fhir
COPY --from=build --chown=app:app /upstream/static ./static
COPY --from=build --chown=app:app /upstream/bbs-client ./bbs-client
COPY --from=build --chown=app:app /upstream/version.json /upstream/app.conf.example /upstream/pyproject.toml ./
COPY --chmod=0755 entrypoint.sh /usr/local/bin/medxpert-entrypoint
USER app
EXPOSE 443
# The configuration is not in the image: mount it as /src/app.conf. The
# certificates for mutual TLS go in /src/certs/out (server.key, server.crt,
# ca.crt), for instance from the certs image next to this one.
ENTRYPOINT ["medxpert-entrypoint"]
