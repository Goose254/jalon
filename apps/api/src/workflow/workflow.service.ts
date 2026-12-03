// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { IssueStatusRepo } from './issue-status.repo.js'
import { IssueTypeRepo } from './issue-type.repo.js'
import { TransitionRepo } from './transition.repo.js'
import type { WorkflowView } from './workflow.types.js'

/** Le workflow d'un projet tel que les écrans le lisent : types, statuts et transitions. */
@Injectable()
export class WorkflowService {
  constructor(
    private readonly types: IssueTypeRepo,
    private readonly statuses: IssueStatusRepo,
    private readonly transitions: TransitionRepo,
  ) {}

  async get(projectId: string): Promise<WorkflowView> {
    const [types, statuses, transitions, wipLimitsBlocking, autoArchiveDays] = await Promise.all([
      this.types.list(projectId),
      this.statuses.list(projectId),
      this.transitions.list(projectId),
      this.statuses.wipBlocking(projectId),
      this.statuses.autoArchiveDays(projectId),
    ])

    return { types, statuses, transitions, wipLimitsBlocking, autoArchiveDays }
  }
}
