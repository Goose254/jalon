// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import { useGuestTicket } from '@/hooks/guests/useGuestSpaceQueries'
import { useGuestTitle } from '@/hooks/guests/useGuestTitle'
import classes from '@/pages/guest/Guest.module.css'
import { GuestComments } from '@/pages/guest/GuestComments'
import { GuestMissing } from '@/pages/guest/GuestMissing'
import { GuestTicketFacts } from '@/pages/guest/GuestTicketFacts'
import { guestDocument } from '@/pages/guest/guest.utils'
import { CATEGORY_TONE } from '@/pages/projects/tickets/shared/tickets.constants'
import { ROUTES } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'

/** Un ticket partagé, tel que l'invité le lit : titre, statut, détails, description et commentaires visibles. */
export const GuestTicketPage = (): ReactElement => {
  const { t } = useTranslation('guests')
  const shareId: string = useParams()['shareId'] ?? ''
  const ticket = useGuestTicket(shareId)
  useGuestTitle(
    ticket.data === undefined ? t('space.back') : `${ticket.data.key} ${ticket.data.title}`,
  )

  if (ticket.isPending) {
    return <LoadingState variant="section" />
  }
  if (ticket.isError) {
    return (
      <GuestMissing
        missing={statusOf(ticket.error) === 404}
        onRetry={(): void => void ticket.refetch()}
      />
    )
  }
  const description: Document | null = guestDocument(ticket.data.description)

  return (
    <Box className={classes['stack']}>
      <Link
        to={ROUTES.guestHome}
        className={classes['back']}
      >
        {t('space.back')}
      </Link>
      <PageHeader
        title={ticket.data.title}
        eyebrow={
          <span className={classes['eyebrow']}>
            <span className={classes['key']}>{ticket.data.key}</span>
            <StatusBadge tone={CATEGORY_TONE[ticket.data.statusCategory]}>
              {ticket.data.statusName}
            </StatusBadge>
          </span>
        }
      />
      <GuestTicketFacts ticket={ticket.data} />
      <Card
        title={t('space.ticket.description')}
        headingLevel={2}
      >
        <CardBody>
          {description === null || description.content.length === 0 ? (
            <p className={classes['muted']}>{t('space.ticket.noDescription')}</p>
          ) : (
            <RichTextView
              document={description}
              label={t('space.ticket.description')}
            />
          )}
        </CardBody>
      </Card>
      <GuestComments ticket={ticket.data} />
    </Box>
  )
}
