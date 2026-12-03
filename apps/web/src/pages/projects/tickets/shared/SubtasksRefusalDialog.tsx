// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import type { SubtasksRefusalDialogProps } from '@/pages/projects/tickets/shared/shared.types'

/**
 * Confirmation d'un passage au statut terminé que des sous-tâches ouvertes ont fait refuser : la personne accepte de
 * les passer aussi, quand le workflow le lui permet pour chacune ; sinon la fenêtre n'explique que le refus.
 */
export const SubtasksRefusalDialog = ({
  refusal,
  loading,
  onConfirm,
  onCancel,
}: SubtasksRefusalDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const values = { count: refusal.openSubtasks, status: refusal.target.name }

  return (
    <ConfirmDialog
      opened
      title={refusal.cascade ? t('confirmDone.title') : t('confirmDone.blockedTitle')}
      confirmLabel={t('confirmDone.confirm')}
      cancelLabel={refusal.cascade ? undefined : t('confirmDone.close')}
      hideConfirm={!refusal.cascade}
      loading={loading}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <p>{refusal.cascade ? t('confirmDone.text', values) : t('confirmDone.blocked', values)}</p>
    </ConfirmDialog>
  )
}
