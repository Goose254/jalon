// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { useVersionsQuery } from '@/hooks/releases/useReleaseQueries'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import shared from '@/pages/projects/releases/shared/Releases.module.css'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import { VersionDialogs } from '@/pages/projects/versions/VersionDialogs'
import { VersionGroup } from '@/pages/projects/versions/VersionGroup'
import { useVersionDialogs } from '@/pages/projects/versions/useVersionDialogs'
import type { VersionGroupName } from '@/pages/projects/versions/versions.types'
import { groupVersions } from '@/pages/projects/versions/versions.utils'

const GROUPS: readonly VersionGroupName[] = ['upcoming', 'released', 'archived']

/** Onglet des versions : trois groupes (à venir, publiées, archivées), l'avancement de chacune et les actions pour qui gère les versions. */
export const ProjectVersionsTab = (): ReactElement => {
  const { t } = useTranslation('releases')
  const { project } = useProjectContext()
  const versions = useVersionsQuery(project.id)
  const dialogs = useVersionDialogs()
  const canManage: boolean =
    project.permissions.includes('project.versions.manage') && project.archivedAt === null

  let content: ReactElement
  if (versions.isError) {
    content = (
      <ProjectFailure
        error={versions.error}
        onRetry={(): void => void versions.refetch()}
      />
    )
  } else if (versions.data === undefined) {
    content = <TableSkeleton />
  } else if (versions.data.length === 0) {
    content = (
      <EmptyState
        title={t('versions.empty.title')}
        description={canManage ? t('versions.empty.textCreate') : t('versions.empty.text')}
        actions={
          canManage ? (
            <PrimaryButton onClick={(): void => dialogs.form.open()}>
              {t('versions.create')}
            </PrimaryButton>
          ) : undefined
        }
      />
    )
  } else {
    const groups = groupVersions(versions.data)
    content = (
      <Box className={shared['stack']}>
        {GROUPS.map((name: VersionGroupName): ReactElement => (
          <VersionGroup
            key={name}
            name={name}
            defaultOpen={name === 'upcoming'}
            projectId={project.id}
            versions={groups[name]}
            caption={t('versions.caption', { group: t(`versions.groups.${name}`) })}
            dialogs={dialogs}
            canManage={canManage}
          />
        ))}
      </Box>
    )
  }

  return (
    <>
      <Box className={shared['head']}>
        <Box>
          <SectionTitle level={2}>{t('versions.title')}</SectionTitle>
          <p className={shared['headSub']}>{t('versions.subtitle')}</p>
        </Box>
        {canManage && (
          <PrimaryButton
            leftSection={<Icon name="plus" />}
            onClick={(): void => dialogs.form.open()}
          >
            {t('versions.create')}
          </PrimaryButton>
        )}
      </Box>
      {content}
      {canManage && (
        <VersionDialogs
          projectId={project.id}
          versions={versions.data ?? []}
          dialogs={dialogs}
        />
      )}
    </>
  )
}
