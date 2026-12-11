// -- Imports internes --
import type { IssueFiltersState } from '@/hooks/issues/types'
import type { IssueType } from '@/types/issues/definitions.types'
import type { Issue, UserRef } from '@/types/issues/issues.types'

/** Propriétés des filtres du calendrier d'un projet */
export type CalendarFiltersProps = {
  filters: IssueFiltersState
  types: readonly IssueType[]
  people: readonly UserRef[]
  epics: readonly Issue[]
}
