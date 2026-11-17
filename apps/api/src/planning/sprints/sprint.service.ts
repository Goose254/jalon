// -- Imports bibliothèques --
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { SprintLifecycleRepo } from './sprint-lifecycle.repo.js'
import { SprintMembersRepo } from './sprint-members.repo.js'
import { SprintReportRepo } from './sprint-report.repo.js'
import { SprintRepo } from './sprint.repo.js'
import type {
  CompleteSprintBody,
  CreateSprintBody,
  StartSprintBody,
  UpdateSprintBody,
} from './sprint.schemas.js'
import type { SprintReport, SprintView } from './sprint.types.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { guarded } from '../shared/refusal.js'

/** Sprints d'un projet. Les routes ont déjà établi que l'appelant lit le projet et tient la clé de l'action. */
@Injectable()
export class SprintService {
  constructor(
    private readonly sprints: SprintRepo,
    private readonly lifecycle: SprintLifecycleRepo,
    private readonly members: SprintMembersRepo,
    private readonly reports: SprintReportRepo,
  ) {}

  async list(projectId: string): Promise<{ enabled: boolean; sprints: SprintView[] }> {
    const [enabled, sprints] = await Promise.all([
      this.sprints.enabled(projectId),
      this.sprints.list(projectId),
    ])

    return { enabled, sprints }
  }

  create(caller: AuthzCaller, projectId: string, body: CreateSprintBody): Promise<SprintView> {
    return guarded(() => this.sprints.create(projectId, caller.userId, body))
  }

  update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: UpdateSprintBody,
  ): Promise<SprintView> {
    return guarded(() => this.sprints.update(projectId, caller.userId, id, body))
  }

  remove(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    return guarded(() => this.lifecycle.remove(projectId, caller.userId, id))
  }

  async reorder(
    caller: AuthzCaller,
    projectId: string,
    ids: readonly string[],
  ): Promise<{ sprints: SprintView[] }> {
    return { sprints: await guarded(() => this.sprints.reorder(projectId, caller.userId, ids)) }
  }

  addIssues(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    issueIds: readonly string[],
  ): Promise<SprintView> {
    return guarded(() => this.members.add(projectId, caller.userId, id, issueIds))
  }

  removeIssues(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    issueIds: readonly string[],
  ): Promise<SprintView> {
    return guarded(() => this.members.remove(projectId, caller.userId, id, issueIds))
  }

  start(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: StartSprintBody,
  ): Promise<SprintView> {
    return guarded(() => this.lifecycle.start(projectId, caller.userId, id, body))
  }

  complete(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: CompleteSprintBody,
  ): Promise<SprintView> {
    return guarded(() => this.lifecycle.complete(projectId, caller.userId, id, body))
  }

  async report(projectId: string, id: string): Promise<SprintReport> {
    const report = await guarded(() => this.reports.report(projectId, id))
    if (report === null) {
      throw new NotFoundException()
    }

    return report
  }

  async setEnabled(
    caller: AuthzCaller,
    projectId: string,
    enabled: boolean,
  ): Promise<{ enabled: boolean }> {
    return {
      enabled: await guarded(() => this.sprints.setEnabled(projectId, caller.userId, enabled)),
    }
  }
}
