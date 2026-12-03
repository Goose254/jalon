// -- Imports bibliothèques --
import type { AvatarColor, AvatarRef, DisplayPreferences } from '@jalon/shared'

/** Ce que la page du profil propose pour l'adresse */
export type EmailChangeAvailability = 'available' | 'mail_unconfigured' | 'no_password'

/** Profil du compte connecté, tel que GET /api/account/profile le sert */
export type AccountProfile = {
  /** Adresse e-mail du compte */
  email: string
  /** Nom affiché partout dans l'interface */
  displayName: string
  /** Prénom */
  firstName: string
  /** Nom de famille, vide pour un compte qui n'en a pas */
  lastName: string
  /** Nom d'affichage choisi, ou null : « prénom nom » */
  preferredName: string | null
  /** Intitulé de poste, ou null */
  jobTitle: string | null
  /** Couleur de l'avatar, ou null : celle d'origine */
  avatarColor: AvatarColor | null
  /** Avatar du compte : initiales, image intégrée ou image déposée */
  avatar: AvatarRef
  /** Date de création du compte, au format ISO */
  memberSince: string
  /** Méthodes de connexion en place */
  signIn: {
    /** Détermine si le compte a un mot de passe */
    password: boolean
    /** Détermine si une application d'authentification est configurée */
    authenticator: boolean
    /** Nombre de clés d'accès */
    passkeys: number
    /** Fournisseur de connexion unique associé */
    provider: { linked: boolean; username: string | null }
  }
  /** Noms des rôles d'instance du compte */
  instanceRoles: string[]
  /** Ce qui est offert pour changer l'adresse */
  emailChange: EmailChangeAvailability
}

/** Changement partiel du profil */
export type ProfileChange = {
  /** Prénom */
  firstName?: string
  /** Nom de famille */
  lastName?: string
  /** Nom d'affichage choisi ; vide ou null : retour à « prénom nom » */
  preferredName?: string | null
  /** Intitulé de poste ; vide ou null : effacé */
  jobTitle?: string | null
  /** Couleur de l'avatar */
  avatarColor?: AvatarColor | null
}

/** Demande de changement d'adresse */
export type EmailChangeRequest = {
  /** Mot de passe actuel */
  currentPassword: string
  /** Nouvelle adresse */
  newEmail: string
}

/** Préférences d'affichage du compte */
export type AccountPreferences = DisplayPreferences

/** Changement partiel des préférences d'affichage */
export type PreferencesChange = Partial<DisplayPreferences>
