# The test certificates of nl-mgo-dvp-proxy, for developing and testing the
# medxpert PGO (story PGO-58). Never for acceptance or production.
#
# Runs the script services/certsmanager/generate of minvws, unchanged, at the
# same pinned commit as the retrieval service: a test CA, a server certificate
# for the test provider (host names mock and localhost), a client certificate
# for the retrieval service, and a certificate for redis. It writes them to
# /certs/out and exits; mount a volume there to share them. Certificates that
# are already there are kept. The one difference with the Dockerfile upstream:
# the base image is pinned on its exact version and its digest (SRS E100).
#
# Upstream licence: EUPL-1.2 (REUSE.toml of the repository, path "**").

FROM docker.io/library/alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
LABEL org.opencontainers.image.source="https://github.com/zorgkluis/medxpert-hcim-service" \
      org.opencontainers.image.licenses="EUPL-1.2" \
      org.opencontainers.image.description="Test certificates of nl-mgo-dvp-proxy of minvws at commit 31366b494a0b70f7a901a9664ec187215ee63669, for the medxpert PGO" \
      org.opencontainers.image.revision.upstream="31366b494a0b70f7a901a9664ec187215ee63669"
RUN apk add --no-cache openssl
ADD --keep-git-dir=false https://github.com/minvws/nl-mgo-dvp-proxy.git#31366b494a0b70f7a901a9664ec187215ee63669 /upstream
RUN mkdir -p /certs && \
    cp /upstream/services/certsmanager/generate /certs/generate && \
    cp /upstream/services/certsmanager/san_config.cnf /certs/san_config.cnf && \
    chmod 0755 /certs/generate && \
    rm -rf /upstream
WORKDIR /certs
ENTRYPOINT ["/certs/generate"]
