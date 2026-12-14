// -- Imports internes --
import { lowerText } from '@/utils/locale.utils'

/** Ramène un texte à des minuscules sans accents, pour comparer sans tenir compte de la casse ni des diacritiques. */
export const foldText = (text: string): string =>
  lowerText(text.normalize('NFD').replace(/[̀-ͯ]/g, ''))
