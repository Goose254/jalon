// -- Imports bibliothèques --
import { useMemo, useRef, useState } from 'react'

// -- Imports internes --
import type {
  SuggestionBridge,
  SuggestionBridgeState,
  SuggestionMenuState,
} from '@/components/ui/organisms/types/editor.types'

/** Liste de suggestions pilotée par les rappels de l'extension : flèches, Entrée et Tab choisissent. */
export const useSuggestionMenu = (): {
  state: SuggestionMenuState | null
  bridge: SuggestionBridge
  select: (index: number) => void
} => {
  const [state, setState] = useState<SuggestionMenuState | null>(null)
  const latest = useRef<SuggestionMenuState | null>(null)

  const commit = (next: SuggestionMenuState | null): void => {
    latest.current = next
    setState(next)
  }

  const bridge: SuggestionBridge = useMemo(
    (): SuggestionBridge => ({
      open: (next: SuggestionBridgeState): void => commit({ ...next, selected: 0 }),
      update: (next: SuggestionBridgeState): void =>
        commit({
          ...next,
          selected: Math.min(latest.current?.selected ?? 0, Math.max(0, next.items.length - 1)),
        }),
      close: (): void => commit(null),
      keyDown: (event: KeyboardEvent): boolean => {
        const menu: SuggestionMenuState | null = latest.current
        if (menu === null || menu.items.length === 0) {
          return false
        }
        const count: number = menu.items.length
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const step: number = event.key === 'ArrowDown' ? 1 : -1
          commit({ ...menu, selected: (menu.selected + step + count) % count })

          return true
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          const item = menu.items[menu.selected]
          if (item !== undefined) {
            menu.choose(item)
          }

          return true
        }

        return false
      },
    }),
    [],
  )

  const select = (index: number): void => {
    if (latest.current !== null) {
      commit({ ...latest.current, selected: index })
    }
  }

  return { state, bridge, select }
}
