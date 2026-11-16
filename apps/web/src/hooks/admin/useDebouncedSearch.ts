// -- Imports bibliothèques --
import { useState } from 'react'
import { useDebouncedValue } from '@mantine/hooks'

// -- Imports internes --
import type { DebouncedSearch } from '@/hooks/admin/types'

/** Délai entre la dernière frappe et la requête, en millisecondes. */
const SEARCH_DELAY_MS: number = 300

/** Saisie de recherche : `input` suit la frappe, `query` n'en reprend la valeur nettoyée qu'après une pause. */
export const useDebouncedSearch = (): DebouncedSearch => {
  const [input, setInput] = useState<string>('')
  const [debounced] = useDebouncedValue<string>(input, SEARCH_DELAY_MS)

  return { input, setInput, query: debounced.trim() }
}
