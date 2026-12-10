// -- Imports bibliothèques --
import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type { AutomationMutations } from '@/hooks/automation/types'
import {
  createAutomationRule,
  deleteAutomationRule,
  orderAutomationRules,
  setAutomationRuleEnabled,
  updateAutomationRule,
} from '@/services/automation/automation.service'
import { AUTOMATION_KEYS } from '@/services/automation/automationKeys'
import type {
  AutomationEnabledInput,
  AutomationRule,
  AutomationRuleInput,
  UpdateAutomationRuleInput,
} from '@/types/automation/automation.types'

/** Mutation sur les règles : aucune mise à jour optimiste, la liste est rechargée quand le serveur a répondu. */
const useAutomationMutation = <Result, Variables>(
  projectId: string,
  action: (variables: Variables) => Promise<Result>,
): UseMutationResult<Result, Error, Variables> => {
  const queryClient = useQueryClient()

  return useMutation<Result, Error, Variables>({
    mutationFn: action,
    onSettled: async (): Promise<void> => {
      await queryClient.invalidateQueries({ queryKey: AUTOMATION_KEYS.root(projectId) })
    },
  })
}

/** Création, modification, activation, ordre et suppression des règles. */
export const useAutomationMutations = (projectId: string): AutomationMutations => ({
  create: useAutomationMutation(projectId, (input: AutomationRuleInput): Promise<AutomationRule> =>
    createAutomationRule(projectId, input),
  ),
  update: useAutomationMutation(
    projectId,
    (input: UpdateAutomationRuleInput): Promise<AutomationRule> =>
      updateAutomationRule(projectId, input),
  ),
  setEnabled: useAutomationMutation(
    projectId,
    (input: AutomationEnabledInput): Promise<AutomationRule> =>
      setAutomationRuleEnabled(projectId, input),
  ),
  order: useAutomationMutation(projectId, (ids: string[]): Promise<AutomationRule[]> =>
    orderAutomationRules(projectId, ids),
  ),
  remove: useAutomationMutation(projectId, (id: string): Promise<void> =>
    deleteAutomationRule(projectId, id),
  ),
})
