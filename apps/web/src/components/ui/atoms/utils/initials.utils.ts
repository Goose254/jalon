// -- Imports internes --
import { formatLocale } from '@/utils/locale.utils'

/** Initiales d'un nom : première lettre des deux premiers mots, en majuscules. */
export const getInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter((part: string): boolean => part.length > 0)
    .slice(0, 2)
    .map((part: string): string => part.charAt(0).toLocaleUpperCase(formatLocale()))
    .join('')
