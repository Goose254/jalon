// -- Imports internes --
import { Injectable } from '@nestjs/common'

import { archivedEvent } from './issue-archive-event.js'
import { IssueArchiveRepo } from './issue-archive.repo.js'
import { AuditService } from '../audit/audit.service.js'
import { doneCutoff } from '../planning/shared/done-window.js'

/**
 * L'archivage automatique : pour chaque projet qui l'a choisi, les tickets terminés depuis plus longtemps que sa durée
 * s'archivent, par lots bornés. Chaque ticket archivé a son événement dans l'outbox, sans auteur ; aucune notification
 * et les écouteurs du processus ne sont pas prévenus. Un seul événement d'audit par passage et par projet, avec le
 * nombre de tickets.
 */
@Injectable()
export class IssueAutoArchiveService {
  constructor(
    private readonly repo: IssueArchiveRepo,
    private readonly audit: AuditService,
  ) {}

  /** Rend le nombre de tickets archivés sur tous les projets. */
  async run(now: Date): Promise<number> {
    let total = 0
    for (const project of await this.repo.autoArchiving()) {
      const count = await this.repo.archiveDone(
        project.id,
        doneCutoff(now, project.days),
        null,
        now,
        archivedEvent(project.id, null),
      )
      if (count > 0) {
        await this.audit.record({
          actorId: null,
          action: 'issue.auto_archive',
          targetType: 'project',
          targetId: project.id,
          data: { days: project.days, count },
        })
      }
      total += count
    }

    return total
  }
}
