// -- Imports internes --
import type { IssueSuggestion } from '@/components/ui/organisms/types/editor.types'
import { fetchIssues } from '@/services/issues/issues.service'
import type { Issue } from '@/types/issues/issues.types'

/** Recherche de tickets par titre pour la saisie de `#` : une page courte, sans mise en cache. */
export const useIssueSearch =
  (projectId: string): ((query: string) => Promise<IssueSuggestion[]>) =>
  async (query: string): Promise<IssueSuggestion[]> => {
    try {
      const page = await fetchIssues(projectId, { q: query }, null)

      return page.issues.map((issue: Issue): IssueSuggestion => ({
        key: issue.key,
        title: issue.title,
      }))
    } catch {
      return []
    }
  }
