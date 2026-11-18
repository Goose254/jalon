// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/admin/groups/Groups.module.css'
import type { GroupGrantsSectionProps } from '@/pages/admin/groups/groups.types'
import type { GroupGrant } from '@/types/admin/authz.types'
import { formatShortDate } from '@/utils/date.utils'
import { roleLabel } from '@/utils/roleLabels'

/** Accords du groupe en lecture seule : rôle, portée, et le projet quand l'API le montre (sinon « projet non visible »). */
export const GroupGrantsSection = ({ grants }: GroupGrantsSectionProps): ReactElement => {
  const { t } = useTranslation('admin')

  const columns: DataTableColumn<GroupGrant>[] = [
    {
      key: 'role',
      header: t('groupPanel.grants.role'),
      render: (grant: GroupGrant): string => roleLabel(grant.role),
    },
    {
      key: 'scope',
      header: t('groupPanel.grants.scope'),
      render: (grant: GroupGrant): ReactElement =>
        grant.scope === 'instance' ? (
          <StatusBadge tone="outline">{t('groupPanel.grants.instance')}</StatusBadge>
        ) : grant.scope === 'space' ? (
          grant.space === null ? (
            <span className={classes['hidden']}>{t('groupPanel.grants.hiddenSpace')}</span>
          ) : (
            <span>
              <span className={classes['projectKey']}>{grant.space.key}</span>
              {grant.space.name}
            </span>
          )
        ) : grant.project === null ? (
          <span className={classes['hidden']}>{t('groupPanel.grants.hiddenProject')}</span>
        ) : (
          <span>
            <span className={classes['projectKey']}>{grant.project.key}</span>
            {grant.project.name}
          </span>
        ),
    },
    {
      key: 'since',
      header: t('groupPanel.grants.since'),
      muted: true,
      nowrap: true,
      render: (grant: GroupGrant): string => formatShortDate(grant.grantedAt),
    },
  ]

  return (
    <section className={classes['section']}>
      <SectionTitle level={3}>
        {t('groupPanel.grants.title', { count: grants.length })}
      </SectionTitle>
      <DataTable
        columns={columns}
        rows={grants}
        getRowKey={(grant: GroupGrant): string => grant.id}
        caption={t('groupPanel.grants.caption')}
        density="compact"
        embedded
        emptyState={<p className={classes['note']}>{t('groupPanel.grants.empty')}</p>}
      />
    </section>
  )
}
