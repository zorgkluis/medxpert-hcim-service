# The test healthcare provider of the ministry, nl-mgo-dva-mock, for developing
# and testing the medxpert PGO (story PGO-58). Never for acceptance or
# production: it serves made-up FHIR data and no real person.
#
# Built from the public code of minvws at one pinned commit, unchanged, in the
# place of the private mock that the compose of nl-mgo-dvp-proxy names as a
# submodule. Three differences with docker/Dockerfile upstream: every base image
# is pinned on its exact version and its digest (SRS E100); the service starts
# without the reload of the development server (entrypoint.sh next to this
# file); and the packages come from our own requirements.lock instead of the
# uv.lock of upstream, because that one holds packages with known
# vulnerabilities. overrides.txt says which versions we force and why; lock.sh
# makes the locks. The tests, the git history and the build files of upstream
# stay out of the image.
#
# Upstream licence: EUPL-1.2 (REUSE.toml of the repository, path "**").

FROM ghcr.io/astral-sh/uv:0.14.0@sha256:63f073253f2826c7776cfd6072c08003422c4ada0ed87c7edc734ad2358f2c7f AS uv

FROM docker.io/library/python:3.11.18-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1 AS base
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0 \
    PYTHONDONTWRITEBYTECODE=1
# The commit of minvws/nl-mgo-dva-mock, of 10 December 2026.
ADD --keep-git-dir=false https://github.com/minvws/nl-mgo-dva-mock.git#7eb0123e864d695edfbd48363d6998217861dcdf /upstream

# Makes the two locks; only used by lock.sh. The locks of upstream go in first,
# so uv keeps those versions wherever overrides.txt does not ask for another.
FROM base AS lock
WORKDIR /upstream
COPY overrides.txt /lock/
ENV UV_CUSTOM_COMPILE_COMMAND="retrieval/dva-mock/lock.sh"
RUN uv export --quiet --locked --no-emit-project --no-annotate --no-default-groups --output-file /lock/requirements.lock && \
    uv export --quiet --locked --no-emit-project --no-annotate --all-groups --output-file /lock/requirements-test.lock && \
    uv pip compile pyproject.toml --quiet --universal --python-version 3.11 --generate-hashes --no-annotate \
        --override /lock/overrides.txt --output-file /lock/requirements.lock && \
    uv pip compile pyproject.toml --quiet --universal --python-version 3.11 --generate-hashes --no-annotate \
        --override /lock/overrides.txt --constraint /lock/requirements.lock --group dev --output-file /lock/requirements-test.lock

FROM base AS build
COPY requirements.lock ./
# --no-deps: the lock is complete, and uv must not judge the ranges we override.
RUN uv venv --quiet /opt/venv && \
    uv pip install --python /opt/venv --no-deps --compile-bytecode --requirement requirements.lock

FROM docker.io/library/python:3.11.18-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1 AS runtime
LABEL org.opencontainers.image.source="https://github.com/zorgkluis/medxpert-hcim-service" \
      org.opencontainers.image.licenses="EUPL-1.2" \
      org.opencontainers.image.description="nl-mgo-dva-mock of minvws at commit 7eb0123e864d695edfbd48363d6998217861dcdf, code unchanged, with the package versions of medxpert, test provider for the medxpert PGO" \
      org.opencontainers.image.revision.upstream="7eb0123e864d695edfbd48363d6998217861dcdf"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/src \
    PATH=/opt/venv/bin:$PATH
# pip and setuptools come with the base image, have open advisories, and the
# service does not use them.
RUN python3 -m pip uninstall --quiet --yes --root-user-action=ignore setuptools wheel pip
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

# The tests of upstream, unchanged, on the environment of the image itself: the
# test tools are added to it, and the build stops if that moves a package.
FROM runtime AS test
USER root
COPY --from=base /usr/local/bin/uv /usr/local/bin/uv
COPY --from=base /upstream /test
COPY requirements-test.lock /tmp/
RUN uv pip freeze --python /opt/venv >/tmp/image.txt && \
    uv pip install --python /opt/venv --no-deps --requirement /tmp/requirements-test.lock && \
    uv pip freeze --python /opt/venv >/tmp/test.txt && \
    if grep -vxFf /tmp/test.txt /tmp/image.txt; then echo "the test tools moved a package of the image"; exit 1; fi
WORKDIR /test
ENV PYTHONPATH=/test
RUN cp app.conf.example app.conf && pytest --quiet

# The image itself is the last stage, so a plain docker build makes it.
FROM runtime
