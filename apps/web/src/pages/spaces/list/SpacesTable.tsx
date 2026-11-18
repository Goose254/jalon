// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import type { SpacesTableProps } from '@/pages/spaces/list/list.types'
import classes from '@/pages/spaces/shared/Spaces.module.css'
import type { SpaceView } from '@/types/spaces/spaces.types'

/** Tableau des espaces : une ligne par espace, cliquable pour l'ouvrir ; la base d'un projet est signalée. */
export const SpacesTable = ({
  spaces,
  filtered,
  canCreate,
  onCreate,
  onOpen,
}: SpacesTableProps): ReactElement => {
  const { t } = useTranslation('spaces')

  const columns: DataTableColumn<SpaceView>[] = [
    {
      key: 'key',
      header: t('list.table.key'),
      nowrap: true,
      render: (space: SpaceView): ReactElement => (
        <span className={classes['keyCell']}>{space.key}</span>
      ),
    },
    {
      key: 'name',
      header: t('list.table.name'),
      grow: true,
      render: (space: SpaceView): ReactElement => (
        <span className={classes['spaceCell']}>
          <span className={classes['spaceName']}>
            {space.name}
            {space.archivedAt !== null && (
              <StatusBadge tone="neutral">{t('list.table.archived')}</StatusBadge>
            )}
          </span>
          {space.description !== '' && (
            <span className={classes['faint']}>{space.description}</span>
          )}
        </span>
      ),
    },
    {
      key: 'kind',
      header: t('list.table.kind'),
      nowrap: true,
      render: (space: SpaceView): ReactElement =>
        space.projectId === null ? (
          <StatusBadge tone="outline">{t('list.kind.standalone')}</StatusBadge>
        ) : (
          <StatusBadge tone="info">{t('list.kind.knowledgeBase')}</StatusBadge>
        ),
    },
  ]

  return (
    <DataTable
      columns={columns}
      rows={spaces}
      getRowKey={(space: SpaceView): string => space.id}
      caption={t('list.table.caption')}
      onRowClick={onOpen}
      isRowMuted={(space: SpaceView): boolean => space.archivedAt !== null}
      reveal
      emptyState={
        <EmptyState
          title={t('list.empty.title')}
          description={filtered ? t('list.empty.filtered') : t('list.empty.none')}
          actions={
            canCreate && !filtered ? (
              <PrimaryButton onClick={onCreate}>{t('list.create')}</PrimaryButton>
            ) : undefined
          }
        />
      }
    />
  )
}
