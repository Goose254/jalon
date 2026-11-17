// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useMemberMutations } from '@/hooks/projects/useProjectMutations'
import { MemberError } from '@/pages/projects/members/MemberError'
import type { RemoveMemberDialogProps } from '@/pages/projects/members/members.types'
import classes from '@/pages/projects/shared/Projects.module.css'
import { roleLabel } from '@/utils/roleLabels'

/** Confirmation de retrait : dit ce qui est perdu et ce qui reste, puis montre un refus sur place. */
export const RemoveMemberDialog = ({
  projectId,
  member,
  onClose,
}: RemoveMemberDialogProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { remove } = useMemberMutations(projectId)

  const close = (): void => {
    remove.reset()
    onClose()
  }

  const params = { name: member?.name ?? '', role: member === null ? '' : roleLabel(member.role) }

  return (
    <ConfirmDialog
      opened={member !== null}
      tone="danger"
      title={t('members.removeDialog.title', { name: member?.name ?? '' })}
      confirmLabel={t('members.removeDialog.confirm')}
      loading={remove.isPending}
      onConfirm={(): void => {
        if (member !== null) {
          remove.mutate(member.id, { onSuccess: close })
        }
      }}
      onCancel={close}
    >
      <p className={classes['lead']}>
        {member?.principalType === 'group'
          ? t('members.removeDialog.groupBody', params)
          : t('members.removeDialog.body', params)}
      </p>
      <p className={classes['note']}>{t('members.removeDialog.other')}</p>
      {remove.isError && <MemberError error={remove.error} />}
    </ConfirmDialog>
  )
}
