# syntax=docker/dockerfile:1.7

ARG NODE_VERSION=24.15.0
ARG PNPM_VERSION=10.33.4
ARG TURBO_VERSION=2.10.5

FROM node:${NODE_VERSION}-bookworm-slim AS node-base

ARG PNPM_VERSION

ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN corepack enable \
  && corepack prepare "pnpm@${PNPM_VERSION}" --activate

WORKDIR /workspace

FROM node-base AS pruner

ARG TURBO_VERSION

RUN npm install --global "turbo@${TURBO_VERSION}"

COPY . .

RUN turbo prune api app web --docker

FROM node-base AS dependencies

COPY --from=pruner /workspace/out/json/ .
COPY --from=pruner /workspace/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /workspace/scripts/install-lefthook.mjs ./scripts/install-lefthook.mjs

RUN --mount=type=cache,id=harness-template-pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile

COPY --from=pruner /workspace/out/full/ .

FROM pruner AS migration-pruner

RUN turbo prune @repo/db --docker --out-dir out-migration

FROM node-base AS migration-dependencies

COPY --from=migration-pruner /workspace/out-migration/json/ .
COPY --from=migration-pruner /workspace/out-migration/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=migration-pruner /workspace/scripts/install-lefthook.mjs ./scripts/install-lefthook.mjs

RUN --mount=type=cache,id=harness-template-pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --prod

COPY --from=migration-pruner /workspace/out-migration/full/ .

FROM migration-dependencies AS migration

ARG OCI_CREATED=unknown
ARG OCI_REVISION=unknown
ARG OCI_SOURCE=unknown
ARG OCI_VERSION=unknown

LABEL org.opencontainers.image.created=$OCI_CREATED \
  org.opencontainers.image.description="Harness Template database migration job" \
  org.opencontainers.image.revision=$OCI_REVISION \
  org.opencontainers.image.source=$OCI_SOURCE \
  org.opencontainers.image.title="harness-template-migration" \
  org.opencontainers.image.version=$OCI_VERSION

ENV DEPLOYMENT_RUNTIME=self-hosted
ENV NODE_ENV=production

USER node

CMD ["node", "packages/db/scripts/migrate.mjs"]

FROM dependencies AS build-workspace

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_WEB_URL

ENV BETTER_AUTH_SECRET=container-build-placeholder-not-a-secret
ENV BETTER_AUTH_URL=$NEXT_PUBLIC_API_URL
ENV DATABASE_URL=postgresql://container:container@postgres.invalid:5432/container
ENV DEPLOYMENT_RUNTIME=self-hosted
ENV HOST=0.0.0.0
ENV INGRESS_RATE_LIMIT_IDENTITY_SECRET=container-build-placeholder-not-a-secret
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_WEB_URL=$NEXT_PUBLIC_WEB_URL
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN node -e 'for (const name of ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_APP_URL", "NEXT_PUBLIC_WEB_URL"]) { const value = process.env[name]; if (!value) throw new Error(`Missing Docker build argument ${name}.`); new URL(value); }'

FROM build-workspace AS api-builder

RUN pnpm --filter api build

FROM build-workspace AS app-builder

RUN pnpm --filter app build

FROM build-workspace AS web-builder

RUN pnpm --filter web build

FROM node:${NODE_VERSION}-bookworm-slim AS runtime-base

ARG OCI_CREATED=unknown
ARG OCI_REVISION=unknown
ARG OCI_SOURCE=unknown
ARG OCI_VERSION=unknown

LABEL org.opencontainers.image.created=$OCI_CREATED \
  org.opencontainers.image.revision=$OCI_REVISION \
  org.opencontainers.image.source=$OCI_SOURCE \
  org.opencontainers.image.version=$OCI_VERSION

ENV DEPLOYMENT_RUNTIME=self-hosted
ENV NODE_ENV=production

WORKDIR /app

USER node

FROM runtime-base AS api

LABEL org.opencontainers.image.description="Harness Template API self-hosted runtime" \
  org.opencontainers.image.title="harness-template-api"

ENV HOST=0.0.0.0
ENV PORT=4101

COPY --from=api-builder --chown=node:node /workspace/apps/api/.output/ ./

EXPOSE 4101

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/ready`).then((response) => { if (!response.ok) process.exit(1) }).catch(() => process.exit(1))"]

CMD ["node", "--conditions=production", "server/index.mjs"]

FROM runtime-base AS app

LABEL org.opencontainers.image.description="Harness Template product app self-hosted runtime" \
  org.opencontainers.image.title="harness-template-app"

ENV HOSTNAME=0.0.0.0
ENV PORT=4100

COPY --from=app-builder --chown=node:node /workspace/apps/app/.next/standalone/ ./
COPY --from=app-builder --chown=node:node /workspace/apps/app/.next/static/ ./apps/app/.next/static/

EXPOSE 4100

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/`).then((response) => { if (!response.ok) process.exit(1) }).catch(() => process.exit(1))"]

CMD ["node", "apps/app/server.js"]

FROM runtime-base AS web

LABEL org.opencontainers.image.description="Harness Template marketing web self-hosted runtime" \
  org.opencontainers.image.title="harness-template-web"

ENV HOSTNAME=0.0.0.0
ENV PORT=4102

COPY --from=web-builder --chown=node:node /workspace/apps/web/.next/standalone/ ./
COPY --from=web-builder --chown=node:node /workspace/apps/web/.next/static/ ./apps/web/.next/static/

EXPOSE 4102

HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/`).then((response) => { if (!response.ok) process.exit(1) }).catch(() => process.exit(1))"]

CMD ["node", "apps/web/server.js"]
