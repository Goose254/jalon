# Déploiement

Jalon se déploie comme une pile Docker Compose derrière un reverse proxy Traefik existant, par exemple en stack
Portainer. Les images sont construites depuis le dépôt (`build:` dans `compose.prod.yaml`) : il n'y a pas de registre
d'images.

## Pile

`compose.prod.yaml` définit quatre conteneurs :

| Service    | Rôle                                                    | Réseaux                                            |
| ---------- | ------------------------------------------------------- | -------------------------------------------------- |
| `web`      | Interface compilée, servie par nginx sans privilèges    | `traefik-public`                                   |
| `api`      | API NestJS ; applique `prisma migrate deploy` au départ | `traefik-public`, `jalon-internal`, `jalon-egress` |
| `postgres` | Base de données                                         | `jalon-internal`                                   |
| `valkey`   | Sessions et files                                       | `jalon-internal`                                   |

Aucun service ne publie de port. `jalon-internal` est un réseau `internal: true` : la base et Valkey n'ont aucun accès
à l'extérieur. `traefik-public` est le réseau externe créé par la stack Traefik.

Traefik envoie `/api` et `/hooks` à l'API, tout le reste au web, sur l'hôte `JALON_HOST`. Les priorités des routeurs
sont explicites (API 100, web 1). `/healthz` n'est jamais routé vers l'API : seul le healthcheck du conteneur, en
boucle locale, l'atteint.

Chaque conteneur tourne sans privilèges (utilisateur non root, `cap_drop: [ALL]`, `no-new-privileges`) avec un système
de fichiers racine en lecture seule.

## Déployer

1. Créer la pile depuis le dépôt Git, fichier `compose.prod.yaml` (dans Portainer : une stack depuis le dépôt).
2. Renseigner les variables d'environnement de la stack :

   | Variable             | Valeur                                                                                         |
   | -------------------- | ---------------------------------------------------------------------------------------------- |
   | `JALON_HOST`         | Nom d'hôte public de Jalon (par exemple `jalon.example.com`)                                   |
   | `POSTGRES_PASSWORD`  | Secret généré (`openssl rand -hex 32`) ; des caractères hexadécimaux évitent tout encodage     |
   | `APP_ENCRYPTION_KEY` | Clé AES-256 en base64 (`openssl rand -base64 32`) qui chiffre les secrets TOTP ; à sauvegarder |

   Ces variables n'ont pas de valeur par défaut : la pile refuse de démarrer si l'une manque.

3. Déployer. Au premier démarrage l'API attend la base et Valkey, applique les migrations, puis répond.

Le réseau `traefik-public`, l'entrée `websecure` et le résolveur `letsencrypt` doivent exister côté Traefik.

L'API reçoit aussi `APP_ORIGIN` (`https://` suivi de `JALON_HOST`), `SESSION_COOKIE_NAME=__Host-jalon_sid` et
`SESSION_COOKIE_SECURE=true`, fixés par `compose.prod.yaml`. En production l'API refuse de démarrer si le cookie n'est
pas un cookie `__Host-` Secure. Toute requête qui modifie l'état doit porter l'en-tête `X-Jalon-CSRF: 1` et une
`Origin` égale à `APP_ORIGIN`.

Variables d'authentification de l'API, fixées par `compose.prod.yaml` : `PENDING_COOKIE_NAME=__Host-jalon_pending` (cookie
de l'étape intermédiaire de connexion et d'enrôlement, soumis aux mêmes refus que le cookie de session),
`TRUSTED_PROXY_HOPS=1` (Traefik est le seul relais : l'adresse du client est la dernière de `X-Forwarded-For`, utilisée
par les limites de débit) et `APP_ENCRYPTION_KEY`, sans laquelle l'API refuse de démarrer. Le courrier sortant est
facultatif : `SMTP_URL` (par exemple `smtp://smtp.example.com:25`) et `MAIL_FROM` ; sans `SMTP_URL`, aucun courrier ne part et le
lien d'invitation n'est montré qu'à celui qui le crée.

## Connexion par GitLab

Facultative. Jalon peut ouvrir une session par une instance GitLab (OpenID Connect, flux par code avec `state`, `nonce` et
PKCE). Elle est désactivée tant que les trois variables suivantes ne sont pas toutes renseignées dans la pile ; une
configuration partielle empêche l'API de démarrer.

| Variable             | Valeur                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `OIDC_ISSUER`        | Adresse de l'instance GitLab, par exemple `https://gitlab.example.com` (https obligatoire) |
| `OIDC_CLIENT_ID`     | Identifiant de l'application GitLab                                                        |
| `OIDC_CLIENT_SECRET` | Secret de l'application ; transmis tel quel à l'API, sans valeur par défaut                |

Dans GitLab, créer une application confidentielle avec les portées `openid`, `profile` et `email`, et déclarer l'URI de
redirection `<APP_ORIGIN>/api/auth/oidc/callback` (par exemple `https://jalon.example.com/api/auth/oidc/callback`).

Seules les personnes invitées ou approuvées entrent : tout autre compte GitLab dépose une demande d'accès, que
l'administration approuve ou refuse. Jalon ne demande pas de second facteur aux comptes GitLab : il s'appuie sur
l'authentification à deux facteurs imposée par GitLab à ses utilisateurs, qu'il faut donc activer pour tous les comptes de
l'instance. L'API doit pouvoir joindre l'instance GitLab en HTTPS (réseau `jalon-egress`).

## Premier administrateur

Aucun compte n'existe au premier démarrage. La commande suivante crée l'invitation de l'administrateur et affiche le
lien à ouvrir dans le navigateur ; elle refuse de s'exécuter dès qu'un administrateur actif existe.

```sh
docker compose -f compose.prod.yaml exec api node dist/cli.js admin:invite prenom.nom@example.com
```

En développement : `pnpm --filter @jalon/api cli admin:invite prenom.nom@example.com`.

Les données vivent dans les volumes `postgres_data` et `valkey_data` : ce sont les seules choses à sauvegarder.

## Essayer les images en local

`compose.prod.local.yaml` remplace Traefik pour un essai sur le poste. Il publie des ports sur `127.0.0.1` seulement et
ajoute un petit proxy nginx qui répartit `/api` vers l'API et le reste vers le web, comme Traefik : le navigateur reste
sur une seule origine.

```sh
make prod-up     # construit les images et démarre la pile
make prod-down   # arrête la pile (les volumes sont conservés)
make prod-build  # construit les images sans démarrer
```

| Adresse                 | Contenu                                                  |
| ----------------------- | -------------------------------------------------------- |
| `http://127.0.0.1:8090` | Entrée unique : interface et `/api`                      |
| `http://127.0.0.1:8091` | API seule (`/healthz` y répond 401 : hors boucle locale) |

Ports réglables par `PROD_WEB_PORT` et `PROD_API_PORT`. `POSTGRES_PASSWORD` est lu dans `.env`. Pour repartir d'une
base vide : `docker compose -f compose.prod.yaml -f compose.prod.local.yaml down -v`.

## Vérifier

- `docker compose -f compose.prod.yaml config` valide le fichier (les variables requises doivent être définies).
- `docker exec <conteneur api> wget -q -O - http://127.0.0.1:3000/healthz` renvoie l'état de la base et de Valkey.
- `docker compose ps` : les quatre services doivent être `healthy`.
