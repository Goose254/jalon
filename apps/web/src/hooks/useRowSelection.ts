// -- Imports bibliothèques --
import { useCallback, useRef, useState } from 'react'

// -- Imports internes --
import type { RowSelection } from '@/hooks/types'

/**
 * Sélection de lignes par identifiant : une case à la fois, une plage (Maj) depuis la dernière ligne touchée, toute la
 * page ou rien. `ids` est l'ordre des lignes affichées ; la sélection survit au rechargement de la liste mais perd les
 * identifiants qui n'y sont plus.
 */
export const useRowSelection = (ids: readonly string[]): RowSelection => {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set<string>())
  const anchor = useRef<string | null>(null)
  const shown: ReadonlySet<string> = new Set<string>(ids)
  const selected: ReadonlySet<string> = new Set<string>(
    [...chosen].filter((id: string): boolean => shown.has(id)),
  )

  const toggle = useCallback(
    (id: string, range: boolean): void => {
      // L'ancre se lit tout de suite : la mise à jour de l'état s'exécute plus tard, quand elle aura déjà changé.
      const start: string | null = anchor.current
      setChosen((current: ReadonlySet<string>): ReadonlySet<string> => {
        const next: Set<string> = new Set<string>(current)
        const from: number = start === null ? -1 : ids.indexOf(start)
        const to: number = ids.indexOf(id)
        if (range && from >= 0 && to >= 0) {
          const turnOn: boolean = !current.has(id)
          for (const between of ids.slice(Math.min(from, to), Math.max(from, to) + 1)) {
            if (turnOn) {
              next.add(between)
            } else {
              next.delete(between)
            }
          }
        } else if (current.has(id)) {
          next.delete(id)
        } else {
          next.add(id)
        }

        return next
      })
      anchor.current = id
    },
    [ids],
  )

  const togglePage = useCallback((): void => {
    setChosen((current: ReadonlySet<string>): ReadonlySet<string> =>
      ids.every((id: string): boolean => current.has(id))
        ? new Set<string>()
        : new Set<string>(ids),
    )
    anchor.current = null
  }, [ids])

  const clear = useCallback((): void => {
    setChosen(new Set<string>())
    anchor.current = null
  }, [])

  return {
    selected,
    count: selected.size,
    allOnPage: ids.length > 0 && ids.every((id: string): boolean => selected.has(id)),
    toggle,
    togglePage,
    clear,
  }
}
