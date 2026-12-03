// -- Imports bibliothèques --
import { useRef, useState, type ChangeEvent, type DragEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { usePageAttachmentsQuery } from '@/hooks/spaces/usePageQueries'
import classes from '@/pages/spaces/page/Page.module.css'
import { AttachmentItem } from '@/pages/spaces/page/attachments/AttachmentItem'
import type { PageUploadEntry } from '@/pages/spaces/page/attachments/attachments.types'
import { usePageUploads } from '@/pages/spaces/page/attachments/usePageUploads'
import type { PageSectionProps } from '@/pages/spaces/page/page.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import type { Attachment } from '@/types/issues/related.types'
import { formatFileSize } from '@/utils/file.utils'

/** Pièces jointes : dépôt par bouton ou par glisser-déposer, envois en cours, puis la liste. */
export const AttachmentsSection = ({ page, access }: PageSectionProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = usePageAttachmentsQuery(page.id)
  const uploads = usePageUploads(page.id)
  const [dragging, setDragging] = useState<boolean>(false)
  const picker = useRef<HTMLInputElement>(null)

  if (query.isError) {
    return (
      <SpaceFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  }

  const receive = (files: FileList | null): void => {
    if (files !== null && files.length > 0) {
      uploads.start(Array.from(files))
    }
  }
  const attachments: Attachment[] = query.data ?? []

  return (
    <Box
      className={classes['dropzone']}
      data-dragging={dragging ? '' : undefined}
      onDragOver={(event: DragEvent<HTMLElement>): void => {
        if (access.edit) {
          event.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(): void => setDragging(false)}
      onDrop={(event: DragEvent<HTMLElement>): void => {
        event.preventDefault()
        setDragging(false)
        if (access.edit) {
          receive(event.dataTransfer.files)
        }
      }}
    >
      {access.edit && (
        <Box className={classes['dropHint']}>
          <Icon name="download" />
          <span>{t('attachments.drop')}</span>
          <SecondaryButton
            size="sm"
            onClick={(): void => picker.current?.click()}
          >
            {t('attachments.add')}
          </SecondaryButton>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            aria-label={t('attachments.add')}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              receive(event.currentTarget.files)
              event.currentTarget.value = ''
            }}
          />
        </Box>
      )}
      {uploads.uploads.length > 0 && (
        <ul className={classes['plainList']}>
          {uploads.uploads.map((upload: PageUploadEntry): ReactElement => (
            <li
              key={upload.id}
              className={classes['upload']}
            >
              <Box className={classes['uploadHead']}>
                <span className={classes['fileName']}>{upload.fileName}</span>
                <span className={classes['faint']}>{formatFileSize(upload.progress.total)}</span>
                <Box className={classes['grow']} />
                <DefaultButton
                  size="sm"
                  onClick={(): void =>
                    upload.error === null ? uploads.cancel(upload.id) : uploads.dismiss(upload.id)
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
                <SpaceError error={upload.error} />
              )}
            </li>
          ))}
        </ul>
      )}
      {query.data === undefined ? (
        <LoadingState
          variant="section"
          label={t('attachments.loading')}
        />
      ) : attachments.length === 0 ? (
        <p className={classes['note']}>{t('attachments.none')}</p>
      ) : (
        <ul className={classes['plainList']}>
          {attachments.map((attachment: Attachment): ReactElement => (
            <li key={attachment.id}>
              <AttachmentItem
                pageId={page.id}
                attachment={attachment}
                canRemove={access.edit}
              />
            </li>
          ))}
        </ul>
      )}
    </Box>
  )
}
