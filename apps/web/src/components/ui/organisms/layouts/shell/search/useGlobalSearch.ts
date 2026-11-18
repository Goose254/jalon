// -- Imports bibliothèques --
import { useEffect, useId, useState, type KeyboardEvent, type RefObject } from 'react'
import { useMatch, useNavigate, type NavigateFunction } from 'react-router'
import { parseIssueKey } from '@jalon/shared'
import { useDebouncedValue } from '@mantine/hooks'

// -- Imports internes --
import type { SearchPanelProps } from '@/components/ui/organisms/types/shell.types'
import { useSearchQuery } from '@/hooks/search/useSearchQuery'
import { ROUTES, spacePagePath, ticketPath, ticketShortPath } from '@/router/constants'
import { SEARCH_MIN_LENGTH } from '@/services/search/search.service'
import type { SearchHit } from '@/types/search/search.types'

/** Délai entre la dernière frappe et la requête, en millisecondes. */
const SEARCH_DELAY_MS: number = 250

/** Texte et état de la liste de résultats de la recherche globale */
export type GlobalSearch = {
  text: string
  setText: (text: string) => void
  open: boolean
  setOpen: (open: boolean) => void
  /** Propriétés de la liste de résultats */
  panel: SearchPanelProps
  /** Rang du résultat actif, repris par `aria-activedescendant` */
  activeId: string | undefined
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void
  /** Ferme la liste et vide le champ */
  reset: () => void
}

/** Vrai pour un élément où la frappe écrit du texte : le raccourci ne doit pas le lui prendre. */
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"], [role="menu"]') !== null)

/**
 * Recherche globale : texte différé, requête annulable, résultats gardés pendant qu'ils se rechargent, rang actif
 * pour les flèches. Entrée ouvre le résultat actif ; sur une clé de ticket sans flèche utilisée, elle ouvre ce
 * ticket, par le lien court s'il n'est pas dans les résultats. `/` hors d'un champ appelle `summon`, qui amène le focus
 * dans la recherche.
 */
export const useGlobalSearch = (
  inputRef: RefObject<HTMLInputElement | null>,
  summon: () => void,
): GlobalSearch => {
  const navigate: NavigateFunction = useNavigate()
  const projectId: string | null = useMatch(`${ROUTES.project}/*`)?.params.projectId ?? null
  const baseId: string = useId()
  const [text, setText] = useState<string>('')
  const [open, setOpen] = useState<boolean>(false)
  const [scoped, setScoped] = useState<boolean>(false)
  const [active, setActive] = useState<number>(0)
  const [moved, setMoved] = useState<boolean>(false)
  const [debounced] = useDebouncedValue<string>(text, SEARCH_DELAY_MS)
  const typed: boolean = text.trim().length >= SEARCH_MIN_LENGTH
  const query = useSearchQuery(debounced, scoped && projectId !== null ? [projectId] : [])
  const results: SearchHit[] = typed ? (query.data ?? []) : []
  const settled: boolean = debounced === text && !query.isFetching

  // Un nouveau jeu de résultats repart du premier, sans choix de l'utilisateur.
  const [seen, setSeen] = useState<SearchHit[] | undefined>(query.data)
  if (query.data !== seen) {
    setSeen(query.data)
    setActive(0)
    setMoved(false)
  }

  useEffect((): (() => void) => {
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isTyping(event.target)
      ) {
        event.preventDefault()
        summon()
      }
    }
    window.addEventListener('keydown', onKeyDown)

    return (): void => window.removeEventListener('keydown', onKeyDown)
  }, [summon])

  const reset = (): void => {
    setText('')
    setOpen(false)
  }

  const choose = (hit: SearchHit): void => {
    reset()
    inputRef.current?.blur()
    void navigate(
      hit.kind === 'page'
        ? spacePagePath(hit.spaceKey, hit.id)
        : ticketPath(hit.projectId, hit.number),
    )
  }

  const state: SearchPanelProps['state'] = !typed
    ? 'prompt'
    : query.isError && query.data === undefined
      ? 'error'
      : query.data === undefined
        ? 'loading'
        : results.length === 0 && settled
          ? 'empty'
          : results.length === 0
            ? 'loading'
            : 'ready'

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault()
        setOpen(false)
      }

      return
    }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length > 0) {
      event.preventDefault()
      setOpen(true)
      setMoved(true)
      setActive(
        (current: number): number =>
          (current + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length,
      )

      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const key: string = text.trim().toUpperCase()
      const keyHit: SearchHit | undefined =
        !moved && parseIssueKey(key) !== null
          ? results.find((hit: SearchHit): boolean => hit.kind === 'issue' && hit.key === key)
          : undefined
      const target: SearchHit | undefined = keyHit ?? (open ? results[active] : undefined)
      if (target !== undefined) {
        choose(target)
      } else if (parseIssueKey(key) !== null) {
        reset()
        inputRef.current?.blur()
        void navigate(ticketShortPath(key))
      }
    }
  }

  const optionId = (index: number): string => `${baseId}-option-${index}`

  return {
    text,
    setText: (next: string): void => {
      setText(next)
      setOpen(true)
    },
    open,
    setOpen,
    reset,
    activeId: open && state === 'ready' ? optionId(active) : undefined,
    onKeyDown,
    panel: {
      listboxId: `${baseId}-listbox`,
      results,
      state,
      active,
      optionId,
      onChoose: choose,
      onHover: (index: number): void => {
        setActive(index)
        setMoved(true)
      },
      scope:
        projectId === null
          ? null
          : { checked: scoped, onChange: (checked: boolean): void => setScoped(checked) },
    },
  }
}
