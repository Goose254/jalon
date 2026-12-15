// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestScopeShareView } from '@jalon/shared'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import classes from '@/pages/guests/GuestShares.module.css'
import type { GuestScopeSharesProps } from '@/pages/guests/types'
import { formatShortDate } from '@/utils/date.utils'

/** Les partages d'un invité dans le projet ou l'espace : l'élément, l'accès, l'échéance, et leur retrait. */
export const GuestScopeShares = ({
  shares,
  onRevoke,
  busy,
}: GuestScopeSharesProps): ReactElement => {
  const { t } = useTranslation('guests')

  if (shares.length === 0) {
    return <span className={classes['muted']}>{t('scope.noShares')}</span>
  }

  return (
    <ul className={classes['shares']}>
      {shares.map((share: GuestScopeShareView): ReactElement => (
        <li
          key={share.id}
          className={classes['share']}
        >
          <span>
            {share.target.key !== null && `${share.target.key} `}
            {share.title}
          </span>
          <StatusBadge tone="outline">{t(`space.level.${share.level}`)}</StatusBadge>
          {!share.live && <StatusBadge tone="neutral">{t('share.inert')}</StatusBadge>}
          {share.expiresAt !== null && (
            <span className={classes['muted']}>
              {t('share.expires', { date: formatShortDate(share.expiresAt) })}
            </span>
          )}
          <DefaultButton
            size="sm"
            disabled={busy}
            onClick={(): void => onRevoke(share)}
          >
            {t('scope.revoke')}
          </DefaultButton>
        </li>
      ))}
    </ul>
  )
}
