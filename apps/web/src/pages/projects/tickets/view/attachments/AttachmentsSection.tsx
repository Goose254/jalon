// -- Imports bibliothèques --
import { useRef, useState, type ChangeEvent, type DragEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useAttachmentsQuery } from '@/hooks/issues/useIssueQueries'
import { useRelatedMutations } from '@/hooks/issues/useRelatedMutations'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import classes from '@/pages/projects/tickets/view/View.module.css'
import { AttachmentItem } from '@/pages/projects/tickets/view/attachments/AttachmentItem'
import { UploadList } from '@/pages/projects/tickets/view/attachments/UploadList'
import { useUploads } from '@/pages/projects/tickets/view/attachments/useUploads'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import type { Attachment } from '@/types/issues/related.types'

/** Pièces jointes : dépôt par bouton ou par glisser-déposer sur la section, envois en cours, puis la liste. */
export const AttachmentsSection = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access } = context
  const query = useAttachmentsQuery(project.id, issue.number)
  const mutations = useRelatedMutations(project.id, issue.number)
  const uploads = useUploads(project.id, issue.number)
  const [dragging, setDragging] = useState<boolean>(false)
  const picker = useRef<HTMLInputElement>(null)

  if (query.isError) {
    return (
      <ProjectFailure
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

  const onDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault()
    setDragging(false)
    if (access.attach) {
      receive(event.dataTransfer.files)
    }
  }

  const attachments: Attachment[] = query.data ?? []

  return (
    <Box
      className={classes['dropzone']}
      data-dragging={dragging ? '' : undefined}
      onDragOver={(event: DragEvent<HTMLElement>): void => {
        if (access.attach) {
          event.preventDefault()
          setDragging(true)
        }
      }}
      onDragLeave={(): void => setDragging(false)}
      onDrop={onDrop}
    >
      {access.attach && (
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
        <UploadList
          uploads={uploads.uploads}
          onCancel={uploads.cancel}
          onDismiss={uploads.dismiss}
        />
      )}
      {query.data === undefined ? (
        <LoadingState
          variant="section"
          label={t('attachments.loading')}
        />
      ) : attachments.length === 0 ? (
        <p className={classes['empty']}>{t('attachments.none')}</p>
      ) : (
        <ul className={classes['attachmentList']}>
          {attachments.map((attachment: Attachment): ReactElement => (
            <li key={attachment.id}>
              <AttachmentItem
                attachment={attachment}
                context={context}
                mutations={mutations}
              />
            </li>
          ))}
        </ul>
      )}
    </Box>
  )
}
