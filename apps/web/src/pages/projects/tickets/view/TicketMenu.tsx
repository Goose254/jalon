// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useIssueMutations } from '@/hooks/issues/useIssueMutations'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { projectPath } from '@/router/constants'

/** Menu du ticket : la suppression, avec confirmation, pour qui détient `issue.delete`. */
export const TicketMenu = ({ context }: TicketSectionProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()
  const { project, issue, access } = context
  const { remove } = useIssueMutations(project.id, issue.number)
  const [confirming, setConfirming] = useState<boolean>(false)

  if (!access.delete) {
    return null
  }

  const close = (): void => {
    remove.reset()
    setConfirming(false)
  }

  return (
    <>
      <ActionMenu
        label={t('view.menu.label')}
        items={[
          {
            key: 'delete',
            label: t('view.menu.delete'),
            tone: 'danger',
            onSelect: (): void => setConfirming(true),
          },
        ]}
      />
      <ConfirmDialog
        opened={confirming}
        tone="danger"
        title={t('view.delete.title', { key: issue.key })}
        confirmLabel={t('view.delete.confirm')}
        loading={remove.isPending}
        onCancel={close}
        onConfirm={(): void =>
          remove.mutate(undefined, {
            onSuccess: (): void => void navigate(projectPath(project.id)),
          })
        }
      >
        <p>{t('view.delete.text')}</p>
        {remove.isError && <TicketError error={remove.error} />}
      </ConfirmDialog>
    </>
  )
}
