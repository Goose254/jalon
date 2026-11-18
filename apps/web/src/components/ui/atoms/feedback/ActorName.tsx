// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { ApplicationBadge } from '@/components/ui/atoms/feedback/ApplicationBadge'
import classes from '@/components/ui/atoms/feedback/Feedback.module.css'
import type { ActorNameProps } from '@/components/ui/atoms/types/feedback.types'

/** Nom d'un auteur ; un compte de service porte la mention « Application ». Jamais un lien vers un profil. */
export const ActorName = ({ name, kind = 'person' }: ActorNameProps): ReactElement => {
  return (
    <span className={classes['actor']}>
      <span>{name}</span>
      {kind === 'service_account' && <ApplicationBadge />}
    </span>
  )
}
