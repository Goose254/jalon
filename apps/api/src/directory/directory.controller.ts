// -- Imports bibliothèques --
import { Controller, Get, Query } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { DirectoryService } from './directory.service.js'
import type { DirectoryUser } from './directory.service.js'
import { parseBody } from '../auth/request-context.js'
import type { GroupRecord } from '../authz/group.repo.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

const searchQuery = z.object({ q: z.string().trim().min(1).max(100).optional() })

/** Recherche de comptes actifs par nom ou adresse et de groupes par nom, pour les sélecteurs. */
@Controller('directory')
export class DirectoryController {
  constructor(private readonly directory: DirectoryService) {}

  // Ouverte à toute session, mais le service réserve la réponse aux porteurs d'une clé qui en a besoin.
  @Authenticated()
  @Get('users')
  async users(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<{ users: DirectoryUser[] }> {
    const { q } = parseBody(searchQuery, query)

    return { users: await this.directory.search(principal, q) }
  }

  @Authenticated()
  @Get('groups')
  async groups(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<{ groups: GroupRecord[] }> {
    const { q } = parseBody(searchQuery, query)

    return { groups: await this.directory.searchGroups(principal, q) }
  }
}
