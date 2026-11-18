// -- Imports internes --
import type { ProjectMember } from '@/types/projects/projects.types'
import type {
  PageView,
  RestrictionKind,
  RestrictionSide,
  SpaceView,
} from '@/types/spaces/spaces.types'

/** Propriétés de la boîte des restrictions d'une page */
export type RestrictionsDialogProps = {
  space: SpaceView
  page: PageView
  opened: boolean
  onClose: () => void
  /** Adresse d'une page, pour nommer les ancêtres dont la restriction est héritée */
  pagePath: (pageId: string) => string
}

/** Propriétés d'une nature de restriction */
export type RestrictionSectionProps = {
  pageId: string
  kind: RestrictionKind
  side: RestrictionSide
  members: readonly ProjectMember[]
  pagePath: (pageId: string) => string
}

/** Propriétés du sélecteur de personnes et de groupes de l'espace */
export type PrincipalPickerProps = {
  members: readonly ProjectMember[]
  /** Comptes et groupes déjà dans la liste, à ne pas reproposer */
  taken: ReadonlySet<string>
  pending: boolean
  onAdd: (type: 'user' | 'group', id: string) => void
}
