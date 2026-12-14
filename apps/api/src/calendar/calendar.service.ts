// -- Imports bibliothèques --
import { CALENDAR_ISSUE_MAX } from '@jalon/shared'
import { Inject, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { CalendarRepo } from './calendar.repo.js'
import type { KeysByProject } from './calendar.repo.js'
import { parseCalendarQuery } from './calendar.schemas.js'
import type { CalendarQuery } from './calendar.schemas.js'
import type { CalendarIssue, CalendarView } from './calendar.types.js'
import { writeIcs } from './ics.js'
import type { IcsEvent } from './ics.js'
import { AuditService } from '../audit/audit.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { conflictWith } from '../authz/conflict.js'
import { APP_CONFIG } from '../config/config.module.js'
import type { Env } from '../config/env.js'
import { LanguageService } from '../i18n/language.service.js'
import { fill } from '../i18n/messages.js'
import { UserProfileRepo } from '../identity/user-profile.repo.js'
import type { ListQuery } from '../issues/issue.types.js'
import { ProjectRepo } from '../projects/project.repo.js'
import { dayResolver, validTimeZone } from '../reports/engine/days.js'
import { SettingsService } from '../settings/settings.service.js'

/** Le fichier iCalendar d'une période, prêt à servir. */
export type CalendarFile = { fileName: string; body: string }

/** Où lire : un projet, ou les tickets assignés à l'appelant dans tous les projets qu'il lit. */
type Scope = { kind: 'project'; projectId: string } | { kind: 'personal' }

/**
 * Le calendrier des tickets : un projet (la route a établi que l'appelant le lit), ou les tickets assignés à
 * l'appelant dans les projets qu'il lit. Les dates sont des jours sans heure : seul « aujourd'hui » dépend d'un
 * fuseau, celui de l'appelant (à défaut celui de l'instance).
 */
@Injectable()
export class CalendarService {
  constructor(
    private readonly calendar: CalendarRepo,
    private readonly authz: AuthzService,
    private readonly profiles: UserProfileRepo,
    private readonly settings: SettingsService,
    private readonly projects: ProjectRepo,
    private readonly audit: AuditService,
    private readonly languages: LanguageService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  project(caller: AuthzCaller, projectId: string, raw: unknown): Promise<CalendarView> {
    return this.read(caller, { kind: 'project', projectId }, parseCalendarQuery(raw, false))
  }

  personal(caller: AuthzCaller, raw: unknown): Promise<CalendarView> {
    return this.read(caller, { kind: 'personal' }, parseCalendarQuery(raw, true))
  }

  /**
   * Le fichier iCalendar de la période, avec les mêmes filtres que la vue : un événement par ticket dont l'échéance y
   * tombe, et pour un projet ses sprints et ses versions. Au-delà du plafond de la vue, l'export est refusé plutôt que
   * tronqué. C'est une lecture auditée.
   */
  async export(caller: AuthzCaller, projectId: string | null, raw: unknown): Promise<CalendarFile> {
    const scope: Scope = projectId === null ? { kind: 'personal' } : { kind: 'project', projectId }
    const query = parseCalendarQuery(raw, projectId === null)
    const view = await this.read(caller, scope, query)
    if (view.total > CALENDAR_ISSUE_MAX) {
      throw conflictWith('export_too_large', { total: view.total, max: CALENDAR_ISSUE_MAX })
    }
    const messages = await this.languages.messagesOf(caller.userId)
    let name = messages.files.personalCalendar
    if (projectId !== null) {
      const project = await this.projects.findRow(projectId)
      if (project === null) {
        throw new NotFoundException()
      }
      name = project.key
    }
    const events = this.events(view)
    await this.audit.record({
      actorId: caller.userId,
      action: 'issue.export',
      targetType: projectId === null ? 'user' : 'project',
      targetId: projectId ?? caller.userId,
      data: {
        format: 'ics',
        rows: events.length,
        from: view.from,
        to: view.to,
        filter: JSON.parse(JSON.stringify(query.filter)),
      },
    })

    return {
      fileName: fill(messages.files.calendar, { name, from: view.from }),
      body: writeIcs(`${name} ${view.from} ${view.to}`, events, new Date()),
    }
  }

  private async read(
    caller: AuthzCaller,
    scope: Scope,
    query: CalendarQuery,
  ): Promise<CalendarView> {
    const projectIds =
      scope.kind === 'project' ? [scope.projectId] : await this.authz.readableProjectIds(caller)
    const filter =
      scope.kind === 'project' ? query.filter : { ...query.filter, assignee: ['me' as const] }
    // Les sous-tâches ont leur échéance : le calendrier les montre comme « Mes tickets ».
    const list: ListQuery = {
      filter: { ...filter, subtasks: true },
      custom: [],
      userId: caller.userId,
      sort: 'dueDate',
      order: 'asc',
      limit: CALENDAR_ISSUE_MAX,
    }
    const keys: KeysByProject = new Map(
      await Promise.all(
        projectIds.map(
          async (id) => [id, await this.authz.keysAt(caller, { projectId: id })] as const,
        ),
      ),
    )
    const [slice, undated, sprints, versions, today] = await Promise.all([
      this.calendar.inRange(projectIds, list, query.range, keys),
      this.calendar.undated(projectIds, list, keys),
      scope.kind === 'project' ? this.calendar.sprints(scope.projectId, query.range) : [],
      scope.kind === 'project' ? this.calendar.versions(scope.projectId, query.range) : [],
      this.today(caller.userId),
    ])

    return { ...query.range, ...slice, today, undated, sprints, versions }
  }

  private async today(userId: string): Promise<string> {
    const [preferences, instanceZone] = await Promise.all([
      this.profiles.findPreferences(userId),
      this.settings.value('instance.timezone'),
    ])

    return dayResolver(validTimeZone(preferences?.timeZone ?? instanceZone ?? 'Europe/Paris'))(
      new Date(),
    )
  }

  private events(view: CalendarView): IcsEvent[] {
    const origin = this.config.APP_ORIGIN
    const host = new URL(origin).host
    const inRange = (issue: CalendarIssue): issue is CalendarIssue & { dueDate: string } =>
      issue.dueDate !== null && issue.dueDate >= view.from && issue.dueDate <= view.to

    return [
      ...view.issues.filter(inRange).map((issue): IcsEvent => ({
        uid: `issue-${issue.id}@${host}`,
        summary: `${issue.key} ${issue.title}`,
        start: issue.dueDate,
        end: issue.dueDate,
        description: `${issue.key} - ${issue.status.name}`,
        url: `${origin}/projets/${issue.projectId}/tickets/${String(issue.number)}`,
      })),
      ...view.sprints.map((sprint): IcsEvent => ({
        uid: `sprint-${sprint.id}@${host}`,
        summary: sprint.name,
        start: sprint.startDate,
        end: sprint.endDate,
      })),
      ...view.versions.map((version): IcsEvent => ({
        uid: `version-${version.id}@${host}`,
        summary: version.name,
        start: version.releaseDate,
        end: version.releaseDate,
      })),
    ]
  }
}
