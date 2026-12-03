// -- Imports bibliothèques --
import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import type { SetupState } from '@jalon/shared'
import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { LoadingState } from '@/components/ui/molecules/feedback/LoadingState'
import { StepLine } from '@/components/ui/molecules/navigation/StepLine'
import type { StepLineItem } from '@/components/ui/molecules/types/navigation.types'
import { AuthLayout } from '@/components/ui/organisms/layouts/AuthLayout'
import { useInstance } from '@/hooks/useInstance'
import type { InvitationStage } from '@/pages/auth/invitation/types'
import { useInvitationCopy } from '@/pages/auth/invitation/useInvitationCopy'
import { LinkProblemPage } from '@/pages/setup/LinkProblemPage'
import {
  clearSetupStorage,
  readInvitationToken,
  readStep,
  saveStep,
  takeSetupToken,
} from '@/pages/setup/setup-token.utils'
import { AdministratorStep } from '@/pages/setup/steps/AdministratorStep'
import { DoneStep } from '@/pages/setup/steps/DoneStep'
import { InstanceStep } from '@/pages/setup/steps/InstanceStep'
import { MailStep } from '@/pages/setup/steps/MailStep'
import { SecurityStep } from '@/pages/setup/steps/SecurityStep'
import { WelcomeStep } from '@/pages/setup/steps/WelcomeStep'
import { isLinkRefused } from '@/pages/setup/steps/failure.utils'
import { DONE_RANK, isStepName, reachableStep, SETUP_STEPS } from '@/pages/setup/steps.utils'
import { ROUTES } from '@/router/constants'
import { fetchSession, SESSION_QUERY_KEY } from '@/services/auth/session.service'
import { INSTANCE_QUERY_KEY } from '@/services/instance/instance.service'
import { fetchSetupState, SETUP_STATE_QUERY_KEY } from '@/services/setup/setup.service'
import type { SetupStepName } from '@/types/setup/setup.types'

const FIRST_STAGE: InvitationStage = { name: 'password', expired: false }

/**
 * Installation de l'instance : un parcours en cinq étapes, puis la page de fin. L'état vit sur le serveur (ce qui est
 * déjà enregistré) ; le jeton et la dernière étape ne vivent qu'en session, effacés à la fin. La sécurité du compte
 * emploie les écrans de l'activation d'une invitation.
 */
export const SetupPage = (): ReactElement => {
  const { t } = useTranslation('settings')
  const queryClient = useQueryClient()
  const instance = useInstance()
  const [token, setToken] = useState<string | null>(takeSetupToken)
  const [rejected, setRejected] = useState<boolean>(false)
  const [stored, setStored] = useState<SetupStepName>((): SetupStepName => {
    const saved: string | null = readStep()

    return isStepName(saved) ? saved : 'welcome'
  })
  const [invitationToken, setInvitationToken] = useState<string | null>(readInvitationToken)
  const [stage, setStage] = useState<InvitationStage>(FIRST_STAGE)
  const [completed, setCompleted] = useState<boolean>(false)
  const stateQuery: UseQueryResult<SetupState, Error> = useQuery<SetupState, Error>({
    queryKey: [...SETUP_STATE_QUERY_KEY, token],
    queryFn: (): Promise<SetupState> => fetchSetupState(token ?? ''),
    enabled: token !== null && !rejected && !completed,
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
  })
  const copy = useInvitationCopy(stage, { email: '', purpose: 'invite' })

  // Un nouveau lien collé dans l'onglet déjà ouvert ne recharge pas la page : seul le fragment change.
  useEffect((): (() => void) => {
    const onHashChange = (): void => {
      const next: string | null = takeSetupToken()
      if (next !== null) {
        setToken(next)
        setRejected(false)
      }
    }
    window.addEventListener('hashchange', onHashChange)

    return (): void => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const go = (step: SetupStepName): void => {
    saveStep(step)
    setStored(step)
    if (step === 'security') {
      setStage(FIRST_STAGE)
    }
  }
  const refresh = (): Promise<unknown> =>
    queryClient.invalidateQueries({ queryKey: [...SETUP_STATE_QUERY_KEY] })
  const finish = async (): Promise<void> => {
    clearSetupStorage()
    setCompleted(true)
    try {
      await queryClient.invalidateQueries({ queryKey: [...INSTANCE_QUERY_KEY] })
      await queryClient.query({ queryKey: SESSION_QUERY_KEY, queryFn: fetchSession, staleTime: 0 })
    } catch {
      // La garde des écrans privés relit la session et affiche l'échec le cas échéant.
    }
  }

  if (!completed && instance.data?.configured === true) {
    return (
      <Navigate
        to={ROUTES.home}
        replace
      />
    )
  }
  if (token === null) {
    return <LinkProblemPage rejected={false} />
  }
  if (rejected || (stateQuery.isError && isLinkRefused(stateQuery.error))) {
    return <LinkProblemPage rejected />
  }
  const state: SetupState | undefined = stateQuery.data
  if (!completed && state === undefined) {
    return stateQuery.isError ? (
      <AuthLayout
        title={t('setup.welcome.title')}
        headline={t('setup.side.headline')}
      >
        <InlineAlert tone="danger">{t('setup.failed')}</InlineAlert>
        <DefaultButton onClick={(): void => void stateQuery.refetch()}>
          {t('setup.retry')}
        </DefaultButton>
      </AuthLayout>
    ) : (
      <AuthLayout
        title={t('setup.welcome.title')}
        headline={t('setup.side.headline')}
      >
        <LoadingState
          variant="long"
          label={t('setup.welcome.checking')}
        />
      </AuthLayout>
    )
  }

  const step: SetupStepName =
    state === undefined ? 'security' : reachableStep(stored, state, invitationToken !== null)
  const rank: number = completed ? DONE_RANK : SETUP_STEPS.indexOf(step) + 1
  const items: StepLineItem[] = [...SETUP_STEPS, 'done' as const].map(
    (name: SetupStepName | 'done'): StepLineItem => ({
      title: t(`setup.steps.${name}.title`),
      description: t(`setup.steps.${name}.description`),
    }),
  )
  const invalid = (): void => {
    clearSetupStorage()
    setRejected(true)
  }
  const title: string = completed
    ? t('setup.done.title')
    : step === 'security'
      ? copy.title
      : step === 'welcome'
        ? t('setup.welcome.title')
        : step === 'instance'
          ? t('setup.instance.title')
          : step === 'mail'
            ? t('setup.mail.title')
            : t('setup.administrator.title')
  const lead: ReactNode = completed
    ? t('setup.done.lead')
    : step === 'security'
      ? copy.lead
      : step === 'welcome'
        ? t('setup.welcome.lead')
        : step === 'instance'
          ? t('setup.instance.lead')
          : step === 'mail'
            ? t('setup.mail.lead')
            : t('setup.administrator.lead')

  return (
    <AuthLayout
      title={title}
      lead={lead}
      headline={t('setup.side.headline')}
      aside={
        <StepLine
          steps={items}
          current={rank}
        />
      }
    >
      {completed && <DoneStep />}
      {!completed && state !== undefined && step === 'welcome' && (
        <WelcomeStep
          state={state}
          receivedAt={stateQuery.dataUpdatedAt}
          rechecking={stateQuery.isFetching}
          onRecheck={(): void => void refresh()}
          onNext={(): void => go('instance')}
        />
      )}
      {!completed && state !== undefined && step === 'instance' && (
        <InstanceStep
          token={token}
          state={state}
          onInvalid={invalid}
          onDone={(): void => {
            void refresh()
            go('mail')
          }}
        />
      )}
      {!completed && state !== undefined && step === 'mail' && (
        <MailStep
          token={token}
          state={state}
          onInvalid={invalid}
          onDone={(): void => go('administrator')}
        />
      )}
      {!completed && state !== undefined && step === 'administrator' && (
        <AdministratorStep
          token={token}
          onInvalid={invalid}
          onDone={(): void => {
            setInvitationToken(readInvitationToken())
            void refresh()
            go('security')
          }}
        />
      )}
      {!completed && step === 'security' && invitationToken !== null && (
        <SecurityStep
          invitationToken={invitationToken}
          stage={stage}
          onStage={setStage}
          onDead={(): void => go('administrator')}
          onCompleted={(): void => void finish()}
        />
      )}
    </AuthLayout>
  )
}
