// -- Imports bibliothèques --
import { useLayoutEffect, useState } from 'react'

// -- Imports internes --
import type { SearchCollapseOptions } from '@/hooks/types'

/** Marge, en pixels, dont le fil doit tenir en deçà de la place libre pour que le champ se déplie de nouveau. */
const EXPAND_MARGIN: number = 24

/** Valeur en pixels d'une variable CSS de longueur, même exprimée en `calc` : mesurée sur une sonde posée dans la barre. */
const variablePixels = (bar: HTMLElement, name: string): number => {
  const probe: HTMLElement = document.createElement('span')
  probe.style.cssText = `position:absolute;visibility:hidden;width:var(${name});height:0`
  bar.append(probe)
  const width: number = probe.getBoundingClientRect().width
  probe.remove()

  return width
}

/** Largeur du fil d'Ariane entier : chaque entrée à son contenu, au plus à sa largeur maximale, et les espaces. */
const crumbsWidth = (crumbs: HTMLElement): number => {
  const list: HTMLElement | null = crumbs.querySelector<HTMLElement>('ol')
  if (list === null) {
    return 0
  }
  const items: HTMLElement[] = Array.from(list.children) as HTMLElement[]
  const gap: number = parseFloat(getComputedStyle(list).columnGap) || 0
  const widths: number = items.reduce((sum: number, item: HTMLElement): number => {
    const cap: number = parseFloat(getComputedStyle(item).maxWidth)

    return sum + (Number.isNaN(cap) ? item.scrollWidth : Math.min(item.scrollWidth, cap))
  }, 0)

  return widths + gap * Math.max(items.length - 1, 0)
}

/** Place que la barre laisse au fil d'Ariane quand le champ de recherche est déplié à sa largeur de jeton. */
const roomWithSearch = (bar: HTMLElement): number => {
  const style: CSSStyleDeclaration = getComputedStyle(bar)
  const gap: number = parseFloat(style.columnGap) || 0
  const inner: number =
    bar.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0)
  // Un enfant masqué (le bouton du tiroir de navigation au-delà du point de repli) ne compte pas : il n'a ni largeur ni écart.
  const children: HTMLElement[] = (Array.from(bar.children) as HTMLElement[]).filter(
    (child: HTMLElement): boolean => getComputedStyle(child).display !== 'none',
  )
  const fixed: number = children
    .filter((child: HTMLElement): boolean => child.dataset['topbar'] === undefined)
    .reduce((sum: number, child: HTMLElement): number => sum + child.offsetWidth, 0)
  const field: number = variablePixels(bar, '--jl-search-w')

  return inner - fixed - field - gap * Math.max(children.length - 1, 0)
}

/**
 * Dit si la recherche doit se replier en bouton : quand la barre du haut ne peut pas montrer le fil d'Ariane
 * entier à côté du champ déplié. La mesure ne dépend pas de l'état affiché (la place du champ déplié est celle du
 * jeton, le fil est mesuré à sa largeur naturelle) ; la marge à l'ouverture évite qu'un pixel de plus ou de moins
 * ne fasse basculer la barre. Mesuré avant l'affichage, puis à chaque changement de largeur.
 */
export const useSearchCollapse = ({ bar, watch }: SearchCollapseOptions): boolean => {
  const [collapsed, setCollapsed] = useState<boolean>(false)

  useLayoutEffect((): (() => void) | undefined => {
    const element: HTMLElement | null = bar.current
    if (element === null) {
      return undefined
    }
    const update = (): void => {
      const crumbs: HTMLElement | null =
        element.querySelector<HTMLElement>('[data-topbar="crumbs"]')
      if (crumbs === null || element.clientWidth === 0) {
        return
      }
      const needed: number = crumbsWidth(crumbs)
      const room: number = roomWithSearch(element)
      setCollapsed((current: boolean): boolean =>
        current ? needed + EXPAND_MARGIN > room : needed > room,
      )
    }
    update()
    let cancelled: boolean = false
    // Le chargement d'une police change la largeur des libellés.
    void document.fonts?.ready.then((): void => {
      if (!cancelled) {
        update()
      }
    })
    if (typeof ResizeObserver === 'undefined') {
      return (): void => {
        cancelled = true
      }
    }
    const observer: ResizeObserver = new ResizeObserver(update)
    observer.observe(element)

    return (): void => {
      cancelled = true
      observer.disconnect()
    }
  }, [bar, watch])

  return collapsed
}
