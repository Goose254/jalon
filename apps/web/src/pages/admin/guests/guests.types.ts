// -- Imports bibliothèques --
import type { GuestAccountView, GuestScopeChoice } from '@jalon/shared'

/** Geste en attente de confirmation sur un compte invité */
export type GuestAdminAction = { kind: 'deactivate' | 'delete'; guest: GuestAccountView }

/** Propriétés du tableau des comptes invités */
export type GuestAccountsTableProps = {
  guests: readonly GuestAccountView[]
  busy: boolean
  onDeactivate: (guest: GuestAccountView) => void
  onActivate: (guest: GuestAccountView) => void
  onDelete: (guest: GuestAccountView) => void
  onScopes: (guest: GuestAccountView) => void
}

/** Propriétés de la carte d'invitation d'un invité */
export type GuestInviteCardProps = {
  choices: readonly GuestScopeChoice[]
}

/** Propriétés de la boîte des projets et espaces d'un invité */
export type GuestScopesDialogProps = {
  guest: GuestAccountView
  choices: readonly GuestScopeChoice[]
  onClose: () => void
}
