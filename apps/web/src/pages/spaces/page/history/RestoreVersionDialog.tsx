// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { RestoreVersionDialogProps } from '@/pages/spaces/page/history/history.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'

/** Restauration d'une version : la confirmation dit qu'une version de l'état actuel est enregistrée d'abord. */
export const RestoreVersionDialog = ({
  version,
  mutations,
  onClose,
  onRestored,
}: RestoreVersionDialogProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const { restore } = mutations

  const close = (): void => {
    restore.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={version !== null}
      tone="danger"
      title={t('history.restoreDialog.title', { number: version?.sequence ?? 0 })}
      confirmLabel={t('history.restoreDialog.confirm')}
      loading={restore.isPending}
      onCancel={close}
      onConfirm={(): void => {
        if (version !== null) {
          restore.mutate(version.id, {
            onSuccess: (): void => {
              onRestored()
              close()
            },
          })
        }
      }}
    >
      <p>{t('history.restoreDialog.text')}</p>
      {restore.isError && <SpaceError error={restore.error} />}
    </ConfirmDialog>
  )
}
