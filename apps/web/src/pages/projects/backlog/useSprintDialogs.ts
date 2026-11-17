// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import type {
  SprintDialogsState,
  SprintDialogState,
} from '@/pages/projects/backlog/sprints/sprints.types'

/**
 * Fenêtre de sprint ouverte. Le dernier état reste en place à la fermeture : la fenêtre garde son contenu jusqu'au
 * bout et Mantine peut rendre le focus au bouton qui l'a ouverte.
 */
export const useSprintDialogs = (): SprintDialogsState => {
  const [current, setCurrent] = useState<SprintDialogState | null>(null)
  const [opened, setOpened] = useState<boolean>(false)

  return {
    current,
    opened,
    open: (state: SprintDialogState): void => {
      setCurrent(state)
      setOpened(true)
    },
    close: (): void => setOpened(false),
  }
}
