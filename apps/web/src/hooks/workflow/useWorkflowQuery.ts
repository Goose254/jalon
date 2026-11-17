// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchWorkflow } from '@/services/workflow/workflow.service'
import { WORKFLOW_KEYS } from '@/services/workflow/workflowKeys'
import type { Workflow } from '@/types/workflow/workflow.types'

/** Types, statuts et transitions du projet. */
export const useWorkflowQuery = (projectId: string): UseQueryResult<Workflow, Error> =>
  useQuery<Workflow, Error>({
    queryKey: WORKFLOW_KEYS.root(projectId),
    queryFn: (): Promise<Workflow> => fetchWorkflow(projectId),
  })
