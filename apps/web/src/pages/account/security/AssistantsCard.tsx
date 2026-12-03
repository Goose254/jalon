// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { CopyField } from '@/components/ui/molecules/fields/CopyField'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useMyAssistants, useRevokeAssistant } from '@/hooks/assistants/useAssistantQueries'
import { CardState } from '@/pages/account/security/CardState'
import classes from '@/pages/account/security/Security.module.css'
import type { ConnectedAssistant } from '@/types/assistants/assistants.types'
import { scopeLabel } from '@/utils/assistantScope.utils'
import { formatRelative, formatShortDate } from '@/utils/date.utils'

/** Chemin du serveur MCP, sous l'adresse de l'instance. */
const MCP_PATH: string = '/api/mcp'

/**
 * Assistants connectés : les applications que la personne a autorisées à agir en son nom par le serveur MCP, ce que
 * chacune peut faire, et la révocation, immédiate et sans mot de passe à redonner. Le nom d'une application est celui
 * qu'elle a déclaré : il est montré comme du texte, jamais vérifié. Quand l'administrateur n'a pas activé les
 * connexions personnelles, la carte le dit et ne donne pas l'adresse à copier ; un assistant resté d'avant se révoque.
 */
export const AssistantsCard = (): ReactElement => {
  const { t } = useTranslation('account')
  const query = useMyAssistants()
  const revoke = useRevokeAssistant()
  const [target, setTarget] = useState<ConnectedAssistant | null>(null)
  const assistants: ConnectedAssistant[] = query.data?.connections ?? []
  const enabled: boolean | undefined = query.data?.enabled
  const nameOf = (assistant: ConnectedAssistant): string =>
    assistant.clientName ?? t('assistants.unnamed')

  const columns: DataTableColumn<ConnectedAssistant>[] = [
    {
      key: 'client',
      header: t('assistants.client'),
      render: (assistant: ConnectedAssistant): ReactElement => (
        <Box component="span">
          <span
            className={classes['clientName']}
            title={nameOf(assistant)}
          >
            {nameOf(assistant)}
          </span>
          <span className={classes['declared']}>{t('assistants.declared')}</span>
        </Box>
      ),
    },
    {
      key: 'access',
      header: t('assistants.access'),
      render: (assistant: ConnectedAssistant): ReactElement => (
        <Box className={classes['accessCell']}>
          <StatusBadge tone={assistant.access === 'write' ? 'warn' : 'info'}>
            {t(`assistants.accessValue.${assistant.access}`)}
          </StatusBadge>
          <span className={classes['declared']}>
            {scopeLabel(assistant.limits, {
              all: t('assistants.scopeAll'),
              removed: t('assistants.scopeRemoved'),
            })}
          </span>
        </Box>
      ),
    },
    {
      key: 'activity',
      header: t('assistants.activity'),
      nowrap: true,
      render: (assistant: ConnectedAssistant): ReactElement => (
        <Box component="span">
          {assistant.lastUsedAt === null
            ? t('assistants.never')
            : t('assistants.usedAgo', { when: formatRelative(assistant.lastUsedAt) })}
          <span className={classes['declared']}>
            {t('assistants.expiresOn', { date: formatShortDate(assistant.expiresAt) })}
          </span>
        </Box>
      ),
    },
    {
      key: 'revoke',
      header: <span className="jl-sr-only">{t('assistants.revoke')}</span>,
      align: 'right',
      nowrap: true,
      render: (assistant: ConnectedAssistant): ReactElement => (
        <DefaultButton
          size="sm"
          aria-label={t('assistants.revokeLabel', { name: nameOf(assistant) })}
          disabled={revoke.isPending}
          onClick={(): void => setTarget(assistant)}
        >
          {t('assistants.revoke')}
        </DefaultButton>
      ),
    },
  ]

  return (
    <Card
      title={t('assistants.title')}
      description={t('assistants.description')}
    >
      {revoke.isError && (
        <Box className={classes['notice']}>
          <InlineAlert tone="danger">{t('assistants.failed')}</InlineAlert>
        </Box>
      )}
      {query.isPending || query.isError ? (
        <CardState
          failed={query.isError}
          onRetry={(): void => void query.refetch()}
        />
      ) : enabled === false && assistants.length === 0 ? null : (
        <DataTable
          embedded
          density="compact"
          caption={t('assistants.caption')}
          columns={columns}
          rows={assistants}
          getRowKey={(assistant: ConnectedAssistant): string => assistant.id}
          emptyState={<p className={classes['note']}>{t('assistants.empty')}</p>}
        />
      )}
      {enabled === true && (
        <CardBody>
          <Box className={classes['form']}>
            <p className={classes['note']}>{t('assistants.howTo')}</p>
            <CopyField
              label={t('assistants.address')}
              value={`${window.location.origin}${MCP_PATH}`}
            />
            <p className={classes['note']}>{t('assistants.automation')}</p>
          </Box>
        </CardBody>
      )}
      {enabled === false && (
        <CardBody>
          <Box className={classes['form']}>
            <InlineAlert tone="info">{t('assistants.disabled')}</InlineAlert>
            <p className={classes['note']}>{t('assistants.automation')}</p>
          </Box>
        </CardBody>
      )}
      <ConfirmDialog
        opened={target !== null}
        tone="danger"
        title={t('assistants.dialog.title', { name: target === null ? '' : nameOf(target) })}
        confirmLabel={t('assistants.dialog.confirm')}
        loading={revoke.isPending}
        onConfirm={(): void => {
          if (target !== null) {
            revoke.mutate(target, { onSettled: (): void => setTarget(null) })
          }
        }}
        onCancel={(): void => setTarget(null)}
      >
        <p className={classes['dialogLead']}>{t('assistants.dialog.lead')}</p>
      </ConfirmDialog>
    </Card>
  )
}
