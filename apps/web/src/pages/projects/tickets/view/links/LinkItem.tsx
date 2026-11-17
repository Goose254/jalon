// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import classes from '@/pages/projects/tickets/shared/Tickets.module.css'
import viewClasses from '@/pages/projects/tickets/view/View.module.css'
import type { LinkItemProps } from '@/pages/projects/tickets/view/view.types'
import { ticketPath } from '@/router/constants'

/**
 * Un lien : « bloque », « est bloqué par »... suivi du ticket de l'autre bout. Un ticket que la personne ne
 * peut pas lire n'est qu'un « ticket non visible » : ni clé, ni titre, ni projet.
 */
export const LinkItem = ({ link, context, mutations }: LinkItemProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { access } = context
  const { removeLink } = mutations
  const other = link.issue

  return (
    <Box className={viewClasses['link']}>
      <span className={viewClasses['relation']}>{t(`links.relation.${link.relation}`)}</span>
      {other.visible ? (
        <>
          <Link
            to={ticketPath(other.projectId, other.number)}
            className={classes['keyText']}
          >
            {other.key}
          </Link>
          <span className={viewClasses['linkTitle']}>{other.title}</span>
          <StatusPill status={other.status} />
        </>
      ) : (
        <span className={classes['muted']}>{t('links.hidden')}</span>
      )}
      <Box className={viewClasses['grow']} />
      {access.edit && (
        <DefaultButton
          size="sm"
          loading={removeLink.isPending && removeLink.variables === link.id}
          onClick={(): void => removeLink.mutate(link.id)}
        >
          {t('links.remove')}
        </DefaultButton>
      )}
    </Box>
  )
}
