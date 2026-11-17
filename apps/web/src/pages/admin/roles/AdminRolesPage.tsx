// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { CounterTabs } from '@/components/ui/molecules/navigation/CounterTabs'
import type { CounterTabItem } from '@/components/ui/molecules/types/navigation.types'
import { useRolesQuery } from '@/hooks/admin/useRoles'
import { NewRoleDialog } from '@/pages/admin/roles/NewRoleDialog'
import { RoleEditorPanel } from '@/pages/admin/roles/RoleEditorPanel'
import { RolesTable } from '@/pages/admin/roles/RolesTable'
import type { RoleCreation } from '@/pages/admin/roles/roles.types'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type { AdminRole, RoleScope } from '@/types/admin/authz.types'

const SCOPES: readonly RoleScope[] = ['instance', 'project', 'space']

/** Rôles les plus larges d'abord : les rôles système, puis les rôles personnalisés par nom. */
const bySystemThenName = (a: AdminRole, b: AdminRole): number =>
  Number(b.isSystem) - Number(a.isSystem) || a.name.localeCompare(b.name)

/** Administration des rôles : un onglet par portée, l'éditeur de clés dans un panneau, la création et la duplication. */
export const AdminRolesPage = (): ReactElement => {
  const { t } = useTranslation('admin')
  const query = useRolesQuery()
  const [scope, setScope] = useState<RoleScope>('instance')
  const [openedId, setOpenedId] = useState<string | null>(null)
  const [creation, setCreation] = useState<RoleCreation | null>(null)
  const roles: AdminRole[] = query.data ?? []
  const opened: AdminRole | null =
    roles.find((role: AdminRole): boolean => role.id === openedId) ?? null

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
      <CounterTabs
        value={scope}
        onChange={(value: string): void => setScope(value as RoleScope)}
        items={SCOPES.map((value: RoleScope): CounterTabItem => ({
          value,
          label: t(`roles.tabs.${value}`),
          panel: (
            <RolesTable
              roles={roles
                .filter((role: AdminRole): boolean => role.scope === value)
                .sort(bySystemThenName)}
              scope={value}
              onOpen={(role: AdminRole): void => setOpenedId(role.id)}
            />
          ),
        }))}
      />
    )
  }

  return (
    <>
      <PageHeader
        title={t('roles.title')}
        subtitle={t('roles.subtitle')}
        actions={
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setCreation({ source: null })}
          >
            {t('roles.create')}
          </PrimaryButton>
        }
      />
      {content}
      <RoleEditorPanel
        role={opened}
        onClose={(): void => setOpenedId(null)}
        onDuplicate={(role: AdminRole): void => {
          setOpenedId(null)
          setCreation({ source: role })
        }}
      />
      <NewRoleDialog
        creation={creation}
        roles={roles}
        onClose={(created?: AdminRole): void => {
          setCreation(null)
          if (created) {
            setScope(created.scope)
            setOpenedId(created.id)
          }
        }}
      />
    </>
  )
}
