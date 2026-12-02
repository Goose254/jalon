// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import type {
  ConnectedAssistant,
  ConsentOutcome,
  ConsentRequest,
  MyAssistants,
} from '@/types/assistants/assistants.types'

const scopeItem = z.object({
  id: z.string(),
  key: z.string().nullable(),
  name: z.string().nullable(),
})

const connectionList = z.array(
  z.object({
    id: z.string(),
    clientName: z.string().nullable(),
    access: z.enum(['read', 'write']),
    limits: z.object({ projects: z.array(scopeItem), spaces: z.array(scopeItem) }).nullable(),
    createdAt: z.string(),
    expiresAt: z.string(),
    lastUsedAt: z.string().nullable(),
    lastUsedIp: z.string().nullable(),
  }),
)

const connectionsSchema = z.object({ connections: connectionList })

const mineSchema = z.object({ enabled: z.boolean(), connections: connectionList })

const choice = z.object({ id: z.string(), key: z.string(), name: z.string() })

const requestSchema = z.object({
  client: z.object({
    name: z.string().nullable(),
    redirectHost: z.string(),
    loopback: z.boolean(),
    registeredAt: z.string(),
  }),
  offersWrite: z.boolean(),
  projects: z.array(choice),
  spaces: z.array(choice),
})

/** Ne retient qu'une adresse de retour `http` ou `https` : toute autre valeur est une réponse invalide. */
const outcomeSchema = z.object({
  redirect: z.string().refine((value: string): boolean => /^https?:\/\//.test(value)),
})

/** Lit GET /api/admin/users/:id/assistants. */
export const parseConnections = (payload: unknown): ConnectedAssistant[] =>
  connectionsSchema.parse(payload).connections

/** Lit GET /api/account/assistants : l'état du réglage et la liste. */
export const parseMyAssistants = (payload: unknown): MyAssistants => mineSchema.parse(payload)

/** Lit GET /api/assistants/requests/:id. */
export const parseConsentRequest = (payload: unknown): ConsentRequest =>
  requestSchema.parse(payload)

/** Lit la réponse de POST /api/assistants/requests/:id/decision. */
export const parseConsentOutcome = (payload: unknown): ConsentOutcome =>
  outcomeSchema.parse(payload)
