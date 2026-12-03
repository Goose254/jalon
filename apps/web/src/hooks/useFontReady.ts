// -- Imports bibliothèques --
import { useEffect, useState } from 'react'

/** Délai au bout duquel le texte se montre quand même, dans la police de repli. */
const FONT_WAIT_MS: number = 1200

/**
 * Dit quand la police demandée est prête pour le texte donné. Sert au premier écran : le texte attend sa police au lieu
 * de s'afficher dans la police de repli puis de changer. Sans l'interface des polices du navigateur, il est prêt d'emblée.
 */
export const useFontReady = (font: string, text: string): boolean => {
  const supported: boolean = typeof document !== 'undefined' && 'fonts' in document
  const [ready, setReady] = useState<boolean>(
    (): boolean => !supported || document.fonts.check(font, text),
  )

  useEffect((): (() => void) | undefined => {
    if (ready) {
      return undefined
    }
    let live: boolean = true
    const show = (): void => {
      if (live) {
        setReady(true)
      }
    }
    const timer: number = window.setTimeout(show, FONT_WAIT_MS)
    void document.fonts.load(font, text).then(show, show)

    return (): void => {
      live = false
      window.clearTimeout(timer)
    }
  }, [font, text, ready])

  return ready
}
