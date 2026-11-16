// -- Imports internes --
import type { PasswordStrengthLevel } from '@/components/ui/molecules/types/security.types'

/** Longueur à partir de laquelle un mot de passe est jugé correct. */
const ACCEPTABLE_LENGTH: number = 12
/** Longueur à partir de laquelle un mot de passe est jugé bon. */
const GOOD_LENGTH: number = 16
/** Longueur à partir de laquelle un mot de passe est jugé excellent. */
const EXCELLENT_LENGTH: number = 24
/** Nombre minimal de caractères distincts : en dessous, la longueur est trompeuse. */
const MIN_DISTINCT: number = 6

/**
 * Estime la force d'un mot de passe, pour guider la saisie seulement : la longueur compte d'abord, une
 * répétition de quelques caractères la neutralise. Le contrôle réel est celui du serveur.
 */
export const getPasswordStrength = (password: string): PasswordStrengthLevel => {
  if (password === '') {
    return 0
  }
  if (password.length < ACCEPTABLE_LENGTH || new Set(password).size < MIN_DISTINCT) {
    return 1
  }
  if (password.length < GOOD_LENGTH) {
    return 2
  }

  return password.length < EXCELLENT_LENGTH ? 3 : 4
}
