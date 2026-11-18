// -- Imports bibliothèques --
import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import type { OrphanRow } from './page-orphan.repo.js'
import { PageOrphanService } from './page-orphan.service.js'
import { resourceId } from '../admin/admin-params.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { RequirePermission } from '../security/route-markers.js'

const unrestrictBody = z.strictObject({ reason: z.string().trim().min(3).max(500) })

/** Pages à restriction de lecture sans lecteur actif, pour les administrateurs de l'instance. */
@Controller('admin/page-orphans')
export class PageOrphansController {
  constructor(private readonly orphans: PageOrphanService) {}

  /** Espace, identifiant et date de signalement : jamais le titre ni le contenu. */
  @RequirePermission('instance.projects.administer')
  @Get()
  async list(): Promise<{ pages: OrphanRow[] }> {
    return { pages: await this.orphans.list() }
  }

  /** Lève la restriction de lecture de la page, avec un motif qui entre dans l'audit. */
  @RequirePermission('instance.projects.administer')
  @Post(':pageId/unrestrict')
  @HttpCode(204)
  unrestrict(
    @CurrentPrincipal() principal: Principal,
    @Param('pageId') pageId: string,
    @Body() body: unknown,
  ): Promise<void> {
    return this.orphans.unrestrict(
      principal,
      resourceId(pageId),
      parseBody(unrestrictBody, body).reason,
    )
  }
}
