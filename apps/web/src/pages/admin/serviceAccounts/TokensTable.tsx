// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { EmptyState } from '@/components/ui/molecules/empty/EmptyState'
import { DataTable } from '@/components/ui/molecules/tables/DataTable'
import type { DataTableColumn } from '@/components/ui/molecules/types/table.types'
import { ExpiryBadges } from '@/pages/admin/serviceAccounts/ExpiryBadges'
import { NarrowingCell } from '@/pages/admin/serviceAccounts/NarrowingCell'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { TokensTableProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { maskedToken } from '@/pages/admin/serviceAccounts/tokens.utils'
import type { ApiToken, TokenState } from '@/types/integrations/serviceAccounts.types'
import { formatRelative, formatShortDate } from '@/utils/date.utils'

const STATE_TONE: Record<TokenState, 'ok' | 'neutral' | 'danger'> = {
  active: 'ok',
  expired: 'danger',
  revoked: 'neutral',
}

/** Jetons d'un compte : valeur masquée, échéance, restriction, dernière utilisation, état et révocation. */
export const TokensTable = ({ tokens, names, onRevoke }: TokensTableProps): ReactElement => {
  const { t } = useTranslation('integrations')

  const columns: DataTableColumn<ApiToken>[] = [
    {
      key: 'name',
      header: t('tokens.table.name'),
      render: (token: ApiToken): ReactElement => (
        <span className={classes['name']}>
          <span className={classes['nameText']}>{token.name}</span>
          <span className={classes['mono']}>
            <span className="jl-sr-only">{t('tokens.table.valueEnds')}</span>
            {maskedToken(token)}
          </span>
        </span>
      ),
    },
    {
      key: 'expiry',
      header: t('tokens.table.expiry'),
      nowrap: true,
      render: (token: ApiToken): ReactElement => (
        <span className={classes['cell']}>
          <span className={classes['muted']}>{formatShortDate(token.expiresAt)}</span>
          {token.state === 'active' && <ExpiryBadges iso={token.expiresAt} />}
        </span>
      ),
    },
    {
      key: 'narrowing',
      header: t('tokens.table.narrowing'),
      render: (token: ApiToken): ReactElement => (
        <NarrowingCell
          token={token}
          names={names}
        />
      ),
    },
    {
      key: 'lastUsed',
      header: t('tokens.table.lastUsed'),
      hideBelow: 860,
      nowrap: true,
      render: (token: ApiToken): ReactElement =>
        token.lastUsedAt === null ? (
          <span className={classes['muted']}>{t('tokens.table.neverUsed')}</span>
        ) : (
          <span className={classes['name']}>
            <span>{formatRelative(token.lastUsedAt)}</span>
            {token.lastUsedIp !== null && (
              <span className={`${classes['sub']} ${classes['mono']}`}>{token.lastUsedIp}</span>
            )}
          </span>
        ),
    },
    {
      key: 'state',
      header: t('tokens.table.state'),
      nowrap: true,
      render: (token: ApiToken): ReactElement => (
        <StatusBadge tone={STATE_TONE[token.state]}>{t(`tokens.state.${token.state}`)}</StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: <span className="jl-sr-only">{t('tokens.table.actions')}</span>,
      align: 'right',
      render: (token: ApiToken): ReactElement | null =>
        token.state === 'revoked' ? null : (
          <DangerButton
            size="sm"
            aria-label={t('tokens.table.revokeLabel', { name: token.name })}
            onClick={(): void => onRevoke(token)}
          >
            {t('tokens.table.revoke')}
          </DangerButton>
        ),
    },
  ]

  return (
    <DataTable
      embedded
      columns={columns}
      rows={tokens}
      getRowKey={(token: ApiToken): string => token.id}
      caption={t('tokens.table.caption')}
      isRowMuted={(token: ApiToken): boolean => token.state !== 'active'}
      emptyState={
        <EmptyState
          title={t('tokens.empty.title')}
          description={t('tokens.empty.text')}
        />
      }
    />
  )
}
