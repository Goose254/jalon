// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import type { UnscheduledListProps } from '@/pages/projects/roadmap/roadmap.types'
import { ticketPath, versionPath } from '@/router/constants'
import type { Epic, Version } from '@/types/releases/releases.types'

/** « À planifier » : les epics sans aucune date et les versions sans date de sortie, qui n'ont pas de place sur la ligne de temps. */
export const UnscheduledList = ({
  projectId,
  epics,
  versions,
}: UnscheduledListProps): ReactElement => {
  const { t } = useTranslation('releases')
  const nothing: boolean = epics.length === 0 && versions.length === 0

  return (
    <Box
      component="aside"
      className={classes['unscheduled']}
      aria-labelledby="roadmap-unscheduled"
    >
      <SectionTitle
        level={3}
        id="roadmap-unscheduled"
      >
        {t('roadmap.unscheduled.title')}
      </SectionTitle>
      {nothing && <p className={classes['note']}>{t('roadmap.unscheduled.none')}</p>}
      {epics.length > 0 && (
        <>
          <SectionTitle level={4}>{t('roadmap.unscheduled.epics')}</SectionTitle>
          <ul className={classes['unscheduledList']}>
            {epics.map((epic: Epic): ReactElement => (
              <li key={epic.id}>
                <span className={classes['labelKey']}>{epic.key}</span>
                <span className={classes['labelBadge']}>
                  <EpicBadge
                    color={epic.epicColor}
                    title={epic.title}
                  >
                    <Link to={ticketPath(projectId, epic.number)}>{epic.title}</Link>
                  </EpicBadge>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {versions.length > 0 && (
        <>
          <SectionTitle level={4}>{t('roadmap.unscheduled.versions')}</SectionTitle>
          <ul className={classes['unscheduledList']}>
            {versions.map((version: Version): ReactElement => (
              <li key={version.id}>
                <Link
                  to={versionPath(projectId, version.id)}
                  className={classes['labelLink']}
                >
                  {version.name}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Box>
  )
}
