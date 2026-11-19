// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useLinkMutations } from '@/hooks/gitlab/useLinks'
import { GitlabError } from '@/pages/gitlab/shared/GitlabError'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import type { UnlinkDialogProps } from '@/pages/projects/settings/gitlab/links/links.types'

/**
 * Retrait d'un lien : dit que le webhook est supprimé sur GitLab, puis montre le résultat. Si GitLab n'a pas
 * répondu, le lien est parti quand même et la boîte demande de supprimer le webhook à la main.
 */
export const UnlinkDialog = ({
  projectId,
  link,
  opened,
  onClose,
}: UnlinkDialogProps): ReactElement => {
  const { t } = useTranslation('gitlab')
  const { remove } = useLinkMutations(projectId)
  const done = remove.data

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('links.unlink.title', { repository: link?.gitlabProject.path ?? '' })}
      confirmLabel={t('links.unlink.confirm')}
      cancelLabel={done === undefined ? undefined : t('common.close')}
      hideConfirm={done !== undefined}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (link !== null && !remove.isPending) {
          remove.mutate(link.id)
        }
      }}
      onCancel={close}
    >
      <Box className={classes['form']}>
        {done === undefined ? (
          <>
            <p className={classes['note']}>
              {link?.webhook === false ? t('links.unlink.textManual') : t('links.unlink.text')}
            </p>
            <p className={classes['note']}>{t('links.unlink.history')}</p>
            {remove.isError && <GitlabError error={remove.error} />}
          </>
        ) : (
          <InlineAlert tone={done.hookRemoved ? 'ok' : 'warn'}>
            {link?.webhook === false
              ? t('links.unlink.hookNone')
              : done.hookRemoved
                ? t('links.unlink.hookRemoved')
                : t('links.unlink.hookKept')}
          </InlineAlert>
        )}
      </Box>
    </ConfirmDialog>
  )
}
