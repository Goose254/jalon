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

/** Image choisie par la personne, décodée, en attente de cadrage */
export type PickedImage = {
  /** Adresse `data:` du fichier : la politique de sécurité du site n'autorise pas `blob:` pour les images */
  url: string
  /** Image décodée, d'où la partie cadrée est dessinée */
  image: HTMLImageElement
  /** Largeur d'origine, en pixels */
  width: number
  /** Hauteur d'origine, en pixels */
  height: number
}

/** Propriétés de la boîte de cadrage de la photo */
export type AvatarCropDialogProps = {
  /** Image à cadrer */
  picked: PickedImage
  /** Appelé à la fermeture de la boîte, sans envoi */
  onClose: () => void
  /** Appelé quand l'image a été envoyée */
  onDone: () => void
}

/** Section du choix d'avatar affichée */
export type AvatarSection = 'initials' | 'preset' | 'image'

/** Propriétés d'une section du choix d'avatar : le profil, et ce qu'elle annonce à la carte */
export type AvatarPanelProps = ProfileCardProps & {
  /** Appelé avec le texte du résultat d'un changement, ou null pour l'effacer */
  onNotice: (notice: AvatarNotice | null) => void
}

/** Résultat d'un changement d'avatar, à annoncer */
export type AvatarNotice = {
  /** Réussite ou échec */
  tone: 'ok' | 'danger'
  /** Texte */
  text: string
}
