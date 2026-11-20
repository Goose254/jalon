// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { saveInvitationToken } from '@/pages/setup/setup-token.utils'
import { isLinkRefused, settingsErrorKey } from '@/pages/setup/steps/failure.utils'
import type { AdministratorStepProps } from '@/pages/setup/types'
import { createSetupAdministrator } from '@/services/setup/setup.service'
import type { SetupAdministratorInput } from '@/types/setup/setup.types'

/** Premier administrateur : l'adresse et le nom ; le mot de passe et le second facteur suivent à l'étape d'après. */
export const AdministratorStep = ({
  token,
  onDone,
  onInvalid,
}: AdministratorStepProps): ReactElement => {
  const { t } = useTranslation('settings')
  const [email, setEmail] = useState<string>('')
  const [displayName, setDisplayName] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const create: UseMutationResult<string, Error, SetupAdministratorInput> = useMutation<
    string,
    Error,
    SetupAdministratorInput
  >({
    mutationFn: (input: SetupAdministratorInput): Promise<string> =>
      createSetupAdministrator(token, input),
    onSuccess: (invitationToken: string, input: SetupAdministratorInput): void => {
      saveInvitationToken(invitationToken)
      onDone(input.email)
    },
    onError: (error: Error): void => {
      if (isLinkRefused(error)) {
        onInvalid()
      }
    },
  })

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (email.trim() === '' || displayName.trim() === '') {
      setMissing(true)

      return
    }
    create.mutate({ email: email.trim(), displayName: displayName.trim() })
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
    >
      <Stack gap="1.25rem">
        {create.isError && !isLinkRefused(create.error) && (
          <InlineAlert tone="danger">{t(`errors.${settingsErrorKey(create.error)}`)}</InlineAlert>
        )}
        <TextField
          label={t('setup.administrator.email')}
          type="email"
          value={email}
          maxLength={254}
          autoComplete="email"
          error={missing && email.trim() === '' ? t('setup.administrator.required') : null}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setEmail(event.currentTarget.value)
            setMissing(false)
          }}
        />
        <TextField
          label={t('setup.administrator.displayName')}
          value={displayName}
          maxLength={100}
          autoComplete="name"
          error={missing && displayName.trim() === '' ? t('setup.administrator.required') : null}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setDisplayName(event.currentTarget.value)
            setMissing(false)
          }}
        />
        <PrimaryButton
          type="submit"
          fullWidth
          loading={create.isPending}
        >
          {t('setup.administrator.submit')}
        </PrimaryButton>
      </Stack>
    </form>
  )
}
