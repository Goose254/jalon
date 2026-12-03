// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { GroupMembersTableProps } from '@/pages/admin/groups/groups.types'
import { PersonCell } from '@/pages/admin/shared/PersonCell'
import type { GroupMember } from '@/types/admin/authz.types'

/** Membres d'un groupe : identité, état du compte quand il n'est pas actif, et le retrait. */
export const GroupMembersTable = ({
  members,
  busy,
  onRemove,
}: GroupMembersTableProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<GroupMember>[] = [
    {
      key: 'member',
      header: t('groupPanel.members.person'),
      render: (member: GroupMember): ReactElement => (
        <PersonCell
          id={member.id}
          avatar={member.avatar}
          name={member.displayName}
          email={member.email}
        />
      ),
    },
    {
      key: 'status',
      header: t('groupPanel.members.status'),
      render: (member: GroupMember): ReactElement | null =>
        member.status === 'active' ? null : (
          <StatusBadge tone={member.status === 'invited' ? 'info' : 'neutral'}>
            {t(`users.status.${member.status}`)}
          </StatusBadge>
        ),
    },
    {
      key: 'remove',
      header: <span className="jl-sr-only">{t('groupPanel.members.remove')}</span>,
      align: 'right',
      render: (member: GroupMember): ReactElement => (
        <DefaultButton
          size="sm"
          disabled={busy}
          aria-label={t('groupPanel.members.removeLabel', { name: member.displayName })}
          onClick={(): void => onRemove(member)}
        >
          {t('groupPanel.members.remove')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={members}
      getRowKey={(member: GroupMember): string => member.id}
      caption={t('groupPanel.members.caption')}
      density="compact"
      embedded
      emptyState={<p className={classes['note']}>{t('groupPanel.members.empty')}</p>}
    />
  )
}
