// -- Imports bibliothèques --
import { z } from 'zod'

/** Origine exacte du site (schéma, hôte, port éventuel), sans chemin ni barre finale. */
const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => new URL(value).origin === value)

const HOST_COOKIE_PREFIX = '__Host-'

/** Clé AES-256 : 32 octets en base64 standard, soit 43 caractères et un `=`. */
const encryptionKeySchema = z.string().regex(/^[A-Za-z0-9+/]{43}=$/)

const cookieNameSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)

/** Nom d'hôte DNS en minuscules ASCII (un nom internationalisé s'écrit sous sa forme punycode), sans port. */
const HOST_NAME_PATTERN =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/

/** Une variable laissée vide (compose la transmet ainsi) vaut une variable absente. */
const emptyToUndefined = (value: unknown): unknown => (value === '' ? undefined : value)

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().min(1).max(65535),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    VALKEY_URL: z.url({ protocol: /^rediss?$/ }),
    APP_ORIGIN: originSchema,
    SESSION_COOKIE_NAME: cookieNameSchema.default('jalon_sid'),
    PENDING_COOKIE_NAME: cookieNameSchema.default('jalon_pending'),
    SESSION_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    APP_ENCRYPTION_KEY: z.preprocess(emptyToUndefined, encryptionKeySchema.optional()),
    // Ancienne clé, gardée le temps d'une rotation : les valeurs chiffrées avec elle restent lisibles.
    APP_ENCRYPTION_KEY_PREVIOUS: z.preprocess(emptyToUndefined, encryptionKeySchema.optional()),
    // Jeton porteur de la route de supervision ; absent, la route répond 404 à tout le monde.
    MONITORING_TOKEN: z.preprocess(emptyToUndefined, z.string().min(32).max(200).optional()),
    SMTP_URL: z.preprocess(emptyToUndefined, z.url({ protocol: /^smtps?$/ }).optional()),
    MAIL_FROM: z.preprocess(
      emptyToUndefined,
      z.string().min(3).max(200).default('Jalon <jalon@localhost>'),
    ),
    // Connexion unique : les trois variables vont ensemble, ou aucune (la connexion est alors désactivée).
    OIDC_ISSUER: z.preprocess(emptyToUndefined, z.url({ protocol: /^https?$/ }).optional()),
    OIDC_CLIENT_ID: z.preprocess(emptyToUndefined, z.string().min(1).max(500).optional()),
    OIDC_CLIENT_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).max(500).optional()),
    TRUSTED_PROXY_HOPS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(0).max(10).default(0),
    ),
    // Adresses privées, de boucle locale ou de lien local acceptées par les appels sortants (GitLab, webhooks). Absente :
    // acceptées hors production, refusées en production. `GITLAB_ALLOW_PRIVATE_NETWORKS` est l'ancien nom, encore lu
    // quand la nouvelle variable est absente.
    OUTBOUND_ALLOW_PRIVATE_NETWORKS: z.preprocess(
      emptyToUndefined,
      z
        .enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional(),
    ),
    GITLAB_ALLOW_PRIVATE_NETWORKS: z.preprocess(
      emptyToUndefined,
      z
        .enum(['true', 'false'])
        .transform((value) => value === 'true')
        .optional(),
    ),
    // Serveur MCP (`/api/mcp`) : actif par défaut ; à `false` la route répond 404 à tout le monde.
    MCP_ENABLED: z.preprocess(
      emptyToUndefined,
      z
        .enum(['true', 'false'])
        .default('true')
        .transform((value) => value === 'true'),
    ),
    // Connexion d'un assistant sous le compte d'une personne (autorisation OAuth du serveur MCP) : désactivée par
    // défaut ; les documents de découverte, l'inscription, l'autorisation et les jetons répondent alors 404, et seuls les
    // jetons de compte de service ouvrent `/api/mcp`. Sans effet quand `MCP_ENABLED` vaut `false`.
    MCP_PERSONAL_ENABLED: z.preprocess(
      emptyToUndefined,
      z
        .enum(['true', 'false'])
        .default('false')
        .transform((value) => value === 'true'),
    ),
    // Hôtes (noms exacts, séparés par des virgules) sur lesquels une application hébergée peut recevoir la personne
    // en `https` après son approbation. Vide : seules les adresses de la boucle locale sont acceptées.
    MCP_PERSONAL_REDIRECT_HOSTS: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .max(2000)
        .default('')
        .transform((value) =>
          value
            .split(',')
            .map((host) => host.trim().toLowerCase())
            .filter((host) => host !== ''),
        )
        .pipe(z.array(z.string().regex(HOST_NAME_PATTERN)).max(50)),
    ),
    // Inscriptions de clients acceptées par heure, toutes adresses confondues.
    MCP_PERSONAL_REGISTRATIONS_PER_HOUR: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(10_000).default(60),
    ),
    // Durée de vie absolue d'une connexion d'assistant, en jours : passé ce délai, la personne approuve de nouveau.
    MCP_PERSONAL_CONNECTION_DAYS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(365).default(90),
    ),
    // Livraisons de webhooks : nombre d'abandons consécutifs après lequel un webhook est désactivé.
    WEBHOOK_DISABLE_AFTER: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(10_000).default(20),
    ),
    // Dossier des pièces jointes ; un chemin relatif part du dossier de travail de l'API (apps/api en développement).
    ATTACHMENTS_PATH: z.preprocess(
      emptyToUndefined,
      z.string().min(1).max(500).default('../../var/attachments'),
    ),
    // Taille maximale d'une pièce jointe, en octets (25 Mo par défaut) ; la colonne de taille est un entier 32 bits.
    ATTACHMENT_MAX_BYTES: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number()
        .int()
        .min(1)
        .max(2_000_000_000)
        .default(25 * 1024 * 1024),
    ),
    // Co-édition des pages : plafonds de taille (octets), de pages ouvertes en même temps, délai d'enregistrement
    // après la dernière modification (ms) et ouvertures de connexion par minute et par compte ou par adresse.
    COLLAB_MAX_UPDATE_BYTES: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1024).max(67_108_864).default(1_048_576),
    ),
    COLLAB_MAX_DOCUMENT_BYTES: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1024).max(268_435_456).default(8_388_608),
    ),
    COLLAB_MAX_OPEN_DOCUMENTS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(10_000).default(200),
    ),
    COLLAB_MAX_DOCUMENTS_PER_USER: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(10_000).default(20),
    ),
    COLLAB_STORE_DELAY_MS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(50).max(60_000).default(3000),
    ),
    COLLAB_UPGRADES_PER_USER: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(10_000).default(60),
    ),
    COLLAB_UPGRADES_PER_ADDRESS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(100_000).default(240),
    ),
    // Historique des pages : versions gardées par page (les plus anciennes sans nom partent au-delà) et durée sans
    // modification, page ouverte, avant qu'une version soit enregistrée (ms).
    PAGE_VERSION_MAX: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(2).max(10_000).default(100),
    ),
    PAGE_VERSION_IDLE_MS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(100).max(86_400_000).default(600_000),
    ),
  })
  .superRefine((env, context) => {
    // Les deux cookies doivent rester distincts : le cookie d'étape ne doit jamais valoir session.
    if (env.PENDING_COOKIE_NAME === env.SESSION_COOKIE_NAME) {
      context.addIssue({
        code: 'custom',
        path: ['PENDING_COOKIE_NAME'],
        message: 'nom distinct requis',
      })
    }
    if (env.APP_ENCRYPTION_KEY_PREVIOUS !== undefined) {
      if (env.APP_ENCRYPTION_KEY === undefined) {
        context.addIssue({ code: 'custom', path: ['APP_ENCRYPTION_KEY'], message: 'clé requise' })
      } else if (env.APP_ENCRYPTION_KEY_PREVIOUS === env.APP_ENCRYPTION_KEY) {
        context.addIssue({
          code: 'custom',
          path: ['APP_ENCRYPTION_KEY_PREVIOUS'],
          message: 'clé distincte requise',
        })
      }
    }
    const oidc = [env.OIDC_ISSUER, env.OIDC_CLIENT_ID, env.OIDC_CLIENT_SECRET]
    if (oidc.some((value) => value === undefined) && oidc.some((value) => value !== undefined)) {
      for (const name of ['OIDC_ISSUER', 'OIDC_CLIENT_ID', 'OIDC_CLIENT_SECRET'] as const) {
        if (env[name] === undefined) {
          context.addIssue({ code: 'custom', path: [name], message: 'groupe incomplet' })
        }
      }
    }
    // En production les cookies sont liés à l'hôte et chiffrés en transit, sans exception.
    if (env.NODE_ENV !== 'production') {
      return
    }
    if (!env.SESSION_COOKIE_NAME.startsWith(HOST_COOKIE_PREFIX)) {
      context.addIssue({ code: 'custom', path: ['SESSION_COOKIE_NAME'], message: 'préfixe requis' })
    }
    if (!env.PENDING_COOKIE_NAME.startsWith(HOST_COOKIE_PREFIX)) {
      context.addIssue({ code: 'custom', path: ['PENDING_COOKIE_NAME'], message: 'préfixe requis' })
    }
    if (env.APP_ENCRYPTION_KEY === undefined) {
      context.addIssue({ code: 'custom', path: ['APP_ENCRYPTION_KEY'], message: 'clé requise' })
    }
    if (!env.SESSION_COOKIE_SECURE) {
      context.addIssue({ code: 'custom', path: ['SESSION_COOKIE_SECURE'], message: 'true requis' })
    }
    if (env.OIDC_ISSUER !== undefined && !env.OIDC_ISSUER.startsWith('https://')) {
      context.addIssue({ code: 'custom', path: ['OIDC_ISSUER'], message: 'https requis' })
    }
  })

export type Env = z.infer<typeof envSchema>

/** Erreur levée au démarrage quand une variable d'environnement manque ou est mal formée. */
export class EnvError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Environnement invalide :\n${problems.map((problem) => `  - ${problem}`).join('\n')}`)
    this.name = 'EnvError'
  }
}

/** Valide l'environnement et le renvoie typé ; lève une EnvError qui liste chaque variable fautive. */
export const parseEnv = (source: Record<string, string | undefined>): Env => {
  const result = envSchema.safeParse(source)
  if (result.success) {
    return result.data
  }

  throw new EnvError(
    result.error.issues.map((issue) => {
      const name = issue.path.join('.')
      return source[name] === undefined || source[name] === ''
        ? `${name} : variable manquante`
        : `${name} : valeur invalide`
    }),
  )
}
