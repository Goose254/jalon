// -- Imports bibliothèques --
import { useEffect, useRef } from 'react'

// -- Imports internes --
import { registerPageShortcut } from '@/components/ui/organisms/command/pageShortcuts'

/**
 * Inscrit un raccourci d'une touche le temps que le composant est monté ; `handler` nul laisse la touche sans effet.
 * La coque le déclenche selon ses règles : interrupteur des raccourcis, jamais pendant la frappe, dans une boîte de
 * dialogue ou un menu, avec une touche de modification, ni en deuxième touche d'une séquence `g`.
 */
export const usePageShortcut = (key: string, handler: (() => void) | null): void => {
  const latest = useRef<(() => void) | null>(handler)
  useEffect((): void => {
    latest.current = handler
  }, [handler])
  const active: boolean = handler !== null

  useEffect((): (() => void) | undefined => {
    if (!active) {
      return undefined
    }

    return registerPageShortcut(key, (): void => latest.current?.())
  }, [key, active])
}
