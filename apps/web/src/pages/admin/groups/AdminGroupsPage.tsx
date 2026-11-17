// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useGroupsQuery } from '@/hooks/admin/useGroups'
import { GroupNameDialog } from '@/pages/admin/groups/GroupNameDialog'
import { GroupPanel } from '@/pages/admin/groups/GroupPanel'
import { GroupsTable } from '@/pages/admin/groups/GroupsTable'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type { AdminGroup } from '@/types/admin/authz.types'

/** Administration des groupes : liste avec effectifs, création, et panneau des membres et des accords. */
export const AdminGroupsPage = (): ReactElement => {
  const { t } = useTranslation('admin')
  const query = useGroupsQuery()
  const [openedId, setOpenedId] = useState<string | null>(null)
  const [creating, setCreating] = useState<boolean>(false)
  const opened: AdminGroup | null =
    query.data?.find((group: AdminGroup): boolean => group.id === openedId) ?? null

  let content: ReactElement
  if (query.isError) {
    content = (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton />
  } else {
    content = (
      <GroupsTable
        groups={query.data}
        onOpen={(group: AdminGroup): void => setOpenedId(group.id)}
      />
    )
  }

  return (
    <>
      <PageHeader
        title={t('groups.title')}
        subtitle={t('groups.subtitle')}
        actions={
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setCreating(true)}
          >
            {t('groups.create.open')}
          </PrimaryButton>
        }
      />
      {content}
      <GroupPanel
        group={opened}
        onClose={(): void => setOpenedId(null)}
      />
      <GroupNameDialog
        opened={creating}
        group={null}
        onClose={(saved?: AdminGroup): void => {
          setCreating(false)
          if (saved) {
            setOpenedId(saved.id)
          }
        }}
      />
    </>
  )
}
