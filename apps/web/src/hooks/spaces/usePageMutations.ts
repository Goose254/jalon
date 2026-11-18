// -- Imports bibliothèques --
import type { Document } from '@jalon/editor'
import type { UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { useSpaceMutation } from '@/hooks/spaces/useSpaceMutation'
import { removePageAttachment } from '@/services/spaces/pageAttachments.service'
import {
  addPageComment,
  editPageComment,
  removePageComment,
  setCommentResolved,
} from '@/services/spaces/pageComments.service'
import {
  archivePage,
  createPage,
  liftRestriction,
  movePage,
  renamePage,
  restorePage,
  setRestriction,
} from '@/services/spaces/pages.service'
import { createVersion, labelVersion, restoreVersion } from '@/services/spaces/versions.service'
import type {
  ArchivePageInput,
  CreatePageInput,
  CreatedVersion,
  MovePageInput,
  PageComment,
  PageView,
  PrincipalRef,
  RestrictionKind,
  VersionSummary,
} from '@/types/spaces/spaces.types'

/** Création d'une page dans un espace. */
export const useCreatePage = (
  spaceId: string,
): UseMutationResult<PageView, Error, CreatePageInput> =>
  useSpaceMutation((input: CreatePageInput): Promise<PageView> => createPage(spaceId, input))

/** Déplacement d'une page. */
export const useMovePage = (): UseMutationResult<void, Error, MovePageInput> =>
  useSpaceMutation((input: MovePageInput): Promise<void> => movePage(input))

/** Archivage d'une page, avec ou sans ses descendantes ; renvoie le nombre de pages archivées. */
export const useArchivePage = (): UseMutationResult<number, Error, ArchivePageInput> =>
  useSpaceMutation(({ pageId, withChildren }: ArchivePageInput): Promise<number> =>
    archivePage(pageId, withChildren),
  )

/** Restauration d'une page archivée. */
export const useRestorePage = (): UseMutationResult<void, Error, string> =>
  useSpaceMutation((pageId: string): Promise<void> => restorePage(pageId))

/** Mutations d'une page ouverte */
export type PageMutations = {
  rename: UseMutationResult<PageView, Error, string>
  setRestriction: UseMutationResult<
    void,
    Error,
    { kind: RestrictionKind; principals: PrincipalRef[] }
  >
  lift: UseMutationResult<void, Error, RestrictionKind>
}

/** Titre et restrictions d'une page. */
export const usePageMutations = (pageId: string): PageMutations => ({
  rename: useSpaceMutation((title: string): Promise<PageView> => renamePage(pageId, title)),
  setRestriction: useSpaceMutation(
    ({ kind, principals }: { kind: RestrictionKind; principals: PrincipalRef[] }): Promise<void> =>
      setRestriction(pageId, kind, principals),
  ),
  lift: useSpaceMutation((kind: RestrictionKind): Promise<void> => liftRestriction(pageId, kind)),
})

/** Mutations de l'historique d'une page */
export type VersionMutations = {
  create: UseMutationResult<CreatedVersion, Error, string>
  label: UseMutationResult<VersionSummary, Error, { versionId: string; label: string | null }>
  restore: UseMutationResult<PageView, Error, string>
}

/** Version prise sur demande, libellé d'une version et restauration. */
export const useVersionMutations = (pageId: string): VersionMutations => ({
  create: useSpaceMutation((label: string): Promise<CreatedVersion> =>
    createVersion(pageId, label),
  ),
  label: useSpaceMutation(
    ({ versionId, label }: { versionId: string; label: string | null }): Promise<VersionSummary> =>
      labelVersion(pageId, versionId, label),
  ),
  restore: useSpaceMutation((versionId: string): Promise<PageView> =>
    restoreVersion(pageId, versionId),
  ),
})

/** Mutations des commentaires d'une page */
export type PageCommentMutations = {
  add: UseMutationResult<PageComment, Error, Document>
  edit: UseMutationResult<PageComment, Error, { commentId: string; body: Document }>
  remove: UseMutationResult<void, Error, string>
  resolve: UseMutationResult<PageComment, Error, { commentId: string; resolved: boolean }>
}

/** Ajout, modification, suppression et résolution des commentaires d'une page. */
export const usePageCommentMutations = (pageId: string): PageCommentMutations => ({
  add: useSpaceMutation((body: Document): Promise<PageComment> => addPageComment(pageId, body)),
  edit: useSpaceMutation(
    ({ commentId, body }: { commentId: string; body: Document }): Promise<PageComment> =>
      editPageComment(pageId, commentId, body),
  ),
  remove: useSpaceMutation((commentId: string): Promise<void> =>
    removePageComment(pageId, commentId),
  ),
  resolve: useSpaceMutation(
    ({ commentId, resolved }: { commentId: string; resolved: boolean }): Promise<PageComment> =>
      setCommentResolved(pageId, commentId, resolved),
  ),
})

/** Retrait d'une pièce jointe d'une page. */
export const useRemovePageAttachment = (pageId: string): UseMutationResult<void, Error, string> =>
  useSpaceMutation((attachmentId: string): Promise<void> =>
    removePageAttachment(pageId, attachmentId),
  )
