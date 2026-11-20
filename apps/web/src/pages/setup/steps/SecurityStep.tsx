// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import { FactorStep } from '@/pages/auth/invitation/FactorStep'
import { NewPasswordStep } from '@/pages/auth/invitation/NewPasswordStep'
import { PasskeyEnrollStep } from '@/pages/auth/invitation/PasskeyEnrollStep'
import { RecoveryCodesStep } from '@/pages/auth/invitation/RecoveryCodesStep'
import { TotpEnrollStep } from '@/pages/auth/invitation/TotpEnrollStep'
import type { SecurityStepProps } from '@/pages/setup/types'
import type { EnrollmentFactor } from '@/types/auth/enrollment.types'

/**
 * Sécurité du compte : les écrans de l'activation d'une invitation, tels quels (mot de passe, choix du second facteur,
 * enrôlement, codes de secours). L'installation n'a pas de seconde implémentation de l'enrôlement.
 */
export const SecurityStep = ({
  invitationToken,
  stage,
  onStage,
  onDead,
  onCompleted,
}: SecurityStepProps): ReactElement => {
  const expire = (): void => onStage({ name: 'password', expired: true })

  return (
    <>
      {stage.name === 'password' && (
        <NewPasswordStep
          token={invitationToken}
          expired={stage.expired}
          onDone={(): void => onStage({ name: 'factor' })}
          onDead={onDead}
        />
      )}
      {stage.name === 'factor' && (
        <FactorStep
          onChoose={(factor: EnrollmentFactor): void =>
            onStage(factor === 'totp' ? { name: 'totp' } : { name: 'passkey' })
          }
        />
      )}
      {stage.name === 'totp' && (
        <TotpEnrollStep
          onEnrolled={(codes: readonly string[]): void =>
            onStage({ name: 'codes', factor: 'totp', codes })
          }
          onExpired={expire}
        />
      )}
      {stage.name === 'passkey' && (
        <PasskeyEnrollStep
          onEnrolled={(codes: readonly string[]): void =>
            onStage({ name: 'codes', factor: 'passkey', codes })
          }
          onExpired={expire}
        />
      )}
      {stage.name === 'codes' && (
        <RecoveryCodesStep
          factor={stage.factor}
          codes={stage.codes}
          onExpired={expire}
          onCompleted={onCompleted}
        />
      )}
    </>
  )
}
