// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

// -- Imports internes --
import { PageIcon } from '@/components/ui/atoms/icons/PageIcon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useCitedPagesQuery } from '@/hooks/issues/useIssueQueries'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { spacePagePath } from '@/router/constants'
import type { ReferenceItem } from '@/types/spaces/spaces.types'

/**
 * « Pages citées » : les pages que la description et les commentaires citent, seulement celles que la personne
 * lit. Rien ne s'affiche quand il n'y en a aucune.
 */
export const CitedPagesSection = ({ context }: TicketSectionProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const { project, issue } = context
  const items: ReferenceItem[] = useCitedPagesQuery(project.id, issue.number).data ?? []

  if (items.length === 0) {
    return null
  }

  return (
    <section className={classes['section']}>
      <SectionTitle level={3}>{t('citedPages.title')}</SectionTitle>
      <ul
        className={classes['citedList']}
        aria-label={t('citedPages.title')}
      >
        {items.map((item: ReferenceItem): ReactElement | null =>
          item.kind === 'page' ? (
            <li key={item.id}>
              <Link to={spacePagePath(item.spaceKey, item.id)}>
                <PageIcon
                  kind={item.pageKind}
                  icon={item.icon}
                  color={item.iconColor}
                />{' '}
                {item.title}
              </Link>
            </li>
          ) : null,
        )}
      </ul>
    </section>
  )
}
