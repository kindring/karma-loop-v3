# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS runtime
WORKDIR /app

ARG MANAGER_VERSION=1.0.0
LABEL org.opencontainers.image.title="Karma Loop Manager V1" \
      org.opencontainers.image.description="Lightweight NAS backup & ops service (zero docker.sock, least-privilege HTTPS pull)" \
      org.opencontainers.image.version="${MANAGER_VERSION}"

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4280 \
    MANAGER_CONFIG_DIR=/app/config \
    MANAGER_LOGS_DIR=/app/logs \
    MANAGER_ARCHIVES_DIR=/app/archives

COPY --chown=node:node package.json ./package.json
COPY --chown=node:node src ./src
COPY --chown=node:node public ./public

RUN mkdir -p /app/config /app/logs /app/archives \
    && chown -R node:node /app/config /app/logs /app/archives

USER node
EXPOSE 4280

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4280) + '/api/manager/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "src/manager-supervisor.mjs"]
