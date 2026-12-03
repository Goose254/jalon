// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { claimIssue, readIssue } from '../../issues/issue-claim.repo.js'
import { toChangeData } from '../../issues/issue-data.repo.js'
import { RejectedError } from '../../issues/issue-structure.repo.js'
import type { WriteResult } from '../../issues/issue.types.js'
import { insertNotifications } from '../../notifications/notification.repo.js'
import { EMPTY_PLAN } from '../../notifications/notification.types.js'
import type { NotificationPlan } from '../../notifications/notification.types.js'
import { OutboxWriter } from '../../outbox/outbox-writer.repo.js'
import type { IssueEventBuilder } from '../../outbox/outbox.types.js'
import { lockProject } from '../../workflow/project-counter.repo.js'
import { wipBlocks } from '../../workflow/wip-limit.repo.js'
import { placeRank } from '../rank/rank.repo.js'
import type { Placement } from '../rank/rank.repo.js'

type Ref = { id: string; name: string }

/**
 * Déplacement d'une carte : le rang et, quand la colonne change, le statut s'écrivent ensemble avec la version
 * attendue, la ligne d'historique du statut et les notifications, comme pour une transition.
 */
@Injectable()
export class BoardMoveRepo {
  constructor(private readonly outbox: OutboxWriter) {}

  async move(
    projectId: string,
    id: string,
    version: number,
    move: {
      /** Le changement de statut, ou `null` pour un classement dans la même colonne. */
      route: { from: Ref; to: Ref } | null
      placement: Placement
      statusId: string
      actorId: string
      notifications?: NotificationPlan
      /** L'événement du changement de statut, écrit avec lui ; absent pour un simple classement. */
      event?: IssueEventBuilder
    },
  ): Promise<WriteResult | { kind: 'status_gone' }> {
    try {
      return await this.outbox.transaction(async (tx): Promise<WriteResult> => {
        await lockProject(tx, projectId)
        if (move.route !== null && (await wipBlocks(tx, projectId, id, move.route.to.id))) {
          throw new RejectedError('wip_limit_reached')
        }
        const rank = await placeRank(tx, projectId, id, move.placement, { statusId: move.statusId })
        const claimed = await claimIssue(tx, projectId, id, version, {
          rank,
          ...(move.route === null ? {} : { statusId: move.route.to.id }),
        })
        if (claimed !== 'claimed') {
          return { kind: claimed }
        }
        if (move.route !== null) {
          await tx.issueChange.create({
            data: toChangeData(id, move.actorId, {
              field: 'status',
              before: move.route.from,
              after: move.route.to,
            }),
          })
          await insertNotifications(tx, id, move.actorId, move.notifications ?? EMPTY_PLAN)
        }

        const issue = await readIssue(tx, id)
        if (move.route !== null && move.event !== undefined) {
          await this.outbox.write(tx, move.event(issue))
        }

        return { kind: 'done', issue }
      })
    } catch (error) {
      if (error instanceof RejectedError) {
        return { kind: 'rejected', reason: error.reason }
      }
      // Le statut de destination a été supprimé entre la lecture et l'écriture.
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2003'
      ) {
        return { kind: 'status_gone' }
      }
      throw error
    }
  }
}
