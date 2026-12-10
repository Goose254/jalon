// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import type {
  AutomationEnabledInput,
  AutomationRule,
  AutomationRuleInput,
  UpdateAutomationRuleInput,
} from '@/types/automation/automation.types'

/** Mutations disponibles sur les règles d'automatisation d'un projet */
export type AutomationMutations = {
  create: UseMutationResult<AutomationRule, Error, AutomationRuleInput>
  update: UseMutationResult<AutomationRule, Error, UpdateAutomationRuleInput>
  setEnabled: UseMutationResult<AutomationRule, Error, AutomationEnabledInput>
  order: UseMutationResult<AutomationRule[], Error, string[]>
  remove: UseMutationResult<void, Error, string>
}
