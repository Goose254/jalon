/*
 * Les champs d'un ticket que les outils d'écriture acceptent, avec les formes de l'API publique (une définition de
 * chaque forme) et, pour les références, des noms que les agents connaissent : le type et la version par leur nom, le
 * parent par sa clé.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { markdownText, ticketKey } from './shared.js'
import { createIssueBody, updateIssueBody } from '../../issues/issue.schemas.js'
import { InputProblem } from '../mcp-errors.js'
import type { ToolContext } from '../tool.types.js'

const create = createIssueBody.shape
const update = updateIssueBody.shape

/** Champs communs à la création et à la modification, tels que l'API les définit. */
export const sharedFields = {
  priority: create.priority,
  assigneeId: create.assigneeId,
  labels: create.labels,
  points: create.points,
  dueDate: create.dueDate,
  startDate: create.startDate,
}

export const descriptionField = markdownText('Description')

const epicColorHelp = 'Badge colour of an epic, from a fixed palette; refused on another type.'

/** À la création : les champs ne sont pas annulables par `null`, sauf ceux que l'API annule. */
export const createFields = {
  type: z
    .string()
    .min(1)
    .max(100)
    .describe('Issue type name (for example `Story`, `Epic`) or id: see jalon_get_project.'),
  title: create.title,
  description: descriptionField.optional(),
  parent: ticketKey
    .optional()
    .describe(
      'Key of the parent in the same project: an epic, or for a sub-task type (see jalon_get_project) a ticket that is neither an epic nor a sub-task.',
    ),
  fixVersion: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .describe('Version name or id: see jalon_get_project.'),
  epicColor: create.epicColor.describe(epicColorHelp),
  ...sharedFields,
}

/** À la modification : un champ à `null` est effacé ; la version vient de l'appel quand elle n'est pas donnée. */
export const updateFields = {
  title: update.title,
  description: descriptionField.nullable().optional(),
  type: createFields.type.optional(),
  parent: ticketKey
    .nullable()
    .optional()
    .describe('Key of the parent epic or, for a sub-task, of its parent ticket; null for none.'),
  fixVersion: createFields.fixVersion.nullable(),
  priority: update.priority,
  assigneeId: update.assigneeId,
  labels: update.labels,
  points: update.points,
  dueDate: update.dueDate,
  startDate: update.startDate,
  epicColor: update.epicColor.describe(`${epicColorHelp} null for none.`),
}

export const matches = (reference: string, item: { id: string; name: string }): boolean =>
  item.id === reference || item.name.toLowerCase() === reference.toLowerCase()

export const named = (
  field: string,
  reference: string,
  items: readonly { id: string; name: string }[],
): string => {
  const found = items.find((item) => matches(reference, item))
  if (found === undefined) {
    throw new InputProblem([
      `${field}: unknown "${reference.slice(0, 60)}"; known: ${items.map((item) => item.name).join(', ') || 'none'}`,
    ])
  }

  return found.id
}

/** Les références de la saisie, résolues en identifiants du projet ; `null` reste `null` (effacer). */
export const resolveReferences = async (
  context: ToolContext,
  projectId: string,
  args: {
    type?: string | undefined
    parent?: string | null | undefined
    fixVersion?: string | null | undefined
  },
): Promise<{ typeId?: string; parentId?: string | null; fixVersionId?: string | null }> => {
  const { principal, kit } = context
  const resolved: { typeId?: string; parentId?: string | null; fixVersionId?: string | null } = {}
  if (args.type !== undefined) {
    resolved.typeId = named('type', args.type, (await kit.workflow.get(projectId)).types)
  }
  if (args.parent !== undefined) {
    if (args.parent === null) {
      resolved.parentId = null
    } else {
      const target = await kit.ticket(principal, args.parent, 'project.read')
      if (target.projectId !== projectId) {
        throw new InputProblem(['parent: the parent must belong to the same project'])
      }
      resolved.parentId = (await kit.issues.get(projectId, target.number)).id
    }
  }
  if (args.fixVersion !== undefined) {
    resolved.fixVersionId =
      args.fixVersion === null
        ? null
        : named('fixVersion', args.fixVersion, (await kit.versions.list(projectId)).versions)
  }

  return resolved
}
