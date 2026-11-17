// -- Imports bibliothèques --
import { useState } from 'react'

// -- Imports internes --
import type { DialogTarget } from '@/pages/projects/settings/shared/shared.types'

/**
 * État d'une boîte de dialogue ouverte sur un élément. L'élément reste en place à la fermeture : la boîte
 * garde son contenu jusqu'au bout et Mantine peut rendre le focus au bouton qui l'a ouverte.
 */
export const useDialogTarget = <Item>(): DialogTarget<Item> => {
  const [item, setItem] = useState<Item | null>(null)
  const [opened, setOpened] = useState<boolean>(false)

  return {
    item,
    opened,
    open: (next?: Item): void => {
      setItem(next ?? null)
      setOpened(true)
    },
    close: (): void => setOpened(false),
  }
}
