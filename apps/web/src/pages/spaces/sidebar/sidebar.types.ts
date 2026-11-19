// -- Imports internes --
import type { PageNode, ReferenceItem, SpaceView } from '@/types/spaces/spaces.types'

/** Propriétés de la section « Pages » de la navigation : l'espace ouvert et l'arbre de ses pages */
export type SpacesSidebarProps = {
  space: SpaceView
  /** Page ou dossier ouvert ; nul quand seule la racine de l'espace est affichée */
  pageId: string | null
}

/** Adresses d'un espace dans son cadre : l'espace lui-même, ou le projet dont il est la base de connaissances */
export type SpaceFrame = {
  rootPath: string
  pagePath: (pageId: string) => string
  settingsPath: string | null
}

/** Propriétés de l'en-tête de la section */
export type SidebarHeaderProps = {
  space: SpaceView
  frame: SpaceFrame
}

/** Propriétés du filtre rapide par titre */
export type TreeFilterProps = {
  value: string
  onChange: (value: string) => void
}

/** Propriétés de la liste des pages dont le titre correspond au filtre */
export type FilterResultsProps = {
  nodes: readonly PageNode[]
  byId: ReadonlyMap<string, PageNode>
  query: string
  pagePath: (pageId: string) => string
  currentId: string | null
}

/** Propriétés d'un groupe de raccourcis (favoris, récentes) */
export type PinnedGroupProps = {
  /** Titre du groupe */
  title: string
  items: readonly ReferenceItem[]
  pagePath: (pageId: string) => string
  currentId: string | null
  /** Détermine si le groupe est déplié au départ */
  initiallyOpen: boolean
}
