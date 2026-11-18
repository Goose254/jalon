// -- Imports internes --
import type { AdminSpace, PageOrphan } from '@/types/spaces/spaces.types'

/** Propriétés du tableau des espaces de l'instance */
export type AdminSpacesTableProps = {
  spaces: readonly AdminSpace[]
  filtered: boolean
  onGrant: (space: AdminSpace) => void
}

/** Propriétés de la boîte « m'accorder l'accès » à un espace */
export type SpaceSelfGrantDialogProps = {
  space: AdminSpace | null
  onClose: () => void
}

/** Propriétés du tableau des pages restreintes sans lecteur */
export type OrphansTableProps = {
  orphans: readonly PageOrphan[]
  onLift: (orphan: PageOrphan) => void
}

/** Propriétés de la boîte de levée d'une restriction orpheline */
export type LiftOrphanDialogProps = {
  orphan: PageOrphan | null
  onClose: () => void
}
