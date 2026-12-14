// -- Imports bibliothèques --
import { isValidPoints } from '@jalon/shared'

// -- Imports internes --
import type { PointsInput } from '@/pages/projects/tickets/shared/planning.types'
import { byLocale } from '@/utils/locale.utils'

/** Écriture saisie des points : trois chiffres au plus, une décimale au plus, virgule ou point. */
const POINTS_PATTERN: RegExp = /^\d{1,3}([.,]\d)?$/

/** Lit les points saisis : vide pour « non estimé », sinon un nombre de 0 à 999 avec une décimale au plus. */
export const parsePoints = (text: string): PointsInput => {
  const trimmed: string = text.trim()
  if (trimmed === '') {
    return { valid: true, value: null }
  }
  if (!POINTS_PATTERN.test(trimmed)) {
    return { valid: false, value: null }
  }
  const value: number = Number(trimmed.replace(',', '.'))

  return isValidPoints(value) ? { valid: true, value } : { valid: false, value: null }
}

const pointsFormat: () => Intl.NumberFormat = byLocale(
  (locale: string): Intl.NumberFormat =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
)

/** Points écrits dans la langue affichée, sans décimale inutile : « 2,5 » mais « 3 ». */
export const formatPoints = (value: number): string => pointsFormat().format(value)

/** Texte d'un champ de saisie pour des points connus. */
export const pointsToInput = (value: number | null): string =>
  value === null ? '' : String(value).replace('.', ',')
