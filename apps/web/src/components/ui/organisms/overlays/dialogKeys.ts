// -- Imports bibliothèques --
import type { KeyboardEvent } from 'react'

/** Types de champ à une ligne : Entrée y valide le formulaire ; une case ou un bouton garde son propre comportement. */
const SINGLE_LINE_TYPES: ReadonlySet<string> = new Set([
  'text',
  'email',
  'password',
  'search',
  'tel',
  'url',
  'number',
  'date',
])

/**
 * Détermine si Entrée valide la boîte (`currentTarget` : le corps de la boîte) : un champ à une ligne qui est directement celui de la boîte, hors formulaire
 * (qui valide lui-même), hors liste déroulante et hors fenêtre flottante ouverte par-dessus (un sélecteur), et que
 * personne n'a déjà traité. Jamais dans un champ multiligne ni pendant une composition de saisie.
 */
export const isConfirmingEnter = (event: KeyboardEvent<HTMLElement>): boolean => {
  const target: EventTarget = event.target
  if (
    event.key !== 'Enter' ||
    event.defaultPrevented ||
    event.shiftKey ||
    event.altKey ||
    event.nativeEvent.isComposing ||
    !(target instanceof HTMLInputElement) ||
    !SINGLE_LINE_TYPES.has(target.type)
  ) {
    return false
  }
  if (target.getAttribute('role') === 'combobox' || target.hasAttribute('aria-haspopup')) {
    return false
  }
  if (target.closest('form') !== null) {
    return false
  }

  const own: string = '[role="dialog"], [role="alertdialog"]'

  return target.closest(own) === event.currentTarget.closest(own)
}
