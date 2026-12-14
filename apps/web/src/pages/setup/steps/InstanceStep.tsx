// -- Imports bibliothèques --
import { useState, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Stack } from '@mantine/core'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { GeneralFields } from '@/pages/admin/settings/forms/GeneralFields'
import type { GeneralDraft } from '@/pages/admin/settings/forms/types'
import { isLinkRefused, settingsErrorKey } from '@/pages/setup/steps/failure.utils'
import type { InstanceStepProps } from '@/pages/setup/types'
import { saveSetupInstance } from '@/services/setup/setup.service'
import type { SetupInstanceInput } from '@/types/setup/setup.types'

/** Identité de l'instance : nom, fuseau horaire, format de date et langue par défaut. */
export const InstanceStep = ({
  token,
  state,
  onDone,
  onInvalid,
}: InstanceStepProps): ReactElement => {
  const { t } = useTranslation('settings')
  const [draft, setDraft] = useState<GeneralDraft>({
    name: state.instance.name,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    dateFormat: state.instance.dateFormat,
    language: state.instance.language,
  })
  const [missing, setMissing] = useState<boolean>(false)
  const save: UseMutationResult<unknown, Error, SetupInstanceInput> = useMutation<
    unknown,
    Error,
    SetupInstanceInput
  >({
    mutationFn: (input: SetupInstanceInput): Promise<unknown> => saveSetupInstance(token, input),
    onSuccess: onDone,
    onError: (error: Error): void => {
      if (isLinkRefused(error)) {
        onInvalid()
      }
    },
  })

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (draft.name.trim() === '') {
      setMissing(true)

      return
    }
    save.mutate({ ...draft, name: draft.name.trim() })
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
    >
      <Stack gap="1.25rem">
        {save.isError && !isLinkRefused(save.error) && (
          <InlineAlert tone="danger">{t(`errors.${settingsErrorKey(save.error)}`)}</InlineAlert>
        )}
        <GeneralFields
          draft={draft}
          nameMissing={missing && draft.name.trim() === ''}
          disabled={save.isPending}
          onChange={(next: GeneralDraft): void => {
            setDraft(next)
            setMissing(false)
          }}
        />
        <PrimaryButton
          type="submit"
          fullWidth
          loading={save.isPending}
        >
          {t('setup.instance.submit')}
        </PrimaryButton>
      </Stack>
    </form>
  )
}
