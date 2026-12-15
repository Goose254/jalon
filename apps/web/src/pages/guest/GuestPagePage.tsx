// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { PageHeader } from '@/components/ui/molecules/cards/PageHeader'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { LazyPageContentView } from '@/components/ui/organisms/editor/page/LazyPageContentView'
import { useGuestPage } from '@/hooks/guests/useGuestSpaceQueries'
import { useGuestTitle } from '@/hooks/guests/useGuestTitle'
import classes from '@/pages/guest/Guest.module.css'
import { GuestMissing } from '@/pages/guest/GuestMissing'
import { ROUTES } from '@/router/constants'
import { statusOf } from '@/services/api/error.utils'
import { guestPageImageUrl } from '@/services/guests/guestSpace.service'
import { formatRelative } from '@/utils/date.utils'

/**
 * Une page partagée, en lecture seule : le contenu enregistré, rendu sans éditeur collaboratif ni connexion, les images
 * servies par la route de l'invité. Ni arbre, ni historique, ni commentaires.
 */
export const GuestPagePage = (): ReactElement => {
  const { t } = useTranslation('guests')
  const shareId: string = useParams()['shareId'] ?? ''
  const page = useGuestPage(shareId)
  useGuestTitle(page.data?.title ?? t('space.back'))

  if (page.isPending) {
    return <LoadingState variant="section" />
  }
  if (page.isError) {
    return (
      <GuestMissing
        missing={statusOf(page.error) === 404}
        onRetry={(): void => void page.refetch()}
      />
    )
  }

  return (
    <Box className={classes['stack']}>
      <Link
        to={ROUTES.guestHome}
        className={classes['back']}
      >
        {t('space.back')}
      </Link>
      <PageHeader
        title={page.data.title}
        subtitle={t('space.page.meta', {
          space: page.data.spaceName,
          updated: formatRelative(page.data.updatedAt),
        })}
      />
      <Card>
        <CardBody>
          <LazyPageContentView
            pageId={shareId}
            content={page.data.content}
            label={page.data.title}
            imageUrl={(attachmentId: string): string => guestPageImageUrl(shareId, attachmentId)}
          />
        </CardBody>
      </Card>
    </Box>
  )
}
