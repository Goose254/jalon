// -- Imports bibliothèques --
import type { PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type {
  ApiToken,
  GrantScope,
  ServiceAccount,
  ServiceAccountDetail,
  ServiceAccountGrant,
} from '@/types/integrations/serviceAccounts.types'

/** Propriétés du tableau des comptes de service */
export type AccountsTableProps = {
  accounts: readonly ServiceAccount[]
}

/** Propriétés de la cellule d'échéance des jetons d'un compte */
export type TokenExpiryCellProps = {
  /** Échéance la plus proche parmi les jetons actifs ; nulle sans jeton actif */
  iso: string | null
}

/** Propriétés de la boîte de création d'un compte de service */
export type NewAccountDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Propriétés d'une boîte ouverte sur un compte */
export type AccountDialogProps = {
  account: ServiceAccount
  opened: boolean
  onClose: () => void
  /** Appelé quand l'action a réussi, avant la fermeture */
  onDone?: () => void
}

/** Propriétés d'une carte du détail d'un compte */
export type AccountCardProps = {
  account: ServiceAccountDetail
}

/** Propriétés du tableau des accords d'un compte */
export type GrantsTableProps = {
  grants: readonly ServiceAccountGrant[]
  onRemove: (grant: ServiceAccountGrant) => void
}

/** Propriétés de la boîte d'ajout d'un accord */
export type AddGrantDialogProps = AccountDialogProps

/** Propriétés de la confirmation de retrait d'un accord */
export type RemoveGrantDialogProps = {
  accountId: string
  /** Accord à retirer ; nul quand la boîte est fermée */
  grant: ServiceAccountGrant | null
  opened: boolean
  onClose: () => void
}

/** Cible choisie d'un accord : un projet ou un espace et sa portée */
export type GrantTargetChoice = {
  scope: GrantScope
  /** Identifiant du projet ou de l'espace ; vide tant que rien n'est choisi */
  id: string
}

/** Propriétés du choix d'un projet ou d'un espace pour un accord */
export type TargetPickerProps = {
  scope: GrantScope
  value: string
  error?: string
  onChange: (id: string) => void
}

/** Propriétés du tableau des jetons */
export type TokensTableProps = {
  tokens: readonly ApiToken[]
  /** Projets et espaces du compte, pour nommer ceux que les jetons limitent */
  names: ReadonlyMap<string, string>
  onRevoke: (token: ApiToken) => void
}

/** Propriétés de la cellule de restriction d'un jeton */
export type NarrowingCellProps = {
  token: ApiToken
  /** Projets et espaces du compte, pour nommer ceux que le jeton limite */
  names: ReadonlyMap<string, string>
}

/** Propriétés de la boîte de création d'un jeton */
export type TokenDialogProps = {
  account: ServiceAccountDetail
  grants: readonly ServiceAccountGrant[]
  opened: boolean
  onClose: () => void
}

/** Propriétés de la confirmation de révocation d'un jeton */
export type RevokeTokenDialogProps = {
  accountId: string
  /** Jeton à révoquer ; nul quand la boîte est fermée */
  token: ApiToken | null
  opened: boolean
  onClose: () => void
}

/** Choix de la durée d'un jeton : un nombre de jours, ou `custom` pour une date */
export type ExpiryChoice = '30' | '90' | '180' | '365' | 'custom'

/** Restriction en cours de saisie dans la boîte d'un jeton */
export type NarrowingDraft = {
  limitPermissions: boolean
  permissions: ReadonlySet<PermissionKey>
  limitTargets: boolean
  projects: ReadonlySet<string>
  spaces: ReadonlySet<string>
}

/** Propriétés des champs de restriction d'un jeton */
export type NarrowingFieldsProps = {
  grants: readonly ServiceAccountGrant[]
  draft: NarrowingDraft
  onChange: (draft: NarrowingDraft) => void
  /** Clés de projet et d'espace que le compte détient : seules celles-ci se proposent */
  heldKeys: ReadonlySet<PermissionKey>
  /** Vrai quand la limite aux projets et espaces est cochée sans aucun choix */
  targetsMissing: boolean
}

/** Propriétés des pastilles d'échéance d'un jeton */
export type ExpiryBadgesProps = {
  /** Date d'expiration du jeton */
  iso: string
}

/** Saisie du formulaire de création d'un jeton */
export type TokenDraft = {
  name: string
  expiry: ExpiryChoice
  /** Date libre, `AAAA-MM-JJ`, utilisée quand la durée est `custom` */
  customDate: string
  narrowing: NarrowingDraft
}

/** Champ du formulaire d'un jeton que la validation a refusé */
export type TokenMissing = 'name' | 'expiry' | 'targets' | null

/** Propriétés du formulaire de création d'un jeton */
export type TokenFormProps = {
  draft: TokenDraft
  grants: readonly ServiceAccountGrant[]
  heldKeys: ReadonlySet<PermissionKey>
  missing: TokenMissing
  onChange: (draft: TokenDraft) => void
  onSubmit: () => void
}

/** Part de la phrase qui dit ce qu'un jeton atteint : le texte, et s'il nomme quelque chose */
export type ReachPart = {
  present: boolean
  text: string
}
