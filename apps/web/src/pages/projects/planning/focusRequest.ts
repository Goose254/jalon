/** Durée pendant laquelle une demande de focus reste valable, en millisecondes. */
const FOCUS_REQUEST_MS: number = 1200

let requested: { id: string; control: string } | null = null
let expiry: ReturnType<typeof setTimeout> | undefined

/**
 * Demande que le focus revienne au contrôle d'un ticket (`handle` pour sa poignée) une fois le ticket à sa
 * nouvelle place : la carte ou la ligne se remonte ailleurs et son premier rendu relit la demande.
 */
export const requestFocus = (id: string, control: string = 'handle'): void => {
  requested = { id, control }
  clearTimeout(expiry)
  expiry = setTimeout((): void => {
    requested = null
  }, FOCUS_REQUEST_MS)
}

/** Contrôle à focaliser pour ce ticket ; nul quand aucune demande ne le vise. */
export const pendingFocus = (id: string): string | null =>
  requested !== null && requested.id === id ? requested.control : null
