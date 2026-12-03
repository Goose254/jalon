// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { useArchiveIssue } from '@/hooks/issues/useIssueActions'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { formatShortDate } from '@/utils/date.utils'

/** Bandeau d'un ticket archivé : il est en lecture seule, et « Désarchiver » le remet dans son statut terminé. */
export const ArchivedBanner = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access, editing } = context
  const { restore } = useArchiveIssue(project.id, issue.number)

  return (
    <Box className={classes['stale']}>
      <InlineAlert tone="info">
        <strong>{t('archive.banner.title')}</strong>{' '}
        {t('archive.banner.text', {
          date: formatShortDate(issue.archivedAt ?? ''),
          status: issue.status.name,
        })}
      </InlineAlert>
      {access.restore && (
        <DefaultButton
          size="sm"
          loading={restore.isPending}
          onClick={(): void =>
            restore.mutate(issue.version, { onError: (error: Error): void => editing.fail(error) })
          }
        >
          {t('archive.restore')}
        </DefaultButton>
      )}
    </Box>
  )
}
