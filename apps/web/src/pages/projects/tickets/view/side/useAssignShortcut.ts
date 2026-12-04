// -- Imports bibliothèques --
import { useEffect, useRef } from 'react'

// -- Imports internes --
import { useDisplayStore } from '@/store/useDisplayStore'
import type { DisplayState } from '@/types/shell/display.types'
import { isTypingTarget } from '@/utils/typing.utils'

/**
 * Raccourci `i` de la fiche d'un ticket : assigne le ticket à la personne connectée. Suit les règles des raccourcis
 * d'une touche de la coque : coupé par l'interrupteur des raccourcis, jamais pendant la frappe, dans une boîte de
 * dialogue ou un menu, ni avec une touche de modification. `assign` nul laisse la touche sans effet.
 */
export const useAssignShortcut = (assign: (() => void) | null): void => {
  const enabled: boolean = useDisplayStore((state: DisplayState): boolean => state.shortcutsEnabled)
  const latest = useRef<(() => void) | null>(assign)
  useEffect((): void => {
    latest.current = assign
  }, [assign])

  useEffect((): (() => void) | undefined => {
    if (!enabled) {
      return undefined
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.key !== 'i' ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        isTypingTarget(event.target) ||
        latest.current === null
      ) {
        return
      }
      event.preventDefault()
      latest.current()
    }
    window.addEventListener('keydown', onKeyDown)

    return (): void => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
