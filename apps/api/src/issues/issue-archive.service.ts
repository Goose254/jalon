// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { mayEdit } from './issue-access.js'
import { IssueArchiveRepo } from './issue-archive.repo.js'
import type { ArchiveResult } from './issue-archive.repo.js'
import { IssueRepo } from './issue.repo.js'
import type { IssueView } from './issue.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { conflict, conflictWith } from '../authz/conflict.js'
import { DomainEvents } from '../domain-events/domain-events.service.js'
import { toIssueEventData } from '../domain-events/issue-event-data.js'
import type { IssueEventBuilder } from '../outbox/outbox.types.js'

/**
 * Archivage et restauration à la main : `issue.archive` et le droit de modifier le ticket. Un membre n'a pas
 * `issue.archive` : seuls les responsables et les administrateurs archivent, même leurs propres tickets.
 */
@Injectable()
export class IssueArchiveService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly repo: IssueArchiveRepo,
    private readonly authz: AuthzService,
    private readonly events: DomainEvents,
  ) {}

  async archive(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    version?: number,
  ): Promise<IssueView> {
    const issue = await this.allowed(caller, projectId, number)

    return this.finish(
      caller,
      projectId,
      issue,
      await this.repo.archive(
        projectId,
        issue.id,
        caller.userId,
        version,
        new Date(),
        this.event(caller, projectId),
      ),
    )
  }

  async restore(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    version?: number,
  ): Promise<IssueView> {
    const issue = await this.allowed(caller, projectId, number)

    return this.finish(
      caller,
      projectId,
      issue,
      await this.repo.restore(
        projectId,
        issue.id,
        caller.userId,
        version,
        this.event(caller, projectId),
      ),
    )
  }

  /** Le ticket, quand l'appelant peut l'archiver ou le restaurer ; sinon 404 (inconnu) ou 403. */
  private async allowed(
    caller: AuthzCaller,
    projectId: string,
    number: number,
  ): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }
    const keys = await this.authz.keysAt(caller, { projectId })
    if (!keys.has('issue.archive') || !mayEdit(keys, caller.userId, issue)) {
      throw new ForbiddenException()
    }

    return issue
  }

  /** `issue.updated` sur le champ `archived`, écrit dans l'outbox avec l'archivage ou la restauration. */
  private event(caller: AuthzCaller, projectId: string): IssueEventBuilder {
    return (issue) => ({
      name: 'issue.updated',
      projectId,
      actor: { kind: 'user', id: caller.userId },
      issue: toIssueEventData(issue),
      changedFields: ['archived'],
    })
  }

  private async finish(
    caller: AuthzCaller,
    projectId: string,
    current: IssueView,
    result: ArchiveResult,
  ): Promise<IssueView> {
    switch (result.kind) {
      case 'done':
        await this.events.emit(this.event(caller, projectId)(result.issue), { recorded: true })

        return result.issue
      case 'not_found':
        throw new NotFoundException()
      case 'stale':
        throw conflictWith('stale', { current: await this.issues.findById(projectId, current.id) })
      case 'already_archived':
        return current
      case 'not_archived':
        throw conflict('not_archived')
      case 'not_done':
        throw conflict('not_done')
      case 'open_subtasks':
        throw conflict('has_open_subtasks')
      case 'follows_parent':
        throw conflict('subtask_follows_parent')
    }
  }
}
