// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SegmentedFilter } from '@/components/ui/molecules/navigation/SegmentedFilter'
import type { SegmentedFilterOption } from '@/components/ui/molecules/types/navigation.types'
import { useProjectsQuery } from '@/hooks/projects/useProjectQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { ProjectsTable } from '@/pages/projects/list/ProjectsTable'
import type { ProjectsListProps } from '@/pages/projects/list/list.types'
import { matchesSearch } from '@/pages/projects/list/list.utils'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import classes from '@/pages/projects/shared/Projects.module.css'
import { projectHomePath } from '@/router/constants'
import type { Project, ProjectStateFilter } from '@/types/projects/projects.types'

const FILTERS: readonly ProjectStateFilter[] = ['active', 'archived', 'all']

/** Liste des projets : filtre actifs, archivés ou tous, recherche locale, tableau et ses états. */
export const ProjectsList = ({ canCreate, onCreate }: ProjectsListProps): ReactElement => {
  const { t } = useTranslation('projects')
  const navigate: NavigateFunction = useNavigate()
  const [state, setState] = useState<ProjectStateFilter>('active')
  const [search, setSearch] = useState<string>('')
  const query = useProjectsQuery(state)

  const options: SegmentedFilterOption[] = FILTERS.map(
    (choice: ProjectStateFilter): SegmentedFilterOption => ({
      value: choice,
      label: t(`list.filter.${choice}`),
    }),
  )

  let content: ReactElement
  if (query.isError) {
    content = (
      <ProjectFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton />
  } else {
    const shown: Project[] = query.data.filter((project: Project): boolean =>
      matchesSearch(project, search),
    )
    content = (
      <Box
        className={query.isPlaceholderData ? classes['busy'] : undefined}
        aria-busy={query.isPlaceholderData}
      >
        <ProjectsTable
          projects={shown}
          filtered={state !== 'active' || search.trim() !== ''}
          canCreate={canCreate}
          onCreate={onCreate}
          onOpen={(project: Project): void => void navigate(projectHomePath(project.id))}
        />
      </Box>
    )
  }

  return (
    <>
      <Box className={classes['toolbar']}>
        <SegmentedFilter
          options={options}
          value={state}
          onChange={(value: string): void => setState(value as ProjectStateFilter)}
          label={t('list.filter.label')}
        />
        <Box className={classes['grow']} />
        <Box className={classes['search']}>
          <TextField
            size="sm"
            type="search"
            value={search}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setSearch(event.currentTarget.value)
            }
            leftSection={<Icon name="search" />}
            placeholder={t('list.search.placeholder')}
            aria-label={t('list.search.label')}
          />
        </Box>
      </Box>
      {content}
    </>
  )
}
