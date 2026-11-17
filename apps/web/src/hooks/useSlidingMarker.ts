// -- Imports bibliothèques --
import { useEffect, useLayoutEffect } from 'react'

// -- Imports internes --
import type { SlidingMarkerOptions } from '@/hooks/types'

/** Attribut posé sur le conteneur quand le repère peut glisser ; sans lui, le repère change de place d'un coup. */
const MOTION_ATTRIBUTE: string = 'data-marker-motion'

/** Position et taille de l'élément actif, relatives au conteneur. */
const measure = (container: HTMLElement, target: string): DOMRect | null => {
  const element: HTMLElement | null = container.querySelector<HTMLElement>(target)
  if (element === null) {
    return null
  }
  const outer: DOMRect = container.getBoundingClientRect()
  const inner: DOMRect = element.getBoundingClientRect()

  return new DOMRect(
    inner.left - outer.left + container.scrollLeft - container.clientLeft,
    inner.top - outer.top + container.scrollTop - container.clientTop,
    inner.width,
    inner.height,
  )
}

/**
 * Pose le repère sous l'élément actif. Il ne glisse que d'une position connue à une autre : au premier
 * affichage, au redimensionnement et quand il revient d'une absence, il se place sans transition.
 */
const place = (container: HTMLElement, target: string, animate: boolean): void => {
  const box: DOMRect | null = measure(container, target)
  if (box === null) {
    container.dataset['marker'] = 'off'

    return
  }
  const key: string = [box.x, box.y, box.width, box.height].map(Math.round).join(' ')
  const known: boolean = container.dataset['marker'] === 'on'
  if (known && container.dataset['markerBox'] === key) {
    return
  }
  const glide: boolean = animate && known
  if (!glide) {
    container.removeAttribute(MOTION_ATTRIBUTE)
  }
  container.style.setProperty('--jl-marker-x', `${box.x}px`)
  container.style.setProperty('--jl-marker-y', `${box.y}px`)
  container.style.setProperty('--jl-marker-w', `${box.width}px`)
  container.style.setProperty('--jl-marker-h', `${box.height}px`)
  container.dataset['marker'] = 'on'
  container.dataset['markerBox'] = key
  if (!glide) {
    // Le style sans transition est calculé avant de la rétablir : le saut n'est pas animé.
    void container.offsetWidth
    container.setAttribute(MOTION_ATTRIBUTE, '')
  }
}

/**
 * Repère unique qui glisse d'un élément actif à l'autre (onglets, navigation) : le conteneur reçoit
 * `--jl-marker-x`, `-y`, `-w` et `-h`, que le style du repère lit. La mesure suit chaque changement de `watch` et
 * de taille ; rien ne glisse sous `prefers-reduced-motion`, la feuille de style coupe les transitions.
 */
export const useSlidingMarker = ({
  container,
  target,
  items,
  watch,
}: SlidingMarkerOptions): void => {
  useLayoutEffect((): void => {
    if (container.current !== null) {
      place(container.current, target, true)
    }
  }, [container, target, watch])

  useEffect((): (() => void) | undefined => {
    const element: HTMLElement | null = container.current
    if (element === null) {
      return undefined
    }
    const observer: ResizeObserver | null =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver((): void => place(element, target, false))
    observer?.observe(element)
    element.querySelectorAll<HTMLElement>(items).forEach((item: HTMLElement): void => {
      observer?.observe(item)
    })
    let cancelled: boolean = false
    // Le chargement d'une police change la largeur des libellés.
    void document.fonts?.ready.then((): void => {
      if (!cancelled) {
        place(element, target, false)
      }
    })

    return (): void => {
      cancelled = true
      observer?.disconnect()
    }
  }, [container, target, items, watch])
}
