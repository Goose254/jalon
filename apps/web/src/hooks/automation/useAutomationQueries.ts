// -- Imports bibliothèques --
import { useQuery, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { fetchAutomationRules, fetchAutomationRuns } from '@/services/automation/automation.service'
import { AUTOMATION_KEYS } from '@/services/automation/automationKeys'
import type { AutomationRule, AutomationRun } from '@/types/automation/automation.types'

/** Règles d'automatisation du projet, dans l'ordre ; `enabled` à faux ne lance pas la requête. */
export const useAutomationRulesQuery = (
  projectId: string,
  enabled: boolean = true,
): UseQueryResult<AutomationRule[], Error> =>
  useQuery<AutomationRule[], Error>({
    queryKey: AUTOMATION_KEYS.root(projectId),
    queryFn: (): Promise<AutomationRule[]> => fetchAutomationRules(projectId),
    enabled,
  })

/** Journal d'une règle ; aucune requête sans règle choisie. */
export const useAutomationRunsQuery = (
  projectId: string,
  ruleId: string | null,
): UseQueryResult<AutomationRun[], Error> =>
  useQuery<AutomationRun[], Error>({
    queryKey: AUTOMATION_KEYS.runs(projectId, ruleId ?? ''),
    queryFn: (): Promise<AutomationRun[]> => fetchAutomationRuns(projectId, ruleId ?? ''),
    enabled: ruleId !== null,
  })
