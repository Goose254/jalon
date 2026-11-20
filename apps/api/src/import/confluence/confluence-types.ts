// -- Imports internes --
import type { PageRestrictions } from './confluence-client.js'
import type { ConfluenceSpace } from './confluence-schemas.js'
import type { Findings } from '../jira/findings.js'

/** Où va un espace Confluence : la base de connaissances d'un projet, un espace autonome, ou nulle part. */
export type SpaceTarget =
  | { kind: 'project'; projectKey: string }
  | { kind: 'space'; key: string; name: string; description: string }
  | { kind: 'skip' }

/** Ce que Jalon a déjà d'une page importée : sa ligne, la version de la source et la date posée à l'import. */
export type ImportedPageState = {
  pageId: string
  sourceVersion: number | null
  stampedAt: Date | null
  updatedAt: Date
}

/**
 * Ce que l'import fera d'une page : la créer, la mettre à jour (version de Confluence plus récente), la laisser
 * (rien de neuf) ou la laisser parce qu'elle a été modifiée dans Jalon depuis l'import.
 */
export type PageAction = 'create' | 'update' | 'unchanged' | 'edited'

export type PlannedAttachment = {
  id: string
  fileName: string
  downloadLink: string
  size: number
  mediaType: string
  createdAt: Date | null
  authorId: string | null
  /** Déjà importée lors d'un passage précédent. */
  imported: boolean
}

export type PlannedPage = {
  id: string
  /** Un dossier n'a ni corps, ni pièces jointes, ni versions, ni étiquettes : seul son nom et sa place comptent. */
  kind: 'page' | 'folder'
  title: string
  parentId: string | null
  depth: number
  versionNumber: number
  versionDate: Date | null
  createdAt: Date | null
  authorId: string | null
  editorId: string | null
  restriction: PageRestrictions
  labels: string[]
  attachments: PlannedAttachment[]
  action: PageAction
  /** Numéro de version déjà importé lors d'un passage précédent, ou `null`. */
  importedVersion: number | null
  /** Identifiant Jalon de la page, quand elle existe déjà. */
  jalonId: string | null
}

/** Le plan d'un espace : ce qu'il y a à lire, créer, mettre à jour et ce qui est laissé de côté. */
export type SpacePlan = {
  space: ConfluenceSpace
  target: Exclude<SpaceTarget, { kind: 'skip' }>
  /** Ce qui empêche d'importer l'espace. */
  blockers: string[]
  /** Pages à importer, parents avant enfants, sœurs dans l'ordre de Confluence. */
  pages: PlannedPage[]
  /** Identifiants Confluence des pages et dossiers restreints (importés ou non). */
  restricted: { id: string; kind: 'page' | 'folder'; imported: boolean; mapped: boolean }[]
  /** Identifiants Confluence des pages modifiées dans Jalon depuis l'import. */
  edited: string[]
  maxDepth: number
  /** Macros et éléments gardés en texte, par nom. */
  unsupported: Record<string, number>
  findings: Findings
  counts: {
    pagesRead: number
    /** Dossiers trouvés : par le parent des pages, puis par les enfants directs des dossiers déjà trouvés. */
    foldersRead: number
    attachmentBytes: number
  }
}

/** L'issue d'un espace dans le rapport. */
export type SpaceOutcome = {
  plan: SpacePlan
  status: 'ready' | 'blocked' | 'imported' | 'failed'
  failure: string | null
  /** Ce que l'écriture a fait, quand elle a eu lieu. */
  written: string | null
}

/** Les espaces que l'import a lus sans les importer, avec la raison. */
export type SkippedSpaces = {
  personal: number
  archived: number
  system: number
  unmapped: string[]
  skippedByMapping: string[]
  outsideSelection: number
}
