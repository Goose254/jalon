// -- Imports bibliothèques --
import type { KeyboardEvent, MouseEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { VersionProgress } from '@/pages/projects/releases/shared/VersionProgress'
import { VersionStateBadge } from '@/pages/projects/releases/shared/VersionStateBadge'
import { VersionActions } from '@/pages/projects/versions/VersionActions'
import { VersionDates } from '@/pages/projects/versions/VersionDates'
import classes from '@/pages/projects/versions/Versions.module.css'
import type { VersionsTableProps } from '@/pages/projects/versions/versions.types'
import { versionPath } from '@/router/constants'
import type { Version } from '@/types/releases/releases.types'

/** Tableau des versions d'un groupe : nom, dates, avancement en mots et en chiffres, et les actions pour qui gère les versions. */
export const VersionsTable = ({
  versions,
  caption,
  dialogs,
  canManage,
  projectId,
}: VersionsTableProps): ReactElement => {
  const { t } = useTranslation('releases')
  const navigate: NavigateFunction = useNavigate()

  const columns: DataTableColumn<Version>[] = [
    {
      key: 'name',
      header: t('versions.columns.name'),
      render: (version: Version): ReactElement => (
        <span className={classes['name']}>
          <Link
            to={versionPath(projectId, version.id)}
            className={classes['nameLink']}
            onClick={(event: MouseEvent<HTMLElement>): void => event.stopPropagation()}
            onKeyDown={(event: KeyboardEvent<HTMLElement>): void => event.stopPropagation()}
          >
            {version.name}
          </Link>
          <VersionStateBadge state={version.state} />
        </span>
      ),
    },
    {
      key: 'dates',
      header: t('versions.columns.dates'),
      render: (version: Version): ReactElement => <VersionDates version={version} />,
    },
    {
      key: 'progress',
      header: t('versions.columns.progress'),
      render: (version: Version): ReactElement => <VersionProgress totals={version.totals} />,
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: <span className="jl-sr-only">{t('versions.columns.actions')}</span>,
            align: 'right' as const,
            render: (version: Version): ReactElement => (
              <span
                className={classes['rowActions']}
                onClick={(event: MouseEvent<HTMLElement>): void => event.stopPropagation()}
                onKeyDown={(event: KeyboardEvent<HTMLElement>): void => event.stopPropagation()}
                role="presentation"
              >
                <VersionActions
                  version={version}
                  dialogs={dialogs}
                />
              </span>
            ),
          },
        ]
      : []),
  ]

  return (
    <DataTable
      columns={columns}
      rows={versions}
      getRowKey={(version: Version): string => version.id}
      caption={caption}
      onRowClick={(version: Version): void => void navigate(versionPath(projectId, version.id))}
    />
  )
}
