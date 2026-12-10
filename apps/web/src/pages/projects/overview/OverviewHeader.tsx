// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { OverviewHeaderProps } from '@/pages/projects/overview/overview.types'
import { isLongDescription } from '@/pages/projects/overview/projectOverview.utils'
import { formatLongDate } from '@/utils/date.utils'

/** En-tête de l'aperçu : les faits du projet sur une ligne, puis la description, repliée quand elle est longue. */
export const OverviewHeader = ({ project, members }: OverviewHeaderProps): ReactElement => {
  const { t } = useTranslation('projects')
  const [expanded, setExpanded] = useState<boolean>(false)
  const description: string = project.description.trim()
  const long: boolean = isLongDescription(description)

  return (
    <Card title={t('overview.about')}>
      <Box className={classes['body']}>
        <dl className={classes['facts']}>
          <Box className={classes['fact']}>
            <dt>{t('overview.lead')}</dt>
            <dd>{project.lead?.displayName ?? t('overview.noLead')}</dd>
          </Box>
          <Box className={classes['fact']}>
            <dt>{t('overview.category')}</dt>
            <dd>{project.category ?? t('overview.noCategory')}</dd>
          </Box>
          <Box className={classes['fact']}>
            <dt>{t('overview.members')}</dt>
            <dd>
              {members === null
                ? t('overview.membersUnknown')
                : t('overview.membersCount', { count: members })}
            </dd>
          </Box>
          {project.archivedAt !== null && (
            <Box className={classes['fact']}>
              <dt>{t('overview.archived')}</dt>
              <dd>{formatLongDate(project.archivedAt)}</dd>
            </Box>
          )}
        </dl>
        {description === '' ? (
          <p className={classes['note']}>{t('overview.noDescription')}</p>
        ) : (
          <Box className={classes['description']}>
            <p
              id={`description-${project.id}`}
              className={classes['text']}
              data-clamped={long && !expanded ? '' : undefined}
            >
              {description}
            </p>
            {long && (
              <DefaultButton
                size="sm"
                aria-expanded={expanded}
                aria-controls={`description-${project.id}`}
                onClick={(): void => setExpanded(!expanded)}
              >
                {expanded ? t('overview.showLess') : t('overview.showMore')}
              </DefaultButton>
            )}
          </Box>
        )}
      </Box>
    </Card>
  )
}
