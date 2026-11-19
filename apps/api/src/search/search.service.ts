// -- Imports bibliothèques --
import { formatIssueKey, parseIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { excerptOf, unmark } from './excerpt.js'
import { SearchPageRepo } from './search-page.repo.js'
import { SearchRepo } from './search.repo.js'
import { SEARCH_RESULTS_MAX } from './search.schemas.js'
import type {
  IssueSearchHit,
  PageSearchRow,
  SearchHit,
  SearchKind,
  SearchRow,
} from './search.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { ProjectRepo } from '../projects/project.repo.js'

const toHit = (row: SearchRow): IssueSearchHit => {
  const title = unmark(row.titleMarked)

  return {
    kind: 'issue',
    key: formatIssueKey(row.projectKey, row.number),
    number: row.number,
    projectId: row.projectId,
    title: row.title,
    // L'extrait de la base peut raccourcir un titre très long : ses positions ne valent alors pas pour le titre entier.
    titleMatches: title.text === row.title ? title.matches : [],
    status: { name: row.statusName, category: row.statusCategory },
    excerpt: excerptOf(row.bodyMarked),
  }
}

const toPageHit = (row: PageSearchRow): SearchHit => {
  const title = unmark(row.titleMarked)

  return {
    kind: 'page',
    id: row.id,
    title: row.title,
    pageKind: row.pageKind,
    icon: row.icon,
    iconColor: row.iconColor,
    titleMatches: title.text === row.title ? title.matches : [],
    spaceId: row.spaceId,
    spaceKey: row.spaceKey,
    excerpt: excerptOf(row.bodyMarked),
  }
}

/** Recherche de tickets : les projets lisibles de l'appelant, jamais d'autres, bornent chaque requête. */
@Injectable()
export class SearchService {
  constructor(
    private readonly repo: SearchRepo,
    private readonly pageRepo: SearchPageRepo,
    private readonly authz: AuthzService,
    private readonly projects: ProjectRepo,
  ) {}

  /**
   * Au plus `SEARCH_RESULTS_MAX` résultats, du plus pertinent au moins pertinent : des tickets, des pages ou les deux
   * selon `kind`. Une saisie qui est la clé d'un ticket lisible le place en tête.
   */
  async search(
    caller: AuthzCaller,
    term: string,
    requested: readonly string[] | undefined,
    kind: SearchKind = 'issue',
  ): Promise<SearchHit[]> {
    const issues = kind === 'page' ? [] : await this.issueRows(caller, term, requested)
    const pages = kind === 'issue' ? [] : await this.pageRows(caller, term, requested)
    const ranked = [
      ...issues.map((row) => ({ rank: row.rank, hit: toHit(row) })),
      ...pages.map((row) => ({ rank: row.rank, hit: toPageHit(row) })),
    ].sort((a, b) => (b.rank === a.rank ? 0 : b.rank > a.rank ? 1 : -1))

    return ranked.slice(0, SEARCH_RESULTS_MAX).map((entry) => entry.hit)
  }

  private async issueRows(
    caller: AuthzCaller,
    term: string,
    requested: readonly string[] | undefined,
  ): Promise<SearchRow[]> {
    const readable = await this.authz.readableProjectIds(caller)
    const scope =
      requested === undefined ? readable : readable.filter((id) => requested.includes(id))
    const direct = await this.direct(scope, term)
    const ranked = await this.repo.search(scope, term, SEARCH_RESULTS_MAX)

    return [...(direct === null ? [] : [direct]), ...ranked.filter((row) => row.id !== direct?.id)]
  }

  /** Les pages que l'appelant lit ; avec des projets demandés, seules leurs bases de connaissances. */
  private async pageRows(
    caller: AuthzCaller,
    term: string,
    requested: readonly string[] | undefined,
  ): Promise<PageSearchRow[]> {
    const readable = await this.authz.readableSpaceScope(caller)
    const scope =
      requested === undefined
        ? readable
        : {
            projectIds: readable.projectIds.filter((id) => requested.includes(id)),
            spaceIds: [],
          }

    return this.pageRepo.search(scope, caller.userId, term, SEARCH_RESULTS_MAX)
  }

  /** Le ticket que `term` désigne par sa clé (`ABC-12`), s'il est dans les projets de `scope`. */
  private async direct(scope: readonly string[], term: string): Promise<SearchRow | null> {
    const parsed = parseIssueKey(term.toUpperCase())
    const projectId = parsed === null ? null : await this.projects.findIdByKey(parsed.projectKey)
    if (parsed === null || projectId === null || !scope.includes(projectId)) {
      return null
    }

    return this.repo.byNumber(projectId, parsed.number)
  }
}
