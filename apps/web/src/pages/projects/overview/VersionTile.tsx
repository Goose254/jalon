// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import classes from '@/pages/projects/overview/Overview.module.css'
import type { OverviewTileProps } from '@/pages/projects/overview/overview.types'
import { VersionProgress } from '@/pages/projects/releases/shared/VersionProgress'
import { PROJECT_TABS, projectPath, versionPath } from '@/router/constants'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** La prochaine version à livrer : sa date et son avancement ; sans version, le chemin des versions. */
export const VersionTile = ({ projectId, overview }: OverviewTileProps): ReactElement => {
  const { t } = useTranslation('projects')
  const version = overview.version

  if (version === null) {
    return (
      <Card
        title={t('overview.dashboard.version.title')}
        action={
          <Link
            className={classes['tileLink']}
            to={projectPath(projectId, PROJECT_TABS.versions)}
          >
            {t('overview.dashboard.version.versions')}
          </Link>
        }
      >
        <Box className={classes['body']}>
          <p className={classes['note']}>{t('overview.dashboard.version.empty')}</p>
        </Box>
      </Card>
    )
  }

  return (
    <Card
      title={t('overview.dashboard.version.title')}
      action={
        <Link
          className={classes['tileLink']}
          to={versionPath(projectId, version.id)}
        >
          {t('overview.dashboard.version.open', { name: version.name })}
        </Link>
      }
    >
      <Box className={classes['body']}>
        <Box className={classes['meta']}>
          <p className={classes['headline']}>{version.name}</p>
          <span>
            {version.releaseDate === null
              ? t('overview.dashboard.version.noDate')
              : t('overview.dashboard.version.date', {
                  date: formatCalendarDate(version.releaseDate),
                })}
          </span>
        </Box>
        <VersionProgress totals={version.totals} />
      </Box>
    </Card>
  )
}
