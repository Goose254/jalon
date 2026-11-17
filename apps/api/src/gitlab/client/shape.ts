// -- Imports bibliothèques --
import { Logger } from '@nestjs/common'
import type { ZodType } from 'zod'

// -- Imports internes --
import { GitlabShapeError } from './gitlab-errors.js'

const logger = new Logger('GitlabShape')

/** Chemins des champs fautifs d'une erreur Zod : jamais une valeur. */
export const issuePaths = (issues: readonly { path: PropertyKey[] }[]): string[] => [
  ...new Set(issues.map((issue) => issue.path.map(String).join('.') || '(root)')),
]

/**
 * Valide une réponse ou une charge de GitLab. Un champ inattendu est toléré ; une forme fautive est journalisée par
 * chemin de champ, sans valeur, et lève une `GitlabShapeError`.
 */
export const parseShape = <T>(schema: ZodType<T>, value: unknown, label: string): T => {
  const result = schema.safeParse(value)
  if (result.success) {
    return result.data
  }
  const paths = issuePaths(result.error.issues)
  logger.warn(`Unexpected shape on ${label}: ${paths.join(', ')}`)

  throw new GitlabShapeError(label, paths)
}
