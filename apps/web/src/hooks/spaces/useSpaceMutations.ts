// -- Imports bibliothèques --
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { useSpaceMutation } from '@/hooks/spaces/useSpaceMutation'
import {
  addSpaceMember,
  archiveSpace,
  changeSpaceMemberRole,
  createSpace,
  removeSpaceMember,
  restoreSpace,
  selfGrantSpaceRole,
  updateSpace,
} from '@/services/spaces/spaces.service'
import type {
  ChangeRoleInput,
  ProjectMember,
  AddMemberInput,
} from '@/types/projects/projects.types'
import type { CreateSpaceInput, SpaceView, UpdateSpaceInput } from '@/types/spaces/spaces.types'

/** Création d'un espace autonome. */
export const useCreateSpace = (): UseMutationResult<SpaceView, Error, CreateSpaceInput> =>
  useSpaceMutation((input: CreateSpaceInput): Promise<SpaceView> => createSpace(input))

/** Mutations des réglages d'un espace autonome */
export type SpaceMutations = {
  update: UseMutationResult<SpaceView, Error, UpdateSpaceInput>
  archive: UseMutationResult<SpaceView, Error, void>
  restore: UseMutationResult<SpaceView, Error, void>
}

/** Réglages, archivage et restauration d'un espace autonome. */
export const useSpaceMutations = (spaceId: string): SpaceMutations => ({
  update: useSpaceMutation((input: UpdateSpaceInput): Promise<SpaceView> =>
    updateSpace(spaceId, input),
  ),
  archive: useSpaceMutation((): Promise<SpaceView> => archiveSpace(spaceId)),
  restore: useSpaceMutation((): Promise<SpaceView> => restoreSpace(spaceId)),
})

/** Mutations des membres d'un espace autonome */
export type SpaceMemberMutations = {
  add: UseMutationResult<ProjectMember, Error, AddMemberInput>
  change: UseMutationResult<ProjectMember, Error, ChangeRoleInput>
  remove: UseMutationResult<void, Error, string>
}

/** Ajout, changement de rôle et retrait d'un membre d'un espace. */
export const useSpaceMemberMutations = (spaceId: string): SpaceMemberMutations => ({
  add: useSpaceMutation((input: AddMemberInput): Promise<ProjectMember> =>
    addSpaceMember(spaceId, input),
  ),
  change: useSpaceMutation(({ bindingId, role }: ChangeRoleInput): Promise<ProjectMember> =>
    changeSpaceMemberRole(spaceId, bindingId, role),
  ),
  remove: useSpaceMutation((bindingId: string): Promise<void> =>
    removeSpaceMember(spaceId, bindingId),
  ),
})

/** Accord qu'un administrateur se donne sur un espace autonome. */
export const useSpaceSelfGrant = (): UseMutationResult<
  void,
  Error,
  { spaceId: string; role: string }
> =>
  useSpaceMutation(({ spaceId, role }: { spaceId: string; role: string }): Promise<void> =>
    selfGrantSpaceRole(spaceId, role),
  )
