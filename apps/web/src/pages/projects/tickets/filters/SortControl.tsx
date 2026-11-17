// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import type { ScopeProps } from '@/pages/projects/tickets/filters/filters.types'
import type { IssueSort, SortOrder } from '@/types/issues/issues.types'
import { ISSUE_SORTS } from '@/utils/issueFilters.utils'

/** Tri de la liste : le critère et le sens, deux listes de choix dont l'adresse garde la valeur. */
export const SortControl = ({ scope }: ScopeProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { filters } = scope.filters
  const sort: IssueSort = filters.sort ?? scope.defaultSort
  const order: SortOrder = filters.order ?? 'desc'

  const sortOptions: SelectOption[] = ISSUE_SORTS.map((value: IssueSort): SelectOption => ({
    value,
    label: t(`list.sort.${value}`),
  }))
  const orderOptions: SelectOption[] = [
    { value: 'desc', label: t('list.filters.desc') },
    { value: 'asc', label: t('list.filters.asc') },
  ]

  return (
    <Box
      className={classes['sort']}
      role="group"
      aria-label={t('list.filters.sort')}
    >
      <SelectField
        label={t('list.filters.sortBy')}
        options={sortOptions}
        value={sort}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          scope.filters.patch({ sort: event.currentTarget.value as IssueSort })
        }
      />
      <SelectField
        label={t('list.filters.order')}
        options={orderOptions}
        value={order}
        onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
          scope.filters.patch({ sort, order: event.currentTarget.value as SortOrder })
        }
      />
    </Box>
  )
}
