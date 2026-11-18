// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useSpaceMemberMutations } from '@/hooks/spaces/useSpaceMutations'
import { MemberError } from '@/pages/projects/members/MemberError'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import type { RemoveSpaceMemberDialogProps } from '@/pages/spaces/settings/settings.types'
import { roleLabel } from '@/utils/roleLabels'

/** Confirmation de retrait d'un membre d'espace : dit ce qui est perdu, puis montre un refus (dernier administrateur) sur place. */
export const RemoveSpaceMemberDialog = ({
  spaceId,
  member,
  onClose,
}: RemoveSpaceMemberDialogProps): ReactElement => {
  const { t } = useTranslation('projects')
  const { remove } = useSpaceMemberMutations(spaceId)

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
      <p className={projectClasses['lead']}>
        {member?.principalType === 'group'
          ? t('members.removeDialog.groupBody', params)
          : t('members.removeDialog.body', params)}
      </p>
      <p className={projectClasses['note']}>{t('members.removeDialog.other')}</p>
      {remove.isError && <MemberError error={remove.error} />}
    </ConfirmDialog>
  )
}
