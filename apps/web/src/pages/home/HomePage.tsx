// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Card } from '@/components/ui/molecules/cards/Card'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useHomeQuery } from '@/hooks/overview/useHomeQueries'
import { AssignedBlock } from '@/pages/home/AssignedBlock'
import classes from '@/pages/home/Home.module.css'
import { NotificationsBlock } from '@/pages/home/NotificationsBlock'
import { PagesBlock } from '@/pages/home/PagesBlock'
import { QuickCreate } from '@/pages/home/QuickCreate'
import { RecentsBlock } from '@/pages/home/RecentsBlock'
import { SprintsBlock } from '@/pages/home/SprintsBlock'
import { WatchedBlock } from '@/pages/home/WatchedBlock'
import { ActivityFeed } from '@/pages/overview/activity/ActivityFeed'

/**
 * Accueil : ce qui compte pour la personne maintenant, lu en un appel borné et limité à ce qu'elle lit. À gauche ce
 * qu'elle a à faire (tickets assignés) et ce qui s'est passé ; à droite notifications, suivis, sprints, pages et
 * consultations récentes. Chaque bloc a un état vide qui dit quoi faire.
 */
export const HomePage = (): ReactElement => {
  const { t } = useTranslation('overview')
  const query = useHomeQuery()
  const home = query.data

  return (
    <>
      <PageHeader
        title={t('home.title')}
        subtitle={t('home.subtitle')}
        actions={<QuickCreate />}
      />
      {query.isError && (
        <Box className={classes['help']}>
          <InlineAlert tone="danger">{t('home.failed')}</InlineAlert>
          <SecondaryButton onClick={(): void => void query.refetch()}>
            {t('home.retry')}
          </SecondaryButton>
        </Box>
      )}
      {home === undefined && !query.isError && <LoadingState variant="page" />}
      {home !== undefined && (
        <Box className={classes['grid']}>
          <Box className={classes['column']}>
            <AssignedBlock
              total={home.assigned.total}
              issues={home.assigned.issues}
            />
            <Card title={t('home.activity.title')}>
              <Box className={classes['body']}>
                <ActivityFeed projectId={null} />
              </Box>
            </Card>
          </Box>
          <Box className={classes['column']}>
            <NotificationsBlock {...home.notifications} />
            <WatchedBlock
              total={home.watched.total}
              issues={home.watched.issues}
              since={home.since}
            />
            <SprintsBlock sprints={home.sprints} />
            <PagesBlock
              edited={home.pages.edited}
              starred={home.pages.starred}
            />
            <RecentsBlock recents={home.recents} />
          </Box>
        </Box>
      )}
    </>
  )
}
