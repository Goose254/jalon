// -- Imports bibliothèques --
import { parseTicketReference } from '@jalon/shared'

// -- Imports internes --
import type { IssueSuggestion } from '@/components/ui/organisms/types/editor.types'
import { fetchIssues } from '@/services/issues/issues.service'
import type { Issue } from '@/types/issues/issues.types'

/**
 * Recherche de tickets par titre ou par numéro pour la saisie de `#` : une page courte, sans mise en cache. Un numéro
 * saisi (`12`, `#12`) place le ticket qui le porte en tête.
 */
export const useIssueSearch =
  (projectId: string): ((query: string) => Promise<IssueSuggestion[]>) =>
  async (query: string): Promise<IssueSuggestion[]> => {
    try {
      const page = await fetchIssues(projectId, { q: query }, null)
      const number: number | undefined = parseTicketReference(query)?.number
      const exact: Issue[] = page.issues.filter((issue: Issue): boolean => issue.number === number)
      const rest: Issue[] = page.issues.filter((issue: Issue): boolean => issue.number !== number)

      return [...exact, ...rest].map((issue: Issue): IssueSuggestion => ({
        key: issue.key,
        title: issue.title,
      }))
    } catch {
      return []
    }
  }
