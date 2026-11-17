// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { MoreFiltersFields } from '@/pages/projects/tickets/filters/MoreFiltersFields'
import type { MoreFiltersPanelProps } from '@/pages/projects/tickets/filters/filters.types'

/** Panneau latéral « Plus de filtres » : Échap le ferme, le focus y reste piégé puis revient sur son bouton. */
export const MoreFiltersPanel = ({
  opened,
  onClose,
  scope,
}: MoreFiltersPanelProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <SidePanel
      opened={opened}
      onClose={onClose}
      title={t('list.panel.title')}
    >
      <MoreFiltersFields
        scope={scope}
        onClose={onClose}
      />
    </SidePanel>
  )
}
