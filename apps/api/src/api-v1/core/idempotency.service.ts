// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

import { BadRequestException, Injectable } from '@nestjs/common'
import type { Request } from 'express'

// -- Imports internes --
import { IdempotencyRepo } from './idempotency.repo.js'
import type { IdempotencyOwner } from './idempotency.repo.js'
import { conflict } from '../../authz/conflict.js'
import type { Principal } from '../../security/principal.js'

/** Durée pendant laquelle une clé garde son résultat. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000

const KEY_PATTERN = /^[\x21-\x7e]{1,255}$/

/** Le jeton ou la connexion qui possède les clés de l'appelant ; `null` pour une session. */
const ownerOf = (principal: Principal): IdempotencyOwner | null => {
  if (principal.tokenId !== undefined) {
    return { tokenId: principal.tokenId }
  }

  return principal.connection === undefined ? null : { connectionId: principal.connection.id }
}

/** JSON canonique : les clés triées, pour que deux corps équivalents donnent la même empreinte. */
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    )

    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`
  }

  return JSON.stringify(value) ?? 'null'
}

/**
 * `Idempotency-Key` sur les créations. Même clé et même requête (méthode, chemin, corps) dans les 24 heures : le
 * premier résultat est rendu sans rien refaire. Même clé et autre requête : 409. Une requête identique encore en
 * cours : 409 aussi. Un échec libère la clé. Sans en-tête, la requête s'exécute simplement.
 */
@Injectable()
export class IdempotencyService {
  constructor(private readonly repo: IdempotencyRepo) {}

  async run<T extends object>(
    request: Request,
    principal: Principal,
    action: () => Promise<T>,
    now: Date = new Date(),
  ): Promise<T> {
    const header = request.headers['idempotency-key']
    if (header !== undefined && typeof header !== 'string') {
      throw new BadRequestException()
    }

    return this.runKeyed(
      header,
      `${request.method} ${request.path}`,
      request.body,
      principal,
      action,
      now,
    )
  }

  /**
   * Le même mécanisme pour un appelant qui n'est pas une requête HTTP (un outil MCP) : `route` et `body` forment
   * l'empreinte de la requête ; sans clé, l'action s'exécute simplement.
   */
  async runKeyed<T extends object>(
    key: string | undefined,
    route: string,
    body: unknown,
    principal: Principal,
    action: () => Promise<T>,
    now: Date = new Date(),
  ): Promise<T> {
    if (key === undefined) {
      return action()
    }
    const owner = ownerOf(principal)
    if (!KEY_PATTERN.test(key) || owner === null) {
      throw new BadRequestException()
    }
    const hash = createHash('sha256')
      .update(`${route}\n${canonical(body)}`)
      .digest('hex')
    await this.repo.purge(owner, new Date(now.getTime() - IDEMPOTENCY_TTL_MS))
    const id = await this.repo.reserve(owner, key, hash)
    if (id === null) {
      return this.replay<T>(owner, key, hash)
    }
    try {
      const result = await action()
      await this.repo.complete(owner, id, 201, result)

      return result
    } catch (error) {
      await this.repo.release(owner, id)
      throw error
    }
  }

  private async replay<T>(owner: IdempotencyOwner, key: string, hash: string): Promise<T> {
    const stored = await this.repo.find(owner, key)
    if (stored === null) {
      throw conflict('idempotency_in_progress')
    }
    if (stored.requestHash !== hash) {
      throw conflict('idempotency_key_reused')
    }
    if (stored.status === null) {
      throw conflict('idempotency_in_progress')
    }

    return stored.response as T
  }
}
