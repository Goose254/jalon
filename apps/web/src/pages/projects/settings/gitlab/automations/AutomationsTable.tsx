// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { AutomationSentence } from '@/pages/projects/settings/gitlab/automations/AutomationSentence'
import type { AutomationsTableProps } from '@/pages/projects/settings/gitlab/automations/automations.types'
import type { GitlabAutomation } from '@/types/gitlab/gitlab.types'

/** Règles d'automatisation : la phrase de chacune, son interrupteur, et pour qui gère le workflow modification et suppression. */
export const AutomationsTable = ({
  automations,
  canManage,
  busy,
  onToggle,
  onEdit,
  onDelete,
}: AutomationsTableProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  const columns: DataTableColumn<GitlabAutomation>[] = [
    {
      key: 'rule',
      header: t('automations.table.rule'),
      grow: true,
      render: (automation: GitlabAutomation): ReactElement => (
        <AutomationSentence automation={automation} />
      ),
    },
    {
      key: 'enabled',
      header: t('automations.table.enabled'),
      render: (automation: GitlabAutomation): ReactElement =>
        canManage ? (
          <SwitchField
            label={t('automations.table.switch')}
            checked={automation.enabled}
            disabled={busy}
            onChange={(): void => onToggle(automation)}
          />
        ) : (
          <StatusBadge tone={automation.enabled ? 'ok' : 'neutral'}>
            {automation.enabled ? t('automations.table.on') : t('automations.table.off')}
          </StatusBadge>
        ),
    },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: <span className="jl-sr-only">{t('automations.table.actions')}</span>,
            align: 'right' as const,
            render: (automation: GitlabAutomation): ReactElement => (
              <Box className={classes['rowActions']}>
                <DefaultButton
                  size="sm"
                  aria-label={t('automations.table.edit', {
                    repository: automation.link.repository,
                  })}
                  onClick={(): void => onEdit(automation)}
                >
                  {t('common.edit')}
                </DefaultButton>
                <DangerButton
                  size="sm"
                  aria-label={t('automations.table.delete', {
                    repository: automation.link.repository,
                  })}
                  onClick={(): void => onDelete(automation)}
                >
                  {t('common.delete')}
                </DangerButton>
              </Box>
            ),
          },
        ]
      : []),
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={automations}
      getRowKey={(automation: GitlabAutomation): string => automation.id}
      caption={t('automations.table.caption')}
    />
  )
}
