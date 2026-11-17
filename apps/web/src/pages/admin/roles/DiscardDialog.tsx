// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/admin/roles/Roles.module.css'
import type { DiscardDialogProps } from '@/pages/admin/roles/roles.types'

/** Garde de fermeture : des modifications non enregistrées seraient perdues. */
export const DiscardDialog = ({ opened, onDiscard, onKeep }: DiscardDialogProps): ReactElement => {
  const { t } = useTranslation('admin')

  return (
    <ConfirmDialog
      opened={opened}
      tone="danger"
      title={t('roleEditor.discard.title')}
      confirmLabel={t('roleEditor.discard.confirm')}
      cancelLabel={t('roleEditor.discard.keep')}
      onConfirm={onDiscard}
      onCancel={onKeep}
    >
      <p className={classes['lead']}>{t('roleEditor.discard.text')}</p>
    </ConfirmDialog>
  )
}
