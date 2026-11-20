// -- Imports bibliothèques --
import type { EnvironmentItem } from '@jalon/shared'

const LOCALE: string = 'fr-FR'

const SECOND_MS: number = 1000
const MINUTE_MS: number = 60 * SECOND_MS
const HOUR_MS: number = 60 * MINUTE_MS

const KIB: number = 1024
const MIB: number = 1024 * KIB

const NUMBER: Intl.NumberFormat = new Intl.NumberFormat(LOCALE)

/** Durée lisible : « 2 h », « 15 min », « 3 s » ou des millisecondes sous la seconde. */
export const formatDuration = (ms: number): string => {
  if (ms >= HOUR_MS && ms % HOUR_MS === 0) {
    return `${NUMBER.format(ms / HOUR_MS)} h`
  }
  if (ms >= MINUTE_MS && ms % MINUTE_MS === 0) {
    return `${NUMBER.format(ms / MINUTE_MS)} min`
  }
  if (ms >= SECOND_MS && ms % SECOND_MS === 0) {
    return `${NUMBER.format(ms / SECOND_MS)} s`
  }

  return `${NUMBER.format(ms)} ms`
}

/** Taille lisible en Mio ou Kio. */
export const formatBytes = (bytes: number): string =>
  bytes >= MIB
    ? `${NUMBER.format(Math.round((bytes / MIB) * 10) / 10)} Mio`
    : `${NUMBER.format(Math.round((bytes / KIB) * 10) / 10)} Kio`

/** Valeur d'une ligne de l'environnement, selon son unité. */
export const formatItem = (item: EnvironmentItem): string => {
  const value: number = Number(item.value)
  if (item.unit === 'text' || Number.isNaN(value)) {
    return item.value
  }

  return item.unit === 'ms'
    ? formatDuration(value)
    : item.unit === 'bytes'
      ? formatBytes(value)
      : NUMBER.format(value)
}
