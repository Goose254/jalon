// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { rejection } from './issue-conflicts.js'
import { encodeIssueCursor } from './issue-cursor.js'
import { IssueRedirectRepo } from './issue-redirect.repo.js'
import { IssueRefsService } from './issue-refs.service.js'
import { IssueRemoveRepo } from './issue-remove.repo.js'
import { IssueWriteRepo } from './issue-write.repo.js'
import type { CreationStep } from './issue-write.repo.js'
import { IssueRepo } from './issue.repo.js'
import type { CreateIssueBody } from './issue.schemas.js'
import type { IssueView, ListQuery, MailOrigin, RecurrenceOrigin } from './issue.types.js'
import { AttachmentStorage } from '../attachments/attachment-storage.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { toIssueEventData } from '../domain-events/issue-event-data.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { NotificationService } from '../notifications/notification.service.js'
import type { NotificationPlan } from '../notifications/notification.types.js'

export type IssuePage = { issues: IssueView[]; nextCursor: string | null }

/** Tickets d'un projet : liste, lecture, création et suppression. Les routes ont déjà établi que l'appelant lit le projet. */
@Injectable()
export class IssueService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly redirects: IssueRedirectRepo,
    private readonly writes: IssueWriteRepo,
    private readonly removals: IssueRemoveRepo,
    private readonly refs: IssueRefsService,
    private readonly authz: AuthzService,
    private readonly values: CustomValuesService,
    private readonly storage: AttachmentStorage,
    private readonly notifications: NotificationService,
  ) {}

  /** Page de tickets d'un projet ; `nextCursor` est la position du dernier ticket servi quand il en reste. */
  async list(projectId: string, query: ListQuery): Promise<IssuePage> {
    return this.paged(
      await this.issues.list(projectId, { ...query, limit: query.limit + 1 }),
      query,
    )
  }

  /** Comme `list` sur les projets que l'appelant lit, ou sur ceux de ces projets que `filter.project` retient. */
  async listAcross(caller: AuthzCaller, query: ListQuery): Promise<IssuePage> {
    const readable = await this.authz.readableProjectIds(caller)
    const rows = await this.issues.listAcross(readable, query.filter.project, {
      ...query,
      limit: query.limit + 1,
    })

    return this.paged(rows, query)
  }

  private paged(rows: IssueView[], query: ListQuery): IssuePage {
    const issues = rows.slice(0, query.limit)
    const last = issues.at(-1)

    return {
      issues,
      nextCursor:
        rows.length > query.limit && last !== undefined
          ? encodeIssueCursor(last, query.sort, query.order)
          : null,
    }
  }

  /**
   * Le ticket du projet, ou, quand il a été déplacé, celui qui a repris ce numéro, pour qui lit son projet actuel ; qui
   * ne le lit pas reçoit le même 404 qu'un numéro inconnu. L'appelant compare `projectId` à celui qu'il a demandé.
   */
  async getOrMoved(caller: AuthzCaller, projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue !== null) {
      return issue
    }
    const moved = await this.redirects.find(projectId, number)
    if (
      moved !== null &&
      (await this.authz.can(caller, 'project.read', { projectId: moved.projectId }))
    ) {
      const current = await this.issues.findById(moved.projectId, moved.id)
      if (current !== null) {
        return current
      }
    }
    throw new NotFoundException()
  }

  async get(projectId: string, number: number): Promise<IssueView> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }

    return issue
  }

  /**
   * Crée le ticket au nom de l'appelant ; désigner un autre responsable que soi demande `issue.assign`. `origin` marque
   * la ligne de création d'un ticket reçu par courriel.
   */
  async create(
    caller: AuthzCaller,
    projectId: string,
    body: CreateIssueBody,
    origin?: MailOrigin,
  ): Promise<IssueView> {
    const assigneeId = body.assigneeId ?? null
    if (assigneeId !== null || body.sprintId != null) {
      const keys = await this.authz.keysAt(caller, { projectId })
      if (assigneeId !== null && assigneeId !== caller.userId && !keys.has('issue.assign')) {
        throw new ForbiddenException()
      }
      if (body.sprintId != null && !keys.has('sprint.manage')) {
        throw new ForbiddenException()
      }
    }

    return this.write(projectId, body, caller.userId, origin)
  }

  /**
   * Crée le ticket d'une récurrence : la même validation, sans auteur ni permission à vérifier. L'événement ne porte pas
   * d'origine, si bien que les règles d'automatisation y répondent comme à toute création. `step` s'écrit avec le ticket.
   */
  createForRecurrence(
    projectId: string,
    body: CreateIssueBody,
    origin: RecurrenceOrigin,
    step: CreationStep,
  ): Promise<IssueView> {
    return this.write(projectId, body, null, origin, step)
  }

  private async write(
    projectId: string,
    body: CreateIssueBody,
    actorId: string | null,
    origin?: MailOrigin | RecurrenceOrigin,
    step?: CreationStep,
  ): Promise<IssueView> {
    const assigneeId = body.assigneeId ?? null
    if (assigneeId !== null) {
      await this.refs.assignee(projectId, assigneeId)
    }
    const custom = await this.values.forCreate(projectId, body.typeId, body.custom)
    const assignment = await this.notifications.forAssignment(projectId, actorId, assigneeId)
    const plan: NotificationPlan =
      origin?.kind === 'recurrence'
        ? { ...assignment, source: { system: 'recurrence', recurrence: origin.recurrence } }
        : assignment
    const result = await this.writes.create(
      projectId,
      {
        typeId: body.typeId,
        title: body.title,
        description: body.description ?? null,
        priority: body.priority ?? 'medium',
        assigneeId,
        parentId: body.parentId ?? null,
        dueDate: body.dueDate ?? null,
        startDate: body.startDate ?? null,
        points: body.points ?? null,
        epicColor: body.epicColor ?? null,
        ...(body.sprintId === undefined ? {} : { sprintId: body.sprintId }),
        ...(body.fixVersionId === undefined ? {} : { fixVersionId: body.fixVersionId }),
        labels: body.labels ?? [],
        custom,
        reporterId: actorId,
        ...(origin === undefined ? {} : { origin }),
      },
      plan,
      (issue) => ({
        name: 'issue.created',
        projectId,
        actor: actorId === null ? null : { kind: 'user', id: actorId },
        issue: toIssueEventData(issue),
      }),
      step,
    )
    if (result.kind === 'rejected') {
      throw rejection(result.reason)
    }
    await this.notifications.deliver(plan, result.issue)

    return result.issue
  }

  async delete(caller: AuthzCaller, projectId: string, number: number): Promise<void> {
    const issue = await this.get(projectId, number)
    const files = await this.removals.remove(projectId, issue.id, caller.userId, {
      name: 'issue.deleted',
      projectId,
      actor: { kind: 'user', id: caller.userId },
      issue: toIssueEventData(issue),
    })
    if (files === null) {
      throw new NotFoundException()
    }
    if (files === 'has_subtasks') {
      throw conflict('has_subtasks')
    }
    await Promise.all(files.map((key) => this.storage.remove(key)))
  }
}
