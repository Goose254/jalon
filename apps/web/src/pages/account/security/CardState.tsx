// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import classes from '@/pages/account/security/Security.module.css'
import type { CardStateProps } from '@/pages/account/security/types'

/** Contenu d'une carte en attente de ses données ou qui n'a pu les charger : la page reste utilisable. */
export const CardState = ({ failed, onRetry }: CardStateProps): ReactElement => {
  const { t } = useTranslation('account')

  if (!failed) {
    return (
      <CardBody>
        <p
          className={classes['note']}
          role="status"
        >
          {t('state.loading')}
        </p>
      </CardBody>
    )
  }

  return (
    <CardBody>
      <Box className={classes['status']}>
        <InlineAlert tone="danger">
          <strong>{t('state.failedTitle')}</strong> {t('state.failedText')}
        </InlineAlert>
        <SecondaryButton onClick={onRetry}>{t('state.retry')}</SecondaryButton>
      </Box>
    </CardBody>
  )
}
