// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { UploadEntry, UploadListProps } from '@/pages/projects/tickets/view/view.types'
import { formatFileSize } from '@/utils/file.utils'

/** Envois en cours : une barre de progression et un bouton d'annulation chacun ; un envoi refusé dit pourquoi. */
export const UploadList = ({ uploads, onCancel, onDismiss }: UploadListProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <ul className={classes['uploadList']}>
      {uploads.map((upload: UploadEntry): ReactElement => (
        <li
          key={upload.id}
          className={classes['upload']}
        >
          <Box className={classes['uploadHead']}>
            <span className={classes['fileName']}>{upload.fileName}</span>
            <span className={classes['commentDate']}>{formatFileSize(upload.progress.total)}</span>
            <Box className={classes['grow']} />
            <DefaultButton
              size="sm"
              onClick={(): void =>
                upload.error === null ? onCancel(upload.id) : onDismiss(upload.id)
              }
            >
              {upload.error === null ? t('attachments.cancel') : t('attachments.dismiss')}
            </DefaultButton>
          </Box>
          {upload.error === null ? (
            <progress
              className={classes['progress']}
              max={upload.progress.total}
              value={upload.progress.loaded}
              aria-label={t('attachments.progress', { name: upload.fileName })}
            />
          ) : (
            <TicketError error={upload.error} />
          )}
        </li>
      ))}
    </ul>
  )
}
