// -- Imports bibliothèques --
import { ISSUE_TITLE_MAX } from '@jalon/shared'
import { z } from 'zod'

/** Ce qu'une copie reprend en plus de la description, des champs et de la priorité, qui le sont toujours. */
const copyOptions = z
  .object({
    labels: z.boolean(),
    assignee: z.boolean(),
    epic: z.boolean(),
    sprint: z.boolean(),
    version: z.boolean(),
    points: z.boolean(),
    subtasks: z.boolean(),
    links: z.boolean(),
    attachments: z.boolean(),
    watchers: z.boolean(),
  })
  .partial()
  .strict()

export const cloneIssueBody = z
  .object({
    title: z.string().trim().min(1).max(ISSUE_TITLE_MAX),
    copy: copyOptions.optional(),
  })
  .strict()

export type CloneIssueBody = z.infer<typeof cloneIssueBody>
export type CopyOptions = z.infer<typeof copyOptions>
