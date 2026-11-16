// -- Imports bibliothèques --
import { useEffect, useState } from 'react'

// -- Imports internes --
import { FIRST_REVEAL_MS } from '@/theme/motion'

/**
 * Reste vrai le temps du premier affichage, puis passe à faux : la cascade d'apparition ne rejoue pas
 * quand les lignes changent ensuite (filtre, tri).
 */
export const useFirstReveal = (enabled: boolean): boolean => {
  const [active, setActive] = useState<boolean>(enabled)

  useEffect((): (() => void) => {
    const timer: ReturnType<typeof setTimeout> = setTimeout(
      (): void => setActive(false),
      FIRST_REVEAL_MS,
    )

    return (): void => clearTimeout(timer)
  }, [])

  return active
}
