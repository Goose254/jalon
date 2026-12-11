// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { CALENDAR_ISSUE_MAX } from '@jalon/shared'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import type { CalendarExportButtonProps } from '@/pages/calendar/calendar.types'
import { reasonOf } from '@/services/api/error.utils'
import { downloadCalendar } from '@/services/calendar/calendar.service'

/**
 * « Exporter (.ics) » : la période affichée, avec ses filtres, en un fichier iCalendar ponctuel. Un refus se dit sous le
 * bouton.
 */
export const CalendarExportButton = ({ request }: CalendarExportButtonProps): ReactElement => {
  const { t } = useTranslation('planning')
  const [failure, setFailure] = useState<Error | null>(null)
  const [pending, setPending] = useState<boolean>(false)

  const run = (): void => {
    setFailure(null)
    setPending(true)
    downloadCalendar(request)
      .catch((error: unknown): void =>
        setFailure(error instanceof Error ? error : new Error('export')),
      )
      .finally((): void => setPending(false))
  }

  return (
    <>
      <DefaultButton
        leftSection={<Icon name="download" />}
        title={t('calendar.export.hint')}
        loading={pending}
        onClick={run}
      >
        {t('calendar.export.button')}
      </DefaultButton>
      {failure !== null && (
        <InlineAlert tone="danger">
          {reasonOf(failure) === 'export_too_large'
            ? t('calendar.export.tooLarge', { max: CALENDAR_ISSUE_MAX })
            : t('calendar.export.failed')}
        </InlineAlert>
      )}
    </>
  )
}
