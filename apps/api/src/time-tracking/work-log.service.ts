// -- Imports bibliothèques --
import { TIME_LOG_EDITABLE_DAYS } from '@jalon/shared'
import type { PermissionKey } from '@jalon/shared'
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import type { NewWorkLog, WorkLogChange } from './time.schemas.js'
import type {
  TicketTime,
  TimeFigures,
  TimeTicket,
  TimeViewer,
  WorkLogRecord,
  WorkLogView,
} from './time.types.js'
import { WorkLogRepo } from './work-log.repo.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { mayEdit } from '../issues/issue-access.js'
import { dayResolver, daysBetween } from '../reports/engine/days.js'
import { SettingsService } from '../settings/settings.service.js'

const figures = (estimate: number | null, logged: number): TimeFigures => ({
  estimateMinutes: estimate,
  loggedMinutes: logged,
  remainingMinutes: estimate === null ? null : Math.max(0, estimate - logged),
})

const sumOrNull = (a: number | null, b: number | null): number | null =>
  a === null && b === null ? null : (a ?? 0) + (b ?? 0)

/** Ce que l'appelant peut faire du temps du projet, lu une fois par requête. */
type TimeRights = {
  keys: ReadonlySet<PermissionKey>
  viewer: TimeViewer
  manages: boolean
  today: string
}

/**
 * Temps passé sur un ticket : ses sommes, ses saisies et son estimation. Tout est refusé (409) quand le projet ne
 * suit pas le temps ; le temps déjà saisi reste en base. Une saisie se change par son auteur, ou par qui tient
 * `issue.time.manage` ; au-delà de `TIME_LOG_EDITABLE_DAYS` jours, par ce dernier seulement.
 */
@Injectable()
export class WorkLogService {
  constructor(
    private readonly logs: WorkLogRepo,
    private readonly authz: AuthzService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  async read(caller: AuthzCaller, projectId: string, number: number): Promise<TicketTime> {
    const ticket = await this.ticket(projectId, number)
    const rights = await this.rights(caller, projectId)
    const [sums, entries] = await Promise.all([
      this.logs.sums(ticket.id),
      this.logs.list(ticket.id, rights.viewer),
    ])
    const own = figures(ticket.estimateMinutes, sums.logged)
    const subtasks =
      sums.subtaskCount === 0
        ? null
        : { ...figures(sums.subtaskEstimate, sums.subtaskLogged), count: sums.subtaskCount }

    return {
      own,
      subtasks,
      total:
        subtasks === null
          ? own
          : figures(
              sumOrNull(ticket.estimateMinutes, subtasks.estimateMinutes),
              own.loggedMinutes + subtasks.loggedMinutes,
            ),
      scope: rights.viewer.seesAll ? 'all' : 'own',
      entries: entries.map((entry) => this.view(entry, rights)),
      today: rights.today,
    }
  }

  async create(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    input: NewWorkLog,
  ): Promise<WorkLogView> {
    const ticket = await this.writable(projectId, number)
    const rights = await this.rights(caller, projectId)
    this.checkDay(input.workedOn, rights)

    return this.view(await this.logs.create(ticket.id, caller.userId, input), rights)
  }

  async update(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    id: string,
    change: WorkLogChange,
  ): Promise<WorkLogView> {
    const ticket = await this.writable(projectId, number)
    const rights = await this.rights(caller, projectId)
    const current = await this.changeable(ticket, id, caller, rights)
    if (change.workedOn !== undefined) {
      this.checkDay(change.workedOn, rights)
    }
    const updated = await this.logs.update(ticket.id, id, caller.userId, change)
    if (updated === null) {
      throw new NotFoundException()
    }
    await this.recordModeration(caller, projectId, current.userId, 'update', id)

    return this.view(updated, rights)
  }

  async remove(caller: AuthzCaller, projectId: string, number: number, id: string): Promise<void> {
    const ticket = await this.writable(projectId, number)
    const rights = await this.rights(caller, projectId)
    const current = await this.changeable(ticket, id, caller, rights)
    if (!(await this.logs.remove(ticket.id, id, caller.userId))) {
      throw new NotFoundException()
    }
    await this.recordModeration(caller, projectId, current.userId, 'delete', id)
  }

  /** L'estimation suit la modification du ticket, ou `issue.time.manage` sur tout ticket. */
  async setEstimate(
    caller: AuthzCaller,
    projectId: string,
    number: number,
    minutes: number | null,
  ): Promise<TicketTime> {
    const ticket = await this.writable(projectId, number)
    const keys = await this.authz.keysAt(caller, { projectId })
    const editable = mayEdit(keys, caller.userId, {
      reporter: ticket.reporterId === null ? null : { id: ticket.reporterId },
      assignee: ticket.assigneeId === null ? null : { id: ticket.assigneeId },
    } as Parameters<typeof mayEdit>[2])
    if (!keys.has('issue.time.manage') && !editable) {
      throw new ForbiddenException()
    }
    await this.logs.setEstimate(ticket.id, caller.userId, minutes)

    return this.read(caller, projectId, number)
  }

  private async ticket(projectId: string, number: number): Promise<TimeTicket> {
    const ticket = await this.logs.ticket(projectId, number)
    if (ticket === null) {
      throw new NotFoundException()
    }
    if (!ticket.enabled) {
      throw conflict('time_tracking_disabled')
    }

    return ticket
  }

  private async writable(projectId: string, number: number): Promise<TimeTicket> {
    const ticket = await this.ticket(projectId, number)
    if (ticket.archived) {
      throw conflict('issue_archived')
    }

    return ticket
  }

  private async rights(caller: AuthzCaller, projectId: string): Promise<TimeRights> {
    const [keys, personal] = await Promise.all([
      this.authz.keysAt(caller, { projectId }),
      this.logs.timeZoneOf(caller.userId),
    ])
    const timeZone = personal ?? (await this.settings.value('instance.timezone')) ?? 'Europe/Paris'

    return {
      keys,
      viewer: { userId: caller.userId, seesAll: keys.has('project.time.report') },
      manages: keys.has('issue.time.manage'),
      today: dayResolver(timeZone)(new Date()),
    }
  }

  /** Un jour travaillé n'est pas après aujourd'hui (fuseau de la personne), ni trop ancien sans la gestion. */
  private checkDay(day: string, rights: TimeRights): void {
    if (daysBetween(rights.today, day) > 0) {
      throw conflict('time_date_future')
    }
    if (!rights.manages && daysBetween(day, rights.today) > TIME_LOG_EDITABLE_DAYS) {
      throw conflict('time_entry_locked')
    }
  }

  /** La saisie, si l'appelant la voit et peut la changer : la sienne, ou toute saisie avec la gestion. */
  private async changeable(
    ticket: TimeTicket,
    id: string,
    caller: AuthzCaller,
    rights: TimeRights,
  ): Promise<{ userId: string | null }> {
    const current = await this.logs.find(ticket.id, id, rights.viewer)
    if (current === null) {
      throw new NotFoundException()
    }
    if (current.userId !== caller.userId && !rights.manages) {
      throw new ForbiddenException()
    }
    if (!rights.manages && daysBetween(current.workedOn, rights.today) > TIME_LOG_EDITABLE_DAYS) {
      throw conflict('time_entry_locked')
    }

    return current
  }

  private view(entry: WorkLogRecord, rights: TimeRights): WorkLogView {
    const own = entry.author?.id === rights.viewer.userId

    return {
      ...entry,
      editable:
        rights.manages ||
        (own &&
          rights.keys.has('issue.time.log') &&
          daysBetween(entry.workedOn, rights.today) <= TIME_LOG_EDITABLE_DAYS),
    }
  }

  /** Changer la saisie d'un autre est un geste de gestion : il est audité, sans durée ni note. */
  private async recordModeration(
    caller: AuthzCaller,
    projectId: string,
    authorId: string | null,
    action: 'update' | 'delete',
    id: string,
  ): Promise<void> {
    if (authorId === caller.userId) {
      return
    }
    await this.audit.record({
      actorId: caller.userId,
      action: `time.${action}`,
      targetType: 'work_log',
      targetId: id,
      data: { projectId, authorId },
    })
  }
}
