// -- Imports bibliothèques --
import type { NavigateFunction } from 'react-router'

/** État de navigation posé à l'ouverture d'une page qu'on vient de créer : son titre reçoit le focus. */
export const NEW_PAGE_STATE: { focusTitle: true } = { focusTitle: true }

/** Vrai quand l'état de navigation demande le focus dans le titre de la page ouverte. */
export const focusesTitle = (state: unknown): boolean =>
  typeof state === 'object' &&
  state !== null &&
  (state as { focusTitle?: unknown }).focusTitle === true

/** Ouvre la page qu'on vient de créer, le focus dans son titre. */
export const openNewPage = (navigate: NavigateFunction, path: string): void =>
  void navigate(path, { state: NEW_PAGE_STATE })
