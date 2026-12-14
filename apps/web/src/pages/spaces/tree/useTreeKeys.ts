// -- Imports internes --
import { useRef, type KeyboardEvent } from 'react'

import { lowerText } from '@/utils/locale.utils'

// -- Imports bibliothèques --

/** Durée sans frappe après laquelle la recherche au clavier repart de zéro, en millisecondes. */
const TYPE_AHEAD_MS: number = 600

/** Les liens d'arbre visibles du conteneur, dans l'ordre d'affichage. */
const linksOf = (root: HTMLElement): HTMLElement[] => [
  ...root.querySelectorAll<HTMLElement>('[data-tree-link]'),
]

/** L'élément d'arbre qui contient ce lien. */
const itemOf = (link: HTMLElement): HTMLElement | null =>
  link.closest<HTMLElement>('[role="treeitem"]')

/**
 * Clavier d'un arbre : haut et bas parcourent les éléments visibles, droite déplie ou descend dans le premier enfant,
 * gauche replie ou remonte au parent, Début et Fin vont aux extrémités, et une frappe de lettres va au prochain
 * titre qui commence par elles. Le focus reste sur le lien de la ligne ; `toggle` déplie ou replie un élément.
 */
export const useTreeKeys = (
  toggle: (pageId: string) => void,
  expandedOf: (link: HTMLElement) => boolean | undefined,
  idOf: (link: HTMLElement) => string | null,
): ((event: KeyboardEvent<HTMLElement>) => void) => {
  const typed = useRef<{ text: string; at: number }>({ text: '', at: 0 })

  return (event: KeyboardEvent<HTMLElement>): void => {
    const target: HTMLElement = event.target as HTMLElement
    if (target.closest('[data-tree-link]') === null || event.ctrlKey || event.metaKey) {
      return
    }
    const links: HTMLElement[] = linksOf(event.currentTarget)
    const link: HTMLElement = target.closest<HTMLElement>('[data-tree-link]') as HTMLElement
    const index: number = links.indexOf(link)
    const go = (next: HTMLElement | undefined): void => {
      if (next !== undefined) {
        event.preventDefault()
        next.focus()
      }
    }

    switch (event.key) {
      case 'ArrowDown':
        go(links[index + 1])
        break
      case 'ArrowUp':
        go(links[index - 1])
        break
      case 'Home':
        go(links[0])
        break
      case 'End':
        go(links[links.length - 1])
        break
      case 'ArrowRight': {
        const open: boolean | undefined = expandedOf(link)
        const id: string | null = idOf(link)
        if (open === false && id !== null) {
          event.preventDefault()
          toggle(id)
        } else if (open === true) {
          go(links[index + 1])
        }
        break
      }
      case 'ArrowLeft': {
        const open: boolean | undefined = expandedOf(link)
        const id: string | null = idOf(link)
        if (open === true && id !== null) {
          event.preventDefault()
          toggle(id)
        } else {
          const parent: HTMLElement | null | undefined =
            itemOf(link)?.parentElement?.closest<HTMLElement>('[role="treeitem"]')
          go(parent?.querySelector<HTMLElement>('[data-tree-link]') ?? undefined)
        }
        break
      }
      default: {
        if (event.key.length !== 1 || event.altKey) {
          return
        }
        const now: number = Date.now()
        const text: string =
          (now - typed.current.at > TYPE_AHEAD_MS ? '' : typed.current.text) + lowerText(event.key)
        typed.current = { text, at: now }
        const ordered: HTMLElement[] = [...links.slice(index + 1), ...links.slice(0, index + 1)]
        go(
          ordered.find((candidate: HTMLElement): boolean =>
            lowerText((candidate.textContent ?? '').trim()).startsWith(text),
          ),
        )
      }
    }
  }
}
