/*
 * Ce qu'un modèle apporte à la création d'un ticket : le type, la priorité, les étiquettes, la description et le
 * préfixe du titre que l'appel laisse de côté. Une valeur donnée dans l'appel l'emporte toujours.
 */

// -- Imports bibliothèques --
import type { IssuePriority } from '@jalon/shared'

// -- Imports internes --
import { named } from './ticket-fields.js'
import type { JsonObject } from '../../issues/issue.types.js'
import { InputProblem } from '../mcp-errors.js'
import type { McpKit } from '../mcp-kit.js'

type Given = {
  template?: string | undefined
  title: string
  description?: string | undefined
  priority?: IssuePriority | undefined
  labels?: string[] | undefined
}

type Filled = {
  typeId?: string | undefined
  title: string
  priority?: IssuePriority | undefined
  labels?: string[] | undefined
  /** La description enregistrée du modèle, quand l'appel n'en donne pas. */
  description?: JsonObject | undefined
}

/** Les valeurs de la création ; `typeId` est le type donné par l'appel, déjà résolu. */
export const fillFromTemplate = async (
  kit: McpKit,
  projectId: string,
  given: Given,
  typeId: string | undefined,
): Promise<Filled> => {
  const { title, priority, labels } = given
  if (given.template === undefined) {
    if (typeId === undefined) {
      throw new InputProblem(['type: required when no template is given'])
    }

    return { typeId, title, priority, labels }
  }
  const templates = await kit.templates.list(projectId)
  const id = named('template', given.template, templates)
  const template = templates.find((item) => item.id === id) as (typeof templates)[number]
  if (typeId !== undefined && typeId !== template.typeId) {
    throw new InputProblem(['type: the template is for another issue type; leave type out'])
  }
  const prefixed = title.startsWith(template.titlePrefix.trimEnd())

  return {
    typeId: template.typeId,
    title: prefixed ? title : `${template.titlePrefix}${title}`,
    priority: priority ?? template.priority ?? undefined,
    labels: labels ?? template.labels,
    description: given.description === undefined ? (template.description ?? undefined) : undefined,
  }
}
