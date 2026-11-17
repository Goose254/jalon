// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { placeRank } from './rank.repo.js'
import type { Placement } from './rank.repo.js'
import { PrismaService } from '../../database/prisma.service.js'
import { claimIssue, readIssue } from '../../issues/issue-claim.repo.js'
import { RejectedError } from '../../issues/issue-structure.repo.js'
import type { WriteResult } from '../../issues/issue.types.js'
import { lockProject } from '../../workflow/project-counter.repo.js'

/** Classement d'un ticket : sa nouvelle clé est calculée sous le verrou du projet et s'écrit avec la version attendue. */
@Injectable()
export class RankWriteRepo {
  constructor(private readonly prisma: PrismaService) {}

  async place(
    projectId: string,
    id: string,
    version: number,
    placement: Placement,
  ): Promise<WriteResult> {
    try {
      return await this.prisma.$transaction(async (tx): Promise<WriteResult> => {
        await lockProject(tx, projectId)
        const rank = await placeRank(tx, projectId, id, placement)
        const claimed = await claimIssue(tx, projectId, id, version, { rank })
        if (claimed !== 'claimed') {
          return { kind: claimed }
        }

        return { kind: 'done', issue: await readIssue(tx, id) }
      })
    } catch (error) {
      if (error instanceof RejectedError) {
        return { kind: 'rejected', reason: error.reason }
      }
      throw error
    }
  }
}
