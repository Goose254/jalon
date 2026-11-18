// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { UserAvatar } from '@/components/ui/atoms/feedback/UserAvatar'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import type { PersonLabelProps } from '@/pages/projects/tickets/shared/shared.types'

/** Une personne : avatar et nom ; sans personne, la mention « non assigné » (ou le texte donné). */
export const PersonLabel = ({ person, emptyText }: PersonLabelProps): ReactElement => {
  const { t } = useTranslation('tickets')

  if (person === null) {
    return <span className={classes['muted']}>{emptyText ?? t('list.unassigned')}</span>
  }

  return (
    <span className={classes['person']}>
      <UserAvatar
        name={person.displayName}
        application={person.kind === 'service_account'}
      />
      <ActorName
        name={person.displayName}
        kind={person.kind}
      />
    </span>
  )
}
