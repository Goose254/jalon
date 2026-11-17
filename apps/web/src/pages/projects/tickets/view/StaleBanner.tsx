// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { StaleBannerProps } from '@/pages/projects/tickets/view/view.types'

/** Bandeau d'un refus `stale` : le ticket a changé, il est actualisé, et le texte en cours reste à enregistrer de nouveau. */
export const StaleBanner = ({ onDismiss }: StaleBannerProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return (
    <Box className={classes['stale']}>
      <InlineAlert tone="warn">
        <strong>{t('view.stale.title')}</strong> {t('view.stale.text')}
      </InlineAlert>
      <DefaultButton
        size="sm"
        onClick={onDismiss}
      >
        {t('view.stale.dismiss')}
      </DefaultButton>
    </Box>
  )
}
