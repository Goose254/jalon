// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'

// -- Imports internes --
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { useAuthMethods } from '@/pages/auth/hooks/useAuthMethods'
import { useCompleteSignIn } from '@/pages/auth/hooks/useCompleteSignIn'
import { CredentialsStep } from '@/pages/auth/sign-in/CredentialsStep'
import { SecondFactorStep } from '@/pages/auth/sign-in/SecondFactorStep'
import type { SignInCopy, SignInView } from '@/pages/auth/sign-in/types'
import { useSignInCopy } from '@/pages/auth/sign-in/useSignInCopy'
import { isPasskeySupported } from '@/services/auth/webauthn.service'
import type { SecondFactor } from '@/types/auth/login.types'

/** Facteur proposé en premier : l'application, puis la clé d'accès si le navigateur la gère, puis les codes de secours. */
const firstFactor = (factors: readonly SecondFactor[]): SecondFactor => {
  if (factors.includes('totp')) {
    return 'totp'
  }
  if (factors.includes('passkey') && isPasskeySupported()) {
    return 'passkey'
  }

  return factors.includes('recovery') ? 'recovery' : (factors[0] ?? 'totp')
}

/** Connexion locale : identifiants, puis le second facteur que le compte possède. */
export const SignInFlow = (): ReactElement => {
  const [view, setView] = useState<SignInView>({ name: 'credentials' })
  const [expired, setExpired] = useState<boolean>(false)
  const methods = useAuthMethods()
  const completeSignIn: () => Promise<void> = useCompleteSignIn()
  const copy: SignInCopy = useSignInCopy(view)

  if (methods.isPending) {
    return <LoadingState variant="screen" />
  }

  const backToCredentials = (): void => {
    setView({ name: 'credentials' })
  }

  return (
    <AuthLayout
      title={copy.title}
      lead={copy.lead}
      headline={copy.headline}
      tagline={copy.tagline}
      plant={view.name === 'credentials'}
    >
      {view.name === 'credentials' ? (
        <CredentialsStep
          gitlab={methods.data?.gitlab ?? false}
          expired={expired}
          onFactors={(factors: readonly SecondFactor[]): void => {
            setExpired(false)
            setView({ name: 'factor', factor: firstFactor(factors), factors })
          }}
        />
      ) : (
        <SecondFactorStep
          factor={view.factor}
          factors={view.factors}
          onSwitch={(factor: SecondFactor): void =>
            setView({ name: 'factor', factor, factors: view.factors })
          }
          onBack={backToCredentials}
          onSuccess={(): void => void completeSignIn()}
          onExpired={(): void => {
            setExpired(true)
            backToCredentials()
          }}
        />
      )}
    </AuthLayout>
  )
}
