// -- Imports bibliothèques --
import { Controller, Get, Query } from '@nestjs/common'

// -- Imports internes --
import { searchQuery } from './search.schemas.js'
import { SearchService } from './search.service.js'
import type { SearchHit } from './search.types.js'
import { parseBody } from '../auth/request-context.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Recherche en texte intégral dans les tickets des projets et les pages des espaces que l'appelant lit. */
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Authenticated()
  @Get()
  async find(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<{ results: SearchHit[] }> {
    const { q, project, kind, context } = parseBody(searchQuery, query)

    return { results: await this.search.search(principal, q, project, kind, context) }
  }
}
