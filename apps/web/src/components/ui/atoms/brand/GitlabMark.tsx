// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/atoms/brand/Brand.module.css'
import type { GitlabMarkProps } from '@/components/ui/atoms/types/brand.types'

/** Marque GitLab dessinée simplement, d'une seule couleur : celle du texte qui l'entoure. Décorative. */
export const GitlabMark = ({ size = 16, className }: GitlabMarkProps): ReactElement => {
  return (
    <svg
      className={[classes['gitlabMark'], className].filter(Boolean).join(' ')}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 21.5 2.7 14.4a1 1 0 0 1-.4-1.1L4.6 6a.4.4 0 0 1 .8 0l2 5.6h9.2l2-5.6a.4.4 0 0 1 .8 0l2.3 7.3a1 1 0 0 1-.4 1.1z" />
    </svg>
  )
}
