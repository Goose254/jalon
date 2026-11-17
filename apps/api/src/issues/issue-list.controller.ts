// -- Imports bibliothèques --
import { Controller, Get, Query } from '@nestjs/common'

// -- Imports internes --
import { parseListQuery } from './issue-list-query.js'
import { IssueViewerService } from './issue-viewer.service.js'
import type { IssuePage } from './issue.service.js'
import { IssueService } from './issue.service.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Les tickets de tous les projets que l'appelant lit : base de "mes tickets". */
@Controller('issues')
export class IssueListController {
  constructor(
    private readonly issues: IssueService,
    private readonly values: CustomValuesService,
    private readonly viewer: IssueViewerService,
  ) {}

  @Authenticated()
  @Get()
  async list(
    @CurrentPrincipal() principal: Principal,
    @Query() query: unknown,
  ): Promise<IssuePage> {
    const page = await this.issues.listAcross(
      principal,
      await parseListQuery(query, principal.userId, this.values, null),
    )

    return { ...page, issues: await this.viewer.markAll(principal.userId, page.issues) }
  }
}
