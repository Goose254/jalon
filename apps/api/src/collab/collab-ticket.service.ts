// -- Imports bibliothèques --
import type { CollabTicket } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { CollabAccessService } from './collab-access.service.js'
import {
  COLLAB_RATE_WINDOW_MS,
  TICKET_KEY_PREFIX,
  TICKET_TTL_SECONDS,
  TICKETS_PER_USER,
} from './collab.constants.js'
import { conflict } from '../authz/conflict.js'
import { generateToken, hashToken, isToken } from '../crypto/token.js'
import { RateLimitService, tooManyAttempts } from '../rate-limit/rate-limit.service.js'
import { ValkeyService } from '../valkey/valkey.service.js'

/** Ce qu'un billet lie : un compte, une session (par son empreinte) et une page. */
export type TicketGrant = { userId: string; sessionRef: string; pageId: string }

const grantSchema = z.object({
  userId: z.string().min(1),
  sessionRef: z.string().min(1),
  pageId: z.string().min(1),
})

const ticketKey = (ticket: string): string => `${TICKET_KEY_PREFIX}${hashToken(ticket)}`

/**
 * Billets de connexion à une page : 256 bits aléatoires, valables une minute, liés au compte, à la session et à la
 * page, conservés sous leur seule empreinte. Un billet ne se consomme qu'une fois : la lecture le supprime dans la
 * même commande.
 */
@Injectable()
export class CollabTicketService {
  constructor(
    private readonly valkey: ValkeyService,
    private readonly access: CollabAccessService,
    private readonly limits: RateLimitService,
  ) {}

  /** Délivre un billet pour la page ; une page archivée ou illisible répond comme une page inconnue. */
  async issue(
    caller: { userId: string; sessionId: string },
    pageId: string,
  ): Promise<CollabTicket> {
    if (
      !(await this.limits.allow(
        'collab-ticket',
        caller.userId,
        TICKETS_PER_USER,
        COLLAB_RATE_WINDOW_MS,
      ))
    ) {
      throw tooManyAttempts()
    }
    const verdict = await this.access.evaluate({ ...caller, pageId })
    if (verdict.kind === 'closed') {
      throw verdict.reason === 'folder' ? conflict('page_is_folder') : new NotFoundException()
    }
    const ticket = generateToken()
    const grant: TicketGrant = {
      userId: caller.userId,
      sessionRef: hashToken(caller.sessionId),
      pageId,
    }
    await this.valkey.client.set(ticketKey(ticket), JSON.stringify(grant), 'EX', TICKET_TTL_SECONDS)

    return { ticket, readOnly: !verdict.canEdit }
  }

  /** Consomme le billet : ce qu'il lie, ou `null` quand il est inconnu, expiré ou déjà utilisé. */
  async consume(ticket: unknown): Promise<TicketGrant | null> {
    if (!isToken(ticket)) {
      return null
    }
    const raw = await this.valkey.client.getdel(ticketKey(ticket))
    if (raw === null) {
      return null
    }
    try {
      const parsed = grantSchema.safeParse(JSON.parse(raw))

      return parsed.success ? parsed.data : null
    } catch {
      return null
    }
  }
}
