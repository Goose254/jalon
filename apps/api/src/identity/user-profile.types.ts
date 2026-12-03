// -- Imports bibliothèques --
import type { AvatarColor, AvatarRef, DisplayPreferences } from '@jalon/shared'

/** Ce qu'une personne a renseigné sur elle-même ; l'adresse et le nom d'affichage en font partie. */
export type UserProfile = {
  id: string
  email: string
  displayName: string
  firstName: string
  lastName: string
  /** Nom d'affichage choisi ; nul : « prénom nom ». */
  preferredName: string | null
  jobTitle: string | null
  avatarColor: AvatarColor | null
  /** L'avatar tel que toutes les vues le citent : initiales, image intégrée ou image déposée. */
  avatar: AvatarRef
  createdAt: Date
}

/** Champs de profil modifiables ; `displayName` est recalculé par l'appelant. */
export type ProfileChange = {
  firstName?: string
  lastName?: string
  preferredName?: string | null
  jobTitle?: string | null
  avatarColor?: AvatarColor | null
  displayName?: string
}

/** Préférences d'affichage d'une personne. */
export type UserPreferences = DisplayPreferences

/** Issue d'un changement d'adresse : la nouvelle adresse peut appartenir à un autre compte. */
export type EmailApplied = 'changed' | 'taken' | 'not_found'
