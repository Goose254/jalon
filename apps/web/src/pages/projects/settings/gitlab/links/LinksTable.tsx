// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { ExternalLink } from '@/components/ui/atoms/links/ExternalLink'
import { ActionMenu } from '@/components/ui/molecules/menus/ActionMenu'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import classes from '@/pages/projects/settings/gitlab/Gitlab.module.css'
import { LinkHealth } from '@/pages/projects/settings/gitlab/links/LinkHealth'
import { SyncCell } from '@/pages/projects/settings/gitlab/links/SyncCell'
import type { LinksTableProps } from '@/pages/projects/settings/gitlab/links/links.types'
import type { GitlabLink } from '@/types/gitlab/gitlab.types'
import { formatRelative } from '@/utils/date.utils'

/**
 * Dépôts liés : chemin et connexion, état et santé, réglages de release, et le menu des actions du lien. Un dépôt lié
 * sans webhook porte la pastille de synchronisation manuelle et une action Resynchroniser en évidence.
 */
export const LinksTable = ({
  projectId,
  links,
  onToggle,
  onReconcile,
  onRegister,
  reconcilingId,
  onUnlink,
  onSync,
  busy,
}: LinksTableProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  const columns: DataTableColumn<GitlabLink>[] = [
    {
      key: 'repository',
      header: t('links.table.repository'),
      render: (link: GitlabLink): ReactElement => (
        <span className={classes['repo']}>
          <ExternalLink href={link.gitlabProject.webUrl}>{link.gitlabProject.path}</ExternalLink>
          <span className={classes['sub']}>{link.connection.name}</span>
          <span className={classes['sub']}>
            {link.reconciledAt === null
              ? t('links.table.neverReconciled')
              : t('links.table.reconciledAt', { date: formatRelative(link.reconciledAt) })}
          </span>
          <LinkHealth
            projectId={projectId}
            linkId={link.id}
            part="text"
          />
        </span>
      ),
    },
    {
      key: 'state',
      header: t('links.table.state'),
      nowrap: true,
      render: (link: GitlabLink): ReactElement => (
        <Box>
          <Box className={classes['stateRow']}>
            <StatusBadge tone={link.enabled ? 'ok' : 'neutral'}>
              {link.enabled ? t('links.state.enabled') : t('links.state.disabled')}
            </StatusBadge>
          </Box>
          {!link.webhook && (
            <Box className={classes['stateRow']}>
              <StatusBadge tone="neutral">{t('links.mode.manual')}</StatusBadge>
            </Box>
          )}
          <Box className={classes['stateRow']}>
            <LinkHealth
              projectId={projectId}
              linkId={link.id}
              part="badge"
            />
          </Box>
          {!link.webhook && (
            <Box className={classes['stateRow']}>
              <SecondaryButton
                size="sm"
                loading={reconcilingId === link.id}
                disabled={!link.enabled}
                onClick={(): void => onReconcile(link)}
              >
                {t('links.actions.reconcile')}
              </SecondaryButton>
            </Box>
          )}
        </Box>
      ),
    },
    {
      key: 'sync',
      header: t('links.table.sync'),
      nowrap: true,
      render: (link: GitlabLink): ReactElement => (
        <SyncCell
          link={link}
          busy={busy}
          onSync={onSync}
        />
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('links.table.actions')}</span>,
      align: 'right',
      render: (link: GitlabLink): ReactElement => (
        <ActionMenu
          label={t('links.table.menu', { repository: link.gitlabProject.path })}
          items={[
            {
              key: 'toggle',
              label: link.enabled ? t('links.actions.disable') : t('links.actions.enable'),
              onSelect: (): void => onToggle(link),
            },
            {
              key: 'reconcile',
              label: t('links.actions.reconcile'),
              onSelect: (): void => onReconcile(link),
            },
            ...(link.webhook
              ? []
              : [
                  {
                    key: 'register',
                    label: t('links.actions.register'),
                    onSelect: (): void => onRegister(link),
                  },
                ]),
            {
              key: 'unlink',
              label: t('links.actions.unlink'),
              tone: 'danger',
              onSelect: (): void => onUnlink(link),
            },
          ]}
        />
      ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={links}
      getRowKey={(link: GitlabLink): string => link.id}
      caption={t('links.table.caption')}
    />
  )
}
