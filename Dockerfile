# The processing service of the medxpert PGO (SRS E73), as its own container.
#
# The base image is pinned on its exact version and on its digest, because a
# label can be moved by its owner and a digest cannot (SRS E100). The packages
# of the ministry come from package-lock.json with npm ci, so every build has
# the same seven versions.
#
# Targets:
#   test     runs the tests inside the image that will run in production
#   (last)   the service itself, as an unprivileged user

FROM docker.io/library/node:22.21.1-alpine3.22@sha256:b2358485e3e33bc3a33114d2b1bdb18cdbe4df01bd2b257198eb51beb1f026c5 AS base
# The package formats a time in the time zone of the process. Users of the PGO
# read Dutch time, with summer and winter time (SRS E162); Node carries its own
# time zone data (ICU), so nothing else is needed in the image. Set here, in
# the base stage, so the tests run with it too.
ENV TZ=Europe/Amsterdam
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY src ./src

FROM base AS test
COPY test ./test
RUN node --test test/test_*.js

FROM base
# Links the published image to its public repository, so it carries the
# visibility and the licence of that repository.
LABEL org.opencontainers.image.source="https://github.com/zorgkluis/medxpert-hcim-service" \
      org.opencontainers.image.licenses="EUPL-1.2" \
      org.opencontainers.image.description="Processing service of the medxpert PGO around @minvws/mgo-hcim"
ENV NODE_ENV=production PORT=8080
USER node
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --retries=10 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "src/main.js"]
