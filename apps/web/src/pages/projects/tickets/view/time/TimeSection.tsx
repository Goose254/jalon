// -- Imports bibliothèques --
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useTicketTimeQuery } from '@/hooks/time/useTicketTimeQuery'
import { useTimeMutations } from '@/hooks/time/useTimeMutations'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import view from '@/pages/projects/tickets/view/View.module.css'
import { LogTimeDialog } from '@/pages/projects/tickets/view/time/LogTimeDialog'
import classes from '@/pages/projects/tickets/view/time/Time.module.css'
import { TimeEntryItem } from '@/pages/projects/tickets/view/time/TimeEntryItem'
import type { TimeSectionProps } from '@/pages/projects/tickets/view/time/time.types'
import { timeAccess } from '@/pages/projects/tickets/view/time/time.utils'
import type { WorkLog } from '@/types/time/time.types'

/**
 * Onglet « Temps » : les saisies que la personne peut voir, de la plus récente à la plus ancienne. Sans le droit de
 * voir le temps de chacun, la liste ne montre que ses propres saisies, et une phrase le dit. Après une suppression,
 * le focus revient sur la liste.
 */
export const TimeSection = ({ context }: TimeSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access } = context
  const query = useTicketTimeQuery(project.id, issue.number, true)
  const mutations = useTimeMutations(project.id, issue.number)
  const [logging, setLogging] = useState<boolean>(false)
  const [round, setRound] = useState<number>(0)
  const list = useRef<HTMLDivElement>(null)
  const removed = useRef<string | null>(null)
  const can = timeAccess(project.permissions, access, issue.archivedAt !== null)
  const entries: WorkLog[] | undefined = query.data?.entries

  // Le focus attend que la saisie supprimée ait quitté la liste : la boîte de confirmation a alors rendu le sien.
  useEffect((): void => {
    const id: string | null = removed.current
    if (id !== null && entries?.some((entry: WorkLog): boolean => entry.id === id) === false) {
      removed.current = null
      list.current?.focus()
    }
  }, [entries])

  if (query.isError) {
    return (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }
  if (query.data === undefined) {
    return (
      <LoadingState
        variant="section"
        label={t('time.loading')}
      />
    )
  }
  const time = query.data

  return (
    <Box
      ref={list}
      className={view['stack']}
      tabIndex={-1}
    >
      {time.scope === 'own' && <p className={view['empty']}>{t('time.ownOnly')}</p>}
      {can.log && (
        <Box>
          <SecondaryButton
            onClick={(): void => {
              mutations.create.reset()
              setRound((count: number): number => count + 1)
              setLogging(true)
            }}
          >
            {t('time.log')}
          </SecondaryButton>
        </Box>
      )}
      {time.entries.length === 0 ? (
        <p className={view['empty']}>{t(time.scope === 'own' ? 'time.noneOwn' : 'time.none')}</p>
      ) : (
        <ul
          className={classes['list']}
          aria-label={t('time.entries')}
        >
          {time.entries.map((entry: WorkLog): ReactElement => (
            <TimeEntryItem
              key={entry.id}
              entry={entry}
              mutations={mutations}
              today={time.today}
              onRemoved={(): void => {
                removed.current = entry.id
              }}
            />
          ))}
        </ul>
      )}
      <LogTimeDialog
        opened={logging}
        round={round}
        onClose={(): void => setLogging(false)}
        mutations={mutations}
        today={time.today}
      />
    </Box>
  )
}
