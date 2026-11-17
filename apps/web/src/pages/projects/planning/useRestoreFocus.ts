// -- Imports bibliothèques --
import { useEffect } from 'react'

// -- Imports internes --
import { pendingFocus } from '@/pages/projects/planning/focusRequest'

/**
 * Rend le focus au contrôle demandé pour ce ticket après chaque rendu tant que la demande vit. Sans le contrôle
 * demandé (absent ou inactif), la poignée le reçoit.
 */
export const useRestoreFocus = (id: string): void => {
  useEffect((): void => {
    const control: string | null = pendingFocus(id)
    if (control === null) {
      return
    }
    const target: HTMLElement | null = document.getElementById(
      control === 'handle' ? `handle-${id}` : `rowact-${id}-${control}`,
    )
    const usable: boolean = target !== null && !(target as HTMLButtonElement).disabled
    ;(usable ? target : document.getElementById(`handle-${id}`))?.focus()
  })
}
