// -- Imports bibliothèques --
import { Get } from '@nestjs/common'
import { z } from 'zod'

// -- Imports internes --
import { searchPageSchema, toSearchHit } from './search.dto.js'
import { searchQuery } from '../../search/search.schemas.js'
import { SearchService } from '../../search/search.service.js'
import { CurrentPrincipal } from '../../security/principal.js'
import type { Principal } from '../../security/principal.js'
import { Authenticated } from '../../security/route-markers.js'
import { ApiV1, Operation, V1Query } from '../core/operation.js'

export const v1SearchQuery = searchQuery.extend({
  kind: z
    .enum(['issue', 'page', 'all'])
    .default('all')
    .describe('`issue`, `page` or `all` (default): both, ranked together.'),
})

const search = {
  id: 'search',
  summary: 'Search tickets and pages',
  description:
    'Full-text search over what the token can read. At most 50 results, best first; there is no next page.',
  tag: 'Search',
  query: v1SearchQuery,
  response: searchPageSchema,
  errors: [400],
} as const

/** Recherche dans les tickets et les pages lisibles par le jeton. */
@ApiV1('search')
export class V1SearchController {
  constructor(private readonly search: SearchService) {}

  @Authenticated()
  @Operation(search)
  @Get()
  async find(
    @CurrentPrincipal() principal: Principal,
    @V1Query() parsed: z.infer<typeof v1SearchQuery>,
  ): Promise<{ items: ReturnType<typeof toSearchHit>[]; nextCursor: null }> {
    const hits = await this.search.search(
      principal,
      parsed.q,
      parsed.project,
      parsed.kind,
      parsed.context,
    )

    return { items: hits.map(toSearchHit), nextCursor: null }
  }
}
