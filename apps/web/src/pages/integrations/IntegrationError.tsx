// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { WEBHOOK_MAX_PER_PROJECT } from '@jalon/shared'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import type { IntegrationErrorProps } from '@/pages/integrations/integrations.types'
import {
  integrationErrorKey,
  type IntegrationErrorKey,
} from '@/services/integrations/failure.utils'

/** Message d'un refus des intégrations, en clair et sur place. Le texte vient de l'interface, jamais du serveur. */
export const IntegrationError = ({ error, forbidden }: IntegrationErrorProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const key: IntegrationErrorKey = integrationErrorKey(error)

  return (
    <InlineAlert tone="danger">
      {key === 'forbidden' && forbidden !== undefined
        ? forbidden
        : t(`errors.${key}`, { max: WEBHOOK_MAX_PER_PROJECT })}
    </InlineAlert>
  )
}
