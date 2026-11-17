// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { MemberCell } from '@/pages/projects/members/MemberCell'
import { RoleCell } from '@/pages/projects/members/RoleCell'
import type { MembersTableProps } from '@/pages/projects/members/members.types'
import type { ProjectMember } from '@/types/projects/projects.types'

/** Tableau des membres : identité, rôle (modifiable avec le droit) et retrait. */
export const MembersTable = ({
  members,
  roles,
  canManage,
  changingId,
  onChangeRole,
  onRemove,
}: MembersTableProps): ReactElement => {
  const { t } = useTranslation('projects')

  const columns: DataTableColumn<ProjectMember>[] = [
    {
      key: 'member',
      header: t('members.table.member'),
      render: (member: ProjectMember): ReactElement => <MemberCell member={member} />,
    },
    {
      key: 'role',
      header: t('members.table.role'),
      render: (member: ProjectMember): ReactElement | string => (
        <RoleCell
          member={member}
          roles={roles}
          canManage={canManage}
          pending={changingId === member.id}
          onChange={(roleId: string): void => onChangeRole(member, roleId)}
        />
      ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: <span className="jl-sr-only">{t('members.table.actions')}</span>,
            align: 'right' as const,
            render: (member: ProjectMember): ReactElement => (
              <DangerButton
                size="sm"
                aria-label={t('members.table.remove', { name: member.name })}
                onClick={(): void => onRemove(member)}
              >
                {t('members.removeDialog.confirm')}
              </DangerButton>
            ),
          },
        ]
      : []),
  ]

  return (
    <DataTable
      columns={columns}
      rows={members}
      getRowKey={(member: ProjectMember): string => member.id}
      caption={t('members.table.caption')}
      isRowMuted={(member: ProjectMember): boolean => !member.active}
      emptyState={
        <EmptyState
          title={t('members.empty.title')}
          description={t('members.empty.text')}
        />
      }
    />
  )
}
