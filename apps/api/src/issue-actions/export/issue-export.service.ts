// -- Imports bibliothèques --
import { Readable } from 'node:stream'

import { ISSUE_EXPORT_MAX } from '@jalon/shared'
import type { IssueExportFormat } from '@jalon/shared'
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { BOM, csvLine, exportCells, exportColumns, jsonIssue } from './export-format.js'
import { exportFormat, EXPORT_OWN_PARAMS } from './export.schemas.js'
import { AuditService } from '../../audit/audit.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { conflictWith } from '../../authz/conflict.js'
import { CustomValuesService } from '../../fields/custom-values.service.js'
import type { CustomFieldView } from '../../fields/fields.types.js'
import { decodeIssueCursor } from '../../issues/issue-cursor.js'
import { parseListQuery } from '../../issues/issue-list-query.js'
import { IssueRepo } from '../../issues/issue.repo.js'
import { IssueService } from '../../issues/issue.service.js'
import type { ListQuery } from '../../issues/issue.types.js'
import { ProjectRepo } from '../../projects/project.repo.js'
import { MoveTargetRepo } from '../move/move-target.repo.js'

/** Tickets lus par page pendant l'écriture du fichier. */
const PAGE = 200

export type IssueExport = {
  format: IssueExportFormat
  fileName: string
  contentType: string
  stream: Readable
}

/**
 * Export de la liste des tickets d'un projet, avec ses filtres et son tri : la même lecture que la liste, donc la même
 * visibilité. Le fichier s'écrit page par page ; l'export est une lecture auditée (qui, quel filtre, combien de lignes).
 */
@Injectable()
export class IssueExportService {
  constructor(
    private readonly issues: IssueRepo,
    private readonly listing: IssueService,
    private readonly values: CustomValuesService,
    private readonly projects: ProjectRepo,
    private readonly definitions: MoveTargetRepo,
    private readonly audit: AuditService,
  ) {}

  async export(caller: AuthzCaller, projectId: string, raw: unknown): Promise<IssueExport> {
    const params =
      typeof raw === 'object' && raw !== null ? { ...(raw as Record<string, unknown>) } : {}
    const parsed = exportFormat.safeParse(params['format'])
    if (!parsed.success) {
      throw new BadRequestException('Requête invalide.')
    }
    const format = parsed.data
    for (const name of EXPORT_OWN_PARAMS) {
      delete params[name]
    }
    const listed = await parseListQuery(params, caller.userId, this.values, projectId)
    // Les sous-tâches font partie de l'export, avec leur colonne parent, sauf si le filtre dit le contraire.
    const query: ListQuery = {
      ...listed,
      filter: { ...listed.filter, subtasks: listed.filter.subtasks ?? true },
      limit: PAGE,
    }
    const total = await this.issues.count(projectId, query)
    if (total > ISSUE_EXPORT_MAX) {
      throw conflictWith('export_too_large', { total, max: ISSUE_EXPORT_MAX })
    }
    const project = await this.projects.findRow(projectId)
    if (project === null) {
      throw new NotFoundException()
    }
    const fields = (await this.definitions.fields(projectId)).filter((field) => !field.archived)
    const day = new Date().toISOString().slice(0, 10)

    return {
      format,
      fileName: `${project.key}-tickets-${day}.${format}`,
      contentType: format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      stream: Readable.from(this.chunks(caller, projectId, query, format, fields, params)),
    }
  }

  private async *chunks(
    caller: AuthzCaller,
    projectId: string,
    query: ListQuery,
    format: IssueExportFormat,
    fields: readonly CustomFieldView[],
    filter: Record<string, unknown>,
  ): AsyncGenerator<string> {
    let rows = 0
    yield format === 'csv'
      ? BOM + csvLine(exportColumns(fields))
      : `{"columns":${JSON.stringify(exportColumns(fields))},"issues":[`
    let after = query.after
    for (;;) {
      const page = await this.listing.list(
        projectId,
        after === undefined ? query : { ...query, after },
      )
      for (const issue of page.issues) {
        yield format === 'csv'
          ? csvLine(exportCells(issue, fields))
          : `${rows === 0 ? '' : ','}${JSON.stringify(jsonIssue(issue, fields))}`
        rows += 1
      }
      const next =
        page.nextCursor === null
          ? null
          : decodeIssueCursor(page.nextCursor, query.sort, query.order)
      if (next === null) {
        break
      }
      after = next
    }
    if (format === 'json') {
      yield `],"total":${String(rows)}}`
    }
    await this.audit.record({
      actorId: caller.userId,
      action: 'issue.export',
      targetType: 'project',
      targetId: projectId,
      data: { format, rows, filter: JSON.parse(JSON.stringify(filter)) },
    })
  }
}
