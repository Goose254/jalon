// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { LogTimeDialog } from '@/pages/projects/tickets/view/time/LogTimeDialog'
import classes from '@/pages/projects/tickets/view/time/Time.module.css'
import type { TimeEntryItemProps } from '@/pages/projects/tickets/view/time/time.types'
import { timeErrorText } from '@/pages/projects/tickets/view/time/timeError.utils'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Une saisie : auteur, jour, durée et note ; « Modifier » et « Supprimer » quand la personne peut la changer. */
export const TimeEntryItem = ({
  entry,
  mutations,
  today,
  onRemoved,
}: TimeEntryItemProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [editing, setEditing] = useState<boolean>(false)
  const [round, setRound] = useState<number>(0)
  const [confirming, setConfirming] = useState<boolean>(false)
  const [failure, setFailure] = useState<Error | null>(null)
  const date: string = formatCalendarDate(entry.workedOn)

  return (
    <li className={classes['entry']}>
      <Box className={classes['entryHead']}>
        <span className={classes['entryMinutes']}>{formatDuration(entry.minutes)}</span>
        <PersonLabel
          person={entry.author}
          emptyText={t('time.unknownAuthor')}
        />
        <time
          className={classes['entryDate']}
          dateTime={entry.workedOn}
        >
          {date}
        </time>
        {entry.editable && (
          <Box className={classes['entryActions']}>
            <SecondaryButton
              size="sm"
              aria-label={t('time.editLabel', { date })}
              onClick={(): void => {
                mutations.update.reset()
                setRound((count: number): number => count + 1)
                setEditing(true)
              }}
            >
              {t('time.edit')}
            </SecondaryButton>
            <DefaultButton
              size="sm"
              aria-label={t('time.deleteLabel', { date })}
              onClick={(): void => {
                setFailure(null)
                setConfirming(true)
              }}
            >
              {t('time.delete')}
            </DefaultButton>
          </Box>
        )}
      </Box>
      {entry.note !== '' && <p className={classes['note']}>{entry.note}</p>}
      {failure !== null && <InlineAlert tone="danger">{timeErrorText(t, failure)}</InlineAlert>}
      <LogTimeDialog
        opened={editing}
        round={round}
        onClose={(): void => setEditing(false)}
        mutations={mutations}
        today={today}
        entry={entry}
      />
      <ConfirmDialog
        opened={confirming}
        tone="danger"
        title={t('time.deleteTitle')}
        confirmLabel={t('time.delete')}
        loading={mutations.remove.isPending}
        onCancel={(): void => setConfirming(false)}
        onConfirm={(): void =>
          mutations.remove.mutate(entry.id, {
            onSuccess: (): void => {
              setConfirming(false)
              onRemoved()
            },
            onError: (error: Error): void => {
              setConfirming(false)
              setFailure(error)
            },
          })
        }
      >
        <p>{t('time.deleteText')}</p>
      </ConfirmDialog>
    </li>
  )
}
