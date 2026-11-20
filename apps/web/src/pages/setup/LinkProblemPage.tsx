// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import classes from '@/pages/setup/Setup.module.css'
import type { LinkProblemPageProps } from '@/pages/setup/types'

/** Commande du serveur qui donne un lien d'installation neuf. */
const COMMAND: string = 'jalon setup-link'

/** Lien d'installation absent ou refusé : l'écran ne dit rien de la configuration, seulement comment en obtenir un. */
export const LinkProblemPage = ({ rejected }: LinkProblemPageProps): ReactElement => {
  const { t } = useTranslation('settings')
  const key: 'invalid' | 'missing' = rejected ? 'invalid' : 'missing'

  return (
    <AuthLayout
      title={t(`setup.${key}.title`)}
      lead={t(`setup.${key}.lead`)}
      headline={t('setup.side.headline')}
    >
      <p>{t(`setup.${key}.command`)}</p>
      <code className={classes['command']}>{COMMAND}</code>
    </AuthLayout>
  )
}
