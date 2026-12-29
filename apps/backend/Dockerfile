FROM node:22.23.5-alpine3.24 AS pruner
WORKDIR /app
RUN npm install --global turbo@2.11.18
COPY . .
RUN turbo prune relvona-backend --docker

FROM node:22.23.5-alpine3.24 AS build
WORKDIR /app
ARG INFISICAL_CLI_VERSION=0.43.116
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN apk add --no-cache git
COPY --from=pruner /app/out/json/ ./
RUN GIT_CONFIG_COUNT=1 \
    GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf \
    GIT_CONFIG_VALUE_0=ssh://git@github.com/ \
    npm ci --include-workspace-root
RUN npm install --global @infisical/cli@${INFISICAL_CLI_VERSION}
COPY --from=pruner /app/out/full/ ./
RUN chmod +x apps/backend/infisical-entrypoint.sh
RUN npx turbo run build --filter=relvona-backend...
WORKDIR /app/apps/backend
ENTRYPOINT ["/app/apps/backend/infisical-entrypoint.sh"]

# Used by the one-shot migration service; runtime image remains production-only.
FROM build AS migrator

FROM node:22.23.5-alpine3.24
ARG APP_VERSION=1.0.0
ARG GIT_COMMIT=unknown
LABEL org.opencontainers.image.title="Relvona Backend" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_COMMIT}" \
      org.opencontainers.image.licenses="Apache-2.0"

WORKDIR /app
ENV NODE_ENV=production PUPPETEER_SKIP_DOWNLOAD=true
ARG INFISICAL_CLI_VERSION=0.43.116
COPY --from=pruner /app/out/json/ ./
RUN apk add --no-cache --virtual .build-deps git \
    && GIT_CONFIG_COUNT=1 \
       GIT_CONFIG_KEY_0=url.https://github.com/.insteadOf \
       GIT_CONFIG_VALUE_0=ssh://git@github.com/ \
       npm ci --omit=dev --include-workspace-root \
    && npm install --global @infisical/cli@${INFISICAL_CLI_VERSION} \
    && npm cache clean --force \
    && apk del .build-deps \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=build /app/apps/backend/dist ./apps/backend/dist
COPY --from=build /app/apps/backend/public ./apps/backend/public
COPY --from=build /app/apps/backend/infisical-entrypoint.sh /usr/local/bin/infisical-entrypoint
WORKDIR /app/apps/backend
USER node
ENTRYPOINT ["/usr/local/bin/infisical-entrypoint"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8080) + '/health/live').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "dist/index.js"]
