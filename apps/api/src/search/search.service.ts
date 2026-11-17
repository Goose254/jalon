// -- Imports bibliothèques --
import { formatIssueKey, parseIssueKey } from '@jalon/shared'
import { Injectable } from '@nestjs/common'

// -- Imports internes --
import { excerptOf, unmark } from './excerpt.js'
import { SearchRepo } from './search.repo.js'
import { SEARCH_RESULTS_MAX } from './search.schemas.js'
import type { SearchHit, SearchRow } from './search.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { ProjectRepo } from '../projects/project.repo.js'

const toHit = (row: SearchRow): SearchHit => {
  const title = unmark(row.titleMarked)

  return {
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

/** Recherche de tickets : les projets lisibles de l'appelant, jamais d'autres, bornent chaque requête. */
@Injectable()
export class SearchService {
  constructor(
    private readonly repo: SearchRepo,
    private readonly authz: AuthzService,
    private readonly projects: ProjectRepo,
  ) {}

  /**
   * Au plus `SEARCH_RESULTS_MAX` tickets, du plus pertinent au moins pertinent. Une saisie qui est la clé d'un
   * ticket lisible le place en tête.
   */
  async search(
    caller: AuthzCaller,
    term: string,
    requested: readonly string[] | undefined,
  ): Promise<SearchHit[]> {
    const readable = await this.authz.readableProjectIds(caller)
    const scope =
      requested === undefined ? readable : readable.filter((id) => requested.includes(id))
    const direct = await this.direct(scope, term)
    const ranked = await this.repo.search(scope, term, SEARCH_RESULTS_MAX)

    return [...(direct === null ? [] : [direct]), ...ranked.filter((row) => row.id !== direct?.id)]
      .slice(0, SEARCH_RESULTS_MAX)
      .map(toHit)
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
