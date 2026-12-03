// -- Imports internes --
import type { AccountProfile } from '@/types/account/profile.types'

/** Propriétés d'une carte du profil */
export type ProfileCardProps = {
  /** Profil du compte connecté */
  profile: AccountProfile
}

/** Propriétés de la boîte de changement d'adresse */
export type EmailChangeDialogProps = {
  /** Appelé à la fermeture de la boîte */
  onClose: () => void
}

/** Résultat de l'ouverture du lien de confirmation, ou null tant qu'aucun lien n'est ouvert */
export type EmailConfirmationState = 'done' | 'failed' | null

/** Propriétés de la carte de l'adresse : le profil et ce qu'a donné l'ouverture du lien de confirmation */
export type EmailCardProps = ProfileCardProps & {
  /** Résultat de l'ouverture du lien de confirmation, ou null */
  confirmation: EmailConfirmationState
}

/** Champs saisis du formulaire des noms */
export type NamesDraft = {
  firstName: string
  lastName: string
  preferredName: string
  jobTitle: string
}

/** Clé de traduction du problème de chaque champ saisi, quand il y en a un */
export type NamesProblems = Partial<Record<keyof NamesDraft, string>>
