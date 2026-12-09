// -- Imports internes --
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Motif pour lequel un fichier n'est pas envoyé, décelé avant l'envoi */
export type ImportRefusal = 'type' | 'tooLarge' | 'binary' | 'empty' | 'tooMany'

/** Étape d'un fichier dans l'import */
export type ImportStatus = 'waiting' | 'sending' | 'done' | 'failed'

/** Un fichier choisi pour l'import */
export type ImportEntry = {
  /** Clé stable de la ligne */
  key: string
  fileName: string
  /** Taille du fichier, en octets */
  size: number
  /** Titre que prendra la page ; modifiable avant l'envoi */
  title: string
  /** Texte du fichier, envoyé tel quel ; vide pour un fichier refusé */
  markdown: string
  /** Motif du refus ; nul pour un fichier à envoyer */
  refusal: ImportRefusal | null
  status: ImportStatus
  /** Page créée, une fois le fichier importé */
  pageId: string | null
  /** Refus du serveur */
  error: Error | null
}

/** Phase de l'import : choix des fichiers, envoi, puis résultat */
export type ImportPhase = 'choosing' | 'running' | 'finished'

/** Ce que renvoie le hook de l'import */
export type MarkdownImport = {
  entries: readonly ImportEntry[]
  phase: ImportPhase
  /** Lit les fichiers choisis ou déposés et les ajoute à la liste */
  add: (files: readonly File[]) => Promise<void>
  rename: (key: string, title: string) => void
  remove: (key: string) => void
  /** Envoie les fichiers acceptés, un par un */
  run: () => Promise<void>
  /** Vide la liste et revient au choix des fichiers */
  reset: () => void
}

/** Parent des pages importées ; nul pour la racine de l'espace */
export type ImportParent = { id: string; title: string } | null

/** Propriétés de la boîte d'import de fichiers Markdown */
export type MarkdownImportDialogProps = {
  space: SpaceView
  parent: ImportParent
  opened: boolean
  onClose: () => void
  /** Ouvre une page importée */
  onOpen: (pageId: string) => void
}

/** Propriétés d'une ligne de la liste des fichiers */
export type MarkdownImportRowProps = {
  entry: ImportEntry
  /** Détermine si le titre se modifie encore */
  editable: boolean
  onRename: (title: string) => void
  onRemove: () => void
}
