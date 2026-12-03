// -- Imports internes --
import type { AutomationSource } from '@/types/gitlab/gitlab.types'
import type { HistoryChange } from '@/types/issues/issues.types'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/**
 * Origine d'un changement de statut fait par une règle GitLab : sans auteur, avec `source.system === 'gitlab'`
 * dans la valeur d'après. Nul pour tout autre changement, et pour une source dont la demande de fusion est illisible.
 */
export const automationSourceOf = (change: HistoryChange): AutomationSource | null => {
  if (change.actor !== null || change.field !== 'status' || !isObject(change.after)) {
    return null
  }
  const source: unknown = change.after['source']
  if (!isObject(source) || source['system'] !== 'gitlab' || !isObject(source['mergeRequest'])) {
    return null
  }
  const { iid, title, url, repository } = source['mergeRequest']
  if (typeof iid !== 'number' || typeof title !== 'string' || typeof repository !== 'string') {
    return null
  }

  return {
    iid,
    title,
    repository,
    url: typeof url === 'string' ? url : null,
    wipLimitExceeded: change.after['wipLimitExceeded'] === true,
  }
}
