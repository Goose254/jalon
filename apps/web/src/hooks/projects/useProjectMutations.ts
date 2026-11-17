// -- Imports internes --
import type {
  CreateProjectMutation,
  MemberMutations,
  ProjectMutations,
} from '@/hooks/projects/types'
import { useProjectMutation } from '@/hooks/projects/useProjectMutation'
import { addMember, changeMemberRole, removeMember } from '@/services/projects/members.service'
import {
  archiveProject,
  createProject,
  restoreProject,
  updateProject,
} from '@/services/projects/projects.service'
import type {
  AddMemberInput,
  ChangeRoleInput,
  CreateProjectInput,
  Project,
  ProjectMember,
  UpdateProjectInput,
} from '@/types/projects/projects.types'

/** Création d'un projet. */
export const useCreateProject = (): CreateProjectMutation =>
  useProjectMutation((input: CreateProjectInput): Promise<Project> => createProject(input))

/** Réglages, archivage et restauration d'un projet. */
export const useProjectMutations = (projectId: string): ProjectMutations => ({
  update: useProjectMutation((input: UpdateProjectInput): Promise<Project> =>
    updateProject(projectId, input),
  ),
  archive: useProjectMutation((): Promise<Project> => archiveProject(projectId)),
  restore: useProjectMutation((): Promise<Project> => restoreProject(projectId)),
})

/** Ajout, changement de rôle et retrait d'un membre. */
export const useMemberMutations = (projectId: string): MemberMutations => ({
  add: useProjectMutation((input: AddMemberInput): Promise<ProjectMember> =>
    addMember(projectId, input),
  ),
  change: useProjectMutation(({ bindingId, role }: ChangeRoleInput): Promise<ProjectMember> =>
    changeMemberRole(projectId, bindingId, role),
  ),
  remove: useProjectMutation((bindingId: string): Promise<void> =>
    removeMember(projectId, bindingId),
  ),
})
