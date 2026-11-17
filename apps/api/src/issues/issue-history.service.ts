// -- Imports bibliothèques --
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'

// -- Imports internes --
import { IssueRepo } from './issue.repo.js'
import type { IssueChangeView } from './issue.types.js'
import { decodeCursor, encodeCursor } from '../audit/audit-cursor.js'

export type HistoryPage = { changes: IssueChangeView[]; nextCursor: string | null }

/** Historique d'un ticket : ses changements du plus ancien au plus récent, par pages à curseur. */
@Injectable()
export class IssueHistoryService {
  constructor(private readonly issues: IssueRepo) {}

  async list(
    projectId: string,
    number: number,
    cursor: string | undefined,
    limit: number,
  ): Promise<HistoryPage> {
    const issue = await this.issues.findByNumber(projectId, number)
    if (issue === null) {
      throw new NotFoundException()
    }
    const after = cursor === undefined ? undefined : decodeCursor(cursor)
    if (after === null) {
      throw new BadRequestException('Requête invalide.')
    }
    const rows = await this.issues.history(issue.id, after, limit + 1)
    const changes = rows.slice(0, limit)
    const last = changes.at(-1)

    return {
      changes,
      nextCursor:
        rows.length > limit && last !== undefined
          ? encodeCursor({ createdAt: last.createdAt, id: last.id })
          : null,
    }
  }
}
