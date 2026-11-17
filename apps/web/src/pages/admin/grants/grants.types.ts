// -- Imports internes --
import type { AccessBinding } from '@/types/admin/authz.types'

/** Type de détenteur d'un accord */
export type GrantPrincipal = 'user' | 'group'

/** Filtre de la liste : tous les accords, ceux des personnes ou ceux des groupes */
export type GrantsFilterValue = 'all' | 'user' | 'group'

/** Propriétés du tableau des accords */
export type GrantsTableProps = {
  grants: readonly AccessBinding[]
  /** Détermine si un filtre est actif, pour choisir le texte de l'état vide */
  filtered: boolean
  onRemove: (grant: AccessBinding) => void
}

/** Propriétés de la cellule du détenteur d'un accord */
export type GrantPrincipalCellProps = {
  grant: AccessBinding
}

/** Propriétés de la boîte d'ajout d'un accord */
export type AddGrantDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de retrait d'un accord */
export type RemoveGrantDialogProps = {
  /** Accord à retirer ; nul quand la boîte est fermée */
  grant: AccessBinding | null
  onClose: () => void
}
