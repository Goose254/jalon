// -- Imports internes --
import type { DialogTarget } from '@/pages/projects/settings/shared/shared.types'
import type { SummaryGroup, Version, VersionSummary } from '@/types/releases/releases.types'

/** Versions rangées par état : à venir, publiées, archivées */
export type VersionGroups = {
  upcoming: Version[]
  released: Version[]
  archived: Version[]
}

/** Nom d'un groupe de versions */
export type VersionGroupName = keyof VersionGroups

/** Boîtes de dialogue ouvertes sur une version : création et modification, publication, archivage, suppression */
export type VersionDialogState = {
  form: DialogTarget<Version>
  release: DialogTarget<Version>
  archive: DialogTarget<Version>
  remove: DialogTarget<Version>
}

/** Propriétés des boîtes de dialogue des versions */
export type VersionDialogsProps = {
  projectId: string
  /** Toutes les versions du projet : la version visée y est relue à jour, les autres servent de destination */
  versions: readonly Version[]
  dialogs: VersionDialogState
  /** Appelé quand la version supprimée n'existe plus */
  onRemoved?: () => void
}

/** Propriétés de la boîte de création ou de modification */
export type VersionFormDialogProps = {
  projectId: string
  /** Version à modifier ; nulle pour une création */
  version: Version | null
  opened: boolean
  onClose: () => void
}

/** Propriétés de la boîte de publication */
export type ReleaseDialogProps = {
  projectId: string
  version: Version | null
  versions: readonly Version[]
  opened: boolean
  onClose: () => void
}

/** Propriétés du résumé de ce que la version contient avant publication */
export type ReleaseSummaryProps = {
  projectId: string
  version: Version
  /** Détermine si la liste des tickets non terminés est lue */
  listed: boolean
}

/** Propriétés des boîtes d'archivage et de suppression */
export type VersionConfirmDialogProps = {
  projectId: string
  version: Version | null
  opened: boolean
  onClose: () => void
  onDone?: () => void
}

/** Propriétés des actions d'une version */
export type VersionActionsProps = {
  version: Version
  dialogs: VersionDialogState
}

/** Propriétés du tableau des versions d'un groupe */
export type VersionsTableProps = {
  projectId: string
  versions: readonly Version[]
  caption: string
  dialogs: VersionDialogState
  canManage: boolean
}

/** Propriétés d'un groupe de versions repliable */
export type VersionGroupProps = VersionsTableProps & {
  name: VersionGroupName
  /** Détermine si le groupe est déplié d'emblée */
  defaultOpen: boolean
}

/** Propriétés de la section des tickets d'une version */
export type VersionTicketsProps = {
  projectId: string
  version: Version
}

/** Propriétés des notes de version */
export type ReleaseNotesProps = {
  projectId: string
  versionId: string
}

/** Propriétés d'un groupe des notes de version */
export type NotesGroupProps = {
  projectId: string
  group: SummaryGroup
}

/** Résumé de livraison lu */
export type SummaryData = VersionSummary

/** Propriétés des dates d'une version */
export type VersionDatesProps = {
  version: Version
}

/** Résultat de la dernière copie des notes : rien, réussie ou refusée par le navigateur */
export type CopyState = 'idle' | 'copied' | 'failed'
