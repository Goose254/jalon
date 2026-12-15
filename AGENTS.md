# Jalon : instructions pour les agents

Fichier lu par Codex et importé par Claude Code (`CLAUDE.md` commence par `@AGENTS.md`). Il ne contient que ce qui
vaut dans toute session.

## Présentation

Gestion de projet auto-hébergée : tickets, tableaux, sprints, documents. Monorepo pnpm : API NestJS, SPA React 19,
paquet partagé. Interface **en français et en anglais**, français par défaut (i18next, `apps/web/src/i18n/locales/{fr,en}/`) :
toute clé existe dans les deux langues, ce que vérifie `apps/web/tests/i18n/locales.test.ts` ; les courriels passent par
le catalogue `apps/api/src/i18n/` (voir `docs/translating.md`).
Identifiants en anglais ; commentaires, documentation, aide du Makefile et textes d'interface en français, avec accents.
Versions exactes : les `package.json` (aucun `^` ni `~`).

## Structure

| Dossier                    | Contenu                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `apps/api`                 | NestJS 12 (ESM), Prisma 7 sur PostgreSQL, Valkey, configuration validée par Zod au démarrage            |
| `apps/web`                 | React 19, Vite, Mantine, react-router, TanStack Query, Zustand, i18next                                 |
| `packages/shared`          | Catalogue des permissions (`permissions.ts`) et types partagés, compilés vers `dist/`                   |
| `docker/`, `compose*.yaml` | Services de développement : `database` (PostgreSQL), `valkey`, `mailer` (Mailpit)                       |
| `deploy/`, `install.sh`    | Distribution : pile de production avec proxy Caddy, installeur, script `jalon` ; voir `docs/install.md` |

Ports hôte, tous réglables dans `.env` (copie de `.env.exemple`) : API 3100, web 5180, PostgreSQL 5440, Valkey 6390,
Mailpit 8028. Le 5432 reste libre pour une instance PostgreSQL locale : ne pas l'utiliser. Bases : `jalon` (développement) et
`jalon_test` (tests).

## Où lancer quoi

Le code tourne sur l'hôte avec **pnpm seulement** (jamais npm ni yarn) ; Docker ne porte que les services.

| Besoin                | Commande (depuis la racine)                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Premier démarrage     | `make install` puis `make up`                                                                              |
| Développement         | `make dev` (partagé en veille, API sur 3100, web sur 5180 ; le web proxifie `/api` vers l'API)             |
| Typecheck             | `make tsc` (construit `packages/shared`, puis `tsc` dans chaque paquet)                                    |
| Lint et format        | `make eslint`, `make prettier` (contrôle), `make format` (corrige)                                         |
| Tests unitaires       | `make vitest`                                                                                              |
| Tests de l'API        | `make test` (base `jalon_test`, migrations appliquées avant la suite)                                      |
| Smoke test navigateur | `make e2e` (Playwright, Chromium)                                                                          |
| Pile de production    | `make prod-up` et `make prod-down` (`install.sh --from-source` dans `var/prod`, http://localhost:8090)     |
| Neutralité            | `make neutral` : refuse les termes de `NEUTRAL_FORBIDDEN` ou de `.neutral-forbidden` (local, ignoré)       |
| Fin de tâche          | `make qa` : install, tsc, eslint, prettier, vitest, test, build, neutral, puis tableau (`E2E=1`, `FAST=1`) |

Les migrations Prisma se créent avec `pnpm --filter @jalon/api db:migrate` (base de développement).

## Règles du projet

- **Fermé par défaut.** Toute route de l'API porte exactement un marqueur : `@RequirePermission(clé)`,
  `@Authenticated()`, `@Public('EXP-xx')` ou `@Internal()`. Une route sans marqueur est refusée ; chaque `@Public`
  figure au registre `docs/security/exposure-register.md`. L'API refuse de démarrer quand une route n'en porte pas
  (`apps/api/src/security/route-audit.service.ts`) et une garde globale refuse à l'exécution. Une session d'invité est
  refusée partout sauf sur les routes qui portent en plus `@GuestAllowed('GST-nn')`, listées au registre
  `docs/security/guest-surface.md`.
- **Accès à la base par les dépôts seulement.** Le client Prisma n'est importé que depuis `apps/api/src/database/` et
  les fichiers `*.repo.ts` ; toute méthode de dépôt sur des données à portée prend l'identité de l'appelant et applique
  elle-même le filtre de visibilité.
- **Permissions.** Les clés vivent dans `packages/shared/src/permissions.ts`, chacune avec ses portées (`instance`,
  `project`, `space`). Le serveur et l'interface lisent ce catalogue, jamais une copie.
- **Migrations en avant seulement et additives** au sein d'une ligne de versions : ajouter des tables et des colonnes ;
  supprimer ou renommer attend une version ultérieure, pour que la version précédente comprenne encore le nouveau
  schéma. Jamais de migration publiée modifiée. L'API refuse de démarrer quand les migrations de la base diffèrent de
  celles de son image (`apps/api/src/database/schema-check.ts`) ; `jalon update` restaure la sauvegarde si une
  migration échoue.
- **Aucun secret en clair** dans le dépôt : `.env` est ignoré, `.env.exemple` documente les variables.
- **Aucun texte d'interface en dur** dans un composant : tout passe par i18next. ESLint refuse un texte littéral en JSX.
- **ASCII dans le code et les commentaires** : pas de tiret cadratin, flèche, point de suspension typographique,
  guillemets courbes ni emoji. Les lettres accentuées sont permises.
- Commentaires : voir les standards d'écriture du projet ; courts, au présent, jamais de référence à un plan, une phase
  ou une demande.

## Conventions front (`apps/web`)

- Alias `@/` (= `src/`) et `@tests/` (= `tests/`) partout, **aucun chemin relatif**. Ordre des imports imposé par ESLint.
- `type`, jamais `interface` ; types explicites sur les fonctions, les paramètres et les constantes ; aucun type
  déclaré dans un `.tsx` (il va dans le `types.ts` du dossier, `{Composant}Props`).
- Composants : fonction fléchée à corps en bloc et `return` explicite ; `<Box>` et non `<div>` ; boutons par
  `PrimaryButton`, `SecondaryButton`, `DefaultButton`, `DangerButton` (`components/ui/atoms/buttons/`), jamais le `Button` Mantine brut.
- Couleurs et tailles par les jetons du thème (`src/theme/`), jamais une couleur en dur dans un composant : les modules
  CSS lisent les variables `--jl-*` (couleurs par thème, espacement `--jl-s1` à `--jl-s8`, échelle `--jl-fs-*`, durées
  `--jl-dur*`, courbe `--jl-ease`), posées par `cssVariablesResolver` à partir de `themeTokens.ts`.
- **Les pages n'emploient que les primitives** de `components/ui/` (champs, carte, `PageHeader`, `DataTable`,
  `SegmentedFilter`, `SidePanel`, `ConfirmDialog`, `InlineAlert`, `EmptyState`, `StatusBadge`, etc.), jamais un composant
  Mantine brut : un besoin absent s'ajoute comme primitive, avec son type, son module CSS et son test. Les écrans publics
  vivent dans `AuthLayout`, les écrans connectés dans `AppShell` (routes privées sous `RequireSession`, administration
  sous `RequireAdmin`).
- Mouvement : classes utilitaires `jl-*` de `theme/motion.css` (constantes dans `theme/motion.ts`), tout est coupé sous
  `prefers-reduced-motion`. Rien ne boucle, sauf les chargeurs de la marque (`LoadingState`), qui n'apparaissent
  qu'après un court délai quand ils remplacent un contenu et restent immobiles sous mouvement réduit. Polices variables auto-hébergées (`theme/fonts.css`, paquets fontsource) : la
  CSP impose `font-src 'self'`, aucune police ni ressource externe.
- Organisation : pages dans `pages/<espace>/`, composants génériques dans `components/ui/{atoms,molecules,organisms}/`,
  API en miroir `services/<espace>/<nom>.service.ts` / `types/<espace>/` / `schemas/<espace>/`.
- Client HTTP : `services/api/client.ts` (base `/api`, cookies de session, un 401 renvoie vers `/connexion`).
- Tests en miroir de `src/` sous `tests/` ; un fichier de plus de 300 lignes est refusé par ESLint.

## Tests

- Vitest dans chaque paquet. API : `test/unit/` (sans entrée-sortie) et `test/api/` (Nest, PostgreSQL et Valkey réels).
  Les tests de l'API refusent de tourner sur une base dont le nom ne finit pas par `_test`.
- Playwright : `apps/web/tests/e2e/`, Chromium seul. Installation du navigateur :
  `pnpm --filter @jalon/web exec playwright install chromium`.
- Toujours sur des données jetables : ne jamais toucher une base qui n'est pas celle de test.

## Git

- Un agent ne fait **jamais** de `git add`, de `commit` ni de `push` de sa propre initiative ; lecture seule
  (`status`, `diff`, `log`) autorisée. Aucun `merge`, `rebase`, `reset`, `checkout`, `stash`, `clean`.
- Les commits sont au nom du propriétaire, sans mention d'un agent ni d'un outil.
- Branches : le travail se fait sur `master` ; une branche de travail `feature/JAL-<n>-...` ne se crée qu'à la demande du propriétaire. Messages : Conventional Commits en anglais.
