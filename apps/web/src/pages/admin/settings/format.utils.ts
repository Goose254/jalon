// -- Imports bibliothèques --
import type { EnvironmentItem } from '@jalon/shared'

// -- Imports internes --
import i18n from '@/i18n'
import { byLocale } from '@/utils/locale.utils'

const SECOND_MS: number = 1000
const MINUTE_MS: number = 60 * SECOND_MS
const HOUR_MS: number = 60 * MINUTE_MS

const KIB: number = 1024
const MIB: number = 1024 * KIB

const number: () => Intl.NumberFormat = byLocale(
  (locale: string): Intl.NumberFormat => new Intl.NumberFormat(locale),
)

/** Durée lisible : « 2 h », « 15 min », « 3 s » ou des millisecondes sous la seconde. */
export const formatDuration = (ms: number): string => {
  if (ms >= HOUR_MS && ms % HOUR_MS === 0) {
    return `${number().format(ms / HOUR_MS)} h`
  }
  if (ms >= MINUTE_MS && ms % MINUTE_MS === 0) {
    return `${number().format(ms / MINUTE_MS)} min`
  }
  if (ms >= SECOND_MS && ms % SECOND_MS === 0) {
    return `${number().format(ms / SECOND_MS)} s`
  }

  return `${number().format(ms)} ms`
}

/** Taille lisible en Mio ou Kio. */
export const formatBytes = (bytes: number): string =>
  bytes >= MIB
    ? i18n.t('units.mebibyte', { value: number().format(Math.round((bytes / MIB) * 10) / 10) })
    : i18n.t('units.kibibyte', { value: number().format(Math.round((bytes / KIB) * 10) / 10) })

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
      : number().format(value)
}
