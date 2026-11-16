// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/molecules/auth/Auth.module.css'
import type { AuthLinkItem, AuthLinksProps } from '@/components/ui/molecules/types/auth.types'

/** Donne le focus à l'élément quand il entre dans la page. */
const focusOnMount = (element: HTMLButtonElement | null): void => element?.focus()

/** Liens d'action de bas de formulaire (autre facteur, retour) : des boutons au style de lien, l'un sous l'autre. */
export const AuthLinks = ({ links, autoFocusFirst = false }: AuthLinksProps): ReactElement => {
  return (
    <nav className={classes['links']}>
      {links.map((link: AuthLinkItem, index: number): ReactElement => (
        <button
          key={link.label}
          type="button"
          ref={autoFocusFirst && index === 0 ? focusOnMount : undefined}
          className={classes['link']}
          onClick={link.onClick}
        >
          {link.label}
        </button>
      ))}
    </nav>
  )
}
