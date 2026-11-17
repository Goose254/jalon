// -- Imports bibliothèques --
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'

// -- Imports internes --
import { checkFilterQuery } from './filter-query.js'
import { SavedFilterRepo } from './filter.repo.js'
import type { SavedFilterRow } from './filter.repo.js'
import { FILTERS_PER_OWNER_MAX } from './filter.schemas.js'
import type { SavedFilterView } from './filter.types.js'
import type { AuthzCaller } from '../authz/authz.service.js'
import { AuthzService } from '../authz/authz.service.js'
import { conflict } from '../authz/conflict.js'
import { CustomValuesService } from '../fields/custom-values.service.js'
import type { IssueFilter } from '../issues/issue-filter.js'

const MANAGE = 'project.settings.manage'

const toView = (row: SavedFilterRow, userId: string): SavedFilterView => ({
  id: row.id,
  name: row.name,
  projectId: row.projectId,
  query: row.query,
  shared: row.shared,
  owner: row.owner,
  mine: row.ownerId === userId,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

/**
 * Filtres enregistrés. Un filtre dont le projet n'est plus lisible n'est ni servi ni modifiable, et sa réponse est
 * celle d'un filtre qui n'existe pas. Partager un filtre demande `project.settings.manage` sur son projet.
 */
@Injectable()
export class FilterService {
  constructor(
    private readonly repo: SavedFilterRepo,
    private readonly authz: AuthzService,
    private readonly values: CustomValuesService,
  ) {}

  async list(caller: AuthzCaller, projectId: string | undefined): Promise<SavedFilterView[]> {
    const readable = await this.authz.readableProjectIds(caller)
    const rows = await this.repo.list(caller.userId, readable, projectId)

    return rows.map((row) => toView(row, caller.userId))
  }

  async create(
    caller: AuthzCaller,
    body: { name: string; projectId: string | null; query: IssueFilter; shared: boolean },
  ): Promise<SavedFilterView> {
    if (body.projectId !== null) {
      const keys = await this.authz.keysAt(caller, { projectId: body.projectId })
      if (!keys.has('project.read')) {
        throw new NotFoundException()
      }
      if (body.shared && !keys.has(MANAGE)) {
        throw new ForbiddenException()
      }
    }
    if ((await this.repo.countOwned(caller.userId)) >= FILTERS_PER_OWNER_MAX) {
      throw conflict('filter_limit')
    }
    const query = await checkFilterQuery(this.values, body.projectId, body.query)
    const created = await this.repo.create({ ownerId: caller.userId, ...body, query })

    return toView(created, caller.userId)
  }

  /** Le propriétaire modifie le sien ; un filtre partagé se modifie aussi avec `project.settings.manage` sur son projet. */
  async update(
    caller: AuthzCaller,
    id: string,
    change: { name?: string; query?: IssueFilter; shared?: boolean },
  ): Promise<SavedFilterView> {
    const current = await this.mutable(caller, id)
    if (change.shared === true && current.projectId === null) {
      throw new BadRequestException('Requête invalide.')
    }
    if (change.shared === true && !current.shared && !(await this.manages(caller, current))) {
      throw new ForbiddenException()
    }
    const query =
      change.query === undefined
        ? undefined
        : await checkFilterQuery(this.values, current.projectId, change.query)
    const updated = await this.repo.update(id, {
      ...change,
      ...(query === undefined ? {} : { query }),
    })
    if (updated === null) {
      throw new NotFoundException()
    }

    return toView(updated, caller.userId)
  }

  async remove(caller: AuthzCaller, id: string): Promise<void> {
    await this.mutable(caller, id)
    if (!(await this.repo.remove(id))) {
      throw new NotFoundException()
    }
  }

  /** Le filtre visible de l'appelant s'il a le droit de le changer : 404 quand il ne le voit pas, 403 sinon. */
  private async mutable(caller: AuthzCaller, id: string): Promise<SavedFilterRow> {
    const readable = await this.authz.readableProjectIds(caller)
    const current = await this.repo.findVisible(caller.userId, readable, id)
    if (current === null) {
      throw new NotFoundException()
    }
    if (
      current.ownerId !== caller.userId &&
      !(current.shared && (await this.manages(caller, current)))
    ) {
      throw new ForbiddenException()
    }

    return current
  }

  private async manages(caller: AuthzCaller, filter: SavedFilterRow): Promise<boolean> {
    return (
      filter.projectId !== null &&
      (await this.authz.keysAt(caller, { projectId: filter.projectId })).has(MANAGE)
    )
  }
}
