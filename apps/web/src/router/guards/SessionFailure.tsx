// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Center, Stack } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import type { SessionFailureProps } from '@/router/guards/types'

/** Page affichée quand le serveur ne répond pas : un message et un bouton pour réessayer. */
export const SessionFailure = ({ onRetry }: SessionFailureProps): ReactElement => {
  const { t } = useTranslation()

  return (
    <Center mih="100dvh">
      <Stack
        gap="md"
        maw="26rem"
        p="md"
      >
        <InlineAlert tone="danger">{t('session.failed')}</InlineAlert>
        <DefaultButton onClick={onRetry}>{t('session.retry')}</DefaultButton>
      </Stack>
    </Center>
  )
}
