// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { HOME_FILTER_BLOCKS_MAX, type HomeBlockType } from '@jalon/shared'

// -- Imports internes --
import { SelectMenu } from '@/components/ui/molecules/menus/SelectMenu'
import type { SelectMenuGroup, SelectMenuItem } from '@/components/ui/molecules/types/menu.types'
import { useSavedFiltersQuery } from '@/hooks/filters/useSavedFilters'
import { HOME_BLOCKS } from '@/pages/home/layout/homeBlocks.constants'
import { filterBlockCount, hiddenBlocks, positionOf } from '@/pages/home/layout/homeLayout.utils'
import type { AddBlockMenuProps } from '@/pages/home/layout/layout.types'
import type { SavedFilter } from '@/types/filters/filters.types'

/**
 * « Ajouter un bloc » : les blocs intégrés masqués (les échéances d'abord), puis les filtres enregistrés visibles qui
 * ne sont pas encore sur l'accueil. Le filtre se choisit ici ; au-delà de la borne, les filtres restent grisés.
 */
export const AddBlockMenu = ({ layout, onAdd }: AddBlockMenuProps): ReactElement => {
  const { t } = useTranslation('overview')
  const saved = useSavedFiltersQuery(null)
  const full: boolean = filterBlockCount(layout) >= HOME_FILTER_BLOCKS_MAX
  const known = Object.keys(HOME_BLOCKS) as HomeBlockType[]
  const filters: SavedFilter[] = (saved.data ?? []).filter(
    (filter: SavedFilter): boolean => positionOf(layout, `filter:${filter.id}`) === null,
  )

  const groups: SelectMenuGroup[] = [
    {
      key: 'blocks',
      label: t('home.customise.blocks'),
      emptyText: t('home.customise.allShown'),
      items: hiddenBlocks(layout, known).map((type: HomeBlockType): SelectMenuItem => ({
        key: type,
        label: t(HOME_BLOCKS[type]),
        onSelect: (): void => onAdd({ type }, t(HOME_BLOCKS[type])),
      })),
    },
    {
      key: 'filters',
      label: t('home.customise.filters'),
      emptyText: saved.isError ? t('home.customise.filtersFailed') : t('home.customise.noFilter'),
      items: filters.map((filter: SavedFilter): SelectMenuItem => ({
        key: filter.id,
        label: filter.name,
        description: full
          ? t('home.customise.filtersFull', { count: HOME_FILTER_BLOCKS_MAX })
          : filter.mine
            ? undefined
            : filter.owner.displayName,
        disabled: full,
        onSelect: (): void => onAdd({ type: 'filter', filterId: filter.id }, filter.name),
      })),
    },
  ]

  return (
    <SelectMenu
      label={t('home.customise.add')}
      groups={groups}
    />
  )
}
