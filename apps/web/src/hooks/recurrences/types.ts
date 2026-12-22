// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  CreatedTicket,
  Recurrence,
  RecurrenceEnabledInput,
  RecurrenceInput,
  UpdateRecurrenceInput,
} from '@/types/recurrences/recurrences.types'

/** Mutations disponibles sur les tickets récurrents d'un projet */
export type RecurrenceMutations = {
  create: UseMutationResult<Recurrence, Error, RecurrenceInput>
  update: UseMutationResult<Recurrence, Error, UpdateRecurrenceInput>
  setEnabled: UseMutationResult<Recurrence, Error, RecurrenceEnabledInput>
  runNow: UseMutationResult<CreatedTicket, Error, string>
  remove: UseMutationResult<void, Error, string>
}
