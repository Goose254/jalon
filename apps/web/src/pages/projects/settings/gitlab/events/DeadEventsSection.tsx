// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useDeadEventsQuery, useReplayEvent } from '@/hooks/gitlab/useLinks'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { DeadEventsTable } from '@/pages/projects/settings/gitlab/events/DeadEventsTable'
import type { GitlabSectionProps } from '@/pages/projects/settings/gitlab/gitlab.types'
import type { DeadEvent } from '@/types/gitlab/gitlab.types'

/** Événements GitLab abandonnés après trop d'échecs, avec le rejeu de chacun ; un compteur signale qu'il y en a. */
export const DeadEventsSection = ({ project }: GitlabSectionProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const query = useDeadEventsQuery(project.id, true)
  const replay = useReplayEvent(project.id)
  const [replayedRepository, setReplayedRepository] = useState<string | null>(null)
  const count: number = query.data?.length ?? 0

  const submit = (event: DeadEvent): void => {
    if (replay.isPending) {
      return
    }
    setReplayedRepository(null)
    replay.mutate(event.id, {
      onSuccess: (): void => setReplayedRepository(event.repository),
    })
  }

  let content: ReactElement
  if (query.isError) {
    content = (
      <Box className={classes['padded']}>
        <GitlabError error={query.error} />
      </Box>
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={2} />
  } else if (query.data.length === 0) {
    content = (
      <EmptyState
        title={t('events.empty.title')}
        description={t('events.empty.text')}
      />
    )
  } else {
    content = (
      <DeadEventsTable
        events={query.data}
        onReplay={submit}
        replaying={replay.isPending ? (replay.variables ?? null) : null}
      />
    )
  }

  return (
    <Card
      title={t('events.title')}
      titleBadge={
        count > 0 ? (
          <StatusBadge tone="danger">{t('events.count', { count })}</StatusBadge>
        ) : undefined
      }
      description={t('events.description')}
    >
      {(replay.isError || replayedRepository !== null) && (
        <Box className={classes['padded']}>
          {replay.isError && <GitlabError error={replay.error} />}
          {replayedRepository !== null && (
            <InlineAlert tone="ok">
              {t('events.replayed', { repository: replayedRepository })}
            </InlineAlert>
          )}
        </Box>
      )}
      {content}
    </Card>
  )
}
