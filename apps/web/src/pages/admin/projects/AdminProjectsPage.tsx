// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useAdminProjectsQuery } from '@/hooks/admin/useAdminProjects'
import { ProjectsTable } from '@/pages/admin/projects/ProjectsTable'
import { SelfGrantDialog } from '@/pages/admin/projects/SelfGrantDialog'
import classes from '@/pages/admin/shared/Admin.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type { AdminProject } from '@/types/admin/authz.types'

/** Projets de l'instance pour leur administrateur : de quoi les reconnaître, et l'accès audité pour y entrer. */
export const AdminProjectsPage = (): ReactElement => {
  const { t } = useTranslation('admin')
  const query = useAdminProjectsQuery()
  const [search, setSearch] = useState<string>('')
  const [granting, setGranting] = useState<AdminProject | null>(null)
  const needle: string = search.trim().toLocaleLowerCase()
  const shown: AdminProject[] = (query.data ?? []).filter(
    (project: AdminProject): boolean =>
      needle === '' ||
      project.key.toLocaleLowerCase().includes(needle) ||
      project.name.toLocaleLowerCase().includes(needle),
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
        <ProjectsTable
          projects={shown}
          filtered={needle !== ''}
          onGrant={setGranting}
        />
        <p className={classes['foot']}>{t('adminProjects.hint')}</p>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={t('adminProjects.title')}
        subtitle={t('adminProjects.subtitle')}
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
            placeholder={t('adminProjects.search.placeholder')}
            aria-label={t('adminProjects.search.label')}
          />
        </Box>
      </Box>
      {content}
      <SelfGrantDialog
        project={granting}
        onClose={(): void => setGranting(null)}
      />
    </>
  )
}
