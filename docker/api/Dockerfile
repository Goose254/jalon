# syntax=docker/dockerfile:1

# Image de l'API : NestJS compilé, dépendances de production seules, CLI Prisma à part pour les migrations. Le point
# d'entrée choisit la commande : api (défaut), migrate ou cli.

# -- Étape 1 : installation et compilation --
FROM node:22.23.5-alpine AS build

# La version de pnpm vient du champ packageManager du package.json racine.
RUN corepack enable
WORKDIR /repo

# Les dépendances bougent moins souvent que le code : leur installation précède la copie des sources.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
COPY packages/editor/package.json packages/editor/
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --filter @jalon/api... --ignore-scripts

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/editor packages/editor
COPY apps/api apps/api

# Le client Prisma est généré dans src/ : il doit exister avant la compilation.
RUN pnpm --filter @jalon/api exec prisma generate \
    && pnpm --filter @jalon/editor... build \
    && pnpm --filter @jalon/api build

# Dépôt de production : dépendances de production de l'API et paquet partagé compilé, sans les sources. Les
# migrations y figurent aussi : l'API compare celles de la base à celles de l'image avant d'écouter.
RUN pnpm --filter @jalon/api --prod deploy --legacy /out \
    && cp -r apps/api/dist /out/dist \
    && cp -r apps/api/data /out/data \
    && mkdir -p /out/prisma \
    && cp -r apps/api/prisma/migrations /out/prisma/migrations

# Outil de migration à part : la CLI Prisma (devDependency de l'espace de travail) à la même version, avec le schéma
# et la configuration. Un dossier de migrations vide est valide.
WORKDIR /migrate
COPY apps/api/prisma prisma
COPY apps/api/prisma.config.ts ./
RUN mkdir -p prisma/migrations \
    && npm init -y >/dev/null \
    && npm install --no-audit --no-fund "prisma@$(node -p "require('/repo/apps/api/package.json').devDependencies.prisma")"

# -- Étape 2 : image d'exécution --
FROM node:22.23.5-alpine AS runtime

ENV NODE_ENV=production \
    API_PORT=3000 \
    HOME=/tmp

WORKDIR /app
COPY --from=build --chown=node:node /out /app
COPY --from=build --chown=node:node /migrate /migrate
COPY --chown=node:node docker/api/entrypoint.sh /usr/local/bin/entrypoint.sh

# Point de montage des pièces jointes : créé ici pour qu'un volume nommé hérite du propriétaire node.
RUN mkdir -p /var/lib/jalon/attachments && chown node:node /var/lib/jalon/attachments

USER node
EXPOSE 3000

# /healthz n'accepte que la boucle locale : la sonde tourne dans le conteneur.
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
    CMD wget -q -O /dev/null http://127.0.0.1:3000/healthz || exit 1

ENTRYPOINT ["/bin/sh", "/usr/local/bin/entrypoint.sh"]
CMD ["api"]
