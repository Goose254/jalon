// -- Imports bibliothèques --
import {
  WEBHOOK_DELIVERY_STATES,
  WEBHOOK_DISABLED_REASONS,
  WEBHOOK_EVENTS,
  WEBHOOK_NAME_MAX,
  WEBHOOK_URL_MAX,
  isPermissionKey,
  type PermissionKey,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type {
  ApiToken,
  CreatedApiToken,
  GrantableRole,
  ServiceAccount,
  ServiceAccountDetail,
  ServiceAccountGrant,
} from '@/types/integrations/serviceAccounts.types'
import type {
  RemovedDestination,
  Webhook,
  WebhookDelivery,
  WebhookDestination,
  WebhookWithSecret,
} from '@/types/integrations/webhooks.types'

const person = z.object({ id: z.string(), displayName: z.string() })

const accountSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  active: z.boolean(),
  createdAt: z.string(),
  createdBy: person.nullable(),
  activeTokenCount: z.number(),
  grantCount: z.number(),
  nextTokenExpiry: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
})

const target = z.object({ id: z.string(), key: z.string(), name: z.string() })

const grantSchema = z.object({
  id: z.string(),
  role: z.object({ id: z.string(), slug: z.string(), name: z.string(), isSystem: z.boolean() }),
  scopeType: z.enum(['project', 'space']),
  project: target.nullable(),
  space: target.nullable(),
  grantedAt: z.string(),
  delegable: z.boolean(),
})

const permissionKey = z.custom<PermissionKey>(isPermissionKey)

const tokenSchema = z.object({
  id: z.string(),
  name: z.string(),
  prefix: z.string(),
  lastFour: z.string(),
  expiresAt: z.string(),
  narrowing: z
    .object({
      permissions: z.array(permissionKey).optional(),
      projects: z.array(z.string()).optional(),
      spaces: z.array(z.string()).optional(),
    })
    .nullable(),
  state: z.enum(['active', 'revoked', 'expired']),
  createdAt: z.string(),
  revokedAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  lastUsedIp: z.string().nullable(),
})

const webhookSchema = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  events: z.array(z.enum(WEBHOOK_EVENTS)),
  enabled: z.boolean(),
  disabledReason: z.enum(WEBHOOK_DISABLED_REASONS).nullable(),
  disabledAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const deliverySchema = z.object({
  id: z.string(),
  webhookId: z.string(),
  event: z.string(),
  state: z.enum(WEBHOOK_DELIVERY_STATES),
  attempts: z.number(),
  responseStatus: z.number().nullable(),
  durationMs: z.number().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  nextAttemptAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
})

const destinationSchema = z.object({ id: z.string(), host: z.string(), createdAt: z.string() })

/** Lit un compte de service. */
export const parseServiceAccount = (payload: unknown): ServiceAccount =>
  accountSchema.parse(payload)

/** Lit GET /api/admin/service-accounts/:id. */
export const parseServiceAccountDetail = (payload: unknown): ServiceAccountDetail =>
  accountSchema.extend({ effectiveKeys: z.array(permissionKey) }).parse(payload)

/** Lit GET /api/admin/service-accounts/grantable-roles. */
export const parseGrantableRoles = (payload: unknown): GrantableRole[] =>
  z
    .object({
      roles: z.array(
        z.object({
          id: z.string(),
          slug: z.string(),
          name: z.string(),
          scope: z.enum(['project', 'space']),
          isSystem: z.boolean(),
        }),
      ),
    })
    .parse(payload).roles

/** Lit GET /api/admin/service-accounts. */
export const parseServiceAccounts = (payload: unknown): ServiceAccount[] =>
  z.object({ serviceAccounts: z.array(accountSchema) }).parse(payload).serviceAccounts

/** Lit un accord de compte de service. */
export const parseServiceAccountGrant = (payload: unknown): ServiceAccountGrant =>
  grantSchema.parse(payload)

/** Lit GET /api/admin/service-accounts/:id/grants. */
export const parseServiceAccountGrants = (payload: unknown): ServiceAccountGrant[] =>
  z.object({ grants: z.array(grantSchema) }).parse(payload).grants

/** Lit GET /api/admin/service-accounts/:id/tokens. */
export const parseTokens = (payload: unknown): ApiToken[] =>
  z.object({ tokens: z.array(tokenSchema) }).parse(payload).tokens

/** Lit la réponse d'une création de jeton : la valeur complète y figure une fois. */
export const parseCreatedToken = (payload: unknown): CreatedApiToken =>
  tokenSchema.extend({ token: z.string() }).parse(payload)

/** Lit GET /api/admin/integrations/webhook-destinations. */
export const parseDestinations = (payload: unknown): WebhookDestination[] =>
  z.object({ destinations: z.array(destinationSchema) }).parse(payload).destinations

/** Lit une destination. */
export const parseDestination = (payload: unknown): WebhookDestination =>
  destinationSchema.parse(payload)

/** Lit la réponse du retrait d'une destination. */
export const parseRemovedDestination = (payload: unknown): RemovedDestination =>
  z.object({ disabledWebhooks: z.number() }).parse(payload)

/** Lit GET /api/projects/:projectId/webhooks. */
export const parseWebhooks = (payload: unknown): Webhook[] =>
  z.object({ webhooks: z.array(webhookSchema) }).parse(payload).webhooks

/** Lit un webhook. */
export const parseWebhook = (payload: unknown): Webhook => webhookSchema.parse(payload)

/** Lit la réponse d'une création ou d'une rotation : le secret y figure une fois. */
export const parseWebhookWithSecret = (payload: unknown): WebhookWithSecret =>
  webhookSchema.extend({ secret: z.string() }).parse(payload)

/** Lit GET /api/projects/:projectId/webhooks/:webhookId/deliveries. */
export const parseDeliveries = (payload: unknown): WebhookDelivery[] =>
  z.object({ deliveries: z.array(deliverySchema) }).parse(payload).deliveries

/** Saisie du nom d'un compte de service. */
export const accountNameSchema = z.string().trim().min(1).max(120)

/** Saisie du nom d'un webhook. */
export const webhookNameSchema = z.string().trim().min(1).max(WEBHOOK_NAME_MAX)

/** Saisie de l'adresse d'un webhook : une adresse http ou https. */
export const webhookUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(WEBHOOK_URL_MAX)
  .refine((value: string): boolean => {
    try {
      return ['http:', 'https:'].includes(new URL(value).protocol)
    } catch {
      return false
    }
  })
