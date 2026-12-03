// -- Imports internes --
import { LABELS_MAX } from './bulk.schemas.js'
import type { LabelsAction } from './bulk.schemas.js'

/**
 * Les étiquettes d'un ticket après l'ajout et le retrait de l'action (à la casse près, la première graphie reste) ;
 * `null` quand rien ne change, `'too_many'` quand le résultat dépasserait le maximum.
 */
export const labelsAfter = (
  current: readonly string[],
  action: LabelsAction,
): string[] | 'too_many' | null => {
  const removed = new Set((action.remove ?? []).map((name) => name.toLowerCase()))
  const kept = current.filter((name) => !removed.has(name.toLowerCase()))
  const present = new Set(kept.map((name) => name.toLowerCase()))
  const added = (action.add ?? []).filter((name) => {
    const fresh = !present.has(name.toLowerCase())
    present.add(name.toLowerCase())

    return fresh
  })
  const next = [...kept, ...added]
  if (next.length > LABELS_MAX) {
    return 'too_many'
  }

  return next.length === current.length && added.length === 0 && kept.length === current.length
    ? null
    : next
}
