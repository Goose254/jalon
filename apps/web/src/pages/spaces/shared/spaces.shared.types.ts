// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { PageNode, SpaceView } from '@/types/spaces/spaces.types'

/** Propriétés d'un état d'échec de chargement d'un espace ou d'une page */
export type SpaceFailureProps = {
  error: Error | null
  onRetry: () => void
}

/** Contexte que la page d'un espace transmet à ses sous-routes */
export type SpaceContext = {
  space: SpaceView
}

/** Ce qu'une personne peut faire dans un espace, lu de ses permissions et de l'archivage */
export type SpaceAccess = {
  /** Créer des pages */
  create: boolean
  /** Archiver et restaurer des pages */
  remove: boolean
  /** Poser des restrictions */
  restrict: boolean
  /** Détermine si l'espace est archivé : lecture seule pour tout le monde */
  archived: boolean
}

/** Permission lue sur un espace ou une page */
export type HasPermission = (key: PermissionKey) => boolean

/** Nœud de l'arbre prêt à s'afficher : la page et ce que l'arbre en sait */
export type TreeEntry = PageNode & {
  hasChildren: boolean
}
