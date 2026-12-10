// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { AssignedBlock } from '@/pages/home/AssignedBlock'
import { DueBlock } from '@/pages/home/DueBlock'
import { FilterBlock } from '@/pages/home/FilterBlock'
import classes from '@/pages/home/Home.module.css'
import { NotificationsBlock } from '@/pages/home/NotificationsBlock'
import { PagesBlock } from '@/pages/home/PagesBlock'
import { RecentsBlock } from '@/pages/home/RecentsBlock'
import { SprintsBlock } from '@/pages/home/SprintsBlock'
import { WatchedBlock } from '@/pages/home/WatchedBlock'
import type { HomeBlockProps } from '@/pages/home/layout/layout.types'
import { ActivityFeed } from '@/pages/overview/activity/ActivityFeed'
import type { HomeFilterBlock } from '@/types/overview/home.types'

/**
 * Un bloc de l'accueil d'après sa référence. Un bloc de filtre dont le serveur n'a rien servi attend l'enregistrement
 * (`pending`, il vient d'être ajouté) ou ne se lit plus.
 */
export const HomeBlock = ({
  blockRef,
  home,
  filterName,
  pending,
}: HomeBlockProps): ReactElement => {
  const { t } = useTranslation('overview')

  switch (blockRef.type) {
    case 'assigned':
      return (
        <AssignedBlock
          total={home.assigned.total}
          issues={home.assigned.issues}
        />
      )
    case 'activity':
      return (
        <Card title={t('home.activity.title')}>
          <Box className={classes['body']}>
            <ActivityFeed projectId={null} />
          </Box>
        </Card>
      )
    case 'notifications':
      return <NotificationsBlock {...home.notifications} />
    case 'watched':
      return (
        <WatchedBlock
          total={home.watched.total}
          issues={home.watched.issues}
          since={home.since}
        />
      )
    case 'sprints':
      return <SprintsBlock sprints={home.sprints} />
    case 'pages':
      return (
        <PagesBlock
          edited={home.pages.edited}
          starred={home.pages.starred}
        />
      )
    case 'recents':
      return <RecentsBlock recents={home.recents} />
    case 'due':
      return <DueBlock due={home.due} />
    case 'filter': {
      const { filterId } = blockRef
      const block: HomeFilterBlock | undefined = home.filters.find(
        (entry: HomeFilterBlock): boolean => entry.id === filterId,
      )

      return (
        <FilterBlock
          name={block?.name ?? filterName}
          block={block ?? null}
          pending={pending}
        />
      )
    }
  }
}
