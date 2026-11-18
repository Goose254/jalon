// -- Imports bibliothèques --
import type { ReactNode } from 'react'

/** Propriétés d'un lien vers une adresse extérieure à l'application */
export type ExternalLinkProps = {
  /** Adresse de la cible ; absente ou qui n'est pas en http ou https, le texte s'affiche sans lien */
  href: string | null
  /** Détermine si le texte est barré (une branche supprimée) */
  struck?: boolean
  /** Détermine si le texte est en police à chasse fixe (noms de branches, empreintes) */
  mono?: boolean
  /** Texte du lien */
  children: ReactNode
}
