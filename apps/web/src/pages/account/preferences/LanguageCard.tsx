// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardRow } from '@/components/ui/molecules/cards/CardRow'

/** Langue de l'interface : une ligne fixe, l'interface n'existe qu'en français ; la page est prête pour d'autres langues. */
export const LanguageCard = (): ReactElement => {
  const { t } = useTranslation('account')

  return (
    <Card title={t('preferences.language.title')}>
      <CardRow
        label={t('preferences.language.label')}
        sublabel={t('preferences.language.hint')}
        action={<strong>{t('preferences.language.value')}</strong>}
      />
    </Card>
  )
}
