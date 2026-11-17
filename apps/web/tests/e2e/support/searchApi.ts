import type { Page, Route } from '@playwright/test'

import type { MockIssue } from '@tests/e2e/support/ticketsData'

/** Ce que le faux serveur de recherche retient. */
export type SearchApiState = {
  /** Paramètres reçus à chaque recherche, dans l'ordre */
  requests: { q: string; project: string[] }[]
}

type Range = { start: number; end: number }

const matchesOf = (text: string, needle: string): Range[] => {
  const ranges: Range[] = []
  let from = 0
  const lower = text.toLowerCase()
  for (let index = lower.indexOf(needle, from); index !== -1; index = lower.indexOf(needle, from)) {
    ranges.push({ start: index, end: index + needle.length })
    from = index + needle.length
  }

  return ranges
}

/**
 * Installe une recherche simulée : le titre, la description en texte brut et les étiquettes des tickets donnés,
 * une clé de ticket exacte en tête, au plus cinquante résultats ; `project` limite aux projets donnés.
 */
export const installSearchApi = async (
  page: Page,
  issues: MockIssue[],
): Promise<SearchApiState> => {
  const state: SearchApiState = { requests: [] }

  await page.route(
    (url: URL) => url.pathname === '/api/search',
    async (route: Route) => {
      const url = new URL(route.request().url())
      const q = (url.searchParams.get('q') ?? '').trim()
      const projects = url.searchParams.getAll('project')
      if (q.length < 2) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ statusCode: 400, message: 'Requête invalide.' }),
        })
      }
      state.requests.push({ q, project: projects })
      const needle = q.toLowerCase()
      const hits = issues
        .filter((issue) => projects.length === 0 || projects.includes(issue.projectId))
        .map((issue) => {
          const body =
            issue.description === null
              ? ''
              : issue.description.content
                  .flatMap((block) => (block as { content?: { text?: string }[] }).content ?? [])
                  .map((node) => node.text ?? '')
                  .join(' ')
          const titleMatches = matchesOf(issue.title, needle)
          const excerptMatches = matchesOf(body, needle)

          return {
            issue,
            titleMatches,
            body,
            excerptMatches,
            exact: issue.key.toLowerCase() === needle,
          }
        })
        .filter((hit) => hit.exact || hit.titleMatches.length > 0 || hit.excerptMatches.length > 0)
        .sort((a, b) => Number(b.exact) - Number(a.exact))
        .slice(0, 50)

      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: hits.map((hit) => ({
            key: hit.issue.key,
            number: hit.issue.number,
            projectId: hit.issue.projectId,
            title: hit.issue.title,
            titleMatches: hit.titleMatches,
            status: { name: hit.issue.status.name, category: hit.issue.status.category },
            excerpt:
              hit.excerptMatches.length > 0
                ? { text: hit.body, matches: hit.excerptMatches }
                : null,
          })),
        }),
      })
    },
  )

  return state
}
