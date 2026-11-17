// -- Imports bibliothèques --
import type { CollabTicket } from '@jalon/shared'
import { Controller, HttpCode, Param, Post } from '@nestjs/common'

// -- Imports internes --
import { CollabTicketService } from './collab-ticket.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

/** Billet de connexion à la co-édition d'une page. */
@Controller()
export class CollabTicketController {
  constructor(private readonly tickets: CollabTicketService) {}

  /** Un billet à usage unique, valable une minute ; `readOnly` dit si la connexion sera en lecture seule. */
  @RequirePermission('page.read', { page: 'params.pageId' })
  @Post('pages/:pageId/collab-ticket')
  @HttpCode(200)
  issue(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
  ): Promise<CollabTicket> {
    return this.tickets.issue(principal, pageId)
  }
}
