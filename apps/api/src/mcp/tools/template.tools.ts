/*
 * Les modèles de ticket d'un projet, lus avec le droit de créer un ticket, comme le formulaire de création. On les
 * applique avec l'argument `template` de jalon_create_ticket.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

// -- Imports internes --
import { READ_ONLY, UNTRUSTED_NOTE, line, projectRef } from './shared.js'
import { bodyOf, bodyText } from './views.js'
import { defineTool } from '../tool.types.js'

const listTemplates = defineTool({
  name: 'jalon_list_templates',
  title: 'List the ticket templates of a project',
  description:
    'The ticket templates of a project, in their order: name, short summary, issue type, title prefix, priority, labels, whether it is the default of its type, and its description as Markdown. Apply one with `template` in jalon_create_ticket: the default is never applied on its own.',
  input: z.strictObject({ project: projectRef }),
  annotations: READ_ONLY,
  run: async (context, args) => {
    const { principal, kit } = context
    const projectId = await kit.project(principal, args.project, 'issue.create')
    const [templates, workflow] = await Promise.all([
      kit.templates.list(projectId),
      kit.workflow.get(projectId),
    ])
    const typeName = new Map(workflow.types.map((type) => [type.id, type.name]))
    const items = templates.map((template) => ({
      id: template.id,
      name: template.name,
      summary: template.summary,
      type: typeName.get(template.typeId) ?? null,
      titlePrefix: template.titlePrefix,
      priority: template.priority,
      labels: template.labels,
      isDefault: template.isDefault,
      description:
        template.description === null
          ? null
          : bodyOf(
              `template ${template.id} description`,
              kit.markdown.markdownOf(template.description),
            ),
    }))

    return {
      text: [
        `${String(items.length)} template(s):`,
        ...items.flatMap((item) => [
          line(
            `- ${item.name}`,
            `(${item.type ?? 'unknown type'}${item.isDefault ? ', default' : ''})`,
            item.summary,
          ),
          ...(item.description === null ? [] : [bodyText(context, item.description)]),
        ]),
        UNTRUSTED_NOTE,
      ].join('\n'),
      data: { items },
    }
  },
})

export const templateTools = [listTemplates]
