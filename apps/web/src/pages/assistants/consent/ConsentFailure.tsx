// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import classes from '@/pages/assistants/consent/Consent.module.css'
import type { ConsentFailureProps } from '@/pages/assistants/consent/types'

/** Une demande qui ne peut pas aboutir : la raison, en mots simples, et ce que la personne peut faire. */
export const ConsentFailure = ({ reason }: ConsentFailureProps): ReactElement => {
  const { t } = useTranslation('auth')

  return (
    <Box className={classes['stack']}>
      <InlineAlert tone="danger">{t(`consent.errors.${reason}`)}</InlineAlert>
      <p className={classes['note']}>{t('consent.errors.close')}</p>
    </Box>
  )
}
