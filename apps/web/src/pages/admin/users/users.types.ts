// -- Imports internes --
import type { UserMutations } from '@/hooks/admin/types'
import type { AccessDecision, AccessRequest } from '@/types/admin/requests.types'
import type {
  AdminSession,
  AdminUser,
  IssuedLink,
  SignInProvider,
  UserDetail,
  UserStatus,
  UserFactors,
} from '@/types/admin/users.types'

/** Onglet de la page des utilisateurs */
export type UsersTabValue = 'users' | 'requests'

/** Choix du filtre de statut : un statut ou tous les comptes */
export type StatusChoice = UserStatus | 'all'

/** Propriétés de l'onglet des utilisateurs */
export type UsersTabProps = {
  /** Appelé au choix d'une ligne */
  onOpen: (user: AdminUser) => void
}

/** Propriétés du tableau des utilisateurs */
export type UsersTableProps = {
  users: readonly AdminUser[]
  /** Détermine si une recherche ou un filtre est actif, pour choisir le texte de l'état vide */
  filtered: boolean
  onOpen: (user: AdminUser) => void
}

/** Propriétés des méthodes de connexion */
export type SignInMethodsProps = {
  providers: readonly SignInProvider[]
}

/** Propriétés de la boîte d'invitation */
export type InviteDialogProps = {
  opened: boolean
  onClose: () => void
}

/** Propriétés du panneau de détail */
export type UserDetailPanelProps = {
  /** Compte ouvert ; nul quand le panneau est fermé */
  user: AdminUser | null
  onClose: () => void
}

/** Propriétés du contenu du panneau de détail */
export type UserDetailBodyProps = {
  detail: UserDetail
  /** Identifiant de la personne connectée, pour interdire de se désactiver ou de se rétrograder */
  currentUserId: string | undefined
}

/** Propriétés de la section « Identité » : les noms et l'adresse, modifiables par l'administrateur */
export type UserIdentitySectionProps = {
  user: AdminUser
  /** Vrai quand le compte est celui d'un administrateur que la personne connectée ne peut pas modifier */
  locked: boolean
  mutations: UserMutations
  onError: (error: Error | null) => void
}

/** Propriétés de la section « Compte » */
export type UserAccountSectionProps = {
  user: AdminUser
  factors: UserFactors
}

/** Propriétés de la section des sessions */
export type UserSessionsSectionProps = {
  sessions: readonly AdminSession[]
  /** Vrai quand les sessions sont celles d'un administrateur que le viewer ne peut pas modifier */
  locked: boolean
  mutations: UserMutations
  onError: (error: Error | null) => void
}

/** Propriétés de la section des assistants connectés d'un compte */
export type UserAssistantsSectionProps = {
  /** Compte administré */
  userId: string
  /** Vrai quand le compte est un administrateur que le viewer ne peut pas modifier */
  locked: boolean
}

/** Propriétés de la section des actions */
export type UserActionsSectionProps = {
  user: AdminUser
  sessionCount: number
  isSelf: boolean
  /** Vrai quand le viewer tient toutes les clés d'instance : seul il touche aux administrateurs */
  canManageAdmins: boolean
  mutations: UserMutations
  onError: (error: Error | null) => void
}

/** Lien affiché dans le panneau : sa nature décide du libellé */
export type ShownLink = IssuedLink & {
  kind: 'reset' | 'invite'
}

/** Confirmation ouverte depuis le panneau */
export type PendingConfirmation = 'deactivate' | 'revokeInvitation' | null

/** Propriétés du bloc d'un lien à transmettre */
export type SecretLinkProps = {
  label: string
  hint?: string
  link: string
  mailSent: boolean
  /** Message affiché quand l'e-mail n'est pas parti */
  mailFailedText: string
  /** Message de réussite affiché au-dessus du lien */
  intro?: string
}

/** Propriétés du message d'erreur d'une action */
export type ActionErrorProps = {
  error: Error
}

/** Propriétés de la confirmation de désactivation */
export type DeactivateDialogProps = {
  opened: boolean
  name: string
  sessionCount: number
  loading: boolean
  error: Error | null
  onConfirm: () => void
  onCancel: () => void
}

/** Propriétés de la confirmation de révocation d'invitation */
export type RevokeInvitationDialogProps = {
  opened: boolean
  name: string
  loading: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Propriétés du tableau des demandes d'accès */
export type AccessRequestsTableProps = {
  requests: readonly AccessRequest[]
  caption: string
  /** Détermine si les décisions sont proposées (demandes en attente) */
  decidable: boolean
  pendingId: string | null
  onDecide: (request: AccessRequest, decision: AccessDecision) => void
}

/** Propriétés de la boîte qui confirme l'association d'une demande à un compte existant */
export type AccessRequestLinkDialogProps = {
  request: AccessRequest
  loading: boolean
  onConfirm: () => void
  onCancel: () => void
}
