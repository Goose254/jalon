/*
 * Forme d'une clé de projet : 2 à 10 caractères, majuscules et chiffres, la première est une lettre.
 */

export const PROJECT_KEY_PATTERN = /^[A-Z][A-Z0-9]{1,9}$/

/** Indique si la valeur est une clé de projet bien formée. */
export const isProjectKey = (value: unknown): value is string =>
  typeof value === 'string' && PROJECT_KEY_PATTERN.test(value)
