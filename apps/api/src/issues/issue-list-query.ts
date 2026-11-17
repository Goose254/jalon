// -- Imports bibliothèques --
import { BadRequestException } from '@nestjs/common'

// -- Imports internes --
import { decodeIssueCursor } from './issue-cursor.js'
import { customAsQuery, filterFromQuery, issueFilterSchema } from './issue-filter.js'
import { listPagingQuery } from './issue.schemas.js'
import type { ListQuery } from './issue.types.js'
import { parseBody } from '../auth/request-context.js'
import type { CustomValuesService } from '../fields/custom-values.service.js'

const invalid = (): BadRequestException => new BadRequestException('Requête invalide.')

/**
 * La requête d'une liste de tickets, jugée en entier : filtres, tri, curseur et limite. `projectId` désigne la liste
 * d'un projet, `null` la liste sur tous les projets lisibles, qui prend `project` mais pas les champs personnalisés
 * (leurs clés varient d'un projet à l'autre). Tout paramètre inconnu ou invalide est une 400.
 */
export const parseListQuery = async (
  raw: unknown,
  userId: string,
  values: CustomValuesService,
  projectId: string | null,
): Promise<ListQuery> => {
  const query = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const { cursor, limit } = parseBody(listPagingQuery, query)
  const filter = parseBody(issueFilterSchema, filterFromQuery(query))
  if (projectId === null ? filter.cf !== undefined : filter.project !== undefined) {
    throw invalid()
  }
  const sort = filter.sort ?? (projectId === null ? 'created' : 'number')
  const order = filter.order ?? 'desc'
  const after = cursor === undefined ? undefined : decodeIssueCursor(cursor, sort, order)
  if (after === null) {
    throw invalid()
  }

  return {
    filter,
    custom: projectId === null ? [] : await values.filters(projectId, customAsQuery(filter)),
    userId,
    sort,
    order,
    limit,
    ...(after === undefined ? {} : { after }),
  }
}
