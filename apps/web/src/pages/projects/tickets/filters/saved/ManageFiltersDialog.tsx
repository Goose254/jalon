// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import classes from '@/pages/projects/tickets/filters/Filters.module.css'
import type { ManageFiltersDialogProps } from '@/pages/projects/tickets/filters/filters.types'
import { SavedFilterRow } from '@/pages/projects/tickets/filters/saved/SavedFilterRow'
import type { SavedFilter } from '@/types/filters/filters.types'

/** Boîte de gestion des filtres enregistrés : une ligne par filtre, avec ses actions. */
export const ManageFiltersDialog = ({
  opened,
  onClose,
  scope,
  filters,
}: ManageFiltersDialogProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <ConfirmDialog
      opened={opened}
      wide
      hideConfirm
      title={t('list.saved.manageDialog.title')}
      cancelLabel={t('list.saved.manageDialog.close')}
      confirmLabel={t('list.saved.manageDialog.close')}
      onConfirm={onClose}
      onCancel={onClose}
    >
      <ul className={classes['savedList']}>
        {filters.map((filter: SavedFilter): ReactElement => (
          <SavedFilterRow
            key={filter.id}
            filter={filter}
            scope={scope}
          />
        ))}
      </ul>
    </ConfirmDialog>
  )
}
