// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { GitlabMark } from '@/components/ui/atoms/brand/GitlabMark'
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { AutomaticMoveProps } from '@/pages/projects/tickets/view/history/history.types'

/**
 * Déplacement fait par une règle GitLab : la marque GitLab tient la place de l'avatar, et la phrase nomme la
 * demande de fusion à l'origine du changement.
 */
export const AutomaticMove = ({ source, status }: AutomaticMoveProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <span className={classes['automatic']}>
      <GitlabMark />
      <span>
        {t('history.automatic.before', { status })}
        <ExternalLink href={source.url}>{`!${source.iid} ${source.title}`}</ExternalLink>
        {t('history.automatic.after', { repository: source.repository })}
        {source.wipLimitExceeded && ` ${t('history.automatic.limitExceeded')}`}
      </span>
    </span>
  )
}
