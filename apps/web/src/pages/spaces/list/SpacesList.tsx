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
import { useSpacesQuery } from '@/hooks/spaces/useSpaceQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { FavouritesList } from '@/pages/spaces/list/FavouritesList'
import { SpacesTable } from '@/pages/spaces/list/SpacesTable'
import type { SpacesListProps } from '@/pages/spaces/list/list.types'
import { SpaceFailure } from '@/pages/spaces/shared/SpaceFailure'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import { projectDocumentsPath, spacePath } from '@/router/constants'
import type { SpaceStateFilter, SpaceView } from '@/types/spaces/spaces.types'

const FILTERS: readonly SpaceStateFilter[] = ['active', 'archived', 'all']

/** Texte sans accents ni casse, pour comparer une saisie à un nom. */
const plain = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Liste des espaces : filtre actifs, archivés ou tous, recherche par nom, tableau et ses états. */
export const SpacesList = ({ canCreate, onCreate }: SpacesListProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const navigate: NavigateFunction = useNavigate()
  const [state, setState] = useState<SpaceStateFilter>('active')
  const [search, setSearch] = useState<string>('')
  const query = useSpacesQuery(state)

  const options: SegmentedFilterOption[] = FILTERS.map(
    (choice: SpaceStateFilter): SegmentedFilterOption => ({
      value: choice,
      label: t(`list.filter.${choice}`),
    }),
  )

  let content: ReactElement
  if (query.isError) {
    content = (
      <SpaceFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton />
  } else {
    const needle: string = plain(search.trim())
    const shown: SpaceView[] = query.data.filter(
      (space: SpaceView): boolean =>
        needle === '' || plain(space.name).includes(needle) || plain(space.key).includes(needle),
    )
    content = (
      <Box
        className={query.isPlaceholderData ? classes['busy'] : undefined}
        aria-busy={query.isPlaceholderData}
      >
        <SpacesTable
          spaces={shown}
          filtered={state !== 'active' || search.trim() !== ''}
          canCreate={canCreate}
          onCreate={onCreate}
          onOpen={(space: SpaceView): void =>
            void navigate(
              space.projectId === null
                ? spacePath(space.key)
                : projectDocumentsPath(space.projectId),
            )
          }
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
          onChange={(value: string): void => setState(value as SpaceStateFilter)}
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
      <FavouritesList />
    </>
  )
}
