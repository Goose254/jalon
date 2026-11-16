// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import type { DebouncedSearch } from '@/hooks/admin/types'
import { useDebouncedSearch } from '@/hooks/admin/useDebouncedSearch'
import { useUsersQuery } from '@/hooks/admin/useUsersQuery'
import classes from '@/pages/admin/shared/Admin.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { UsersTable } from '@/pages/admin/users/UsersTable'
import type { StatusChoice, UsersTabProps } from '@/pages/admin/users/users.types'
import type { StatusCounts, UserFilters } from '@/types/admin/users.types'

const STATUS_CHOICES: readonly StatusChoice[] = ['all', 'active', 'invited', 'deactivated']

/** Liste des comptes : filtre par statut avec compteurs, recherche différée, tableau et ses états. */
export const UsersTab = ({ onOpen }: UsersTabProps): ReactElement => {
  const { t } = useTranslation('admin')
  const [status, setStatus] = useState<StatusChoice>('all')
  const search: DebouncedSearch = useDebouncedSearch()
  const filters: UserFilters = {
    ...(status === 'all' ? {} : { status }),
    ...(search.query === '' ? {} : { q: search.query }),
  }
  const query = useUsersQuery(filters)
  const counts: StatusCounts | undefined = query.data?.counts

  const options: SegmentedFilterOption[] = STATUS_CHOICES.map(
    (choice: StatusChoice): SegmentedFilterOption => ({
      value: choice,
      label: t(`users.filter.${choice}`),
      count:
        counts === undefined
          ? undefined
          : choice === 'all'
            ? counts.active + counts.invited + counts.deactivated
            : counts[choice],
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
      <Box
        className={query.isPlaceholderData ? classes['busy'] : undefined}
        aria-busy={query.isPlaceholderData}
      >
        <UsersTable
          users={query.data.users}
          filtered={status !== 'all' || search.query !== ''}
          onOpen={onOpen}
        />
        <p className={classes['foot']}>{t('users.table.hint')}</p>
      </Box>
    )
  }

  return (
    <>
      <Box className={classes['toolbar']}>
        <SegmentedFilter
          options={options}
          value={status}
          onChange={(value: string): void => setStatus(value as StatusChoice)}
          label={t('users.filter.label')}
        />
        <Box className={classes['grow']} />
        <Box className={classes['search']}>
          <TextField
            size="sm"
            type="search"
            value={search.input}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              search.setInput(event.currentTarget.value)
            }
            leftSection={<Icon name="search" />}
            placeholder={t('users.search.placeholder')}
            aria-label={t('users.search.label')}
          />
        </Box>
      </Box>
      {content}
    </>
  )
}
