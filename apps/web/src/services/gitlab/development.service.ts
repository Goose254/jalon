// -- Imports internes --
import {
  parseCreatedBranch,
  parseCreatedMergeRequest,
  parseDevelopment,
} from '@/schemas/gitlab/gitlab.schemas'
import { apiClient } from '@/services/api/client'
import type {
  CreatedBranch,
  CreatedMergeRequest,
  Development,
  NewBranchInput,
  NewMergeRequestInput,
} from '@/types/gitlab/gitlab.types'

const base = (projectId: string, number: number): string =>
  `/projects/${encodeURIComponent(projectId)}/issues/${number}/development`

/** Branches, commits, demandes de fusion et releases GitLab liés au ticket. */
export const fetchDevelopment = async (projectId: string, number: number): Promise<Development> =>
  parseDevelopment(await apiClient.get<unknown>(base(projectId, number)))

/** Crée une branche sur GitLab pour le ticket. */
export const createBranch = async (
  projectId: string,
  number: number,
  input: NewBranchInput,
): Promise<CreatedBranch> =>
  parseCreatedBranch(await apiClient.post<unknown>(`${base(projectId, number)}/branches`, input))

/** Crée une demande de fusion sur GitLab pour le ticket. */
export const createMergeRequest = async (
  projectId: string,
  number: number,
  input: NewMergeRequestInput,
): Promise<CreatedMergeRequest> =>
  parseCreatedMergeRequest(
    await apiClient.post<unknown>(`${base(projectId, number)}/merge-requests`, input),
  )
