// -- Imports bibliothèques --
import type { AvatarRef } from '@jalon/shared'

/** Compte actif trouvé dans l'annuaire */
export type DirectoryUser = {
  /** Identifiant du compte */
  id: string
  /** Nom affiché */
  displayName: string
  /** Adresse e-mail */
  email: string
  /** Intitulé de poste, ou null */
  jobTitle?: string | null
  /** Avatar du compte */
  avatar?: AvatarRef
}

/** Groupe trouvé dans l'annuaire */
export type DirectoryGroup = {
  /** Identifiant du groupe */
  id: string
  /** Nom du groupe */
  name: string
  /** Nombre de membres */
  memberCount: number
}
