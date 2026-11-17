// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { EpicsTable } from '@/pages/projects/epics/EpicsTable'
import { VersionStateBadge } from '@/pages/projects/releases/shared/VersionStateBadge'
import classes from '@/pages/projects/roadmap/Roadmap.module.css'
import type { RoadmapListProps } from '@/pages/projects/roadmap/roadmap.types'
import { splitVersions } from '@/pages/projects/roadmap/roadmap.utils'
import { versionPath } from '@/router/constants'
import type { Version } from '@/types/releases/releases.types'
import { formatCalendarDate } from '@/utils/calendarDate.utils'

/** « Vue en liste » : les mêmes epics et versions que la ligne de temps, en tableaux, pour les lecteurs d'écran et pour qui préfère lire des dates. */
export const RoadmapList = ({ projectId, roadmap }: RoadmapListProps): ReactElement => {
  const { t } = useTranslation('releases')
  const navigate: NavigateFunction = useNavigate()
  const { dated, undated } = splitVersions(roadmap.versions)

  const columns: DataTableColumn<Version>[] = [
    {
      key: 'name',
      header: t('roadmap.list.name'),
      render: (version: Version): ReactElement => (
        <Link
          to={versionPath(projectId, version.id)}
          className={classes['labelLink']}
        >
          {version.name}
        </Link>
      ),
    },
    {
      key: 'state',
      header: t('roadmap.list.state'),
      nowrap: true,
      render: (version: Version): ReactElement => <VersionStateBadge state={version.state} />,
    },
    {
      key: 'release',
      header: t('roadmap.list.releaseDate'),
      nowrap: true,
      render: (version: Version): string =>
        version.releaseDate === null
          ? t('common.noDate')
          : formatCalendarDate(version.releaseDate, 'medium'),
    },
  ]

  return (
    <Box
      component="section"
      className={classes['listView']}
      aria-labelledby="roadmap-list"
    >
      <SectionTitle
        level={3}
        id="roadmap-list"
      >
        {t('roadmap.list.title')}
      </SectionTitle>
      <p className={classes['note']}>{t('roadmap.list.text')}</p>
      {roadmap.epics.length > 0 && (
        <>
          <SectionTitle level={4}>{t('roadmap.list.epics')}</SectionTitle>
          <EpicsTable
            projectId={projectId}
            epics={roadmap.epics}
            caption={t('roadmap.list.epicsCaption')}
          />
        </>
      )}
      {roadmap.versions.length > 0 && (
        <>
          <SectionTitle level={4}>{t('roadmap.list.versions')}</SectionTitle>
          <DataTable
            columns={columns}
            rows={[...dated, ...undated]}
            getRowKey={(version: Version): string => version.id}
            caption={t('roadmap.list.versionsCaption')}
            onRowClick={(version: Version): void =>
              void navigate(versionPath(projectId, version.id))
            }
          />
        </>
      )}
    </Box>
  )
}
