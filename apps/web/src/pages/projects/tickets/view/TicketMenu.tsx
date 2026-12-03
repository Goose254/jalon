// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import type { ActionMenuItem } from '@/components/ui/molecules/types/menu.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useArchiveIssue } from '@/hooks/issues/useIssueActions'
import { useIssueMutations } from '@/hooks/issues/useIssueMutations'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import { CloneDialog } from '@/pages/projects/tickets/view/menu/CloneDialog'
import { ConvertDialog } from '@/pages/projects/tickets/view/menu/ConvertDialog'
import { MoveDialog } from '@/pages/projects/tickets/view/menu/MoveDialog'
import type { MenuDialog } from '@/pages/projects/tickets/view/menu/menu.types'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'
import { projectPath } from '@/router/constants'
import type { IssueType } from '@/types/issues/definitions.types'

/**
 * Menu du ticket : dupliquer (avec `issue.create`), déplacer dans un autre projet (`issue.move`), convertir en
 * sous-tâche ou en ticket (modification du ticket) et supprimer, avec confirmation, pour qui détient `issue.delete`.
 */
export const TicketMenu = ({ context }: TicketSectionProps): ReactElement | null => {
  const { t } = useTranslation('tickets')
  const navigate: NavigateFunction = useNavigate()
  const { project, issue, access, workflow } = context
  const { remove } = useIssueMutations(project.id, issue.number)
  const { archive, restore } = useArchiveIssue(project.id, issue.number)
  const [dialog, setDialog] = useState<MenuDialog>(null)
  const writable: boolean = project.archivedAt === null
  const hasKind = (subtask: boolean): boolean =>
    workflow.types.some((type: IssueType): boolean => type.isSubtask === subtask && !type.isEpic)
  const items: ActionMenuItem[] = [
    ...(project.permissions.includes('issue.create') && writable
      ? [{ key: 'clone', label: t('clone.menu'), onSelect: (): void => setDialog('clone') }]
      : []),
    ...(project.permissions.includes('issue.move') && writable && !issue.type.isSubtask
      ? [{ key: 'move', label: t('move.menu'), onSelect: (): void => setDialog('move') }]
      : []),
    ...(access.edit &&
    writable &&
    !issue.type.isEpic &&
    !issue.type.isSubtask &&
    issue.childCount === 0 &&
    hasKind(true)
      ? [
          {
            key: 'toSubtask',
            label: t('convert.toSubtask'),
            onSelect: (): void => setDialog('convert'),
          },
        ]
      : []),
    ...(access.edit && writable && issue.type.isSubtask && hasKind(false)
      ? [
          {
            key: 'toTicket',
            label: t('convert.toTicket'),
            onSelect: (): void => setDialog('convert'),
          },
        ]
      : []),
    ...(access.archive
      ? [
          {
            key: 'archive',
            label: t('archive.menu'),
            onSelect: (): void =>
              archive.mutate(issue.version, {
                onError: (error: Error): void => context.editing.fail(error),
              }),
          },
        ]
      : []),
    ...(access.restore
      ? [
          {
            key: 'restore',
            label: t('archive.restore'),
            onSelect: (): void =>
              restore.mutate(issue.version, {
                onError: (error: Error): void => context.editing.fail(error),
              }),
          },
        ]
      : []),
    ...(access.delete
      ? [
          {
            key: 'delete',
            label: t('view.menu.delete'),
            tone: 'danger' as const,
            onSelect: (): void => setDialog('delete'),
          },
        ]
      : []),
  ]
  if (items.length === 0) {
    return null
  }

  const close = (): void => {
    remove.reset()
    setDialog(null)
  }

  return (
    <>
      <ActionMenu
        label={t('view.menu.label')}
        items={items}
      />
      {dialog === 'clone' && (
        <CloneDialog
          context={context}
          opened
          onClose={close}
        />
      )}
      {dialog === 'move' && (
        <MoveDialog
          context={context}
          opened
          onClose={close}
        />
      )}
      {dialog === 'convert' && (
        <ConvertDialog
          context={context}
          opened
          onClose={close}
        />
      )}
      <ConfirmDialog
        opened={dialog === 'delete'}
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
