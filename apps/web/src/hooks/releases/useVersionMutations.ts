// -- Imports bibliothèques --
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'

// -- Imports internes --
import type { VersionMutations } from '@/hooks/releases/types'
import { ISSUE_KEYS } from '@/services/issues/issueKeys'
import { RELEASE_KEYS } from '@/services/releases/releaseKeys'
import {
  archiveVersion,
  createVersion,
  deleteVersion,
  releaseVersion,
  updateVersion,
} from '@/services/releases/versions.service'
import type {
  CreateVersionInput,
  ReleaseVersionVariables,
  UpdateVersionVariables,
  Version,
} from '@/types/releases/releases.types'

/**
 * Création, modification, livraison, archivage et suppression des versions. Aucune mise à jour optimiste : quand
 * le serveur a répondu, réussite ou refus, les versions, les epics et les tickets du projet se relisent, car
 * une livraison peut déplacer des tickets d'une version à l'autre.
 */
export const useVersionMutations = (projectId: string): VersionMutations => {
  const client: QueryClient = useQueryClient()
  const settle = async (): Promise<void> => {
    await Promise.all([
      client.invalidateQueries({ queryKey: RELEASE_KEYS.all(projectId) }),
      client.invalidateQueries({ queryKey: ISSUE_KEYS.project(projectId) }),
      client.invalidateQueries({ queryKey: ISSUE_KEYS.cross }),
    ])
  }

  return {
    create: useMutation<Version, Error, CreateVersionInput>({
      mutationFn: (input: CreateVersionInput): Promise<Version> => createVersion(projectId, input),
      onSettled: settle,
    }),
    update: useMutation<Version, Error, UpdateVersionVariables>({
      mutationFn: ({ id, change }: UpdateVersionVariables): Promise<Version> =>
        updateVersion(projectId, id, change),
      onSettled: settle,
    }),
    release: useMutation<Version, Error, ReleaseVersionVariables>({
      mutationFn: ({ id, input }: ReleaseVersionVariables): Promise<Version> =>
        releaseVersion(projectId, id, input),
      onSettled: settle,
    }),
    archive: useMutation<Version, Error, string>({
      mutationFn: (id: string): Promise<Version> => archiveVersion(projectId, id),
      onSettled: settle,
    }),
    remove: useMutation<void, Error, string>({
      mutationFn: (id: string): Promise<void> => deleteVersion(projectId, id),
      onSettled: settle,
    }),
  }
}
