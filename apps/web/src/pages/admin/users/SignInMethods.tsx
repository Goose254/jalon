// -- Imports bibliothèques --
import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { Icon } from '@/components/ui/atoms/icons/Icon'
import classes from '@/pages/admin/users/Users.module.css'
import type { SignInMethodsProps } from '@/pages/admin/users/users.types'
import type { SignInProvider } from '@/types/admin/users.types'

/** Méthodes de connexion d'un compte : une icône et son nom, jamais l'icône seule. */
export const SignInMethods = ({ providers }: SignInMethodsProps): ReactElement => {
  const { t } = useTranslation('admin')

  if (providers.length === 0) {
    return <span className={classes['methods']}>{t('users.method.none')}</span>
  }

  return (
    <span className={classes['methods']}>
      {providers.map((provider: SignInProvider): ReactElement => (
        <span
          key={provider}
          className={classes['method']}
        >
          <Icon name={provider === 'gitlab' ? 'gitlab' : 'lock'} />
          {t(`users.method.${provider}`)}
        </span>
      ))}
    </span>
  )
}
