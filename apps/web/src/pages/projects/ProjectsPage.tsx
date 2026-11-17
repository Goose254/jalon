// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { usePermissions } from '@/hooks/usePermissions'
import { CreateProjectDialog } from '@/pages/projects/create/CreateProjectDialog'
import { ProjectsList } from '@/pages/projects/list/ProjectsList'

/** Projets de la personne connectée : liste filtrable et, avec le droit de créer, la création. */
export const ProjectsPage = (): ReactElement => {
  const { t } = useTranslation('projects')
  const { hasInstancePermission } = usePermissions()
  const canCreate: boolean = hasInstancePermission('instance.projects.create')
  const [creating, setCreating] = useState<boolean>(false)

  return (
    <>
      <PageHeader
        title={t('list.title')}
        subtitle={t('list.subtitle')}
        actions={
          canCreate ? (
            <PrimaryButton
              leftSection={<Icon name="plus" />}
              onClick={(): void => setCreating(true)}
            >
              {t('list.create')}
            </PrimaryButton>
          ) : undefined
        }
      />
      <ProjectsList
        canCreate={canCreate}
        onCreate={(): void => setCreating(true)}
      />
      {canCreate && (
        <CreateProjectDialog
          opened={creating}
          onClose={(): void => setCreating(false)}
        />
      )}
    </>
  )
}
