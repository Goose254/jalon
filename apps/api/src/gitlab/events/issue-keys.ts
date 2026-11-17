// -- Imports bibliothèques --
import { parseIssueKey } from '@jalon/shared'

/** Une clé candidate : lettres puis chiffres, un tiret, un numéro, sans lettre ni chiffre collés de part et d'autre. */
const CANDIDATE = /(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9]{1,9})-([1-9][0-9]{0,8})(?![A-Za-z0-9])/g

/**
 * Les numéros de tickets du projet nommés dans ces textes (noms de branche, messages, titres). La casse ne compte pas :
 * le nom de branche proposé est en minuscules. Une clé d'un autre projet est ignorée.
 */
export const issueNumbersIn = (
  texts: readonly (string | null | undefined)[],
  projectKey: string,
): number[] => {
  const numbers = new Set<number>()
  for (const text of texts) {
    for (const match of (text ?? '').matchAll(CANDIDATE)) {
      const parsed = parseIssueKey(`${(match[1] as string).toUpperCase()}-${match[2] as string}`)
      if (parsed !== null && parsed.projectKey === projectKey) {
        numbers.add(parsed.number)
      }
    }
  }

  return [...numbers].sort((a, b) => a - b)
}
