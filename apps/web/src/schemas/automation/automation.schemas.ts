// -- Imports bibliothèques --
import {
  AUTOMATION_FAILURES,
  AUTOMATION_PROBLEMS,
  automationActionSchema,
  automationConditionsSchema,
  automationTriggerSchema,
} from '@jalon/shared'
import { z } from 'zod'

// -- Imports internes --
import type { AutomationRule, AutomationRun } from '@/types/automation/automation.types'

const runSchema = z.object({
  id: z.string(),
  at: z.string(),
  issueKey: z.string(),
  outcome: z.enum(['ok', 'failed']),
  reason: z.enum(AUTOMATION_FAILURES).nullable(),
})

const ruleSchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  position: z.number(),
  trigger: automationTriggerSchema,
  conditions: automationConditionsSchema,
  actions: z.array(automationActionSchema),
  problems: z.array(z.enum(AUTOMATION_PROBLEMS)),
  lastRun: runSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

/** Lit une règle (création, modification, activation). */
export const parseAutomationRule = (payload: unknown): AutomationRule => ruleSchema.parse(payload)

/** Lit GET /api/projects/:projectId/automation-rules. */
export const parseAutomationRules = (payload: unknown): AutomationRule[] =>
  z.object({ rules: z.array(ruleSchema) }).parse(payload).rules

/** Lit GET /api/projects/:projectId/automation-rules/:ruleId/runs. */
export const parseAutomationRuns = (payload: unknown): AutomationRun[] =>
  z.object({ runs: z.array(runSchema) }).parse(payload).runs
