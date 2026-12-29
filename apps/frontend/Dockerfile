FROM node:22.23.5-alpine3.24 AS pruner
WORKDIR /app
RUN npm install --global turbo@2.11.18
COPY . .
RUN turbo prune frontend --docker

FROM node:22.23.5-alpine3.24 AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
COPY --from=pruner /app/out/json/ ./
RUN npm ci --include-workspace-root
COPY --from=pruner /app/out/full/ ./
RUN npx turbo run build --filter=frontend...

FROM node:22.23.5-alpine3.24
ARG APP_VERSION=1.0.0
ARG GIT_COMMIT=unknown
LABEL org.opencontainers.image.title="Relvona Frontend" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_COMMIT}" \
      org.opencontainers.image.licenses="Apache-2.0"

WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0
RUN addgroup -g 1001 -S relvona \
    && adduser -S -D -H -u 1001 -G relvona relvona \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=build --chown=1001:1001 /app/apps/frontend/.next/standalone ./
COPY --from=build --chown=1001:1001 /app/apps/frontend/public ./apps/frontend/public
COPY --from=build --chown=1001:1001 /app/apps/frontend/.next/static ./apps/frontend/.next/static
USER 1001:1001
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000)).then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "apps/frontend/server.js"]
