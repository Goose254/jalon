// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { RankWriteRepo } from './rank-write.repo.js'
import type { RankIssueBody } from './rank.schemas.js'
import { placementOf } from './rank.schemas.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflictWith } from '../../authz/conflict.js'
import { rejection } from '../../issues/issue-conflicts.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import type { IssueView } from '../../issues/issue.types.js'

/** Classement des tickets : la route exige `issue.edit.any`, le ticket porte sa version comme pour toute écriture. */
@Injectable()
export class RankService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly writes: RankWriteRepo,
    private readonly viewer: IssueViewerService,
  ) {}

  async rank(caller: AuthzCaller, projectId: string, body: RankIssueBody): Promise<IssueView> {
    const current = await this.issues.findById(projectId, body.issueId)
    if (current === null) {
      throw new NotFoundException()
    }
    if (body.version !== current.version) {
      throw conflictWith('stale', { current })
    }
    const result = await this.writes.place(
      projectId,
      current.id,
      body.version,
      placementOf(body, { at: 'bottom' }),
    )
    switch (result.kind) {
      case 'done':
        return this.viewer.mark(caller.userId, result.issue)
      case 'not_found':
        throw new NotFoundException()
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, current.id) })
      default:
        throw rejection(result.reason)
    }
  }
}
