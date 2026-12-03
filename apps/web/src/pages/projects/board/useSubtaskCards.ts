// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'

const KEY_PREFIX: string = 'jalon.board.subtaskCards.'

const read = (key: string): boolean => {
  try {
    return window.localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

/**
 * Montrer les sous-tâches comme des cartes du tableau : un choix par personne, gardé dans le navigateur. Sans lui, les
 * sous-tâches ne se voient que dans l'avancement de la carte de leur parent.
 */
export const useSubtaskCards = (): { on: boolean; set: (on: boolean) => void } => {
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? '')
  const key: string = `${KEY_PREFIX}${userId}`
  const [on, setOn] = useState<boolean>((): boolean => read(key))

  return {
    on,
    set: (next: boolean): void => {
      setOn(next)
      try {
        window.localStorage.setItem(key, String(next))
      } catch {
        // Sans stockage, le choix ne dure que le temps de la page.
      }
    },
  }
}
