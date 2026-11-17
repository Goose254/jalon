// -- Imports bibliothèques --
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import { BacklogRepo } from './backlog.repo.js'
import type { BacklogQuery } from './backlog.schemas.js'
import type { BacklogView } from './backlog.types.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'

/** Le backlog du projet, avec ce que l'appelant observe. */
@Injectable()
export class BacklogService {
  constructor(
    private readonly backlog: BacklogRepo,
    private readonly viewer: IssueViewerService,
  ) {}

  async read(caller: AuthzCaller, projectId: string, query: BacklogQuery): Promise<BacklogView> {
    const view = await this.backlog.read(projectId, query)
    if (view === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const marked = await this.viewer.markAll(
      caller.userId,
      view.groups.flatMap((group) => group.issues),
    )
    let offset = 0

    return {
      ...view,
      groups: view.groups.map((group) => {
        const issues = marked.slice(offset, offset + group.issues.length)
        offset += group.issues.length

        return { ...group, issues }
      }),
    }
  }
}
