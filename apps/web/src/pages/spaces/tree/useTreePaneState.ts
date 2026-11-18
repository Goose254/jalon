// -- Imports bibliothèques --
import { useCallback, useState } from 'react'

// -- Imports internes --
import type { TreePaneState, UseTreePaneState } from '@/pages/spaces/tree/treePane.types'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'

/** Largeur de départ, minimale et maximale du panneau de l'arbre, en pixels. */
export const TREE_WIDTH_DEFAULT: number = 300
export const TREE_WIDTH_MIN: number = 200
export const TREE_WIDTH_MAX: number = 560

const storageKey = (userId: string): string => `jalon.spaces.tree.${userId}`

const clamp = (width: number): number => Math.min(TREE_WIDTH_MAX, Math.max(TREE_WIDTH_MIN, width))

/** Lit l'état gardé ; un stockage absent ou une valeur illisible redonnent l'état de départ. */
const readState = (userId: string): TreePaneState => {
  try {
    const raw: string | null = window.localStorage.getItem(storageKey(userId))
    const parsed: Partial<TreePaneState> =
      raw === null ? {} : (JSON.parse(raw) as Partial<TreePaneState>)

    return {
      collapsed: parsed.collapsed === true,
      width: typeof parsed.width === 'number' ? clamp(parsed.width) : TREE_WIDTH_DEFAULT,
    }
  } catch {
    return { collapsed: false, width: TREE_WIDTH_DEFAULT }
  }
}

const writeState = (userId: string, state: TreePaneState): void => {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(state))
  } catch {
    // Un stockage refusé ne gêne que la mémoire de la préférence.
  }
}

/** Largeur et repli du panneau de l'arbre, gardés par personne dans le stockage du navigateur. */
export const useTreePaneState = (): UseTreePaneState => {
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? 'anonymous')
  const [state, setState] = useState<TreePaneState>((): TreePaneState => readState(userId))

  const update = useCallback(
    (change: Partial<TreePaneState>): void =>
      setState((current: TreePaneState): TreePaneState => {
        const next: TreePaneState = {
          ...current,
          ...change,
          width: clamp(change.width ?? current.width),
        }
        writeState(userId, next)

        return next
      }),
    [userId],
  )

  return {
    ...state,
    setWidth: (width: number): void => update({ width }),
    toggle: (): void => update({ collapsed: !state.collapsed }),
  }
}
