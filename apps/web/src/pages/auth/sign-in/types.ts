// -- Imports internes --
import type { SecondFactor } from '@/types/auth/login.types'

/** Écran affiché par la connexion */
export type SignInView =
  | { name: 'credentials' }
  | { name: 'factor'; factor: SecondFactor; factors: readonly SecondFactor[] }

/** Résultat de la connexion par GitLab, lu dans l'adresse : un ensemble fermé, jamais un texte reflété */
export type SsoOutcome =
  'request' | 'refused' | 'unavailable' | 'unverified' | 'requestRefused' | 'deactivated'

/** Propriétés de l'écran des identifiants */
export type CredentialsStepProps = {
  /** Détermine si la connexion par GitLab est offerte */
  gitlab: boolean
  /** Détermine si la connexion précédente a expiré (message à afficher) */
  expired: boolean
  /** Appelé avec les seconds facteurs quand le mot de passe est accepté */
  onFactors: (factors: readonly SecondFactor[]) => void
}

/** Propriétés d'un écran de second facteur */
export type FactorStepProps = {
  /** Appelé quand le facteur est accepté et la session ouverte */
  onSuccess: () => void
  /** Appelé quand l'état en attente de la connexion a expiré */
  onExpired: () => void
}

/** Propriétés de l'écran des seconds facteurs */
export type SecondFactorStepProps = FactorStepProps & {
  /** Facteur affiché */
  factor: SecondFactor
  /** Facteurs disponibles pour ce compte */
  factors: readonly SecondFactor[]
  /** Appelé avec le facteur choisi dans les liens */
  onSwitch: (factor: SecondFactor) => void
  /** Appelé pour revenir aux identifiants */
  onBack: () => void
}

/** Propriétés de la page de résultat de la connexion par GitLab */
export type SsoNoticePageProps = {
  /** Résultat à présenter */
  outcome: SsoOutcome
  /** Appelé pour revenir à la connexion */
  onBack: () => void
}

/** Textes du panneau et de l'en-tête d'un écran de connexion */
export type SignInCopy = {
  /** Titre du formulaire */
  title: string
  /** Phrase d'introduction */
  lead: string
  /** Accroche du panneau d'identité */
  headline: string
  /** Texte sous l'accroche */
  tagline: string
}
