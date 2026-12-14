// -- Imports bibliothèques --
import { Readable } from 'node:stream'

import { TIME_EXPORT_COLUMNS, TIME_EXPORT_MAX } from '@jalon/shared'
import { Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { TimeReportRepo } from './time-report.repo.js'
import type { TimeRange } from './time-report.repo.js'
import type { TimeExportQuery, TimeReportQuery } from './time.schemas.js'
import type { TimeExportRow, TimeReport, TimeReportRow, TimeViewer } from './time.types.js'
import { AuditService } from '../audit/audit.service.js'
import { AuthzService } from '../authz/authz.service.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { conflict, conflictWith } from '../authz/conflict.js'
import { LanguageService } from '../i18n/language.service.js'
import { fill } from '../i18n/messages.js'
import { BOM, csvLine } from '../issue-actions/export/export-format.js'

export type TimeExport = { fileName: string; stream: Readable }

/** Heures décimales d'une durée, deux décimales au plus : la colonne qu'un tableur somme directement. */
const hours = (minutes: number): number => Math.round((minutes / 60) * 100) / 100

const exportCells = (row: TimeExportRow): (string | number)[] => [
  row.workedOn,
  row.person,
  row.key,
  row.title,
  row.epic,
  row.minutes,
  hours(row.minutes),
  row.note,
]

/**
 * Rapport de temps d'un projet et son export. Sans `project.time.report`, le rapport ne compte que le temps de
 * l'appelant ; l'export, réservé à cette clé par sa route, est une lecture auditée (période et nombre de lignes).
 */
@Injectable()
export class TimeReportService {
  constructor(
    private readonly reports: TimeReportRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
    private readonly languages: LanguageService,
  ) {}

  async report(
    caller: AuthzCaller,
    projectId: string,
    query: TimeReportQuery,
  ): Promise<TimeReport> {
    const projectKey = await this.enabledProject(projectId)
    const viewer = await this.viewer(caller, projectId)
    const range: TimeRange = { projectId, from: query.from, to: query.to }
    const rows = await this.rows(query, range, viewer, projectKey)

    return {
      from: query.from,
      to: query.to,
      group: query.group,
      scope: viewer.seesAll ? 'all' : 'own',
      totalMinutes: rows.reduce((sum, row) => sum + row.minutes, 0),
      rows,
    }
  }

  async export(
    caller: AuthzCaller,
    projectId: string,
    query: TimeExportQuery,
  ): Promise<TimeExport> {
    const projectKey = await this.enabledProject(projectId)
    const viewer = await this.viewer(caller, projectId)
    const rows = await this.reports.entries(
      { projectId, from: query.from, to: query.to },
      viewer,
      projectKey,
    )
    if (rows.length > TIME_EXPORT_MAX) {
      throw conflictWith('export_too_large', { max: TIME_EXPORT_MAX })
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'time.export',
      targetType: 'project',
      targetId: projectId,
      data: { from: query.from, to: query.to, rows: rows.length },
    })
    const lines = [
      BOM + csvLine([...TIME_EXPORT_COLUMNS]),
      ...rows.map((row) => csvLine(exportCells(row))),
    ]

    return {
      fileName: fill((await this.languages.messagesOf(caller.userId)).files.timeExport, {
        key: projectKey,
        from: query.from,
        to: query.to,
      }),
      stream: Readable.from(lines),
    }
  }

  private rows(
    query: TimeReportQuery,
    range: TimeRange,
    viewer: TimeViewer,
    projectKey: string,
  ): Promise<TimeReportRow[]> {
    switch (query.group) {
      case 'person':
        return this.reports.byPerson(range, viewer)
      case 'ticket':
        return this.reports.byTicket(range, viewer, projectKey)
      case 'epic':
        return this.reports.byEpic(range, viewer, projectKey)
      case 'week':
        return this.reports.byWeek(range, viewer)
    }
  }

  /** La clé du projet ; 409 quand il ne suit pas le temps. */
  private async enabledProject(projectId: string): Promise<string> {
    const project = await this.reports.project(projectId)
    if (project === null) {
      throw new NotFoundException()
    }
    if (!project.timeTrackingEnabled) {
      throw conflict('time_tracking_disabled')
    }

    return project.key
  }

  private async viewer(caller: AuthzCaller, projectId: string): Promise<TimeViewer> {
    return {
      userId: caller.userId,
      seesAll: await this.authz.can(caller, 'project.time.report', { projectId }),
    }
  }
}
