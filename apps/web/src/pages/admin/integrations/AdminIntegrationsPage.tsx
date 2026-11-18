// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { GitlabMark } from '@/components/ui/atoms/brand/GitlabMark'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { useConnectionsQuery } from '@/hooks/gitlab/useConnections'
import { ConnectionDialog } from '@/pages/admin/integrations/ConnectionDialog'
import { ConnectionsTable } from '@/pages/admin/integrations/ConnectionsTable'
import { DeleteConnectionDialog } from '@/pages/admin/integrations/DeleteConnectionDialog'
import { DestinationsSection } from '@/pages/admin/integrations/DestinationsSection'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type { GitlabConnection } from '@/types/gitlab/gitlab.types'

/** Intégrations de l'instance : les connexions GitLab, avec leur jeton, son expiration et les projets qui les utilisent. */
export const AdminIntegrationsPage = (): ReactElement => {
  const { t } = useTranslation('gitlab')
  const query = useConnectionsQuery()
  const form = useDialogTarget<GitlabConnection>()
  const removal = useDialogTarget<GitlabConnection>()
  // La connexion visée est relue dans la liste à jour : son nombre de projets a pu changer.
  const doomed: GitlabConnection | null =
    query.data?.find((item: GitlabConnection): boolean => item.id === removal.item?.id) ??
    removal.item

  let content: ReactElement
  if (query.isError) {
    content = (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton />
  } else {
    content = (
      <ConnectionsTable
        connections={query.data}
        onEdit={(connection: GitlabConnection): void => form.open(connection)}
        onDelete={(connection: GitlabConnection): void => removal.open(connection)}
      />
    )
  }

  return (
    <>
      <PageHeader
        title={t('admin.title')}
        subtitle={t('admin.subtitle')}
        actions={
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => form.open()}
          >
            {t('admin.add')}
          </PrimaryButton>
        }
      />
      <Box className={classes['sectionHead']}>
        <SectionTitle level={2}>
          <span className={classes['sectionTitle']}>
            <GitlabMark size={20} />
            {t('admin.section.title')}
          </span>
        </SectionTitle>
        <p className={classes['sectionText']}>{t('admin.section.text')}</p>
      </Box>
      {content}
      <DestinationsSection />
      <ConnectionDialog
        key={form.item?.id ?? 'new'}
        connection={form.item}
        opened={form.opened}
        onClose={form.close}
      />
      <DeleteConnectionDialog
        connection={doomed}
        opened={removal.opened}
        onClose={removal.close}
      />
    </>
  )
}
