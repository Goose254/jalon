// -- Imports bibliothèques --
import { useEffect, useState } from 'react'

/** Dernière entrée vue dans la fenêtre : vrai pour une touche, faux pour un pointeur. */
let lastInputWasKey: boolean = false
let tracking: boolean = false

/** Suit une seule fois, pour toute la fenêtre, si la dernière entrée venait du clavier ou du pointeur. */
const track = (): void => {
  if (tracking) {
    return
  }
  tracking = true
  window.addEventListener('keydown', (): void => void (lastInputWasKey = true), true)
  window.addEventListener('pointerdown', (): void => void (lastInputWasKey = false), true)
}

/**
 * Dit si l'élément donné (ou l'un de ses descendants) a pris le focus au clavier. `:focus-visible` ne suffit pas pour une
 * zone d'écriture : le navigateur la juge toujours « visible », même après un clic.
 */
export const useKeyboardFocus = (element: HTMLElement | null): boolean => {
  const [keyboard, setKeyboard] = useState<boolean>(false)

  useEffect((): (() => void) | undefined => {
    if (element === null) {
      return undefined
    }
    track()
    const enter = (): void => setKeyboard(lastInputWasKey)
    const leave = (event: FocusEvent): void => {
      if (!element.contains(event.relatedTarget as Node | null)) {
        setKeyboard(false)
      }
    }
    element.addEventListener('focusin', enter)
    element.addEventListener('focusout', leave)

    return (): void => {
      element.removeEventListener('focusin', enter)
      element.removeEventListener('focusout', leave)
    }
  }, [element])

  return keyboard
}
