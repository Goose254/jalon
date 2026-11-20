// -- Imports bibliothèques --
import type { ReactNode } from 'react'

// -- Imports internes --
import type { EnrollmentFactor, Invitation } from '@/types/auth/enrollment.types'

/** Écran de l'activation */
export type InvitationStage =
  | { name: 'method' }
  | { name: 'password'; expired: boolean }
  | { name: 'factor' }
  | { name: 'totp' }
  | { name: 'passkey' }
  | { name: 'codes'; factor: EnrollmentFactor; codes: readonly string[] }

/** Propriétés du parcours d'activation */
export type InvitationFlowProps = {
  /** Jeton du lien reçu */
  token: string
  /** Invitation lue sur le serveur */
  invitation: Invitation
  /** Détermine si GitLab est offert comme méthode */
  gitlab: boolean
  /** Appelé quand le serveur dit le lien mort pendant le parcours */
  onDead: () => void
}

/** Propriétés de l'écran de choix de la méthode */
export type MethodStepProps = {
  /** Jeton du lien reçu */
  token: string
  /** Appelé pour passer au mot de passe */
  onPassword: () => void
}

/** Propriétés de l'écran du mot de passe */
export type NewPasswordStepProps = {
  /** Jeton du lien reçu */
  token: string
  /** Détermine si l'état d'activation précédent a expiré (message à afficher) */
  expired: boolean
  /** Appelé quand le mot de passe est accepté */
  onDone: () => void
  /** Appelé quand le serveur dit le lien mort */
  onDead: () => void
}

/** Propriétés de l'écran du choix du second facteur */
export type FactorStepProps = {
  /** Appelé avec le facteur choisi */
  onChoose: (factor: EnrollmentFactor) => void
}

/** Propriétés des écrans d'enrôlement d'un second facteur */
export type EnrollStepProps = {
  /** Appelé avec les codes de secours quand le facteur est confirmé */
  onEnrolled: (codes: readonly string[]) => void
  /** Appelé quand l'état d'activation a expiré */
  onExpired: () => void
}

/** Propriétés de l'écran des codes de secours */
export type RecoveryCodesStepProps = {
  /** Second facteur qui vient d'être activé */
  factor: EnrollmentFactor
  /** Codes à montrer, une seule fois */
  codes: readonly string[]
  /** Appelé quand l'état d'activation a expiré */
  onExpired: () => void
  /** Appelé quand le compte est activé, à la place de l'ouverture de l'accueil (l'installation poursuit sa route) */
  onCompleted?: () => void
}

/** Titre et introduction d'un écran d'activation */
export type InvitationCopy = {
  /** Titre du formulaire */
  title: string
  /** Introduction sous le titre */
  lead: ReactNode
}
