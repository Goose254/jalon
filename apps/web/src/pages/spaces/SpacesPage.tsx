// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { usePermissions } from '@/hooks/usePermissions'
import { CreateSpaceDialog } from '@/pages/spaces/list/CreateSpaceDialog'
import { SpacesList } from '@/pages/spaces/list/SpacesList'

/** Liste des espaces documentaires que la personne lit ; « Nouvel espace » pour qui peut en créer. */
export const SpacesPage = (): ReactElement => {
  const { t } = useTranslation('spaces')
  const { hasInstancePermission } = usePermissions()
  const canCreate: boolean = hasInstancePermission('instance.spaces.create')
  const [creating, setCreating] = useState<boolean>(false)

  return (
    <>
      <PageHeader
        title={t('list.title')}
        subtitle={t('list.subtitle')}
        actions={
          canCreate ? (
            <PrimaryButton onClick={(): void => setCreating(true)}>
              {t('list.create')}
            </PrimaryButton>
          ) : undefined
        }
      />
      <SpacesList
        canCreate={canCreate}
        onCreate={(): void => setCreating(true)}
      />
      <CreateSpaceDialog
        opened={creating}
        onClose={(): void => setCreating(false)}
      />
    </>
  )
}
