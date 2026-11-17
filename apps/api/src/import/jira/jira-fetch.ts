// -- Imports internes --
import type { JiraClient } from './jira-client.js'
import type { JiraProject } from './jira-schemas.js'
import type { ImportIssue } from './jira-types.js'
import { mapIssue } from './map-issue.js'
import type { MapEnv } from './map-issue.js'

/**
 * Lit tous les tickets d'un projet avec leurs commentaires, leur journal et leurs observateurs, et les met à la forme
 * de l'import. `progress` reçoit le nombre de tickets lus ; rien du contenu n'en sort.
 */
export const fetchIssues = async (
  client: JiraClient,
  project: JiraProject,
  env: MapEnv,
  progress: (read: number) => void,
): Promise<ImportIssue[]> => {
  const issues: ImportIssue[] = []
  for await (const page of client.issues(project.key)) {
    for (const raw of page) {
      const comments = await client.comments(raw.key)
      const history = await client.changelog(raw.key)
      const watchers = await client.watchers(raw.key)
      issues.push(mapIssue(raw, { comments, history, watchers }, env))
    }
    progress(issues.length)
  }

  return issues.sort((a, b) => a.number - b.number)
}
