/*
 * La palette nommée commune : l'icône d'une page ou d'un dossier, et le début de la palette des epics (`EPIC_COLORS`).
 * Des noms seulement ; le serveur valide contre cette liste et l'interface associe chaque nom à un couple de jetons du
 * thème (texte et fond teinté).
 */

/** Les noms de couleurs, dans l'ordre où les sélecteurs les proposent. */
export const TONE_COLORS = ['accent', 'info', 'ok', 'warn', 'danger', 'neutral'] as const

export type ToneColor = (typeof TONE_COLORS)[number]

export const isToneColor = (value: unknown): value is ToneColor =>
  typeof value === 'string' && (TONE_COLORS as readonly string[]).includes(value)
