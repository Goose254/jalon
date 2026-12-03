// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { Card } from '@/components/ui/molecules/cards/Card'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { useVersionsQuery } from '@/hooks/releases/useReleaseQueries'
import { useProjectContext } from '@/pages/projects/project/useProjectContext'
import { VersionProgress } from '@/pages/projects/releases/shared/VersionProgress'
import { VersionStateBadge } from '@/pages/projects/releases/shared/VersionStateBadge'
import { ProjectFailure } from '@/pages/projects/shared/ProjectFailure'
import projectClasses from '@/pages/projects/shared/Projects.module.css'
import { ReleaseNotes } from '@/pages/projects/versions/ReleaseNotes'
import { VersionActions } from '@/pages/projects/versions/VersionActions'
import { VersionDialogs } from '@/pages/projects/versions/VersionDialogs'
import { VersionTickets } from '@/pages/projects/versions/VersionTickets'
import classes from '@/pages/projects/versions/Versions.module.css'
import { useVersionDialogs } from '@/pages/projects/versions/useVersionDialogs'
import { PROJECT_TABS, projectPath } from '@/router/constants'
import type { Version } from '@/types/releases/releases.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** Page d'une version : description, dates, avancement, ses tickets par pages et les notes de version. */
export const VersionPage = (): ReactElement => {
  const { t } = useTranslation('releases')
  const { versionId = '' } = useParams()
  const { project } = useProjectContext()
  const navigate: NavigateFunction = useNavigate()
  const versions = useVersionsQuery(project.id)
  const dialogs = useVersionDialogs()
  const canManage: boolean =
    project.permissions.includes('project.versions.manage') && project.archivedAt === null
  const backPath: string = projectPath(project.id, PROJECT_TABS.versions)

  if (versions.isError) {
    return (
      <ProjectFailure
        error={versions.error}
        onRetry={(): void => void versions.refetch()}
      />
    )
  }
  if (versions.data === undefined) {
    return <LoadingState variant="page" />
  }
  const version: Version | undefined = versions.data.find(
    (candidate: Version): boolean => candidate.id === versionId,
  )
  if (version === undefined) {
    return (
      <EmptyState
        title={t('versions.page.notFoundTitle')}
        description={t('versions.page.notFoundText')}
        actions={
          <DefaultButton onClick={(): void => void navigate(backPath)}>
            {t('versions.page.back')}
          </DefaultButton>
        }
      />
    )
  }

  const date = (value: string | null): string =>
    value === null ? t('common.noDate') : formatCalendarDate(value)

  return (
    <>
      <Link
        to={backPath}
        className={classes['back']}
      >
        <Icon name="chevR" />
        {t('versions.page.back')}
      </Link>
      <Box className={classes['pageHead']}>
        <SectionTitle
          level={2}
          className={classes['pageTitle']}
        >
          {version.name}
          <VersionStateBadge state={version.state} />
        </SectionTitle>
        {canManage && (
          <Box className={classes['pageActions']}>
            {version.state === 'unreleased' && (
              <PrimaryButton onClick={(): void => dialogs.release.open(version)}>
                {t('versions.actions.release')}
              </PrimaryButton>
            )}
            <VersionActions
              version={version}
              dialogs={dialogs}
            />
          </Box>
        )}
      </Box>
      <Box className={classes['pageStack']}>
        <Card
          title={t('versions.page.description')}
          headingLevel={3}
        >
          <Box className={projectClasses['cardBody']}>
            {version.description.trim() === '' ? (
              <p className={classes['note']}>{t('versions.page.noDescription')}</p>
            ) : (
              <p className={classes['description']}>{version.description}</p>
            )}
            <dl className={classes['facts']}>
              <dt>{t('versions.page.startDate')}</dt>
              <dd>{date(version.startDate)}</dd>
              <dt>
                {version.state === 'unreleased'
                  ? t('versions.page.releaseDate')
                  : t('versions.page.releasedAt')}
              </dt>
              <dd>{date(version.releaseDate)}</dd>
              <dt>{t('versions.page.progress')}</dt>
              <dd>
                <VersionProgress totals={version.totals} />
              </dd>
            </dl>
          </Box>
        </Card>
        <VersionTickets
          projectId={project.id}
          version={version}
        />
        <ReleaseNotes
          projectId={project.id}
          versionId={version.id}
        />
      </Box>
      {canManage && (
        <VersionDialogs
          projectId={project.id}
          versions={versions.data}
          dialogs={dialogs}
          onRemoved={(): void => void navigate(backPath)}
        />
      )}
    </>
  )
}
