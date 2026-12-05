// -- Imports bibliothèques --
import { useEffect, useRef } from 'react'

// -- Imports internes --
import { pageShortcut } from '@/components/ui/organisms/command/pageShortcuts'
import { SEQUENCE_TIMEOUT_MS } from '@/components/ui/organisms/command/shortcuts.constants'
import { isTypingTarget } from '@/utils/typing.utils'

/** Ce que les raccourcis déclenchent. */
export type ShortcutActions = {
  openPalette: () => void
  openHelp: () => void
  create: () => void
  goHome: () => void
  goProjects: () => void
  goMine: () => void
}

/** Séquences « g puis x » : la deuxième touche donne l'action. */
const SEQUENCES: Record<string, keyof ShortcutActions> = {
  a: 'goHome',
  p: 'goProjects',
  t: 'goMine',
}

const hasModifier = (event: KeyboardEvent): boolean =>
  event.ctrlKey || event.metaKey || event.altKey

/**
 * Raccourcis clavier de la coque. Ctrl ou Cmd + K ouvre la palette où que soit le focus, sauf dans un éditeur de texte
 * riche. Les raccourcis d'une touche (`g` puis `a`, `p` ou `t`, `c`, `?`, et ceux que la page inscrit) ne se
 * déclenchent jamais pendant la frappe dans un champ ou un éditeur, ni dans une boîte de dialogue ou un menu, ni avec
 * une touche de modification ; `enabled` faux les coupe, Ctrl+K reste actif. La touche qui suit `g` appartient à la
 * séquence : elle ne déclenche jamais un raccourci d'une touche.
 */
export const useShortcuts = (actions: ShortcutActions, enabled: boolean): void => {
  const latest = useRef<ShortcutActions>(actions)
  const pending = useRef<number | null>(null)
  useEffect((): void => {
    latest.current = actions
  }, [actions])

  useEffect((): (() => void) => {
    const clear = (): void => {
      if (pending.current !== null) {
        window.clearTimeout(pending.current)
        pending.current = null
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) {
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
        const target = event.target
        if (target instanceof HTMLElement && target.closest('.ProseMirror') !== null) {
          return
        }
        event.preventDefault()
        clear()
        latest.current.openPalette()

        return
      }
      if (!enabled || hasModifier(event) || isTypingTarget(event.target)) {
        clear()

        return
      }
      if (pending.current !== null) {
        clear()
        const action: keyof ShortcutActions | undefined = SEQUENCES[event.key.toLowerCase()]
        if (action !== undefined) {
          event.preventDefault()
          latest.current[action]()
        }

        return
      }
      if (event.key === 'g') {
        pending.current = window.setTimeout(clear, SEQUENCE_TIMEOUT_MS)

        return
      }
      if (event.key === 'c') {
        event.preventDefault()
        latest.current.create()
      } else if (event.key === '?') {
        event.preventDefault()
        latest.current.openHelp()
      } else {
        const page: (() => void) | undefined = pageShortcut(event.key)
        if (page !== undefined) {
          event.preventDefault()
          page()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return (): void => {
      clear()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [enabled])
}
