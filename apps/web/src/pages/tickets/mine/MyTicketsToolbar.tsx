// -- Imports bibliothèques --
import type { ChangeEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { useDebouncedText } from '@/hooks/useDebouncedText'
import { ActiveFilters } from '@/pages/projects/tickets/filters/ActiveFilters'
import { FilterTools } from '@/pages/projects/tickets/filters/FilterTools'
import type { FilterScope } from '@/pages/projects/tickets/filters/filters.types'
import classes from '@/pages/projects/tickets/list/List.module.css'
import { ALL_CATEGORIES } from '@/pages/tickets/mine/mine.utils'

/**
 * Barre de « Mes tickets » : le texte du titre, la case des tickets terminés, puis les outils de filtres communs
 * (plus de filtres, tri, filtres enregistrés) et le résumé des filtres actifs.
 */
export const MyTicketsToolbar = ({ scope }: { scope: FilterScope }): ReactElement => {
  const { t } = useTranslation('tickets')
  const { filters, patch } = scope.filters
  const [text, setText] = useDebouncedText(filters.q ?? '', (q: string): void => patch({ q }))

  return (
    <>
      <Box
        className={classes['toolbar']}
        role="search"
        aria-label={t('list.filters.label')}
      >
        <Box className={classes['filters']}>
          <TextField
            type="search"
            label={t('list.filters.search')}
            placeholder={t('list.filters.searchPlaceholder')}
            leftSection={<Icon name="search" />}
            value={text}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setText(event.currentTarget.value)
            }
          />
        </Box>
        <Box className="jl-field-row-end">
          <CheckField
            label={t('list.filters.showDone')}
            checked={filters.category?.includes('done') ?? false}
            onChange={(checked: boolean): void =>
              patch({ category: checked ? ALL_CATEGORIES : [] })
            }
          />
        </Box>
      </Box>
      <FilterTools scope={scope} />
      <ActiveFilters
        scope={scope}
        epics={[]}
      />
    </>
  )
}
