// -- Imports bibliothèques --
import { useEffect, useState } from 'react'
import { useDebouncedValue } from '@mantine/hooks'

/** Délai entre la dernière frappe et l'écriture de la valeur, en millisecondes. */
export const TEXT_DELAY_MS: number = 300

/**
 * Texte d'un champ dont la valeur vit ailleurs (l'adresse) : la frappe reste locale et `commit` n'est appelé
 * qu'après une pause. Une valeur qui change de l'extérieur (filtres effacés, lien ouvert) remplace le texte ;
 * la frappe en cours reste.
 */
export const useDebouncedText = (
  value: string,
  commit: (text: string) => void,
): [string, (text: string) => void] => {
  const [text, setText] = useState<string>(value)
  const [synced, setSynced] = useState<string>(value)
  const [debounced] = useDebouncedValue<string>(text, TEXT_DELAY_MS)

  if (value !== synced) {
    setSynced(value)
    if (value !== debounced) {
      setText(value)
    }
  }

  useEffect((): void => {
    if (debounced !== value) {
      commit(debounced)
    }
    // Seule la valeur différée déclenche l'écriture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  return [text, setText]
}
