// -- Imports internes --
import i18n from '@/i18n'
import { byLocale } from '@/utils/locale.utils'

const KIB: number = 1024

const sizeFormat: () => Intl.NumberFormat = byLocale(
  (locale: string): Intl.NumberFormat =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
)

/** Taille d'un fichier en toutes lettres courtes : « 512 o », « 3,4 Ko », « 12 Mo ». */
export const formatFileSize = (bytes: number): string => {
  if (bytes < KIB) {
    return i18n.t('units.byte', { value: bytes })
  }
  if (bytes < KIB * KIB) {
    return i18n.t('units.kilobyte', { value: sizeFormat().format(bytes / KIB) })
  }
  if (bytes < KIB * KIB * KIB) {
    return i18n.t('units.megabyte', { value: sizeFormat().format(bytes / (KIB * KIB)) })
  }

  return i18n.t('units.gigabyte', { value: sizeFormat().format(bytes / (KIB * KIB * KIB)) })
}
