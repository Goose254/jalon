// -- Imports bibliothèques --
import { useEffect, useState } from 'react'

// -- Imports internes --
import { NAV_MOVE_MS } from '@/theme/motion'

/**
 * Vrai pendant que la navigation latérale se replie ou s'ouvre, et seulement alors : la colonne ne glisse que sur ce
 * geste, pas au chargement ni pendant qu'on tire la poignée de largeur.
 */
export const useNavMotion = (collapsed: boolean): boolean => {
  const [seen, setSeen] = useState<boolean>(collapsed)
  const [moving, setMoving] = useState<boolean>(false)
  if (seen !== collapsed) {
    setSeen(collapsed)
    setMoving(true)
  }

  useEffect((): (() => void) | undefined => {
    if (!moving) {
      return undefined
    }
    const timer: number = window.setTimeout((): void => setMoving(false), NAV_MOVE_MS)

    return (): void => window.clearTimeout(timer)
  }, [moving, collapsed])

  return moving
}
