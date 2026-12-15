// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { AvatarRef, PermissionKey } from '@jalon/shared'

// -- Imports internes --
import type { IconName } from '@/components/ui/atoms/types/icon.types'

/** Propriétés de la mise en page de connexion */
export type AuthLayoutProps = {
  /** Titre du formulaire, titre de niveau 1 */
  title: string
  /** Phrase d'introduction sous le titre */
  lead?: ReactNode
  /** Phrase d'accroche du panneau d'identité */
  headline: string
  /** Texte sous l'accroche */
  tagline?: string
  /** Contenu qui remplace l'accroche dans le panneau d'identité (ligne de progression) */
  aside?: ReactNode
  /** Détermine si le piquet du logo se plante à l'affichage */
  plant?: boolean
  /** Contenu du formulaire */
  children: ReactNode
}

/** Propriétés d'une entrée de la navigation latérale */
export type NavItemProps = {
  /** Libellé de l'entrée */
  label: string
  /** Icône de l'entrée */
  icon: IconName
  /** Destination ; absente, l'entrée est désactivée avec l'étiquette « Bientôt » */
  to?: string
}

/** Entrée de navigation décrite par une clé de traduction */
export type NavEntry = {
  /** Clé de traduction du libellé */
  labelKey:
    | 'shell.nav.home'
    | 'shell.nav.projects'
    | 'shell.nav.mine'
    | 'shell.nav.documents'
    | 'shell.nav.users'
    | 'shell.nav.audit'
    | 'shell.nav.roles'
    | 'shell.nav.groups'
    | 'shell.nav.grants'
    | 'shell.nav.allProjects'
    | 'shell.nav.allSpaces'
    | 'shell.nav.pageOrphans'
    | 'shell.nav.integrations'
    | 'shell.nav.serviceAccounts'
    | 'shell.nav.guests'
    | 'shell.nav.settings'
  /** Icône de l'entrée */
  icon: IconName
  /** Destination ; absente, l'entrée est désactivée */
  to?: string
  /** Permission d'instance qui rend l'entrée visible ; absente, l'entrée est toujours visible */
  permission?: PermissionKey
}

/** Propriétés du menu de la personne connectée */
export type UserMenuProps = {
  /** Nom affiché */
  name: string
  /** Adresse e-mail */
  email: string
  /** Identifiant du compte, pour son image */
  id?: string
  /** Avatar du compte */
  avatar?: AvatarRef
  /** Appelé au clic sur « Se déconnecter » */
  onSignOut: () => void
}

/** Entrée du fil d'Ariane */
export type BreadcrumbItem = {
  /** Libellé affiché */
  label: string
  /** Adresse de l'entrée ; absente pour la page courante */
  to?: string
}

/** Propriétés du fil d'Ariane */
export type BreadcrumbProps = {
  /** Entrées, de la racine à la page courante */
  items: readonly BreadcrumbItem[]
}

/** Choix de thème du menu utilisateur */
export type ThemeChoice = {
  /** Valeur transmise à Mantine : light, dark ou auto */
  value: 'light' | 'dark' | 'auto'
  /** Clé de traduction du libellé */
  labelKey: 'shell.userMenu.themeLight' | 'shell.userMenu.themeDark' | 'shell.userMenu.themeAuto'
  /** Icône du choix */
  icon: IconName
}

/** Propriétés de la navigation latérale */
export type SidebarProps = {
  /** Section propre au contexte (l'arbre des pages d'un espace) ; absente, la navigation reste celle de l'application */
  section?: ReactNode
}

/** Propriétés de la coque de l'application */
export type AppShellProps = {
  /** Section de navigation propre au contexte, affichée sous les entrées principales */
  sidebarSection?: ReactNode
}

/** Propriétés de la coque de l'espace invité */
export type GuestShellProps = {
  /** Nom de l'invité connecté */
  name: string
  /** Appelé au clic sur « Se déconnecter » */
  onSignOut: () => void
  /** Écran affiché sous la barre */
  children: ReactNode
}
