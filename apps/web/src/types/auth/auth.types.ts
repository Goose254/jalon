// -- Imports bibliothèques --
import type { AvatarColor, AvatarRef, DisplayPreferences, PermissionKey } from '@jalon/shared'

/** Personne connectée */
export type AuthUser = {
  /** Identifiant du compte */
  id: string
  /** Adresse e-mail du compte */
  email: string
  /** Nom affiché dans l'interface */
  displayName: string
  /** Détermine si la personne administre l'instance */
  isInstanceAdmin: boolean
  /** Permissions accordées à l'échelle de l'instance */
  instancePermissions: readonly PermissionKey[]
  /** Couleur d'avatar choisie, ou null : celle d'origine */
  avatarColor?: AvatarColor | null
  /** Avatar de la personne : initiales, image intégrée ou image déposée */
  avatar?: AvatarRef
  /** Préférences d'affichage du compte */
  preferences?: DisplayPreferences | null
}

/** État d'authentification de l'interface */
export type AuthState = {
  /** Personne connectée, ou null sans session */
  user: AuthUser | null
  /** Enregistre la personne connectée */
  setUser: (user: AuthUser) => void
  /** Oublie la session côté interface */
  clear: () => void
}
