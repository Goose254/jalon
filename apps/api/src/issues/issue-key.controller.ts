// -- Imports bibliothèques --
import { Controller, Get, Param } from '@nestjs/common'

// -- Imports internes --
import { IssueKeyService } from './issue-key.service.js'
import { IssueViewerService } from './issue-viewer.service.js'
import type { IssueView } from './issue.types.js'
import { CurrentPrincipal } from '../security/principal.js'
import type { Principal } from '../security/principal.js'
import { Authenticated } from '../security/route-markers.js'

/** Résolution d'une clé de ticket (`PROJ-123`) : le projet n'est pas dans le chemin, le service vérifie qu'il est lisible. */
@Controller('issues')
export class IssueKeyController {
  constructor(
    private readonly keys: IssueKeyService,
    private readonly viewer: IssueViewerService,
  ) {}

  @Authenticated()
  @Get(':key')
  async resolve(
    @CurrentPrincipal() principal: Principal,
    @Param('key') key: string,
  ): Promise<IssueView> {
    return this.viewer.mark(principal.userId, await this.keys.resolve(principal, key))
  }
}
