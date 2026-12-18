# syntax=docker/dockerfile:1

# ==============================================================================
# Karma Loop 标准化多阶段镜像
# - 基础运行时：Node 24（满足 engines.node >= 24.15.0 及内置 node:sqlite / zlib）
# - 启动零联网依赖：所有前端静态资产与服务端生产依赖均在构建期固化
# - 业务数据与备份绝不打入镜像，运行时通过宿主机本地磁盘挂载至 /app/data 与 /app/backups
# ==============================================================================

FROM node:24-bookworm-slim AS base
WORKDIR /app
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@11.19.0 --activate

# Stage 1: 构建前端 SPA 与静态资源（dist/）
FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY index.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts eslint.config.js ./
COPY public ./public
COPY server/timer-pause.mjs server/timer-pause.d.mts ./server/
COPY src ./src
RUN pnpm build

# Stage 2: 安装服务端生产依赖（不含 devDependencies）
FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

# Stage 3: 最小化生产运行镜像（非 root 用户）
FROM node:24-bookworm-slim AS runtime
WORKDIR /app

ARG KARMA_IMAGE_VERSION=dev
ARG VCS_REF=unknown

LABEL org.opencontainers.image.title="Karma Loop" \
      org.opencontainers.image.description="Karma Loop self-hosted web & sync server" \
      org.opencontainers.image.version="${KARMA_IMAGE_VERSION}" \
      org.opencontainers.image.revision="${VCS_REF}"

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4173 \
    KARMA_DATA_FILE=/app/data/karma-loop.sqlite \
    KARMA_BACKUP_DIR=/app/backups \
    KARMA_IMAGE_VERSION=${KARMA_IMAGE_VERSION}

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node server ./server
COPY --chown=node:node shared ./shared

RUN mkdir -p /app/data /app/backups \
    && chown -R node:node /app/data /app/backups

USER node
EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 4173) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server/index.mjs"]
