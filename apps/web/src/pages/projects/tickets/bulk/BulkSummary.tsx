// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import type { BulkSummaryProps } from '@/pages/projects/tickets/bulk/bulk.types'
import type { BulkOutcome } from '@/types/issues/actions.types'

/** Le compte rendu d'une action en lot : les totaux, puis chaque ticket ignoré ou en échec avec sa raison. */
export const BulkSummary = ({ result, preview }: BulkSummaryProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { done, skipped, failed } = result.summary
  const problems: BulkOutcome[] = result.results.filter(
    (outcome: BulkOutcome): boolean => outcome.status !== 'done',
  )

  return (
    <>
      <p role="status">
        {preview
          ? t('bulk.preview', { done, skipped: skipped + failed })
          : t('bulk.result', { done, skipped, failed })}
      </p>
      {problems.length > 0 && (
        <>
          <strong>{t('bulk.skippedList')}</strong>
          <ul>
            {problems.map((outcome: BulkOutcome): ReactElement => (
              <li key={outcome.id}>
                {outcome.key ?? outcome.id} {outcome.title ?? ''} {':'}{' '}
                {t(`bulk.reasons.${(outcome.reason ?? 'error') as 'error'}`, {
                  defaultValue: outcome.reason ?? '',
                })}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}
