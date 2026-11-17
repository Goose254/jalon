// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useGrantsQuery } from '@/hooks/admin/useGrants'
import { AddGrantDialog } from '@/pages/admin/grants/AddGrantDialog'
import { GrantsTable } from '@/pages/admin/grants/GrantsTable'
import { RemoveGrantDialog } from '@/pages/admin/grants/RemoveGrantDialog'
import type { GrantsFilterValue } from '@/pages/admin/grants/grants.types'
import classes from '@/pages/admin/shared/Admin.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type { AccessBinding } from '@/types/admin/authz.types'

const FILTERS: readonly GrantsFilterValue[] = ['all', 'user', 'group']

/** Administration des accords d'instance : qui tient quel rôle, directement ou par un groupe, avec ajout et retrait. */
export const AdminGrantsPage = (): ReactElement => {
  const { t } = useTranslation('admin')
  const query = useGrantsQuery()
  const [filter, setFilter] = useState<GrantsFilterValue>('all')
  const [adding, setAdding] = useState<boolean>(false)
  const [removing, setRemoving] = useState<AccessBinding | null>(null)
  const grants: AccessBinding[] = query.data ?? []

  const options: SegmentedFilterOption[] = FILTERS.map(
    (choice: GrantsFilterValue): SegmentedFilterOption => ({
      value: choice,
      label: t(`grants.filter.${choice}`),
      count:
        query.data === undefined
          ? undefined
          : grants.filter(
              (grant: AccessBinding): boolean => choice === 'all' || grant.principalType === choice,
            ).length,
    }),
  )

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
      <>
        <GrantsTable
          grants={grants.filter(
            (grant: AccessBinding): boolean => filter === 'all' || grant.principalType === filter,
          )}
          filtered={filter !== 'all'}
          onRemove={setRemoving}
        />
        <p className={classes['foot']}>{t('grants.hint')}</p>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('grants.title')}
        subtitle={t('grants.subtitle')}
        actions={
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => setAdding(true)}
          >
            {t('grants.add')}
          </PrimaryButton>
        }
      />
      <Box className={classes['toolbar']}>
        <SegmentedFilter
          options={options}
          value={filter}
          onChange={(value: string): void => setFilter(value as GrantsFilterValue)}
          label={t('grants.filter.label')}
        />
      </Box>
      {content}
      <AddGrantDialog
        opened={adding}
        onClose={(): void => setAdding(false)}
      />
      <RemoveGrantDialog
        grant={removing}
        onClose={(): void => setRemoving(null)}
      />
    </>
  )
}
