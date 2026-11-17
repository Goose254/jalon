// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { Card } from '@/components/ui/molecules/cards/Card'
import type { SettingsSectionProps } from '@/pages/projects/settings/shared/shared.types'

/** Section de réglages : une carte avec son titre, sa phrase d'explication et son bouton d'ajout. */
export const SettingsSection = ({
  title,
  description,
  addLabel,
  onAdd,
  children,
}: SettingsSectionProps): ReactElement => {
  return (
    <Card
      title={title}
      description={description}
      action={
        addLabel === undefined ? undefined : (
          <PrimaryButton
            size="sm"
            leftSection={<Icon name="plus" />}
            onClick={onAdd}
          >
            {addLabel}
          </PrimaryButton>
        )
      }
    >
      {children}
    </Card>
  )
}
