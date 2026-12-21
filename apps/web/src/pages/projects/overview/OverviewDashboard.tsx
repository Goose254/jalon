// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useProjectOverviewQuery } from '@/hooks/overview/useProjectOverviewQuery'
import { DueTile } from '@/pages/projects/overview/DueTile'
import classes from '@/pages/projects/overview/Overview.module.css'
import { SprintTile } from '@/pages/projects/overview/SprintTile'
import { StalledTile } from '@/pages/projects/overview/StalledTile'
import { StatusTile } from '@/pages/projects/overview/StatusTile'
import { VersionTile } from '@/pages/projects/overview/VersionTile'
import { WorkloadTile } from '@/pages/projects/overview/WorkloadTile'
import type { OverviewDashboardProps } from '@/pages/projects/overview/overview.types'
import sharedClasses from '@/pages/projects/shared/Projects.module.css'

/**
 * Les tuiles de l'aperçu, en grille selon la largeur. Sans sprints la tuile du sprint n'existe pas et la charge prend
 * sa place en large, pour que la grille reste pleine. Un échec n'emporte que les tuiles.
 */
export const OverviewDashboard = ({
  projectId,
  canCreate,
}: OverviewDashboardProps): ReactElement => {
  const { t } = useTranslation('projects')
  const query = useProjectOverviewQuery(projectId)

  if (query.isError) {
    return (
      <Box className={sharedClasses['failure']}>
        <InlineAlert tone="danger">
          <strong>{t('overview.dashboard.failed.title')}</strong>{' '}
          {t('overview.dashboard.failed.text')}
        </InlineAlert>
        <SecondaryButton onClick={(): void => void query.refetch()}>
          {t('common.retry')}
        </SecondaryButton>
      </Box>
    )
  }
  if (query.data === undefined) {
    return (
      <LoadingState
        variant="section"
        label={t('overview.dashboard.loading')}
      />
    )
  }
  const overview = query.data
  const sprints: boolean = overview.sprintsEnabled
  const tile = { projectId, overview }

  return (
    <Box className={classes['board']}>
      <Box className={classes['tiles']}>
        <Box className={`${classes['tile']} ${classes['wide']}`}>
          <StatusTile
            {...tile}
            canCreate={canCreate}
          />
        </Box>
        {sprints && (
          <Box className={classes['tile']}>
            <SprintTile {...tile} />
          </Box>
        )}
        <Box className={classes['tile']}>
          <DueTile {...tile} />
        </Box>
        <Box className={classes['tile']}>
          <StalledTile {...tile} />
        </Box>
        <Box className={classes['tile']}>
          <VersionTile {...tile} />
        </Box>
        {/* Avec la tuile du sprint, la charge ouvre une rangée : large, elle ne reste pas seule dans une colonne. */}
        <Box className={sprints ? `${classes['tile']} ${classes['wide']}` : classes['tile']}>
          <WorkloadTile {...tile} />
        </Box>
      </Box>
    </Box>
  )
}
