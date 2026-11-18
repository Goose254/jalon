// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { Icon } from '@/components/ui/atoms/icons/Icon'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useDestinationsQuery } from '@/hooks/integrations/useWebhooks'
import { DestinationDialog } from '@/pages/admin/integrations/DestinationDialog'
import { DestinationsTable } from '@/pages/admin/integrations/DestinationsTable'
import classes from '@/pages/admin/integrations/Integrations.module.css'
import { RemoveDestinationDialog } from '@/pages/admin/integrations/RemoveDestinationDialog'
import { AdminFailure } from '@/pages/admin/shared/AdminFailure'
import { TableSkeleton } from '@/pages/admin/shared/TableSkeleton'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import type { WebhookDestination } from '@/types/integrations/webhooks.types'

/** Destinations des webhooks : les hôtes que les webhooks des projets ont le droit d'appeler. */
export const DestinationsSection = (): ReactElement => {
  const { t } = useTranslation('integrations')
  const query = useDestinationsQuery()
  const [adding, setAdding] = useState<boolean>(false)
  const removal = useDialogTarget<WebhookDestination>()

  let content: ReactElement
  if (query.isError) {
    content = (
      <AdminFailure
        error={query.error}
        onRetry={(): void => void query.refetch()}
      />
    )
  } else if (query.data === undefined) {
    content = <TableSkeleton rows={3} />
  } else {
    content = (
      <DestinationsTable
        destinations={query.data}
        onRemove={(destination: WebhookDestination): void => removal.open(destination)}
      />
    )
  }

  return (
    <section aria-labelledby="destinations-title">
      <Box className={`${classes['sectionHead']} ${classes['sectionBar']}`}>
        <Box>
          <SectionTitle
            level={2}
            id="destinations-title"
          >
            <span className={classes['sectionTitle']}>
              <Icon name="lock" />
              {t('destinations.title')}
            </span>
          </SectionTitle>
          <p className={classes['sectionText']}>{t('destinations.text')}</p>
        </Box>
        <PrimaryButton
          size="sm"
          leftSection={<Icon name="plus" />}
          onClick={(): void => setAdding(true)}
        >
          {t('destinations.add.open')}
        </PrimaryButton>
      </Box>
      {content}
      <DestinationDialog
        opened={adding}
        onClose={(): void => setAdding(false)}
      />
      <RemoveDestinationDialog
        destination={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
    </section>
  )
}
