// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { TicketTime, WorkLog, WorkLogChange, WorkLogInput } from '@/types/time/time.types'

/** Mutations du temps d'un ticket */
export type TimeMutations = {
  create: UseMutationResult<WorkLog, Error, WorkLogInput>
  update: UseMutationResult<WorkLog, Error, WorkLogChange>
  remove: UseMutationResult<void, Error, string>
  estimate: UseMutationResult<TicketTime, Error, number | null>
}
