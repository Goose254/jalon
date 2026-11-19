// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { AttachmentItemProps } from '@/pages/projects/tickets/view/view.types'
import { attachmentContentUrl } from '@/services/issues/related.service'
import { useAuthStore } from '@/store/useAuthStore'
import type { AuthState } from '@/types/auth/auth.types'
import { formatRelative } from '@/utils/date.utils'
import { formatFileSize } from '@/utils/file.utils'

/** Sépare le poids, le type, le déposant et la date. */
const META_SEPARATOR: string = ' - '

/**
 * Une pièce jointe : vignette pour une image (servie par la route de contenu, avec le cookie de session),
 * sinon une icône et un lien de téléchargement. Le retrait revient au déposant (avec `issue.attach`) ou à
 * qui peut tout modifier.
 */
export const AttachmentItem = ({
  attachment,
  context,
  mutations,
}: AttachmentItemProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const userId: string = useAuthStore((state: AuthState): string => state.user?.id ?? '')
  const { project, issue, access } = context
  const [confirming, setConfirming] = useState<boolean>(false)
  const { removeAttachment } = mutations
  const url: string = attachmentContentUrl(project.id, issue.number, attachment.id)
  const isImage: boolean = attachment.contentType.startsWith('image/')
  const canRemove: boolean =
    access.removeAnyAttachment || (attachment.uploader?.id === userId && access.attach)

  return (
    <Box className={classes['attachment']}>
      {isImage ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={classes['thumb']}
          aria-label={t('attachments.open', { name: attachment.fileName })}
        >
          <img
            src={url}
            alt={attachment.fileName}
            loading="lazy"
          />
        </a>
      ) : (
        <span className={classes['fileIcon']}>
          <Icon name="doc" />
        </span>
      )}
      <Box className={classes['attachmentBody']}>
        <a
          href={url}
          download={isImage ? undefined : attachment.fileName}
          className={classes['fileName']}
          {...(isImage ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        >
          {attachment.fileName}
        </a>
        <span className={classes['commentDate']}>
          {[formatFileSize(attachment.size), attachment.contentType].join(META_SEPARATOR)}
          {attachment.uploader !== null && (
            <>
              {META_SEPARATOR}
              <ActorName
                name={attachment.uploader.displayName}
                kind={attachment.uploader.kind}
              />
            </>
          )}
          {META_SEPARATOR}
          {formatRelative(attachment.createdAt)}
        </span>
      </Box>
      <a
        href={url}
        download={attachment.fileName}
        className={classes['download']}
        aria-label={t('attachments.download', { name: attachment.fileName })}
      >
        <Icon name="download" />
      </a>
      {canRemove && (
        <DefaultButton
          size="sm"
          onClick={(): void => {
            removeAttachment.reset()
            setConfirming(true)
          }}
        >
          {t('attachments.delete')}
        </DefaultButton>
      )}
      <ConfirmDialog
        opened={confirming}
        tone="danger"
        title={t('attachments.deleteTitle', { name: attachment.fileName })}
        confirmLabel={t('attachments.delete')}
        loading={removeAttachment.isPending}
        onCancel={(): void => setConfirming(false)}
        onConfirm={(): void =>
          removeAttachment.mutate(attachment.id, { onSuccess: (): void => setConfirming(false) })
        }
      >
        <p>{t('attachments.deleteText')}</p>
        {removeAttachment.isError && <TicketError error={removeAttachment.error} />}
      </ConfirmDialog>
    </Box>
  )
}
