// -- Imports internes --
import type { Epic } from '@/types/releases/releases.types'

/** Vrai quand le début d'un epic tombe après son échéance : les dates se contredisent. */
export const epicDatesInverted = (epic: Pick<Epic, 'startDate' | 'dueDate'>): boolean =>
  epic.startDate !== null && epic.dueDate !== null && epic.startDate > epic.dueDate
