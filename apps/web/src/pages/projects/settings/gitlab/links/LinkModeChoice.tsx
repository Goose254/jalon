// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'

// -- Imports internes --
import { ChoiceCard } from '@/components/ui/molecules/security/ChoiceCard'
import { LINK_MODE_GROUP } from '@/pages/projects/settings/gitlab/links/links.constants'
import type { LinkModeChoiceProps } from '@/pages/projects/settings/gitlab/links/links.types'

/** Mode de réception des événements d'un dépôt : webhook (par défaut) ou synchronisation manuelle. */
export const LinkModeChoice = ({ webhook, onChange }: LinkModeChoiceProps): ReactElement => {
  const { t } = useTranslation('gitlab')

  return (
    <Stack
      gap="0.75rem"
      role="radiogroup"
      aria-label={t('links.dialog.mode.label')}
    >
      <ChoiceCard
        name={LINK_MODE_GROUP}
        value="webhook"
        checked={webhook}
        onChange={(): void => onChange(true)}
        icon="gitlab"
        title={t('links.dialog.mode.webhook.title')}
        description={t('links.dialog.mode.webhook.text')}
      />
      <ChoiceCard
        name={LINK_MODE_GROUP}
        value="manual"
        checked={!webhook}
        onChange={(): void => onChange(false)}
        icon="download"
        title={t('links.dialog.mode.manual.title')}
        description={t('links.dialog.mode.manual.text')}
      />
    </Stack>
  )
}
