// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import { StepLine } from '@/components/ui/molecules/navigation/StepLine'
import type { StepLineItem } from '@/components/ui/molecules/types/navigation.types'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { FactorStep } from '@/pages/auth/invitation/FactorStep'
import { MethodStep } from '@/pages/auth/invitation/MethodStep'
import { NewPasswordStep } from '@/pages/auth/invitation/NewPasswordStep'
import { PasskeyEnrollStep } from '@/pages/auth/invitation/PasskeyEnrollStep'
import { RecoveryCodesStep } from '@/pages/auth/invitation/RecoveryCodesStep'
import { TotpEnrollStep } from '@/pages/auth/invitation/TotpEnrollStep'
import type {
  InvitationCopy,
  InvitationFlowProps,
  InvitationStage,
} from '@/pages/auth/invitation/types'
import { useInvitationCopy } from '@/pages/auth/invitation/useInvitationCopy'
import type { EnrollmentFactor } from '@/types/auth/enrollment.types'

/** Rang de l'écran dans la ligne de progression, sans compter l'étape de méthode quand elle n'existe pas. */
const stepRank = (stage: InvitationStage, withMethod: boolean): number => {
  const offset: number = withMethod ? 1 : 0
  if (stage.name === 'method') {
    return 1
  }
  if (stage.name === 'password') {
    return 1 + offset
  }
  if (stage.name === 'codes') {
    return 3 + offset
  }

  return 2 + offset
}

/** Parcours d'activation : méthode, mot de passe, second facteur, codes de secours, puis l'application. */
export const InvitationFlow = ({
  token,
  invitation,
  gitlab,
  onDead,
}: InvitationFlowProps): ReactElement => {
  const { t } = useTranslation('auth')
  // GitLab n'a de sens que pour une première activation : une réinitialisation ne passe que par le mot de passe.
  const withMethod: boolean = gitlab && invitation.purpose === 'invite'
  const [stage, setStage] = useState<InvitationStage>(
    withMethod ? { name: 'method' } : { name: 'password', expired: false },
  )
  const copy: InvitationCopy = useInvitationCopy(stage, invitation)
  const steps: StepLineItem[] = [
    ...(withMethod
      ? [
          {
            title: t('invitation.steps.method.title'),
            description: t('invitation.steps.method.description'),
          },
        ]
      : []),
    {
      title: t('invitation.steps.password.title'),
      description: t('invitation.steps.password.description'),
    },
    {
      title: t('invitation.steps.factor.title'),
      description: t('invitation.steps.factor.description'),
    },
    {
      title: t('invitation.steps.codes.title'),
      description: t('invitation.steps.codes.description'),
    },
  ]
  const expire = (): void => setStage({ name: 'password', expired: true })

  return (
    <AuthLayout
      title={copy.title}
      lead={copy.lead}
      headline={
        invitation.purpose === 'reset' ? t('invitation.side.reset') : t('invitation.side.invite')
      }
      aside={
        <StepLine
          steps={steps}
          current={stepRank(stage, withMethod)}
        />
      }
    >
      {stage.name === 'method' && (
        <MethodStep
          token={token}
          onPassword={(): void => setStage({ name: 'password', expired: false })}
        />
      )}
      {stage.name === 'password' && (
        <NewPasswordStep
          token={token}
          expired={stage.expired}
          onDone={(): void => setStage({ name: 'factor' })}
          onDead={onDead}
        />
      )}
      {stage.name === 'factor' && (
        <FactorStep
          onChoose={(factor: EnrollmentFactor): void =>
            setStage(factor === 'totp' ? { name: 'totp' } : { name: 'passkey' })
          }
        />
      )}
      {stage.name === 'totp' && (
        <TotpEnrollStep
          onEnrolled={(codes: readonly string[]): void =>
            setStage({ name: 'codes', factor: 'totp', codes })
          }
          onExpired={expire}
        />
      )}
      {stage.name === 'passkey' && (
        <PasskeyEnrollStep
          onEnrolled={(codes: readonly string[]): void =>
            setStage({ name: 'codes', factor: 'passkey', codes })
          }
          onExpired={expire}
        />
      )}
      {stage.name === 'codes' && (
        <RecoveryCodesStep
          factor={stage.factor}
          codes={stage.codes}
          onExpired={expire}
        />
      )}
    </AuthLayout>
  )
}
