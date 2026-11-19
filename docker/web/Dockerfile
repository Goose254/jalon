# syntax=docker/dockerfile:1

# Image du web : SPA compilée par Vite, servie par nginx sans privilèges. Elle ne relaie pas /api : le reverse proxy le route.

# -- Étape 1 : compilation --
FROM node:22.23.5-alpine AS build

# La version de pnpm vient du champ packageManager du package.json racine.
RUN corepack enable
WORKDIR /repo

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/editor/package.json packages/editor/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @jalon/web... --ignore-scripts

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/editor packages/editor
COPY apps/web apps/web

RUN pnpm --filter @jalon/shared build \
    && pnpm --filter @jalon/editor build \
    && pnpm --filter @jalon/web build

# -- Étape 2 : serveur statique --
FROM nginxinc/nginx-unprivileged:1.31.7-alpine AS runtime

COPY docker/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/web/security-headers.conf /etc/nginx/jalon-security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html

# L'image de base tourne déjà sous l'utilisateur nginx (101) et écoute sur 8080.
EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=5 \
    CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
