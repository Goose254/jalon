// -- Imports bibliothèques --
import { isValidBranchName } from '@jalon/shared'
import { z } from 'zod'

const branchName = z.string().refine(isValidBranchName)

export const createBranchBody = z
  .object({
    linkId: z.uuid().optional(),
    /** Absent : le nom proposé à partir de la clé et du titre du ticket. */
    name: branchName.optional(),
    /** Branche, étiquette ou commit de départ ; absent : la branche par défaut du projet GitLab. */
    ref: z
      .string()
      .regex(/^[A-Za-z0-9._/-]{1,200}$/)
      .optional(),
  })
  .strict()

export const createMergeRequestBody = z
  .object({
    linkId: z.uuid().optional(),
    sourceBranch: branchName,
    /** Absent : la branche par défaut du projet GitLab. */
    targetBranch: branchName.optional(),
    title: z.string().trim().min(1).max(255).optional(),
  })
  .strict()

export type CreateBranchBody = z.infer<typeof createBranchBody>
export type CreateMergeRequestBody = z.infer<typeof createMergeRequestBody>

export type CreatedBranch = {
  linkId: string
  repository: string
  name: string
  webUrl: string | null
}

export type CreatedMergeRequest = {
  linkId: string
  repository: string
  iid: number
  title: string
  state: string
  sourceBranch: string
  targetBranch: string
  webUrl: string | null
}
