// -- Imports bibliothèques --
import type { BulkOutcomeStatus } from '@jalon/shared'

/** Ce qui est arrivé à un ticket de l'action : fait, ignoré (avec la raison) ou en échec. */
export type BulkOutcome = {
  id: string
  /** Absente quand l'identifiant ne désigne aucun ticket que l'appelant lit. */
  key: string | null
  title: string | null
  status: BulkOutcomeStatus
  /** Pourquoi le ticket est ignoré ou en échec : un code stable (`not_found`, `forbidden`, `stale`, un motif de conflit). */
  reason: string | null
}

export type BulkResult = {
  results: BulkOutcome[]
  summary: { done: number; skipped: number; failed: number }
}
