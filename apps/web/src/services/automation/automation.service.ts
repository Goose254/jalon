// -- Imports internes --
import {
  parseAutomationRule,
  parseAutomationRules,
  parseAutomationRuns,
} from '@/schemas/automation/automation.schemas'
import { apiClient } from '@/services/api/client'
import type {
  AutomationEnabledInput,
  AutomationRule,
  AutomationRuleInput,
  AutomationRun,
  UpdateAutomationRuleInput,
} from '@/types/automation/automation.types'

const rulesPath = (projectId: string): string =>
  `/projects/${encodeURIComponent(projectId)}/automation-rules`

const rulePath = (projectId: string, ruleId: string): string =>
  `${rulesPath(projectId)}/${encodeURIComponent(ruleId)}`

/** Règles du projet, dans l'ordre. */
export const fetchAutomationRules = async (projectId: string): Promise<AutomationRule[]> =>
  parseAutomationRules(await apiClient.get<unknown>(rulesPath(projectId)))

/** Dernières exécutions d'une règle, de la plus récente à la plus ancienne. */
export const fetchAutomationRuns = async (
  projectId: string,
  ruleId: string,
): Promise<AutomationRun[]> =>
  parseAutomationRuns(await apiClient.get<unknown>(`${rulePath(projectId, ruleId)}/runs`))

export const createAutomationRule = async (
  projectId: string,
  input: AutomationRuleInput,
): Promise<AutomationRule> =>
  parseAutomationRule(await apiClient.post<unknown>(rulesPath(projectId), input))

export const updateAutomationRule = async (
  projectId: string,
  { id, change }: UpdateAutomationRuleInput,
): Promise<AutomationRule> =>
  parseAutomationRule(await apiClient.patch<unknown>(rulePath(projectId, id), change))

export const setAutomationRuleEnabled = async (
  projectId: string,
  { id, enabled }: AutomationEnabledInput,
): Promise<AutomationRule> =>
  parseAutomationRule(
    await apiClient.put<unknown>(`${rulePath(projectId, id)}/enabled`, { enabled }),
  )

/** Nouvel ordre : tous les identifiants, une fois chacun. */
export const orderAutomationRules = async (
  projectId: string,
  ids: string[],
): Promise<AutomationRule[]> =>
  parseAutomationRules(await apiClient.put<unknown>(`${rulesPath(projectId)}/order`, { ids }))

export const deleteAutomationRule = async (projectId: string, id: string): Promise<void> => {
  await apiClient.delete<void>(rulePath(projectId, id))
}
