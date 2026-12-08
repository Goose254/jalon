// -- Imports bibliothèques --
import type { KeyboardEvent, MouseEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, type NavigateFunction } from 'react-router'

// -- Imports internes --
import { EpicBadge } from '@/components/ui/atoms/feedback/EpicBadge'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { EpicColorCell } from '@/pages/projects/epics/EpicColorCell'
import { EpicDates } from '@/pages/projects/epics/EpicDates'
import { EpicProgress } from '@/pages/projects/epics/EpicProgress'
import classes from '@/pages/projects/epics/Epics.module.css'
import type { EpicsTableProps } from '@/pages/projects/epics/epics.types'
import { PersonLabel } from '@/pages/projects/tickets/shared/PersonLabel'
import { StatusPill } from '@/pages/projects/tickets/shared/StatusPill'
import { ticketPath } from '@/router/constants'
import type { Epic } from '@/types/releases/releases.types'

/**
 * Tableau des epics : clé et pastille du titre, statut, responsable, dates et avancement ; une ligne ouvre le ticket de
 * l'epic. Avec `colorEditable`, un bouton à côté de la pastille ouvre le choix de sa couleur.
 */
export const EpicsTable = ({
  projectId,
  epics,
  caption,
  colorEditable = false,
}: EpicsTableProps): ReactElement => {
  const { t } = useTranslation('releases')
  const navigate: NavigateFunction = useNavigate()

  const columns: DataTableColumn<Epic>[] = [
    {
      key: 'title',
      header: t('epics.columns.title'),
      render: (epic: Epic): ReactElement => (
        <span className={classes['epic']}>
          <span className={classes['key']}>{epic.key}</span>
          <span className={classes['titleRow']}>
            <span className={classes['badge']}>
              <EpicBadge
                color={epic.epicColor}
                title={epic.title}
              >
                <Link
                  to={ticketPath(projectId, epic.number)}
                  onClick={(event: MouseEvent<HTMLAnchorElement>): void => event.stopPropagation()}
                  onKeyDown={(event: KeyboardEvent<HTMLAnchorElement>): void =>
                    event.stopPropagation()
                  }
                >
                  {epic.title}
                </Link>
              </EpicBadge>
            </span>
            {colorEditable && (
              <EpicColorCell
                projectId={projectId}
                epic={epic}
              />
            )}
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: t('epics.columns.status'),
      nowrap: true,
      render: (epic: Epic): ReactElement => <StatusPill status={epic.status} />,
    },
    {
      key: 'assignee',
      header: t('epics.columns.assignee'),
      render: (epic: Epic): ReactElement => <PersonLabel person={epic.assignee} />,
    },
    {
      key: 'dates',
      header: t('epics.columns.dates'),
      render: (epic: Epic): ReactElement => <EpicDates epic={epic} />,
    },
    {
      key: 'progress',
      header: t('epics.columns.progress'),
      render: (epic: Epic): ReactElement => <EpicProgress epic={epic} />,
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={epics}
      getRowKey={(epic: Epic): string => epic.id}
      caption={caption}
      onRowClick={(epic: Epic): void => void navigate(ticketPath(projectId, epic.number))}
    />
  )
}
