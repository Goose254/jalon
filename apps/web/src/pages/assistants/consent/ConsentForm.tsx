// -- Imports bibliothèques --
import { useState, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { StatusBadge } from '@/components/ui/atoms/feedback/StatusBadge'
import { AuthLinks } from '@/components/ui/molecules/auth/AuthLinks'
import { ChoiceCard } from '@/components/ui/molecules/security/ChoiceCard'
import { useSignOut } from '@/hooks/useSignOut'
import classes from '@/pages/assistants/consent/Consent.module.css'
import { ConsentScopeFields } from '@/pages/assistants/consent/ConsentScopeFields'
import { approvalOf, failureOf, isEmptySelection } from '@/pages/assistants/consent/consent.utils'
import type { ConsentChoices, ConsentFormProps } from '@/pages/assistants/consent/types'
import { useConsentDecision } from '@/pages/assistants/consent/useConsentDecision'
import type { AssistantAccess } from '@/types/assistants/assistants.types'
import { rememberConsent } from '@/utils/consentReturn.utils'
import { formatRelative } from '@/utils/date.utils'

/**
 * Le formulaire de consentement : qui est connecté, l'application telle qu'elle s'est déclarée (nom et adresse de retour,
 * non vérifiés) et depuis quand elle est inscrite sur Jalon, ce qu'elle pourra faire et où. Lecture seule par défaut ;
 * aucune approbation n'est jamais automatique.
 */
export const ConsentForm = ({
  requestId,
  request,
  user,
  onFailure,
}: ConsentFormProps): ReactElement => {
  const { t } = useTranslation('auth')
  const signOut = useSignOut()
  const decision = useConsentDecision(requestId)
  const [choices, setChoices] = useState<ConsentChoices>({
    access: 'read',
    everything: true,
    projects: [],
    spaces: [],
  })
  const [emptyTried, setEmptyTried] = useState<boolean>(false)
  const busy: boolean = decision.isPending || decision.isSuccess
  const clientName: string = request.client.name ?? t('consent.client.unnamed')

  const send = (approve: boolean): void => {
    if (approve && isEmptySelection(choices)) {
      setEmptyTried(true)

      return
    }
    decision.mutate(approve ? approvalOf(choices) : { approve: false }, {
      onError: (error: Error): void => {
        const reason = failureOf(error)
        if (reason !== 'generic') {
          onFailure(reason)
        }
      },
    })
  }

  const accessCard = (value: AssistantAccess): ReactElement => (
    <ChoiceCard
      name="access"
      value={value}
      checked={choices.access === value}
      onChange={(): void => setChoices({ ...choices, access: value })}
      icon={value === 'read' ? 'doc' : 'board'}
      title={t(`consent.access.${value}`)}
      description={t(`consent.access.${value}Text`)}
    />
  )

  return (
    <Box
      component="form"
      className={classes['stack']}
      onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
        event.preventDefault()
        send(true)
      }}
    >
      <Box className={classes['identity']}>
        <span>{t('consent.signedInAs')}</span>
        <span className={classes['who']}>{`${user.displayName} (${user.email})`}</span>
      </Box>
      <Box className={classes['client']}>
        <span className={classes['note']}>{t('consent.client.label')}</span>
        <span className={classes['clientName']}>{clientName}</span>
        <span>
          <StatusBadge tone="neutral">{t('consent.client.unverified')}</StatusBadge>
        </span>
        <span className={classes['note']}>{t('consent.client.redirect')}</span>
        <span className={classes['host']}>{request.client.redirectHost}</span>
        <span className={classes['note']}>{t('consent.client.registered')}</span>
        <span>{formatRelative(request.client.registeredAt)}</span>
      </Box>
      <InlineAlert tone="warn">
        {request.client.loopback ? t('consent.client.loopback') : t('consent.client.remote')}
      </InlineAlert>
      <p className={classes['note']}>
        {request.offersWrite ? t('consent.asks.write') : t('consent.asks.read')}
      </p>
      <fieldset className={classes['group']}>
        <legend className={classes['legend']}>{t('consent.access.legend')}</legend>
        {accessCard('read')}
        {request.offersWrite && accessCard('write')}
      </fieldset>
      <ConsentScopeFields
        projects={request.projects}
        spaces={request.spaces}
        choices={choices}
        onChange={(next: ConsentChoices): void => {
          setEmptyTried(false)
          setChoices(next)
        }}
        disabled={busy}
      />
      {emptyTried && <InlineAlert tone="danger">{t('consent.scope.empty')}</InlineAlert>}
      <p className={classes['note']}>{t('consent.notice')}</p>
      {decision.isError && failureOf(decision.error) === 'generic' && (
        <InlineAlert tone="danger">{t('consent.errors.generic')}</InlineAlert>
      )}
      {decision.isSuccess && <InlineAlert tone="info">{t('consent.redirecting')}</InlineAlert>}
      <Box className={classes['actions']}>
        <PrimaryButton
          type="submit"
          loading={decision.isPending && decision.variables.approve}
          disabled={busy}
        >
          {t('consent.approve')}
        </PrimaryButton>
        <DefaultButton
          loading={decision.isPending && !decision.variables.approve}
          disabled={busy}
          onClick={(): void => send(false)}
        >
          {t('consent.refuse')}
        </DefaultButton>
      </Box>
      <AuthLinks
        links={[
          {
            label: t('consent.notYou'),
            // La sortie efface la demande retenue : elle est retenue de nouveau pour la personne qui se connecte ensuite.
            onClick: (): void => {
              void signOut().then((): void => rememberConsent(requestId))
            },
          },
        ]}
      />
    </Box>
  )
}
