// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration } from '@jalon/shared'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import tickets from '@/pages/projects/tickets/shared/Tickets.module.css'
import { FieldRow } from '@/pages/projects/tickets/view/side/FieldRow'
import { EstimateEditor } from '@/pages/projects/tickets/view/time/EstimateEditor'
import { LogTimeDialog } from '@/pages/projects/tickets/view/time/LogTimeDialog'
import classes from '@/pages/projects/tickets/view/time/Time.module.css'
import { TimeSummary } from '@/pages/projects/tickets/view/time/TimeSummary'
import type { TimeRowsProps } from '@/pages/projects/tickets/view/time/time.types'

/**
 * Lignes « Estimation » et « Temps passé » de la colonne latérale. L'estimation s'édite sur place ; « Saisir du
 * temps » ouvre la boîte de saisie. Un parent ajoute la somme de ses sous-tâches sous son propre temps.
 */
export const TimeRows = ({ time, mutations, access }: TimeRowsProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const [logging, setLogging] = useState<boolean>(false)
  const [round, setRound] = useState<number>(0)
  const estimateLabel: string = t('time.estimate')
  const { own, subtasks, total } = time

  return (
    <>
      <FieldRow
        label={estimateLabel}
        editLabel={t('view.editField', { field: estimateLabel })}
        editable={access.estimate}
        display={
          own.estimateMinutes === null ? (
            <span className={tickets['muted']}>{t('time.noEstimate')}</span>
          ) : (
            formatDuration(own.estimateMinutes)
          )
        }
        renderEditor={(close: () => void): ReactElement => (
          <EstimateEditor
            value={own.estimateMinutes}
            saving={mutations.estimate.isPending}
            onSave={(minutes: number | null): Promise<boolean> =>
              mutations.estimate
                .mutateAsync(minutes)
                .then((): boolean => true)
                .catch((): boolean => false)
            }
            close={close}
          />
        )}
      />
      <FieldRow
        label={t('time.spent')}
        editLabel={t('time.spent')}
        editable={false}
        display={
          <span className={classes['spent']}>
            <TimeSummary figures={own} />
            {subtasks !== null && (
              <span className={classes['rollup']}>
                {total.estimateMinutes === null
                  ? t('time.withSubtasksNoEstimate', {
                      logged: formatDuration(total.loggedMinutes),
                    })
                  : t('time.withSubtasks', {
                      logged: formatDuration(total.loggedMinutes),
                      estimate: formatDuration(total.estimateMinutes),
                    })}
              </span>
            )}
            {access.log && (
              <SecondaryButton
                size="sm"
                className={classes['logButton']}
                onClick={(): void => {
                  mutations.create.reset()
                  setRound((count: number): number => count + 1)
                  setLogging(true)
                }}
              >
                {t('time.log')}
              </SecondaryButton>
            )}
          </span>
        }
        renderEditor={(): null => null}
      />
      <LogTimeDialog
        opened={logging}
        round={round}
        onClose={(): void => setLogging(false)}
        mutations={mutations}
        today={time.today}
      />
    </>
  )
}
