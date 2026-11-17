// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchFields, fetchWorkflow } from '@/services/issues/definitions.service'
import { DEFINITION_KEYS } from '@/services/issues/issueKeys'
import type { FieldDefinition, Workflow } from '@/types/issues/definitions.types'

/** Délai pendant lequel les définitions d'un projet restent fraîches : elles changent rarement. */
const DEFINITIONS_STALE_MS: number = 60_000

/** Types, statuts et transitions d'un projet, en lecture seule. */
export const useWorkflowQuery = (projectId: string): UseQueryResult<Workflow, Error> =>
  useQuery<Workflow, Error>({
    queryKey: DEFINITION_KEYS.workflow(projectId),
    queryFn: (): Promise<Workflow> => fetchWorkflow(projectId),
    staleTime: DEFINITIONS_STALE_MS,
  })

/** Champs personnalisés d'un projet, archivés compris, en lecture seule. */
export const useFieldsQuery = (projectId: string): UseQueryResult<FieldDefinition[], Error> =>
  useQuery<FieldDefinition[], Error>({
    queryKey: DEFINITION_KEYS.fields(projectId),
    queryFn: (): Promise<FieldDefinition[]> => fetchFields(projectId),
    staleTime: DEFINITIONS_STALE_MS,
  })
