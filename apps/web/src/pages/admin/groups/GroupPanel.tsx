// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { useGroupQuery } from '@/hooks/admin/useGroups'
import { GroupBody } from '@/pages/admin/groups/GroupBody'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { GroupPanelProps } from '@/pages/admin/groups/groups.types'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import type { AdminGroup } from '@/types/admin/authz.types'

/** Panneau latéral d'un groupe : l'en-tête suit la ligne ouverte puis le détail chargé. */
export const GroupPanel = ({ group, onClose }: GroupPanelProps): ReactElement => {
  const { t } = useTranslation('admin')
  const detail = useGroupQuery(group?.id ?? null)
  const shown: AdminGroup | null = detail.data?.group ?? group

  return (
    <SidePanel
      opened={group !== null}
      onClose={onClose}
      title={t('groupPanel.label')}
      header={
        shown && (
          <Box>
            <SectionTitle level={2}>{shown.name}</SectionTitle>
            <p className={classes['headCount']}>
              {t('groups.table.memberCount', { count: shown.memberCount })}
            </p>
          </Box>
        )
      }
    >
      {detail.isError ? (
        <AdminFailure
          error={detail.error}
          onRetry={(): void => void detail.refetch()}
        />
      ) : detail.data === undefined ? (
        <TableSkeleton rows={3} />
      ) : (
        <GroupBody
          key={detail.data.group.id}
          detail={detail.data}
          onDeleted={onClose}
        />
      )}
    </SidePanel>
  )
}
