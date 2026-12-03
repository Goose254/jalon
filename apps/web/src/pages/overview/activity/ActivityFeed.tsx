// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useActivityQuery } from '@/hooks/overview/useActivityQuery'
import classes from '@/pages/overview/activity/Activity.module.css'
import { ActivityFilters } from '@/pages/overview/activity/ActivityFilters'
import { ActivityRow } from '@/pages/overview/activity/ActivityRow'
import type { ActivityFeedProps } from '@/pages/overview/activity/activity.types'
import type {
  ActivityEvent,
  ActivityFilters as Filters,
  ActivityPage,
} from '@/types/overview/activity.types'

const NO_FILTERS: Filters = { kinds: [], actorId: null }

/**
 * Flux d'activité, du plus récent au plus ancien, par pages à curseur. Le serveur relit ce que la personne peut voir à
 * chaque page : une page de documents restreinte ou un ticket déplacé n'y figure pas.
 */
export const ActivityFeed = ({ projectId, people = [] }: ActivityFeedProps): ReactElement => {
  const { t } = useTranslation('overview')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const query = useActivityQuery(projectId, filters)
  const events: ActivityEvent[] =
    query.data?.pages.flatMap((page: ActivityPage): ActivityEvent[] => page.events) ?? []
  const filtered: boolean = filters.kinds.length > 0 || filters.actorId !== null

  return (
    <Box className={classes['feed']}>
      <ActivityFilters
        filters={filters}
        people={people}
        onChange={setFilters}
      />
      {query.isError && <InlineAlert tone="danger">{t('activity.failed')}</InlineAlert>}
      {query.isPending && (
        <LoadingState
          variant="section"
          label={t('activity.loading')}
        />
      )}
      {query.data !== undefined && events.length === 0 && (
        <p className={classes['note']}>{filtered ? t('activity.noMatch') : t('activity.empty')}</p>
      )}
      {events.length > 0 && (
        <ul className={classes['list']}>
          {events.map((event: ActivityEvent): ReactElement => (
            <ActivityRow
              key={event.id}
              event={event}
              withProject={projectId === null}
            />
          ))}
        </ul>
      )}
      {query.hasNextPage && (
        <Box className={classes['more']}>
          <SecondaryButton
            loading={query.isFetchingNextPage}
            onClick={(): void => void query.fetchNextPage()}
          >
            {t('activity.more')}
          </SecondaryButton>
        </Box>
      )}
    </Box>
  )
}
