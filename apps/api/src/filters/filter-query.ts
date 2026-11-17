// -- Imports bibliothèques --
import { BadRequestException } from '@nestjs/common'

// -- Imports internes --
import type { CustomValuesService } from '../fields/custom-values.service.js'
import { customAsQuery } from '../issues/issue-filter.js'
import type { IssueFilter } from '../issues/issue-filter.js'

/**
 * Juge le filtre d'un filtre enregistré comme la liste le fait : un filtre de projet ne porte pas `project` et ses
 * champs personnalisés sont ceux du projet ; un filtre sur tous les projets ne porte pas de champs personnalisés.
 */
export const checkFilterQuery = async (
  values: CustomValuesService,
  projectId: string | null,
  query: IssueFilter,
): Promise<IssueFilter> => {
  if (projectId === null ? query.cf !== undefined : query.project !== undefined) {
    throw new BadRequestException('Requête invalide.')
  }
  if (projectId !== null) {
    await values.filters(projectId, customAsQuery(query))
  }

  return query
}
