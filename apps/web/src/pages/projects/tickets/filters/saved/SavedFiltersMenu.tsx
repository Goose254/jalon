// -- Imports bibliothèques --
import { lazy, Suspense, useState, type ComponentType, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SelectMenu } from '@/components/ui/molecules/menus/SelectMenu'
import type { SelectMenuGroup, SelectMenuItem } from '@/components/ui/molecules/types/menu.types'
import { useSavedFiltersQuery } from '@/hooks/filters/useSavedFilters'
import type {
  ManageFiltersDialogProps,
  ScopeProps,
} from '@/pages/projects/tickets/filters/filters.types'
import { SaveFilterDialog } from '@/pages/projects/tickets/filters/saved/SaveFilterDialog'
import {
  applicationOf,
  savedFiltersOf,
} from '@/pages/projects/tickets/filters/saved/savedFilters.utils'
import type { SavedFilter } from '@/types/filters/filters.types'
import { hasFilters } from '@/utils/issueFilters.utils'

// La boîte de gestion forme un fichier à part, hors du chargement d'une liste.
const ManageFiltersDialog = lazy(
  (): Promise<{ default: ComponentType<ManageFiltersDialogProps> }> =>
    import('@/pages/projects/tickets/filters/saved/ManageFiltersDialog').then(
      (module: {
        ManageFiltersDialog: ComponentType<ManageFiltersDialogProps>
      }): { default: ComponentType<ManageFiltersDialogProps> } => ({
        default: module.ManageFiltersDialog,
      }),
    ),
)

/**
 * Menu des filtres enregistrés de la liste : les miens et ceux que le projet partage, puis « Enregistrer ce
 * filtre » et « Gérer les filtres ». Appliquer un filtre écrit ses valeurs dans l'adresse.
 */
export const SavedFiltersMenu = ({ scope }: ScopeProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const query = useSavedFiltersQuery(scope.projectId)
  const [saving, setSaving] = useState<boolean>(false)
  const [managing, setManaging] = useState<boolean>(false)
  const visible: SavedFilter[] = savedFiltersOf(query.data ?? [], scope.projectId)

  const itemOf = (filter: SavedFilter): SelectMenuItem => ({
    key: filter.id,
    label: filter.name,
    description: filter.mine ? undefined : filter.owner.displayName,
    onSelect: (): void => {
      const { filters, params } = applicationOf(filter, scope)
      scope.filters.replace(filters, params)
    },
  })
  const mine: SavedFilter[] = visible.filter((filter: SavedFilter): boolean => filter.mine)
  const shared: SavedFilter[] = visible.filter((filter: SavedFilter): boolean => !filter.mine)

  const groups: SelectMenuGroup[] = [
    ...(visible.length === 0
      ? [
          {
            key: 'none',
            items: [],
            emptyText: query.isError ? t('list.saved.failed') : t('list.saved.none'),
          },
        ]
      : []),
    ...(mine.length > 0
      ? [{ key: 'mine', label: t('list.saved.mine'), items: mine.map(itemOf) }]
      : []),
    ...(shared.length > 0
      ? [{ key: 'shared', label: t('list.saved.shared'), items: shared.map(itemOf) }]
      : []),
    {
      key: 'actions',
      items: [
        {
          key: 'save',
          label: t('list.saved.save'),
          disabled: !hasFilters(scope.filters.filters),
          onSelect: (): void => setSaving(true),
        },
        ...(visible.length > 0
          ? [
              {
                key: 'manage',
                label: t('list.saved.manage'),
                onSelect: (): void => setManaging(true),
              },
            ]
          : []),
      ],
    },
  ]

  return (
    <>
      <SelectMenu
        label={t('list.saved.menu')}
        groups={groups}
      />
      <SaveFilterDialog
        opened={saving}
        onClose={(): void => setSaving(false)}
        scope={scope}
      />
      <Suspense fallback={null}>
        <ManageFiltersDialog
          opened={managing}
          onClose={(): void => setManaging(false)}
          scope={scope}
          filters={visible}
        />
      </Suspense>
    </>
  )
}
