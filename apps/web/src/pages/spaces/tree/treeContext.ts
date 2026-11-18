// -- Imports bibliothèques --
import { createContext, useContext } from 'react'

// -- Imports internes --
import type { TreeContextValue } from '@/pages/spaces/tree/tree.types'

/** Ce que l'arbre partage avec ses lignes : l'espace, les données, la page courante, les actions. */
export const TreeContext = createContext<TreeContextValue | null>(null)

/** Lit le contexte de l'arbre ; une ligne hors du panneau est une erreur de programmation. */
export const useTreeContext = (): TreeContextValue => {
  const value: TreeContextValue | null = useContext(TreeContext)
  if (value === null) {
    throw new Error('TreeContext absent')
  }

  return value
}
