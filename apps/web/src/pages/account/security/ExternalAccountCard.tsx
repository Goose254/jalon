// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'

/** Compte connecté par GitLab : le mot de passe et la seconde vérification sont ceux de GitLab, rien à gérer ici. */
export const ExternalAccountCard = (): ReactElement => {
  const { t } = useTranslation('account')

  return (
    <Card
      title={t('external.title')}
      description={t('external.description')}
    >
      <CardRow
        icon="gitlab"
        label={t('external.label')}
        sublabel={t('external.sublabel')}
      />
    </Card>
  )
}
