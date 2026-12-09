// -- Imports bibliothèques --
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import type { ArchiveDoneBody } from './bulk.schemas.js'
import { AuditService } from '../../audit/audit.service.js'
import { AuthzService } from '../../authz/authz.service.js'
import type { AuthzCaller } from '../../authz/authz.service.js'
import { archivedEvent } from '../../issues/issue-archive-event.js'
import { IssueArchiveRepo } from '../../issues/issue-archive.repo.js'
import { doneCutoff, doneWindowDays } from '../../planning/shared/done-window.js'

/**
 * Archive les tickets terminés depuis plus longtemps que la fenêtre du projet (ou `days`), dans une colonne ou dans
 * toutes les colonnes terminées. Ce sont les tickets que l'archivage automatique retient, par la même écriture ; la
 * personne a besoin de `issue.archive` et de pouvoir modifier tous les tickets du projet. Chaque ticket archivé a son
 * événement dans l'outbox, à son nom ; les écouteurs du processus ne sont pas prévenus.
 */
@Injectable()
export class ArchiveDoneService {
  constructor(
    private readonly repo: IssueArchiveRepo,
    private readonly authz: AuthzService,
    private readonly audit: AuditService,
  ) {}

  async run(
    caller: AuthzCaller,
    projectId: string,
    body: ArchiveDoneBody,
  ): Promise<{ archived: number }> {
    const keys = await this.authz.keysAt(caller, { projectId })
    if (!keys.has('issue.archive') || !keys.has('issue.edit.any')) {
      throw new ForbiddenException()
    }
    const configured = await this.repo.autoArchiveDays(projectId)
    if (configured === undefined) {
      throw new NotFoundException()
    }
    const days = body.days ?? doneWindowDays(configured)
    const now = new Date()
    const archived = await this.repo.archiveDone(
      projectId,
      doneCutoff(now, days),
      caller.userId,
      now,
      archivedEvent(projectId, { kind: 'user', id: caller.userId }),
      body.statusId,
    )
    await this.audit.record({
      actorId: caller.userId,
      action: 'issue.archive_done',
      targetType: 'project',
      targetId: projectId,
      data: { days, statusId: body.statusId ?? null, archived },
    })

    return { archived }
  }
}
