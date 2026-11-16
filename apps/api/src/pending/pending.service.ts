// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { PENDING_ENROLLMENT_MS, PENDING_LOGIN_MS } from './pending.constants.js'
import type { CreatePendingInput, PendingData, PendingStage } from './pending.types.js'
import { generateToken, hashToken, isToken } from '../crypto/token.js'
import { ValkeyService } from '../valkey/valkey.service.js'

const KEY_PREFIX = 'jalon:pending:'

const LIFETIMES: Record<PendingStage, number> = {
  login: PENDING_LOGIN_MS,
  enrollment: PENDING_ENROLLMENT_MS,
}

const pendingSchema = z.object({
  stage: z.enum(['login', 'enrollment']),
  userId: z.string().min(1),
  invitationId: z.string().nullable(),
  totpConfirmed: z.boolean(),
  recoveryIssued: z.boolean(),
  createdAt: z.number().int(),
})

/** Clé Valkey : l'empreinte de l'identifiant, jamais l'identifiant lui-même. */
const pendingKey = (id: string): string => `${KEY_PREFIX}${hashToken(id)}`

/**
 * États en attente d'une connexion ou d'un enrôlement, dans Valkey. La durée de vie dépend de l'étape
 * et ne se prolonge jamais ; chaque lecture exige l'étape attendue, si bien qu'un identifiant d'une
 * étape ne sert pas à l'autre.
 */
@Injectable()
export class PendingService {
  constructor(private readonly valkey: ValkeyService) {}

  /** Crée l'état et renvoie son identifiant, destiné au cookie. */
  async create(input: CreatePendingInput, now: number = Date.now()): Promise<string> {
    const id = generateToken()
    const data: PendingData = {
      stage: input.stage,
      userId: input.userId,
      invitationId: input.invitationId ?? null,
      totpConfirmed: false,
      recoveryIssued: false,
      createdAt: now,
    }
    await this.valkey.client.set(pendingKey(id), JSON.stringify(data), 'PX', LIFETIMES[input.stage])

    return id
  }

  /** L'état s'il existe, n'a pas expiré et est à l'étape demandée ; sinon `null`. */
  async read(
    id: string,
    stage: PendingStage,
    now: number = Date.now(),
  ): Promise<PendingData | null> {
    if (!isToken(id)) {
      return null
    }
    const data = parse(await this.valkey.client.get(pendingKey(id)))
    if (data === null || data.stage !== stage || data.createdAt + LIFETIMES[stage] <= now) {
      return null
    }

    return data
  }

  /** Met à jour les indicateurs de progression sans toucher à l'échéance ; sans effet si l'état a disparu. */
  async update(id: string, data: PendingData): Promise<void> {
    await this.valkey.client.set(pendingKey(id), JSON.stringify(data), 'KEEPTTL', 'XX')
  }

  /** Détruit l'état ; sans effet s'il n'existe plus. */
  async destroy(id: string): Promise<void> {
    if (isToken(id)) {
      await this.valkey.client.del(pendingKey(id))
    }
  }
}

const parse = (raw: string | null): PendingData | null => {
  if (raw === null) {
    return null
  }
  try {
    const result = pendingSchema.safeParse(JSON.parse(raw))
    return result.success ? result.data : null
  } catch {
    return null
  }
}
