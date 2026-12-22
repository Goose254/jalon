// -- Imports bibliothèques --
import { isDeepStrictEqual } from 'node:util'

import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { nextRun } from './recurrence-pass.js'
import { RecurrenceRunRepo } from './recurrence-run.repo.js'
import { RecurrenceTicket } from './recurrence-ticket.service.js'
import { RecurrenceRepo } from './recurrence.repo.js'
import type { CreateRecurrenceBody, UpdateRecurrenceBody } from './recurrence.schemas.js'
import type {
  RecurrenceContent,
  RecurrenceRecord,
  RecurrenceRunView,
  RecurrenceView,
} from './recurrence.types.js'
import { AuditService } from '../audit/audit.service.js'
import type { JsonValue } from '../audit/audit.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict, conflictWith } from '../authz/conflict.js'
import { ProjectRepo } from '../projects/project.repo.js'
import { RateLimitService, tooManyAttempts } from '../rate-limit/rate-limit.service.js'

/** Créations à la main par projet et par heure. */
const RUN_NOW_LIMIT = 20
const RUN_NOW_WINDOW_MS = 60 * 60 * 1000

/**
 * Récurrences d'un projet : lecture, écriture, activation, journal et création à la main. Une récurrence ne désigne que
 * ce que le projet offre : vérifié à l'écriture, et revérifié à la lecture, où une référence disparue depuis la rend
 * « à corriger ». Chaque écriture a son événement d'audit, sans le contenu du ticket.
 */
@Injectable()
export class RecurrenceService {
  constructor(
    private readonly recurrences: RecurrenceRepo,
    private readonly runLog: RecurrenceRunRepo,
    private readonly ticket: RecurrenceTicket,
    private readonly projects: ProjectRepo,
    private readonly limits: RateLimitService,
    private readonly audit: AuditService,
  ) {}

  async list(projectId: string): Promise<RecurrenceView[]> {
    return this.views(await this.recurrences.list(projectId))
  }

  async get(projectId: string, id: string): Promise<RecurrenceView> {
    return this.view(await this.require(projectId, id))
  }

  async create(
    caller: AuthzCaller,
    projectId: string,
    body: CreateRecurrenceBody,
  ): Promise<RecurrenceView> {
    const { enabled = true, ...input } = body
    const content: RecurrenceContent = {
      ...input,
      description: input.description ?? null,
      priority: input.priority ?? 'medium',
      labels: input.labels ?? [],
      assignee: input.assignee ?? { to: 'nobody' },
      dueDays: input.dueDays ?? null,
      waitForPrevious: input.waitForPrevious ?? false,
    }
    await this.assertValid(projectId, await this.leadOf(projectId), content)
    const created = await this.recurrences.create(projectId, content, {
      enabled,
      nextRunAt: nextRun(content.schedule, new Date(), 0),
    })
    if (created === 'limit_reached') {
      throw conflict('recurrence_limit')
    }
    await this.record(caller, 'create', created)

    return this.view(created)
  }

  /** Un calendrier changé repart de maintenant ; un contenu changé efface les échecs, pas la pause. */
  async update(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    body: UpdateRecurrenceBody,
  ): Promise<RecurrenceView> {
    const current = await this.require(projectId, id)
    if (body.typeId !== undefined || body.assignee !== undefined || body.schedule !== undefined) {
      await this.assertValid(projectId, current.project.leadId, { ...current, ...body })
    }
    const { schedule } = body
    const updated = await this.recurrences.update(projectId, id, body, (locked) => ({
      failures: 0,
      ...(schedule === undefined || isDeepStrictEqual(schedule, locked.schedule)
        ? {}
        : { nextRunAt: nextRun(schedule, new Date(), locked.occurrences) }),
    }))
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.record(caller, 'update', updated, { fields: Object.keys(body).sort() })

    return this.view(updated)
  }

  /** Allumer une récurrence la fait repartir de maintenant : rien de ce qui est passé entre-temps n'est rattrapé. */
  async setEnabled(
    caller: AuthzCaller,
    projectId: string,
    id: string,
    enabled: boolean,
  ): Promise<RecurrenceView> {
    const updated = await this.recurrences.update(projectId, id, {}, (current) =>
      enabled && !current.enabled
        ? {
            enabled,
            failures: 0,
            pausedAt: null,
            nextRunAt: nextRun(current.schedule, new Date(), current.occurrences),
          }
        : { enabled },
    )
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.record(caller, enabled ? 'enable' : 'disable', updated)

    return this.view(updated)
  }

  async remove(caller: AuthzCaller, projectId: string, id: string): Promise<void> {
    const removed = await this.recurrences.remove(projectId, id)
    if (removed === null) {
      throw new NotFoundException()
    }
    await this.record(caller, 'delete', removed)
  }

  /** Crée un ticket tout de suite, sans toucher au calendrier ni attendre le ticket précédent. */
  async runNow(
    caller: AuthzCaller,
    projectId: string,
    id: string,
  ): Promise<{ issue: { key: string; number: number } }> {
    const recurrence = await this.require(projectId, id)
    if (recurrence.project.archivedAt !== null) {
      throw conflict('project_archived')
    }
    await this.assertValid(projectId, recurrence.project.leadId, recurrence)
    if (!(await this.limits.allow('recurrence-run', projectId, RUN_NOW_LIMIT, RUN_NOW_WINDOW_MS))) {
      throw tooManyAttempts()
    }
    const now = new Date()
    const { key, number } = await this.ticket.create(
      recurrence,
      now,
      now,
      this.runLog.createdByHand(id, now),
    )
    await this.record(caller, 'run_now', recurrence, { issue: key })

    return { issue: { key, number } }
  }

  /** Les dernières occurrences de la récurrence, de la plus récente à la plus ancienne. */
  async runs(projectId: string, id: string): Promise<RecurrenceRunView[]> {
    await this.require(projectId, id)

    return this.runLog.runs(id)
  }

  private async require(projectId: string, id: string): Promise<RecurrenceRecord> {
    const recurrence = await this.recurrences.find(projectId, id)
    if (recurrence === null) {
      throw new NotFoundException()
    }

    return recurrence
  }

  private async leadOf(projectId: string): Promise<string | null> {
    return (await this.projects.findRow(projectId))?.lead?.id ?? null
  }

  /** Refuse une récurrence qui désigne ce que le projet n'offre pas (409, avec les motifs). */
  private async assertValid(
    projectId: string,
    leadId: string | null,
    content: RecurrenceContent,
  ): Promise<void> {
    const problems = await this.ticket.problems(projectId, leadId, content)
    if (problems.length > 0) {
      throw conflictWith('recurrence_invalid', { problems })
    }
  }

  private async view(record: RecurrenceRecord): Promise<RecurrenceView> {
    const [view] = await this.views([record])
    if (view === undefined) {
      throw new NotFoundException()
    }

    return view
  }

  private async views(records: readonly RecurrenceRecord[]): Promise<RecurrenceView[]> {
    const [lastRuns, assignees] = await Promise.all([
      this.runLog.lastRuns(records.map(({ id }) => id)),
      this.recurrences.assignees(records),
    ])

    return Promise.all(
      records.map(async (record) => ({
        id: record.id,
        name: record.name,
        enabled: record.enabled,
        typeId: record.typeId,
        title: record.title,
        description: record.description,
        priority: record.priority,
        labels: record.labels,
        assignee: record.assignee,
        assigneeUser:
          record.assignee.to === 'user' ? (assignees.get(record.assignee.userId) ?? null) : null,
        dueDays: record.dueDays,
        schedule: record.schedule,
        waitForPrevious: record.waitForPrevious,
        nextRunAt: record.enabled ? record.nextRunAt : null,
        occurrences: record.occurrences,
        pausedAt: record.pausedAt,
        problems: await this.ticket.problems(record.projectId, record.project.leadId, record),
        lastRun: lastRuns.get(record.id) ?? null,
      })),
    )
  }

  /** Événement d'audit d'une récurrence : son nom et la sorte de son calendrier, jamais le contenu du ticket. */
  private record(
    caller: AuthzCaller,
    action: string,
    recurrence: RecurrenceRecord,
    extra: Record<string, JsonValue> = {},
  ): Promise<void> {
    return this.audit.record({
      actorId: caller.userId,
      action: `recurrence.${action}`,
      targetType: 'ticket_recurrence',
      targetId: recurrence.id,
      data: {
        projectId: recurrence.projectId,
        name: recurrence.name,
        frequency: recurrence.schedule.frequency.kind,
        ...extra,
      },
    })
  }
}
