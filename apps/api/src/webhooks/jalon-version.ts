// -- Imports bibliothèques --
import { readFileSync } from 'node:fs'

const read = (): string => {
  try {
    const parsed: unknown = JSON.parse(
      readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
    )
    if (typeof parsed === 'object' && parsed !== null && 'version' in parsed) {
      return typeof parsed.version === 'string' ? parsed.version : '0'
    }
  } catch {
    // Pas de package.json à côté du code : version inconnue.
  }

  return '0'
}

/** Version de l'application, pour l'en-tête `User-Agent` des webhooks. */
export const JALON_VERSION = read()
