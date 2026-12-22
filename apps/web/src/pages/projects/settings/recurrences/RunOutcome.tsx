// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { RecurrenceOutcome } from '@jalon/shared'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import type { StatusTone } from '@/components/ui/atoms/types/feedback.types'
import classes from '@/pages/projects/settings/recurrences/Recurrences.module.css'
import type { RunOutcomeProps } from '@/pages/projects/settings/recurrences/recurrences.types'

const TONES: Record<RecurrenceOutcome, StatusTone> = {
  created: 'ok',
  skipped: 'neutral',
  missed: 'warn',
  failed: 'danger',
}

/** Ce qu'une occurrence a donné, avec son motif quand elle n'a pas de ticket. */
export const RunOutcome = ({ run }: RunOutcomeProps): ReactElement => {
  const { t } = useTranslation('projectSettings')

  return (
    <span className={classes['outcome']}>
      <StatusBadge tone={TONES[run.outcome]}>
        {t(`recurrences.outcomes.${run.outcome}`)}
      </StatusBadge>
      {run.reason !== null && (
        <span className={classes['when']}>{t(`recurrences.reasons.${run.reason}`)}</span>
      )}
    </span>
  )
}
