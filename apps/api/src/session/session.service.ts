// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import {
  GUEST_SESSION_ABSOLUTE_MS,
  GUEST_SESSION_IDLE_MS,
  SESSION_ABSOLUTE_MS,
  SESSION_IDLE_MS,
} from './session.constants.js'
import type { CreateSessionInput, Session, SessionData, SessionSummary } from './session.types.js'
import { generateToken, hashToken } from '../crypto/token.js'
import { announceRevocation } from '../valkey/revocation.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** 32 octets aléatoires en base64url : 43 caractères, rien d'autre n'est un identifiant. */
const SESSION_ID_PATTERN = /^[A-Za-z0-9_-]{43}$/

const SESSION_KEY_PREFIX = 'jalon:session:'
const USER_INDEX_PREFIX = 'jalon:user-sessions:'

const sessionDataSchema = z.object({
  userId: z.string().min(1),
  createdAt: z.number().int(),
  lastSeenAt: z.number().int(),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  method: z.enum(['local', 'gitlab']),
  guest: z.boolean().optional(),
})

/** Indique si la valeur a la forme d'un identifiant de session. */
export const isSessionId = (value: unknown): value is string =>
  typeof value === 'string' && SESSION_ID_PATTERN.test(value)

/** Une référence est l'empreinte SHA-256 d'un identifiant : 64 caractères hexadécimaux. */
const SESSION_REF_PATTERN = /^[0-9a-f]{64}$/

/** Indique si la valeur a la forme d'une référence de session. */
export const isSessionRef = (value: unknown): value is string =>
  typeof value === 'string' && SESSION_REF_PATTERN.test(value)

/** Référence d'une session : ce que les listes montrent à la place de l'identifiant. */
export const sessionRefOf = (id: string): string => hashToken(id)

/** Les clés Valkey portent l'empreinte de l'identifiant : une lecture de la base ne livre aucun cookie valable. */
const sessionKey = (id: string): string => `${SESSION_KEY_PREFIX}${hashToken(id)}`
const userIndexKey = (userId: string): string => `${USER_INDEX_PREFIX}${userId}`

/**
 * Sessions stockées dans Valkey. L'expiration est contrôlée deux fois : le service compare les dates
 * (inactivité et durée absolue) et la clé porte un TTL du même ordre, pour que les sessions mortes
 * disparaissent. Un identifiant n'est jamais écrit dans un journal ni dans une clé : Valkey ne voit
 * que son empreinte SHA-256. Un index par utilisateur (des empreintes) permet de révoquer toutes ses
 * sessions d'un coup.
 */
@Injectable()
export class SessionService {
  constructor(private readonly valkey: ValkeyService) {}

  /** Ouvre une session et renvoie son identifiant. */
  async create(input: CreateSessionInput, now: number = Date.now()): Promise<string> {
    const id = generateToken()
    const data: SessionData = { ...input, createdAt: now, lastSeenAt: now }
    const absoluteSeconds = Math.ceil(SESSION_ABSOLUTE_MS / 1000)

    await this.valkey.client
      .multi()
      .set(sessionKey(id), JSON.stringify(data), 'EX', ttlSeconds(data, now))
      .sadd(userIndexKey(input.userId), hashToken(id))
      .expire(userIndexKey(input.userId), absoluteSeconds)
      .exec()

    return id
  }

  /** Session vivante, ou `null` : inconnue, mal formée ou expirée (une session expirée est détruite). */
  async read(id: string, now: number = Date.now()): Promise<Session | null> {
    if (!isSessionId(id)) {
      return null
    }
    const data = parseData(await this.valkey.client.get(sessionKey(id)))
    if (data === null) {
      return null
    }
    if (ttlSeconds(data, now) <= 0) {
      await this.destroy(id)
      return null
    }

    return { ...data, id }
  }

  /** Marque une activité : repousse l'échéance d'inactivité, sans dépasser la durée absolue. */
  async touch(session: Session, now: number = Date.now()): Promise<void> {
    const { id, ...rest } = session
    const data: SessionData = { ...rest, lastSeenAt: now }
    const ttl = ttlSeconds(data, now)
    if (ttl <= 0) {
      await this.destroy(id)
      return
    }
    // XX : une session détruite entre-temps n'est pas ressuscitée.
    await this.valkey.client.set(sessionKey(id), JSON.stringify(data), 'EX', ttl, 'XX')
  }

  /** Détruit une session ; sans effet si elle n'existe plus. */
  async destroy(id: string): Promise<void> {
    if (!isSessionId(id)) {
      return
    }
    const data = parseData(await this.valkey.client.get(sessionKey(id)))
    const pipeline = this.valkey.client.multi().del(sessionKey(id))
    if (data !== null) {
      pipeline.srem(userIndexKey(data.userId), hashToken(id))
    }
    await pipeline.exec()
    if (data !== null) {
      await announceRevocation(this.valkey, data.userId)
    }
  }

  /** Détruit toutes les sessions d'un utilisateur et renvoie leur nombre. */
  async destroyAll(userId: string): Promise<number> {
    const hashes = await this.valkey.client.smembers(userIndexKey(userId))
    const pipeline = this.valkey.client.multi()
    for (const hash of hashes) {
      pipeline.del(`${SESSION_KEY_PREFIX}${hash}`)
    }
    pipeline.del(userIndexKey(userId))
    await pipeline.exec()
    await announceRevocation(this.valkey, userId)

    return hashes.length
  }

  /** Détruit les sessions d'un utilisateur autres que celle dont l'identifiant est donné ; renvoie leur nombre. */
  async destroyOthers(userId: string, keepId: string): Promise<number> {
    const keep = sessionRefOf(keepId)
    const hashes = (await this.valkey.client.smembers(userIndexKey(userId))).filter(
      (hash) => hash !== keep,
    )
    if (hashes.length === 0) {
      return 0
    }
    const pipeline = this.valkey.client.multi()
    for (const hash of hashes) {
      pipeline.del(`${SESSION_KEY_PREFIX}${hash}`)
    }
    pipeline.srem(userIndexKey(userId), ...hashes)
    await pipeline.exec()
    await announceRevocation(this.valkey, userId)

    return hashes.length
  }

  /**
   * Détruit la session désignée par sa référence, à condition qu'elle figure à l'index de cet
   * utilisateur : une référence d'un autre compte n'a aucun effet. Faux si aucune session ne correspond.
   */
  async destroyByRef(userId: string, ref: string): Promise<boolean> {
    if (
      !isSessionRef(ref) ||
      (await this.valkey.client.sismember(userIndexKey(userId), ref)) === 0
    ) {
      return false
    }
    const results = await this.valkey.client
      .multi()
      .del(`${SESSION_KEY_PREFIX}${ref}`)
      .srem(userIndexKey(userId), ref)
      .exec()
    await announceRevocation(this.valkey, userId)

    return results?.[0]?.[1] === 1
  }

  /** Sessions vivantes d'un utilisateur, désignées par leur empreinte ; les entrées d'index sans session sont retirées au passage. */
  async list(userId: string, now: number = Date.now()): Promise<SessionSummary[]> {
    const hashes = await this.valkey.client.smembers(userIndexKey(userId))
    const sessions: SessionSummary[] = []
    for (const hash of hashes) {
      const key = `${SESSION_KEY_PREFIX}${hash}`
      const data = parseData(await this.valkey.client.get(key))
      if (data === null || ttlSeconds(data, now) <= 0) {
        await this.valkey.client.multi().del(key).srem(userIndexKey(userId), hash).exec()
      } else {
        sessions.push({ ...data, ref: hash })
      }
    }

    return sessions
  }
}

/**
 * TTL en secondes : le plus proche de l'échéance d'inactivité et de l'échéance absolue ; <= 0 si expirée. La session
 * d'un invité a ses propres durées, plus courtes.
 */
const ttlSeconds = (data: SessionData, now: number): number => {
  const idle = data.guest === true ? GUEST_SESSION_IDLE_MS : SESSION_IDLE_MS
  const absolute = data.guest === true ? GUEST_SESSION_ABSOLUTE_MS : SESSION_ABSOLUTE_MS
  const idleLeft = data.lastSeenAt + idle - now
  const absoluteLeft = data.createdAt + absolute - now

  return Math.ceil(Math.min(idleLeft, absoluteLeft) / 1000)
}

const parseData = (raw: string | null): SessionData | null => {
  if (raw === null) {
    return null
  }
  try {
    const result = sessionDataSchema.safeParse(JSON.parse(raw))
    return result.success ? result.data : null
  } catch {
    return null
  }
}
