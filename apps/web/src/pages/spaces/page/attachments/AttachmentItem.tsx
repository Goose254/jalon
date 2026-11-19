// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { ActorName } from '@/components/ui/atoms/feedback/ActorName'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useRemovePageAttachment } from '@/hooks/spaces/usePageMutations'
import classes from '@/pages/spaces/page/Page.module.css'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'
import { pageAttachmentUrl, pageImageUrl } from '@/services/spaces/pageAttachments.service'
import type { Attachment } from '@/types/issues/related.types'
import { formatRelative } from '@/utils/date.utils'
import { formatFileSize } from '@/utils/file.utils'

/** Types d'image que la route d'image sert en ligne. */
const INLINE_TYPES: readonly string[] = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

/** Sépare le poids, le type, le déposant et la date. */
const META_SEPARATOR: string = ' - '

/**
 * Une pièce jointe : vignette pour une image raster (servie par la route d'image), sinon une icône ; lien de
 * téléchargement, suppression. Une pièce que la page montre encore ne se supprime pas : le refus l'explique.
 */
export const AttachmentItem = ({
  pageId,
  attachment,
  canRemove,
}: {
  pageId: string
  attachment: Attachment
  canRemove: boolean
}): ReactElement => {
  const { t } = useTranslation('spaces')
  const remove = useRemovePageAttachment(pageId)
  const [confirming, setConfirming] = useState<boolean>(false)
  const url: string = pageAttachmentUrl(pageId, attachment.id)
  const thumb: boolean = INLINE_TYPES.includes(attachment.contentType)

  return (
    <Box className={classes['attachment']}>
      {thumb ? (
        <a
          href={pageImageUrl(pageId, attachment.id)}
          target="_blank"
          rel="noopener noreferrer"
          className={classes['thumb']}
          aria-label={t('attachments.open', { name: attachment.fileName })}
        >
          <img
            src={pageImageUrl(pageId, attachment.id)}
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
          download={attachment.fileName}
          className={classes['fileName']}
        >
          {attachment.fileName}
        </a>
        <span className={classes['faint']}>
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
            remove.reset()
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
        loading={remove.isPending}
        onCancel={(): void => setConfirming(false)}
        onConfirm={(): void =>
          remove.mutate(attachment.id, { onSuccess: (): void => setConfirming(false) })
        }
      >
        <p>{t('attachments.deleteText')}</p>
        {remove.isError && <SpaceError error={remove.error} />}
      </ConfirmDialog>
    </Box>
  )
}
