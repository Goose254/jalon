// -- Imports bibliothèques --
import { useId, useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { PasswordField } from '@/components/ui/atoms/fields/PasswordField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { PasswordStrengthMeter } from '@/components/ui/molecules/security/PasswordStrengthMeter'
import { getPasswordStrength } from '@/components/ui/molecules/security/utils/passwordStrength.utils'
import type { PasswordStrengthLevel } from '@/components/ui/molecules/types/security.types'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import classes from '@/pages/account/security/Security.module.css'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import { parsePasswordReason, passwordFormSchema } from '@/schemas/account/security.schemas'
import { classifyAccountFailure } from '@/services/account/failure.utils'
import { changePassword } from '@/services/account/security.service'
import { ApiClientError } from '@/services/api/client'
import type { PasswordChangeReason } from '@/types/account/security.types'

/** Changement du mot de passe, dans la carte : les deux mots de passe n'existent que dans ce formulaire. */
export const PasswordCard = (): ReactElement => {
  const { t } = useTranslation('account')
  const currentId: string = useId()
  const newId: string = useId()
  const failureText = useFailureText()
  const [open, setOpen] = useState<boolean>(false)
  const [done, setDone] = useState<boolean>(false)
  const [current, setCurrent] = useState<string>('')
  const [next, setNext] = useState<string>('')
  const [invalid, setInvalid] = useState<'currentRequired' | 'tooShort' | null>(null)
  const mutation = useAccountMutation(changePassword, { secret: true })
  const reason: PasswordChangeReason | null =
    mutation.error instanceof ApiClientError ? parsePasswordReason(mutation.error.payload) : null
  const refusedNew: boolean = classifyAccountFailure(mutation.error) === 'rejected'
  const level: PasswordStrengthLevel = getPasswordStrength(next)
  const newError: string | null =
    invalid === 'tooShort'
      ? t('password.problems.tooShort')
      : refusedNew && reason !== null
        ? t(`password.problems.${reason}`)
        : null
  const alertText: string | null = refusedNew
    ? reason === null
      ? t('errors.unknown')
      : null
    : failureText(mutation.error)

  const close = (): void => {
    setOpen(false)
    setCurrent('')
    setNext('')
    setInvalid(null)
    mutation.reset()
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const parsed = passwordFormSchema.safeParse({ currentPassword: current, newPassword: next })
    if (!parsed.success) {
      const code = parsed.error.issues[0]?.message === 'tooShort' ? 'tooShort' : 'currentRequired'
      setInvalid(code)
      focusElementById(code === 'tooShort' ? newId : currentId)

      return
    }
    setInvalid(null)
    mutation.mutate(parsed.data, {
      onSuccess: (): void => {
        close()
        setDone(true)
      },
      onError: (error: Error): void => {
        focusElementById(classifyAccountFailure(error) === 'rejected' ? newId : currentId)
      },
    })
  }

  return (
    <Card
      title={t('password.title')}
      description={t('password.description')}
      action={
        open ? undefined : (
          <DefaultButton
            onClick={(): void => {
              setDone(false)
              setOpen(true)
            }}
          >
            {t('password.change')}
          </DefaultButton>
        )
      }
    >
      {done && (
        <Box className={classes['notice']}>
          <InlineAlert tone="ok">{t('password.done')}</InlineAlert>
        </Box>
      )}
      {open && (
        <CardBody>
          <form
            noValidate
            className={classes['form']}
            onSubmit={handleSubmit}
          >
            {alertText && <InlineAlert tone="danger">{alertText}</InlineAlert>}
            <PasswordField
              id={currentId}
              autoFocus
              autoComplete="current-password"
              label={t('currentPassword.label')}
              value={current}
              error={
                invalid === 'currentRequired'
                  ? t('currentPassword.required')
                  : classifyAccountFailure(mutation.error) === 'wrongPassword'
              }
              onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                setCurrent(event.currentTarget.value)
                setInvalid(null)
                mutation.reset()
              }}
            />
            <Box className={classes['codeGroup']}>
              <PasswordField
                id={newId}
                autoComplete="new-password"
                label={t('password.new')}
                hint={t('password.hint')}
                value={next}
                error={newError}
                onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                  setNext(event.currentTarget.value)
                  setInvalid(null)
                  mutation.reset()
                }}
              />
              <PasswordStrengthMeter
                level={level}
                label={t(`password.strength.${level}`)}
                meterLabel={t('password.strength.meter')}
              />
            </Box>
            <Box className={classes['formActions']}>
              <PrimaryButton
                type="submit"
                loading={mutation.isPending}
              >
                {t('password.save')}
              </PrimaryButton>
              <DefaultButton
                disabled={mutation.isPending}
                onClick={close}
              >
                {t('password.cancel')}
              </DefaultButton>
            </Box>
          </form>
        </CardBody>
      )}
    </Card>
  )
}
