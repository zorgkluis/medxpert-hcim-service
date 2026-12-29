# The retrieval service of the ministry, nl-mgo-dvp-proxy, for the medxpert
# PGO (stories PGO-58 and PGO-135, SRS E73, SRS E171).
#
# Built from the public code of minvws at one pinned commit. The code of the
# ministry is not changed and not copied into this repository: the build fetches
# it, and only the files of its own runtime stage go into the image, the same
# ones as in services/proxy/docker/Dockerfile upstream. Three differences with
# that Dockerfile: every base image is pinned on its exact version and its digest
# (SRS E100); the key tools of upstream are included, so the container makes its
# own keys on its first start (entrypoint.sh next to this file); and the packages
# come from our own requirements.lock instead of the uv.lock of upstream, because
# that one holds packages with known vulnerabilities (PGO-135, decision BES-546).
# overrides.txt says which versions we force and why; lock.sh makes the locks.
#
# Upstream licence: EUPL-1.2 (REUSE.toml of the repository, path "**").

FROM ghcr.io/astral-sh/uv:0.14.0@sha256:63f073253f2826c7776cfd6072c08003422c4ada0ed87c7edc734ad2358f2c7f AS uv

FROM docker.io/library/python:3.11.18-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1 AS base
COPY --from=uv /uv /usr/local/bin/uv
ENV UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=0 \
    PYTHONDONTWRITEBYTECODE=1
# Two packages of minvws come from git, each pinned on a commit in the lock
# (nl-mgo-package-healthchecker, nl-mgo-keystore-repository). Git is needed in
# the build stages only; it does not reach the image.
RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates git && \
    rm -rf /var/lib/apt/lists/*
# The commit of minvws/nl-mgo-dvp-proxy, of 10 December 2026.
ADD --keep-git-dir=false https://github.com/minvws/nl-mgo-dvp-proxy.git#31366b494a0b70f7a901a9664ec187215ee63669 /upstream

# Makes the two locks; only used by lock.sh. The locks of upstream go in first,
# so uv keeps those versions wherever overrides.txt does not ask for another.
FROM base AS lock
WORKDIR /upstream/services/proxy
COPY overrides.txt /lock/
ENV UV_CUSTOM_COMPILE_COMMAND="retrieval/dvp-proxy/lock.sh"
RUN uv export --quiet --locked --no-emit-project --no-annotate --no-default-groups --output-file /lock/requirements.lock && \
    uv export --quiet --locked --no-emit-project --no-annotate --all-groups --output-file /lock/requirements-test.lock && \
    uv pip compile pyproject.toml --quiet --universal --python-version 3.11 --generate-hashes --no-annotate \
        --override /lock/overrides.txt --output-file /lock/requirements.lock && \
    uv pip compile pyproject.toml --quiet --universal --python-version 3.11 --generate-hashes --no-annotate \
        --override /lock/overrides.txt --constraint /lock/requirements.lock --group dev --output-file /lock/requirements-test.lock

FROM base AS build
WORKDIR /app
COPY requirements.lock ./
# --no-deps: the lock is complete, and uv must not judge the ranges we override.
RUN uv venv --quiet .venv && \
    uv pip install --no-deps --compile-bytecode --requirement requirements.lock

FROM docker.io/library/python:3.11.18-slim-bookworm@sha256:ef56ae98435cc40d8a27020b0b32a9941515acd5840f0fba34858bb34dd362d1 AS runtime
LABEL org.opencontainers.image.source="https://github.com/zorgkluis/medxpert-hcim-service" \
      org.opencontainers.image.licenses="EUPL-1.2" \
      org.opencontainers.image.description="nl-mgo-dvp-proxy of minvws at commit 31366b494a0b70f7a901a9664ec187215ee63669, code unchanged, with the package versions of medxpert, for the medxpert PGO" \
      org.opencontainers.image.revision.upstream="31366b494a0b70f7a901a9664ec187215ee63669"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    PATH=/app/.venv/bin:$PATH
# pip and setuptools come with the base image, have open advisories, and the
# service does not use them.
RUN python3 -m pip uninstall --quiet --yes --root-user-action=ignore setuptools wheel pip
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

# The tests of upstream, unchanged, on the environment of the image itself: the
# test tools are added to it, and the build stops if that moves a package.
FROM runtime AS test
USER root
COPY --from=base /usr/local/bin/uv /usr/local/bin/uv
COPY --from=base /upstream/services/proxy /src
COPY --from=base /upstream/services/certsmanager /upstream/services/certsmanager
COPY requirements-test.lock /tmp/
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git openssl
RUN uv pip freeze --python /app/.venv >/tmp/image.txt && \
    uv pip install --python /app/.venv --no-deps --requirement /tmp/requirements-test.lock && \
    uv pip freeze --python /app/.venv >/tmp/test.txt && \
    if grep -vxFf /tmp/test.txt /tmp/image.txt; then echo "the test tools moved a package of the image"; exit 1; fi
WORKDIR /src
ENV PYTHONPATH=/src
# The same preparation as the pipeline of upstream: the example configuration,
# throwaway keys and test certificates.
RUN cp app.conf.example app.conf && mkdir -p secrets certs/out && \
    python3 tools/generate_oauth_state_signing_key.py secrets/oauth_state_signing_key.key && \
    python3 tools/generate-oidc-state-secret.py secrets && \
    python3 tools/generate-key-pair.py --name=client_assertion_jwt --path=secrets && \
    python3 tools/generate-key-pair.py --name=jwe --path=secrets/dva_target && \
    python3 tools/generate-key-pair.py --type=ec --name=placeholder_jwt_signing --path=secrets/dva_target && \
    cd /upstream/services/certsmanager && CERTS_OUTPUT_DIR=/src/certs/out ./generate
RUN pytest --quiet

# The image itself is the last stage, so a plain docker build makes it.
FROM runtime
