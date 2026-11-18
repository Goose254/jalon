// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useAdminSpacesQuery } from '@/hooks/spaces/useSpaceQueries'
import classes from '@/pages/admin/shared/Admin.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { AdminSpacesTable } from '@/pages/admin/spaces/AdminSpacesTable'
import { SpaceSelfGrantDialog } from '@/pages/admin/spaces/SpaceSelfGrantDialog'
import type { AdminSpace } from '@/types/spaces/spaces.types'

/** Espaces de l'instance pour leur administrateur : de quoi les reconnaître, et l'accès audité pour entrer dans un espace autonome. */
export const AdminSpacesPage = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const query = useAdminSpacesQuery()
  const [search, setSearch] = useState<string>('')
  const [granting, setGranting] = useState<AdminSpace | null>(null)
  const needle: string = search.trim().toLocaleLowerCase()
  const shown: AdminSpace[] = (query.data ?? []).filter(
    (space: AdminSpace): boolean =>
      needle === '' ||
      space.key.toLocaleLowerCase().includes(needle) ||
      space.name.toLocaleLowerCase().includes(needle),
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
        <AdminSpacesTable
          spaces={shown}
          filtered={needle !== ''}
          onGrant={setGranting}
        />
        <p className={classes['foot']}>{t('admin.spaces.hint')}</p>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('admin.spaces.title')}
        subtitle={t('admin.spaces.subtitle')}
      />
      <Box className={classes['toolbar']}>
        <Box className={classes['search']}>
          <TextField
            size="sm"
            type="search"
            value={search}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setSearch(event.currentTarget.value)
            }
            leftSection={<Icon name="search" />}
            placeholder={t('admin.spaces.search.placeholder')}
            aria-label={t('admin.spaces.search.label')}
          />
        </Box>
      </Box>
      {content}
      <SpaceSelfGrantDialog
        space={granting}
        onClose={(): void => setGranting(null)}
      />
    </>
  )
}
