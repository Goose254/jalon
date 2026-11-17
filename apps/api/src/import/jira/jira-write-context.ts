// -- Imports internes --
import type { ImportIssue, ProjectPlan } from './jira-types.js'
import type { WorkflowIds } from './jira-workflow.repo.js'
import type { CustomFieldView } from '../../fields/fields.types.js'

/** Ce que les étapes d'écriture d'un projet se transmettent. */
export type WriteContext = {
  projectId: string
  source: string
  plan: ProjectPlan
  workflow: WorkflowIds
  /** Définition de chaque champ importé, par identifiant Jira. */
  fields: Map<string, CustomFieldView>
  /** Tickets du projet : clé vers identifiant Jalon, pour ceux déjà là comme pour ceux que l'import crée. */
  idByKey: Map<string, string>
  idByJira: Map<string, string>
  keyByJira: Map<string, string>
}

/** Un ticket du plan une fois écrit : l'identifiant qu'il a dans Jalon et s'il vient d'être créé. */
export type WrittenIssue = { issue: ImportIssue; id: string; fresh: boolean }

export const chunks = <T>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = []
  for (let at = 0; at < items.length; at += size) {
    out.push(items.slice(at, at + size))
  }

  return out
}

export const BATCH = 500
