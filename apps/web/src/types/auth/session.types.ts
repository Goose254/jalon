// -- Imports bibliothèques --
import type { AvatarColor, DisplayPreferences, PermissionKey } from '@jalon/shared'

/** Réponse de GET /api/auth/me */
export type MeResponse = {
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
  /** Couleur d'avatar choisie, ou null */
  avatarColor?: AvatarColor | null
  /** Préférences d'affichage du compte */
  preferences?: DisplayPreferences | null
}
