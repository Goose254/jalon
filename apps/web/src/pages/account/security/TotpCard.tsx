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
import classes from '@/pages/account/security/Security.module.css'
import { TotpRemoveDialog } from '@/pages/account/security/TotpRemoveDialog'
import { TotpReplaceDialog } from '@/pages/account/security/TotpReplaceDialog'
import { isLastTotp } from '@/pages/account/security/security.utils'
import type { TotpCardProps } from '@/pages/account/security/types'

/**
 * Application d'authentification : état, remplacement et retrait (refusé tant qu'elle est le dernier second facteur).
 * Avec `removable` à faux (un invité), seul le remplacement est proposé.
 */
export const TotpCard = ({ summary, removable = true }: TotpCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const [dialog, setDialog] = useState<'replace' | 'remove' | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const lastFactor: boolean = isLastTotp(summary)

  const finish = (message: string): void => {
    setDialog(null)
    setNotice(message)
  }

  return (
    <Card
      title={t('totp.title')}
      description={t('totp.description')}
      action={
        <StatusBadge tone={summary.totpEnrolled ? 'ok' : 'neutral'}>
          {summary.totpEnrolled ? t('totp.on') : t('totp.off')}
        </StatusBadge>
      }
    >
      {notice && (
        <Box className={classes['notice']}>
          <InlineAlert tone="ok">{notice}</InlineAlert>
        </Box>
      )}
      <CardRow
        icon="phone"
        label={t('totp.rowLabel')}
        sublabel={
          lastFactor && removable
            ? `${t('totp.rowActive')}. ${t('totp.lastFactor')}`
            : summary.totpEnrolled
              ? t('totp.rowActive')
              : t('totp.rowInactive')
        }
        action={
          <Box className={classes['formActions']}>
            <DefaultButton
              size="sm"
              onClick={(): void => {
                setNotice(null)
                setDialog('replace')
              }}
            >
              {summary.totpEnrolled ? t('totp.replace') : t('totp.setup')}
            </DefaultButton>
            {summary.totpEnrolled && removable && (
              <DangerButton
                size="sm"
                disabled={lastFactor}
                onClick={(): void => {
                  setNotice(null)
                  setDialog('remove')
                }}
              >
                {t('totp.remove')}
              </DangerButton>
            )}
          </Box>
        }
      />
      {dialog === 'replace' && (
        <TotpReplaceDialog
          replacing={summary.totpEnrolled}
          onClose={(): void => setDialog(null)}
          onDone={(): void => finish(t('totp.replaceDialog.done'))}
        />
      )}
      {dialog === 'remove' && (
        <TotpRemoveDialog
          onClose={(): void => setDialog(null)}
          onDone={(): void => finish(t('totp.removeDialog.done'))}
        />
      )}
    </Card>
  )
}
