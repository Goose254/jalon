/*
 * Formes des réponses de Jira que l'import lit. Chaque schéma ne déclare que ce qui sert : un champ en plus est
 * ignoré, un champ attendu qui manque ou change de type est une erreur nommant le point d'accès. Les noms de champ
 * de Jira ne figurent que dans ce fichier et dans `jira-fields.ts`.
 */

// -- Imports bibliothèques --
import { z } from 'zod'

const person = z.object({
  accountId: z.string(),
  displayName: z.string().default(''),
  accountType: z.string().optional(),
})

export const personSchema = person

export const myselfSchema = z.object({ accountId: z.string() })

export const projectPageSchema = z.object({
  values: z.array(
    z.object({
      id: z.string(),
      key: z.string(),
      name: z.string(),
      description: z.string().nullish(),
      lead: person.nullish(),
    }),
  ),
  isLast: z.boolean().optional(),
})

export const issuePageSchema = z.object({
  issues: z.array(
    z.object({ id: z.string(), key: z.string(), fields: z.record(z.string(), z.unknown()) }),
  ),
  nextPageToken: z.string().nullish(),
  isLast: z.boolean().optional(),
})

export const commentPageSchema = z.object({
  comments: z.array(
    z.object({
      id: z.string(),
      author: person.nullish(),
      body: z.unknown().optional(),
      created: z.string(),
      updated: z.string().nullish(),
      visibility: z.unknown().optional(),
    }),
  ),
  startAt: z.number(),
  total: z.number(),
})

export const changelogPageSchema = z.object({
  values: z.array(
    z.object({
      id: z.string(),
      author: person.nullish(),
      created: z.string(),
      items: z.array(
        z.object({
          field: z.string(),
          fieldId: z.string().nullish(),
          from: z.string().nullish(),
          fromString: z.string().nullish(),
          to: z.string().nullish(),
          toString: z.string().nullish(),
        }),
      ),
    }),
  ),
  startAt: z.number(),
  total: z.number(),
  isLast: z.boolean().optional(),
})

export const fieldListSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    custom: z.boolean().optional(),
    schema: z
      .object({
        type: z.string().optional(),
        items: z.string().optional(),
        custom: z.string().optional(),
      })
      .optional(),
  }),
)

export const watchersSchema = z.object({ watchers: z.array(person) })

export type JiraPerson = z.infer<typeof personSchema>
export type JiraProject = z.infer<typeof projectPageSchema>['values'][number]
export type JiraIssue = z.infer<typeof issuePageSchema>['issues'][number]
export type JiraComment = z.infer<typeof commentPageSchema>['comments'][number]
export type JiraHistory = z.infer<typeof changelogPageSchema>['values'][number]
export type JiraFieldDefinition = z.infer<typeof fieldListSchema>[number]

const named = z.object({ name: z.string() })

/** Les champs d'un ticket que l'import lit ; les champs personnalisés sont lus à part, par identifiant. */
export const issueFieldsSchema = z.object({
  summary: z.string(),
  description: z.unknown().optional(),
  status: z.object({
    name: z.string(),
    statusCategory: z.object({ key: z.string().optional() }).nullish(),
  }),
  issuetype: z.object({
    name: z.string(),
    hierarchyLevel: z.number().nullish(),
    subtask: z.boolean().nullish(),
  }),
  priority: named.nullish(),
  reporter: person.nullish(),
  assignee: person.nullish(),
  created: z.string(),
  updated: z.string().nullish(),
  duedate: z.string().nullish(),
  labels: z.array(z.string()).nullish(),
  parent: z.object({ key: z.string() }).nullish(),
  issuelinks: z
    .array(
      z.object({
        id: z.string(),
        type: named,
        inwardIssue: z.object({ key: z.string() }).nullish(),
        outwardIssue: z.object({ key: z.string() }).nullish(),
      }),
    )
    .nullish(),
  attachment: z
    .array(
      z.object({
        id: z.string(),
        filename: z.string(),
        size: z.number(),
        created: z.string(),
        author: person.nullish(),
        content: z.string(),
      }),
    )
    .nullish(),
})

export type JiraIssueFields = z.infer<typeof issueFieldsSchema>
