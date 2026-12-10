// -- Imports bibliothèques --
import { HOME_FILTER_BLOCKS_MAX } from '@jalon/shared'
import { BadRequestException, Injectable } from '@nestjs/common'

// -- Imports internes --
import type { HomeFilterBlock } from './home.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import { SavedFilterRepo } from '../filters/filter.repo.js'
import type { SavedFilterRow } from '../filters/filter.repo.js'
import { listQueryOf } from '../issues/issue-list-query.js'
import { IssueRepo, projectsAcross } from '../issues/issue.repo.js'
import type { ListQuery } from '../issues/issue.types.js'

/** Tickets cités par un bloc de filtre enregistré. */
export const HOME_FILTER_ISSUES = 5

/**
 * Les blocs de filtre enregistré de l'accueil : chaque filtre visible de la personne est évalué par la requête de la
 * liste des tickets, sur les mêmes projets qu'elle, en deux requêtes au plus par bloc et `HOME_FILTER_BLOCKS_MAX`
 * blocs au plus. Un filtre qui n'est plus visible n'est pas servi.
 */
@Injectable()
export class HomeFiltersService {
  constructor(
    private readonly filters: SavedFilterRepo,
    private readonly issues: IssueRepo,
    private readonly values: CustomValuesService,
  ) {}

  async evaluate(
    caller: AuthzCaller,
    readable: readonly string[],
    filterIds: readonly string[],
  ): Promise<HomeFilterBlock[]> {
    const ids = filterIds.slice(0, HOME_FILTER_BLOCKS_MAX)
    if (ids.length === 0) {
      return []
    }
    const rows = await this.filters.findManyVisible(caller.userId, readable, ids)
    const blocks = await Promise.all(rows.map((row) => this.block(caller, readable, row)))

    return blocks.flatMap((block) => (block === null ? [] : [block]))
  }

  /** `null` quand le filtre ne se lit plus : un champ personnalisé qu'il cite a quitté son projet. */
  private async block(
    caller: AuthzCaller,
    readable: readonly string[],
    row: SavedFilterRow,
  ): Promise<HomeFilterBlock | null> {
    let query: ListQuery
    try {
      query = await listQueryOf(
        row.query,
        caller.userId,
        this.values,
        row.projectId,
        HOME_FILTER_ISSUES,
      )
    } catch (error) {
      if (error instanceof BadRequestException) {
        return null
      }
      throw error
    }
    const projectIds =
      row.projectId === null ? projectsAcross(readable, row.query.project) : [row.projectId]
    const { total, issues } = await this.issues.preview(projectIds, query)

    return {
      id: row.id,
      name: row.name,
      projectId: row.projectId,
      query: row.query,
      total,
      issues,
    }
  }
}
