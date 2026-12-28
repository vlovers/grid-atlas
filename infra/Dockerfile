# syntax=docker/dockerfile:1
FROM node:24.21.0-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS build
WORKDIR /src
ENV NEXT_TELEMETRY_DISABLED=1 CI=1
RUN corepack enable && corepack prepare pnpm@10.18.3 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ ./patches/
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/editorial-evidence/package.json ./packages/editorial-evidence/package.json
COPY packages/editorial-policy/package.json ./packages/editorial-policy/package.json
RUN pnpm install --frozen-lockfile
COPY apps/ ./apps/
COPY packages/ ./packages/
RUN pnpm --filter @grid-atlas/api build && pnpm --filter @grid-atlas/api deploy --prod --legacy /out/api
RUN cp -r apps/api/dist /out/api/dist && mkdir -p /out/api/scripts && cp apps/api/scripts/editorial-body.cjs /out/api/scripts/
ENV GRID_ATLAS_STANDALONE=1
COPY docs/ ./docs/
COPY scripts/ ./scripts/
RUN pnpm --filter @grid-atlas/web build

FROM node:24.21.0-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS api
ARG RELEASE_SHA
LABEL org.opencontainers.image.revision=$RELEASE_SHA
ENV NODE_ENV=production GRID_ATLAS_RELEASE_SHA=$RELEASE_SHA
WORKDIR /app
COPY --from=build /out/api/ ./
COPY infra/entrypoint.mjs /entrypoint.mjs
USER 10001:10001
EXPOSE 3001
ENTRYPOINT ["node","/entrypoint.mjs","api"]

FROM node:24.21.0-bookworm-slim@sha256:d6aa754f16b3197301076f047b5def2f02ea1dbbc2ca920407d46d7ec7f87b20 AS web
ARG RELEASE_SHA
LABEL org.opencontainers.image.revision=$RELEASE_SHA
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 GRID_ATLAS_RELEASE_SHA=$RELEASE_SHA
WORKDIR /app
COPY --from=build /src/apps/web/.next/standalone/ ./
COPY --from=build /src/apps/web/.next/static/ ./apps/web/.next/static/
COPY --from=build /src/apps/web/public/ ./apps/web/public/
COPY infra/entrypoint.mjs /entrypoint.mjs
USER 10001:10001
EXPOSE 3000
ENTRYPOINT ["node","/entrypoint.mjs","web"]

FROM postgres:17@sha256:2d2b8998d31037bf721cfdf764d76ba74171b4fab3431b7f72c27c56ddbdf9e3 AS tools
RUN apt-get update && apt-get install -y --no-install-recommends python3 curl ca-certificates age rclone && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY packages/database/ ./packages/database/
COPY packages/data-importer/ ./packages/data-importer/
COPY scripts/ ./scripts/
COPY data/technical-research/ ./data/technical-research/
COPY infra/ ./infra/
ARG RELEASE_SHA
LABEL org.opencontainers.image.revision=$RELEASE_SHA
ENV GRID_ATLAS_RELEASE_SHA=$RELEASE_SHA PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001:10001
ENTRYPOINT ["python3","infra/maintenance.py"]
