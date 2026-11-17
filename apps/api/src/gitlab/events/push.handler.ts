// -- Imports bibliothèques --
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import type { EventContext, PushEvent } from './event-types.js'
import { issueNumbersIn } from './issue-keys.js'
import { onOrigin } from '../client/origin.js'
import { DevelopmentWriteRepo } from '../development/development-write.repo.js'

/** Adresse de la branche dans l'interface de GitLab, bâtie sur l'adresse du projet que la charge porte. */
const branchUrl = (projectWebUrl: string | null, branch: string): string | null =>
  projectWebUrl === null
    ? null
    : `${projectWebUrl.replace(/\/+$/, '')}/-/tree/${branch.split('/').map(encodeURIComponent).join('/')}`

/**
 * Un envoi sur une branche : la branche est liée aux tickets que son nom ou ses commits citent, et chaque commit détaillé
 * (les 20 plus récents de l'envoi) l'est aux tickets que son message ou sa branche citent.
 */
@Injectable()
export class PushHandler {
  constructor(private readonly writes: DevelopmentWriteRepo) {}

  async handle(context: EventContext, event: PushEvent): Promise<void> {
    const { link, projectKey, origin, at } = context
    if (event.deleted) {
      await this.writes.markBranchDeleted(link.id, event.branch, at)

      return
    }
    const fromBranch = issueNumbersIn([event.branch], projectKey)
    const commits = event.commits.map((commit) => ({
      commit,
      numbers: [...new Set([...fromBranch, ...issueNumbersIn([commit.message], projectKey)])],
    }))
    const numbers = [...new Set([...fromBranch, ...commits.flatMap((entry) => entry.numbers)])]
    if (numbers.length > 0) {
      await this.writes.upsertBranch(link.id, {
        name: event.branch,
        issueNumbers: numbers,
        webUrl: onOrigin(branchUrl(event.projectWebUrl, event.branch), origin),
        total: event.total,
        at,
      })
    }
    await this.writes.insertCommits(
      link.id,
      commits
        .filter((entry) => entry.numbers.length > 0)
        .map(({ commit, numbers: issueNumbers }) => ({
          sha: commit.sha,
          title: commit.title,
          authorName: commit.authorName,
          committedAt: commit.committedAt,
          url: onOrigin(commit.url, origin),
          branch: event.branch,
          issueNumbers,
        })),
    )
  }
}
