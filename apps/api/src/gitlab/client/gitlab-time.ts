// -- Imports bibliothèques --
import { z } from 'zod'

/** Ancienne forme des dates d'une charge de webhook : `2016-08-12 15:23:28 UTC`. */
const LEGACY_TIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/

/** Date d'un champ de GitLab, en ISO 8601 ou dans l'ancienne forme ; `null` quand le texte n'en est pas une. */
export const parseGitlabTime = (value: string): Date | null => {
  const legacy = LEGACY_TIME.exec(value)
  const date = new Date(legacy === null ? value : `${legacy[1]}T${legacy[2]}Z`)

  return Number.isNaN(date.getTime()) ? null : date
}

/** Champ date de GitLab, rendu en `Date`. */
export const gitlabTime = z.string().transform((value, context) => {
  const date = parseGitlabTime(value)
  if (date === null) {
    context.addIssue({ code: 'custom', message: 'date' })

    return z.NEVER
  }

  return date
})
