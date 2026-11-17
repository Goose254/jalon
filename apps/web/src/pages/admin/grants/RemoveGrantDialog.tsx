// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useGrantMutations } from '@/hooks/admin/useGrants'
import classes from '@/pages/admin/grants/Grants.module.css'
import type { RemoveGrantDialogProps } from '@/pages/admin/grants/grants.types'
import { AccessError } from '@/pages/admin/shared/AccessError'
import { roleLabel } from '@/utils/roleLabels'

/** Confirmation du retrait d'un accord : dit qui le perd et ce qui reste acquis par ailleurs. */
export const RemoveGrantDialog = ({ grant, onClose }: RemoveGrantDialogProps): ReactElement => {
  const { t } = useTranslation('admin')
  const { remove } = useGrantMutations()

  const close = (): void => {
    remove.reset()
    onClose()
  }

  return (
    <ConfirmDialog
      opened={grant !== null}
      tone="danger"
      title={
        grant === null
          ? ''
          : t('grants.remove.title', { role: roleLabel(grant.role), name: grant.name })
      }
      confirmLabel={t('grants.remove.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (grant !== null) {
          remove.mutate(grant.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <p className={classes['lead']}>
        {grant?.principalType === 'group' ? t('grants.remove.group') : t('grants.remove.user')}
      </p>
      <p className={classes['note']}>{t('grants.remove.other')}</p>
      {remove.error && <AccessError error={remove.error} />}
    </ConfirmDialog>
  )
}
