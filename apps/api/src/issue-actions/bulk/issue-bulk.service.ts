// -- Imports bibliothèques --
import { ISSUE_BULK_MAX } from '@jalon/shared'
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import type { HttpException } from '@nestjs/common'

// -- Imports internes --
import { labelsAfter } from './bulk-labels.js'
import type { BulkActionBody, BulkBody } from './bulk.schemas.js'
import type { BulkOutcome, BulkResult } from './bulk.types.js'
import { AuditService } from '../../audit/audit.service.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflictWith } from '../../authz/conflict.js'
import { CustomValuesService } from '../../fields/custom-values.service.js'
import { IssueArchiveService } from '../../issues/issue-archive.service.js'
import { customAsQuery } from '../../issues/issue-filter.js'
import { IssueSubtaskService } from '../../issues/issue-subtask.service.js'
import { IssueTransitionService } from '../../issues/issue-transition.service.js'
import { IssueUpdateService } from '../../issues/issue-update.service.js'
import { IssueViewerService } from '../../issues/issue-viewer.service.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import type { UpdateIssueBody } from '../../issues/issue.schemas.js'
import { IssueService } from '../../issues/issue.service.js'
import type { IssueView } from '../../issues/issue.types.js'
import { WatcherService } from '../../watchers/watcher.service.js'

type Context = {
  caller: AuthzCaller
  projectId: string
  versions: Record<string, number>
  /** Comptes déjà prévenus : un compte ne reçoit qu'une notification pour tout le lot. */
  seen: Set<string>
  keys: ReadonlySet<string>
}

const outcome = (
  issue: IssueView | null,
  id: string,
  status: BulkOutcome['status'],
  reason: string | null = null,
): BulkOutcome => ({ id, key: issue?.key ?? null, title: issue?.title ?? null, status, reason })

/** Le motif d'un refus de l'écriture ordinaire, tel que le lot le rapporte. */
const reasonOf = (error: unknown): { status: 'skipped' | 'failed'; reason: string } => {
  if (error instanceof ForbiddenException) {
    return { status: 'skipped', reason: 'forbidden' }
  }
  if (error instanceof NotFoundException) {
    return { status: 'skipped', reason: 'not_found' }
  }
  if (error instanceof ConflictException) {
    const body = (error as HttpException).getResponse() as { reason?: string }

    return {
      status: body.reason === 'stale' ? 'failed' : 'skipped',
      reason: body.reason ?? 'conflict',
    }
  }

  return { status: 'failed', reason: error instanceof BadRequestException ? 'invalid' : 'error' }
}

/**
 * Action en lot sur les tickets d'un projet : chaque ticket passe, l'un après l'autre, par le service de l'écriture
 * ordinaire (droits, version attendue, historique, notifications). Rien n'est tout ou rien : la réponse dit, ticket par
 * ticket, ce qui est fait, ignoré avec sa raison, ou en échec.
 */
@Injectable()
export class IssueBulkService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly viewer: IssueViewerService,
    private readonly issueService: IssueService,
    private readonly updates: IssueUpdateService,
    private readonly transitions: IssueTransitionService,
    private readonly subtasks: IssueSubtaskService,
    private readonly watchers: WatcherService,
    private readonly authz: AuthzService,
    private readonly values: CustomValuesService,
    private readonly audit: AuditService,
    private readonly archives: IssueArchiveService,
  ) {}

  async run(caller: AuthzCaller, projectId: string, body: BulkBody): Promise<BulkResult> {
    const { found, missing } = await this.targets(caller, projectId, body)
    const context: Context = {
      caller,
      projectId,
      versions: body.versions ?? {},
      seen: new Set(),
      keys: await this.authz.keysAt(caller, { projectId }),
    }
    const done = new Map<string, BulkOutcome>(
      missing.map((id) => [id, outcome(null, id, 'skipped', 'not_found')]),
    )
    for (const issue of found) {
      done.set(issue.id, await this.one(context, issue, body.action, body.dryRun === true))
    }
    // Les issues suivent l'ordre de la requête.
    const results = [...new Set([...(body.ids ?? []), ...done.keys()])].flatMap(
      (id) => done.get(id) ?? [],
    )
    const summary = {
      done: results.filter((entry) => entry.status === 'done').length,
      skipped: results.filter((entry) => entry.status === 'skipped').length,
      failed: results.filter((entry) => entry.status === 'failed').length,
    }
    if (body.dryRun !== true) {
      await this.audit.record({
        actorId: caller.userId,
        action: 'issue.bulk',
        targetType: 'project',
        targetId: projectId,
        data: { action: body.action.kind, requested: results.length, ...summary },
      })
    }

    return { results, summary }
  }

  /** Les tickets visés : les identifiants lus dans le projet, ou ce que le filtre retient ; le reste est « introuvable ». */
  private async targets(
    caller: AuthzCaller,
    projectId: string,
    body: BulkBody,
  ): Promise<{ found: IssueView[]; missing: string[] }> {
    if (body.filter !== undefined) {
      const page = await this.issues.list(projectId, {
        filter: { ...body.filter, subtasks: body.filter.subtasks ?? true },
        custom: await this.values.filters(projectId, customAsQuery(body.filter)),
        userId: caller.userId,
        sort: 'number',
        order: 'asc',
        limit: ISSUE_BULK_MAX + 1,
      })
      if (page.length > ISSUE_BULK_MAX) {
        throw conflictWith('bulk_too_large', { max: ISSUE_BULK_MAX })
      }

      return { found: await this.viewer.markAll(caller.userId, page), missing: [] }
    }
    const ids = [...new Set(body.ids ?? [])]
    const read = await this.viewer.markAll(
      caller.userId,
      await this.issues.findByIds(projectId, ids),
    )
    const byId = new Map(read.map((issue) => [issue.id, issue]))

    return {
      found: ids.flatMap((id) => byId.get(id) ?? []),
      missing: ids.filter((id) => !byId.has(id)),
    }
  }

  private async one(
    context: Context,
    issue: IssueView,
    action: BulkActionBody,
    dryRun: boolean,
  ): Promise<BulkOutcome> {
    try {
      const reason = await this.apply(context, issue, action, dryRun)

      return reason === null
        ? outcome(issue, issue.id, 'done')
        : outcome(issue, issue.id, 'skipped', reason)
    } catch (error) {
      const { status, reason } = reasonOf(error)

      return outcome(issue, issue.id, status, reason)
    }
  }

  /** Applique l'action au ticket ; rend le motif de l'ignorer quand elle ne s'applique pas, `null` sinon. */
  private async apply(
    context: Context,
    issue: IssueView,
    action: BulkActionBody,
    dryRun: boolean,
  ): Promise<string | null> {
    const { caller, projectId } = context
    const version = context.versions[issue.id] ?? issue.version
    const edit = async (change: Omit<UpdateIssueBody, 'version'>): Promise<string | null> => {
      const done = await this.updates.update(
        caller,
        projectId,
        issue.number,
        { ...change, version },
        context.seen,
      )

      return done.version === issue.version ? 'unchanged' : null
    }
    switch (action.kind) {
      case 'status':
        return this.status(context, issue, action, version, dryRun)
      case 'assignee':
        return edit({ assigneeId: action.assigneeId })
      case 'priority':
        return edit({ priority: action.priority })
      case 'sprint':
        return edit({ sprintId: action.sprintId })
      case 'version':
        return edit({ fixVersionId: action.versionId })
      case 'epic':
        return edit({ parentId: action.epicId })
      case 'labels': {
        const next = labelsAfter(issue.labels, action)
        return next === null
          ? 'unchanged'
          : next === 'too_many'
            ? 'invalid'
            : edit({ labels: next })
      }
      case 'delete':
        if (!context.keys.has('issue.delete')) {
          return 'forbidden'
        }
        await this.issueService.delete(caller, projectId, issue.number)

        return null
      case 'archive':
      case 'restore': {
        const archiving = action.kind === 'archive'
        if (!context.keys.has('issue.archive')) {
          return 'forbidden'
        }
        if (archiving === (issue.archivedAt !== null)) {
          return 'unchanged'
        }
        if (archiving) {
          await this.archives.archive(caller, projectId, issue.number, version)
        } else {
          await this.archives.restore(caller, projectId, issue.number, version)
        }

        return null
      }
      case 'watch':
        if (issue.watching) {
          return 'unchanged'
        }
        await this.watchers.add(caller, projectId, issue.number, undefined)

        return null
      case 'unwatch':
        if (!issue.watching) {
          return 'unchanged'
        }
        await this.watchers.remove(caller, projectId, issue.number, caller.userId)

        return null
    }
  }

  /** Le changement de statut : la transition ordinaire vers le statut visé, que le ticket et l'appelant peuvent prendre. */
  private async status(
    context: Context,
    issue: IssueView,
    action: Extract<BulkActionBody, { kind: 'status' }>,
    version: number,
    dryRun: boolean,
  ): Promise<string | null> {
    if (issue.status.id === action.statusId) {
      return 'unchanged'
    }
    const { caller, projectId } = context
    const available = await this.transitions.available(caller, projectId, issue.number)
    const transition = available.find((candidate) => candidate.toStatus.id === action.statusId)
    if (transition === undefined) {
      return 'transition_not_allowed'
    }
    if (dryRun) {
      await this.subtasks.guard(
        caller,
        projectId,
        issue,
        transition.toStatus,
        action.confirmSubtasks,
      )

      return null
    }
    await this.transitions.perform(caller, projectId, issue.number, {
      transitionId: transition.id,
      version,
      confirmSubtasks: action.confirmSubtasks,
      coalesce: context.seen,
    })

    return null
  }
}
