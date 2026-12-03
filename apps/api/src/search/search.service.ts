// -- Imports bibliothèques --
import { formatIssueKey, parseTicketReference } from '@jalon/shared'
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
    archived: row.archived,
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
  ) {}

  /**
   * Au plus `SEARCH_RESULTS_MAX` résultats, du plus pertinent au moins pertinent : des tickets, des pages ou les deux
   * selon `kind`. Une saisie qui désigne un ticket par son numéro (`104`, `BSN-104`, `bsn 104`) place les tickets
   * lisibles qui le portent en tête, ceux du projet `context` d'abord.
   */
  async search(
    caller: AuthzCaller,
    term: string,
    requested: readonly string[] | undefined,
    kind: SearchKind = 'issue',
    context?: string,
  ): Promise<SearchHit[]> {
    const issues = kind === 'page' ? [] : await this.issueRows(caller, term, requested, context)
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
    context: string | undefined,
  ): Promise<SearchRow[]> {
    const readable = await this.authz.readableProjectIds(caller)
    const scope =
      requested === undefined ? readable : readable.filter((id) => requested.includes(id))
    const reference = parseTicketReference(term)
    const direct =
      reference === null ? [] : await this.repo.byReference(scope, reference, SEARCH_RESULTS_MAX)
    // Dans un projet lisible, son ticket passe avant ceux des autres projets qui portent le même numéro.
    const first = direct.filter((row) => row.projectId === context)
    const found = [...first, ...direct.filter((row) => row.projectId !== context)]
    const ids = new Set(found.map((row) => row.id))
    const ranked = await this.repo.search(scope, term, SEARCH_RESULTS_MAX)

    return [
      ...found.map((row) => ({
        ...row,
        rank: row.projectId === context ? Number.POSITIVE_INFINITY : Number.MAX_VALUE,
      })),
      ...ranked.filter((row) => !ids.has(row.id)),
    ]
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
}
