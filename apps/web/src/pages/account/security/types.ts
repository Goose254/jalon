// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { AccountFailureKind, SecuritySummary } from '@/types/account/security.types'

/** Textes propres à un écran pour certaines natures d'échec ; les autres ont le texte commun */
export type FailureOverrides = Partial<Record<AccountFailureKind, string>>

/** Propriétés d'un état de chargement ou d'échec dans une carte */
export type CardStateProps = {
  /** Détermine si le chargement a échoué */
  failed: boolean
  /** Relance le chargement */
  onRetry: () => void
}

/** Propriétés d'une carte qui dépend de l'état de sécurité */
export type SummaryCardProps = {
  /** État de sécurité du compte */
  summary: SecuritySummary
}

/** Propriétés d'une boîte de dialogue qui se ferme d'elle-même */
export type DialogProps = {
  /** Appelé quand la boîte se ferme sans rien avoir changé */
  onClose: () => void
  /** Appelé quand l'action a réussi ; la boîte est alors à fermer */
  onDone: () => void
}

/** Propriétés de la boîte de début d'association au fournisseur de connexion unique */
export type IdentityDialogProps = {
  /** Libellé du fournisseur */
  label: string
  /** Appelé à la fermeture de la boîte */
  onClose: () => void
}

/** Propriétés de la boîte de dissociation */
export type IdentityUnlinkDialogProps = IdentityDialogProps & {
  /** Appelé quand la dissociation a réussi ; la boîte est alors à fermer */
  onDone: () => void
}

/** Propriétés de la boîte de retrait d'une clé d'accès */
export type PasskeyRemoveDialogProps = DialogProps & {
  /** Identifiant de la clé */
  id: string
  /** Nom de la clé */
  name: string
}

/** Propriétés de la boîte de renommage d'une clé d'accès */
export type PasskeyRenameDialogProps = DialogProps & {
  /** Identifiant de la clé */
  id: string
  /** Nom actuel de la clé */
  name: string
}

/** Propriétés du formulaire qui demande le mot de passe actuel */
export type CurrentPasswordFormProps = {
  /** Phrase d'introduction */
  lead: string
  /** Mot de passe saisi */
  value: string
  /** Appelé à chaque saisie */
  onChange: (value: string) => void
  /** Appelé à la validation du formulaire (touche Entrée) */
  onSubmit: () => void
  /** Texte de l'échec à annoncer, ou null */
  failure: string | null
  /** Contenu ajouté sous le champ */
  children?: ReactNode
}

/** Propriétés d'une ligne de la liste des clés d'accès */
export type PasskeyRowProps = {
  /** Détermine si la clé est la dernière seconde vérification du compte */
  lastFactor: boolean
  /** Appelé au clic sur Supprimer */
  onRemove: () => void
  /** Appelé au clic sur Renommer */
  onRename: () => void
  /** Nom de la clé */
  name: string
  /** Date d'ajout, au format ISO */
  createdAt: string
  /** Dernière utilisation, au format ISO, ou null */
  lastUsedAt: string | null
}

/** Propriétés de la cellule de l'appareil d'une session */
export type DeviceCellProps = {
  /** Agent utilisateur de l'appareil, ou null */
  userAgent: string | null
  /** Détermine si la session est la courante */
  current: boolean
}

/** Propriétés de la boîte de remplacement de l'application d'authentification */
export type TotpReplaceDialogProps = DialogProps & {
  /** Détermine si une application est déjà configurée (remplacement) ou non (première configuration) */
  replacing: boolean
}

/** Propriétés de la boîte de régénération des codes de secours */
export type RecoveryDialogProps = {
  /** Appelé à la fermeture de la boîte */
  onClose: () => void
}
