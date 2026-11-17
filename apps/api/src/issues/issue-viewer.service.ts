// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { IssueRepo } from './issue.repo.js'
import type { IssueView } from './issue.types.js'

/** Pose sur les tickets servis ce qui dépend de l'appelant : s'il les observe. */
@Injectable()
export class IssueViewerService {
  constructor(private readonly issues: IssueRepo) {}

  async mark(userId: string, issue: IssueView): Promise<IssueView> {
    const [marked] = await this.markAll(userId, [issue])

    return marked ?? issue
  }

  async markAll(userId: string, issues: IssueView[]): Promise<IssueView[]> {
    if (issues.length === 0) {
      return issues
    }
    const watched = await this.issues.watchedAmong(
      userId,
      issues.map((issue) => issue.id),
    )

    return issues.map((issue) => ({ ...issue, watching: watched.has(issue.id) }))
  }
}
