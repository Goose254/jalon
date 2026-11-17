// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import type { TicketErrorProps } from '@/pages/projects/tickets/shared/shared.types'
import { ticketErrorKey } from '@/pages/projects/tickets/shared/ticketError.utils'

/** Message d'un refus sur un ticket, en clair et sur place. */
export const TicketError = ({ error }: TicketErrorProps): ReactElement => {
  const { t } = useTranslation('tickets')

  return <InlineAlert tone="danger">{t(`errors.${ticketErrorKey(error)}`)}</InlineAlert>
}
