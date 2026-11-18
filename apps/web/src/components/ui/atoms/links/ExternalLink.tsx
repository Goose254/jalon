// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/links/Links.module.css'
import type { ExternalLinkProps } from '@/components/ui/atoms/types/link.types'

/** Détermine si l'adresse est en http ou https : tout autre schéma (`javascript:`, `data:`) ne devient jamais un lien. */
const isWebUrl = (value: string): boolean => /^https?:\/\//i.test(value)

/**
 * Lien vers une adresse extérieure : il s'ouvre dans un nouvel onglet sans transmettre la page d'origine.
 * Sans adresse utilisable, le texte s'affiche tel quel, jamais un lien mort.
 */
export const ExternalLink = ({
  href,
  struck = false,
  mono = false,
  children,
}: ExternalLinkProps): ReactElement => {
  const names: string = [mono ? classes['mono'] : '', struck ? classes['struck'] : '']
    .filter(Boolean)
    .join(' ')

  if (href === null || !isWebUrl(href)) {
    return <span className={names || undefined}>{children}</span>
  }

  return (
    <a
      className={names || undefined}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </a>
  )
}
