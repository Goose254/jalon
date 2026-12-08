// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import classes from '@/pages/spaces/page/Page.module.css'
import { RestoredNotice } from '@/pages/spaces/page/RestoredNotice'
import type { PageBannersProps } from '@/pages/spaces/page/page.types'
import { ROUTES } from '@/router/constants'
import { useAuthStore } from '@/store/useAuthStore'
import { rememberReturnTo } from '@/utils/returnTo.utils'

/**
 * Bandeaux au-dessus de l'éditeur : page archivée, contenu à vérifier, droit d'écriture retiré, connexion coupée,
 * arrêt de la connexion avec sa raison et de quoi en sortir.
 */
export const PageBanners = ({
  page,
  access,
  status,
  readOnly,
  downgraded,
  restored,
  stop,
  onRetry,
  onRestore,
  restoring,
}: PageBannersProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const archived: boolean = page.archivedAt !== null

  return (
    <Box className={classes['banners']}>
      {archived && (
        <InlineAlert tone="warn">
          <span className={classes['bannerRow']}>
            {t('page.banner.archived')}
            {page.permissions.includes('page.delete') && !access.archived && (
              <SecondaryButton
                size="sm"
                loading={restoring}
                onClick={onRestore}
              >
                {t('page.banner.restore')}
              </SecondaryButton>
            )}
          </span>
        </InlineAlert>
      )}
      {page.contentFlagged && access.edit && (
        <InlineAlert tone="warn">{t('page.banner.flagged')}</InlineAlert>
      )}
      {restored > 0 && <RestoredNotice key={restored} />}
      {!archived && downgraded && readOnly && stop === null && (
        <InlineAlert tone="info">{t('page.banner.downgraded')}</InlineAlert>
      )}
      {!archived && status === 'offline' && stop === null && (
        <InlineAlert tone="warn">{t('page.banner.offline')}</InlineAlert>
      )}
      {!archived && status === 'reconnecting' && stop === null && (
        <InlineAlert tone="info">{t('page.banner.reconnecting')}</InlineAlert>
      )}
      {stop === 'signin' && (
        <InlineAlert tone="danger">
          <span className={classes['bannerRow']}>
            {t('page.stop.signin')}
            <PrimaryButton
              size="sm"
              onClick={(): void => {
                rememberReturnTo(window.location, useAuthStore.getState().user?.id)
                window.location.assign(ROUTES.signIn)
              }}
            >
              {t('page.stop.signinAction')}
            </PrimaryButton>
          </span>
        </InlineAlert>
      )}
      {stop === 'tooLarge' && <InlineAlert tone="danger">{t('page.stop.tooLarge')}</InlineAlert>}
      {stop === 'unavailable' && (
        <InlineAlert tone="danger">
          <span className={classes['bannerRow']}>
            {t('page.stop.unavailable')}
            <SecondaryButton
              size="sm"
              onClick={onRetry}
            >
              {t('page.stop.retry')}
            </SecondaryButton>
          </span>
        </InlineAlert>
      )}
    </Box>
  )
}
