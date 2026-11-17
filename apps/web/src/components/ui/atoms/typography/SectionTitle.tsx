// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import type { SectionTitleProps } from '@/components/ui/atoms/types/typography.types'
import classes from '@/components/ui/atoms/typography/Typography.module.css'

/**
 * Titre de section : le niveau choisit l'élément (`h2`, `h3`, `h4`) et sa taille, la même sur toutes les pages.
 * Le titre de la page est le seul `h1` ; un niveau n'en saute jamais un autre.
 */
export const SectionTitle = ({
  level,
  id,
  className,
  hidden = false,
  children,
}: SectionTitleProps): ReactElement => {
  const Heading = `h${level}` as const
  const names: string[] = [
    classes['title'] ?? '',
    classes[`level${level}`] ?? '',
    hidden ? 'jl-sr-only' : '',
    className ?? '',
  ]

  return (
    <Heading
      id={id}
      className={names.filter(Boolean).join(' ')}
    >
      {children}
    </Heading>
  )
}
