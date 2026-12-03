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
import { RuleList } from '@/components/ui/molecules/security/RuleList'
import type { RuleItem } from '@/components/ui/molecules/types/security.types'
import { useAccountMutation } from '@/hooks/account/useAccountMutation'
import classes from '@/pages/account/security/Security.module.css'
import type { SummaryCardProps } from '@/pages/account/security/types'
import { useFailureText } from '@/pages/account/security/useFailureText'
import { focusElementById } from '@/pages/auth/utils/focus.utils'
import { parsePasswordReason, passwordFormSchema } from '@/schemas/account/security.schemas'
import { classifyAccountFailure } from '@/services/account/failure.utils'
import { changePassword } from '@/services/account/security.service'
import { ApiClientError } from '@/services/api/client'
import type { PasswordChangeReason } from '@/types/account/security.types'

/**
 * Changement du mot de passe, dans la carte : les mots de passe n'existent que dans ce formulaire. Les règles de
 * l'instance se cochent pendant la saisie ; la carte dit avant l'enregistrement que les autres sessions et les assistants
 * sont déconnectés.
 */
export const PasswordCard = ({ summary }: SummaryCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const currentId: string = useId()
  const newId: string = useId()
  const confirmId: string = useId()
  const failureText = useFailureText()
  const [open, setOpen] = useState<boolean>(false)
  const [done, setDone] = useState<boolean>(false)
  const [current, setCurrent] = useState<string>('')
  const [next, setNext] = useState<string>('')
  const [again, setAgain] = useState<string>('')
  const [invalid, setInvalid] = useState<'currentRequired' | 'tooShort' | 'mismatch' | null>(null)
  const mutation = useAccountMutation(changePassword, { secret: true })
  const reason: PasswordChangeReason | null =
    mutation.error instanceof ApiClientError ? parsePasswordReason(mutation.error.payload) : null
  const refusedNew: boolean = classifyAccountFailure(mutation.error) === 'rejected'
  const { minLength, maxLength } = summary.passwordPolicy ?? { minLength: 12, maxLength: 200 }
  const length: number = Array.from(next).length
  const rules: RuleItem[] = [
    { label: t('password.rules.min', { count: minLength }), met: length >= minLength },
    {
      label: t('password.rules.max', { count: maxLength }),
      met: length > 0 && length <= maxLength,
    },
  ]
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
    setAgain('')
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
    if (parsed.data.newPassword !== again) {
      setInvalid('mismatch')
      focusElementById(confirmId)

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
                hint={t('password.hint', { count: minLength })}
                value={next}
                error={newError}
                onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                  setNext(event.currentTarget.value)
                  setInvalid(null)
                  mutation.reset()
                }}
              />
              <Box
                role="group"
                aria-label={t('password.rules.label')}
              >
                <RuleList items={rules} />
                <p className={classes['note']}>{t('password.rules.common')}</p>
              </Box>
            </Box>
            <PasswordField
              id={confirmId}
              autoComplete="new-password"
              label={t('password.rules.confirm')}
              value={again}
              error={invalid === 'mismatch' ? t('password.rules.mismatch') : null}
              onChange={(event: ChangeEvent<HTMLInputElement>): void => {
                setAgain(event.currentTarget.value)
                setInvalid(null)
              }}
            />
            <p className={classes['note']}>{t('password.rules.effects')}</p>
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
