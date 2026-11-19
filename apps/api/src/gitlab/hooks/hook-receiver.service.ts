// -- Imports bibliothèques --
import { createHash } from 'node:crypto'

import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'

// -- Imports internes --
import { SecretBoxService } from '../../crypto/secret-box.service.js'
import { safeEqual } from '../../crypto/token.js'
import {
  GITLAB_HOOK_PER_LINK,
  GITLAB_HOOK_REFUSED_PER_ADDRESS,
  GITLAB_HOOK_WINDOW_MS,
  RATE_WINDOW_MS,
} from '../../rate-limit/rate-limit.constants.js'
import { RateLimitService, tooManyAttempts } from '../../rate-limit/rate-limit.service.js'
import { LinkRepo } from '../links/link.repo.js'
import { EventRepo } from '../queue/event.repo.js'
import type { EventPayload } from '../queue/event.types.js'

const KIND_MAX = 40
const LINK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export type Delivery = {
  linkId: string
  secret: string | undefined
  /** En-têtes de livraison de GitLab, déjà lus. */
  deliveryHeaders: { idempotencyKey?: string; webhookId?: string; eventUuid?: string }
  body: Buffer
  address: string | null
}

const sha256 = (body: Buffer): string => createHash('sha256').update(body).digest('hex')

/** L'identifiant de la livraison : l'en-tête que GitLab garde identique d'un essai à l'autre, à défaut l'empreinte du corps. */
export const deliveryIdOf = (headers: Delivery['deliveryHeaders'], body: Buffer): string => {
  const stable = headers.idempotencyKey ?? headers.webhookId
  if (stable !== undefined && stable !== '') {
    return stable.slice(0, 200)
  }
  const digest = sha256(body)

  return headers.eventUuid === undefined || headers.eventUuid === ''
    ? `body:${digest}`
    : `event:${headers.eventUuid.slice(0, 100)}:${digest.slice(0, 16)}`
}

/**
 * Réception d'un webhook : le lien et son secret décident, avec une même réponse 404 sans détail pour un lien inconnu,
 * désactivé ou un secret faux. L'événement est rangé tel quel avec l'identifiant de sa livraison ; une livraison déjà
 * connue est acquittée sans être rangée une seconde fois. Rien n'est traité ici.
 */
@Injectable()
export class HookReceiverService {
  constructor(
    private readonly links: LinkRepo,
    private readonly events: EventRepo,
    private readonly secrets: SecretBoxService,
    private readonly limits: RateLimitService,
  ) {}

  async receive(delivery: Delivery): Promise<void> {
    const link = LINK_ID.test(delivery.linkId) ? await this.links.find(delivery.linkId) : null
    const sealed = link?.hookSecretSealed ?? null
    const expected = sealed === null ? 'x' : this.secrets.open(sealed)
    const matches = safeEqual(delivery.secret ?? '', expected)
    // Un lien sans webhook n'a pas de secret : il ne reçoit rien, comme un lien inconnu.
    if (link === null || sealed === null || !link.enabled || !matches) {
      if (
        !(await this.limits.allow(
          'gitlab-hook-refused',
          delivery.address ?? 'unknown',
          GITLAB_HOOK_REFUSED_PER_ADDRESS,
          RATE_WINDOW_MS,
        ))
      ) {
        throw tooManyAttempts()
      }
      throw new NotFoundException()
    }
    if (
      !(await this.limits.allow(
        'gitlab-hook',
        link.id,
        GITLAB_HOOK_PER_LINK,
        GITLAB_HOOK_WINDOW_MS,
      ))
    ) {
      throw tooManyAttempts()
    }
    const payload = this.parse(delivery.body)
    const kind = (payload as { object_kind?: unknown }).object_kind
    await this.events.insert({
      linkId: link.id,
      deliveryId: deliveryIdOf(delivery.deliveryHeaders, delivery.body),
      kind: typeof kind === 'string' ? kind.slice(0, KIND_MAX) : 'unknown',
      payload,
    })
  }

  private parse(body: Buffer): EventPayload {
    try {
      const parsed: unknown = JSON.parse(body.toString('utf8'))
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as EventPayload
      }
    } catch {
      // Un corps qui n'est pas du JSON est refusé ci-dessous.
    }

    throw new BadRequestException('Requête invalide.')
  }
}
