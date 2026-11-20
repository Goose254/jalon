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
import { addRelation, removeRelation, setFavourite } from '@/services/spaces/pageLinks.service'
import {
  archivePage,
  createPage,
  duplicatePage,
  liftRestriction,
  movePage,
  restorePage,
  setRestriction,
  updatePage,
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
  PageRelation,
  RelationTarget,
  RestrictionKind,
  UpdatePageInput,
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

/** Copie d'une page à côté de l'original ; renvoie la copie. */
export const useDuplicatePage = (): UseMutationResult<PageView, Error, string> =>
  useSpaceMutation((pageId: string): Promise<PageView> => duplicatePage(pageId))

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
  update: UseMutationResult<PageView, Error, UpdatePageInput>
  setRestriction: UseMutationResult<
    void,
    Error,
    { kind: RestrictionKind; principals: PrincipalRef[] }
  >
  lift: UseMutationResult<void, Error, RestrictionKind>
}

/** Titre et restrictions d'une page. */
export const usePageMutations = (pageId: string): PageMutations => ({
  update: useSpaceMutation((input: UpdatePageInput): Promise<PageView> =>
    updatePage(pageId, input),
  ),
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

/** Ajout d'un lien explicite depuis une page. */
export const useAddRelation = (
  pageId: string,
): UseMutationResult<PageRelation, Error, { target: RelationTarget; note: string }> =>
  useSpaceMutation(
    ({ target, note }: { target: RelationTarget; note: string }): Promise<PageRelation> =>
      addRelation(pageId, target, note),
  )

/** Retrait d'un lien explicite d'une page. */
export const useRemoveRelation = (pageId: string): UseMutationResult<void, Error, string> =>
  useSpaceMutation((relationId: string): Promise<void> => removeRelation(pageId, relationId))

/** Mise en favori ou retrait d'une page ou d'un dossier. */
export const useSetFavourite = (pageId: string): UseMutationResult<void, Error, boolean> =>
  useSpaceMutation((starred: boolean): Promise<void> => setFavourite(pageId, starred))
