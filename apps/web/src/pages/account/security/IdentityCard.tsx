// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'
import { useIdentityQuery } from '@/hooks/account/useAccountQueries'
import { CardState } from '@/pages/account/security/CardState'
import { IdentityLinkDialog } from '@/pages/account/security/IdentityLinkDialog'
import { IdentityUnlinkDialog } from '@/pages/account/security/IdentityUnlinkDialog'
import classes from '@/pages/account/security/Security.module.css'
import type { IdentityCardProps } from '@/pages/account/security/types'
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'
import type { IdentityOutcome, LinkedIdentity } from '@/types/account/identity.types'
import { formatLongDate } from '@/utils/date.utils'

/**
 * Association au fournisseur de connexion unique : associer son compte (le mot de
 * passe est redemandé, puis le fournisseur prouve l'autre moitié) ou le dissocier. Absente quand l'instance n'a pas
 * de connexion unique.
 */
export const IdentityCard = ({ outcome }: IdentityCardProps): ReactElement | null => {
  const { t } = useTranslation('account')
  const methods = useAuthMethods()
  const offered: boolean = methods.data?.gitlab === true
  const identity = useIdentityQuery(offered)
  const returned: IdentityOutcome | null =
    outcome === 'reauthenticated' || outcome === 'reauthFailed' ? null : outcome
  const [dialog, setDialog] = useState<'link' | 'unlink' | null>(null)
  const [done, setDone] = useState<boolean>(false)

  if (!offered) {
    return null
  }
  const label: string = methods.data?.ssoLabel ?? ''
  const linked: LinkedIdentity | null = identity.data ?? null

  return (
    <Card
      title={t('identity.title', { label })}
      description={t('identity.description', { label })}
      action={
        identity.isSuccess ? (
          <StatusBadge tone={linked === null ? 'neutral' : 'ok'}>
            {linked === null ? t('identity.off') : t('identity.on')}
          </StatusBadge>
        ) : undefined
      }
    >
      {returned !== null && (
        <Box className={classes['notice']}>
          <InlineAlert tone={returned === 'linked' ? 'ok' : 'danger'}>
            {t(`identity.outcome.${returned}`, { label })}
          </InlineAlert>
        </Box>
      )}
      {done && (
        <Box className={classes['notice']}>
          <InlineAlert tone="ok">{t('identity.unlinkDialog.done', { label })}</InlineAlert>
        </Box>
      )}
      {identity.isSuccess ? (
        <CardRow
          icon="gitlab"
          label={linked === null ? t('identity.rowOff', { label }) : `@${linked.username}`}
          sublabel={
            linked === null
              ? t('identity.rowOffHint', { label })
              : t('identity.since', { date: formatLongDate(linked.linkedAt) })
          }
          action={
            linked === null ? (
              <DefaultButton
                size="sm"
                onClick={(): void => {
                  setDone(false)
                  setDialog('link')
                }}
              >
                {t('identity.link')}
              </DefaultButton>
            ) : (
              <DangerButton
                size="sm"
                onClick={(): void => {
                  setDone(false)
                  setDialog('unlink')
                }}
              >
                {t('identity.unlink')}
              </DangerButton>
            )
          }
        />
      ) : (
        <CardState
          failed={identity.isError}
          onRetry={(): void => void identity.refetch()}
        />
      )}
      {dialog === 'link' && (
        <IdentityLinkDialog
          label={label}
          onClose={(): void => setDialog(null)}
        />
      )}
      {dialog === 'unlink' && (
        <IdentityUnlinkDialog
          label={label}
          onClose={(): void => setDialog(null)}
          onDone={(): void => {
            setDialog(null)
            setDone(true)
          }}
        />
      )}
    </Card>
  )
}
