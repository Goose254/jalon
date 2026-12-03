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
import { useReauth } from '@/hooks/account/useReauth'
import { ReauthProviderButton } from '@/pages/account/security/ReauthProviderButton'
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
 * Changement du mot de passe, ou premier mot de passe d'un compte qui n'en a pas (connecté par le fournisseur), dans la
 * carte : les mots de passe n'existent que dans ce formulaire. Le mot de passe actuel prouve la présence, sauf quand
 * l'authentification récente de la session la prouve déjà ; un compte sans mot de passe passe par le fournisseur. Les
 * règles de l'instance se cochent pendant la saisie ; la carte dit avant l'enregistrement que les autres sessions et les
 * assistants sont déconnectés.
 */
export const PasswordCard = ({ summary }: SummaryCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const currentId: string = useId()
  const newId: string = useId()
  const confirmId: string = useId()
  const failureText = useFailureText()
  const reauth = useReauth()
  const showCurrent: boolean = reauth.passwordSet && !reauth.recent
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
    if (showCurrent && current === '') {
      setInvalid('currentRequired')
      focusElementById(currentId)

      return
    }
    const parsed = passwordFormSchema.safeParse({ newPassword: next })
    if (!parsed.success) {
      setInvalid('tooShort')
      focusElementById(newId)

      return
    }
    if (parsed.data.newPassword !== again) {
      setInvalid('mismatch')
      focusElementById(confirmId)

      return
    }
    setInvalid(null)
    mutation.mutate(
      { proof: reauth.proof(showCurrent ? current : ''), newPassword: parsed.data.newPassword },
      {
        onSuccess: (): void => {
          close()
          setDone(true)
        },
        onError: (error: Error): void => {
          focusElementById(classifyAccountFailure(error) === 'rejected' ? newId : currentId)
        },
      },
    )
  }

  return (
    <Card
      title={t('password.title')}
      description={reauth.passwordSet ? t('password.description') : t('password.descriptionNone')}
      action={
        open ? undefined : (
          <DefaultButton
            onClick={(): void => {
              setDone(false)
              setOpen(true)
            }}
          >
            {reauth.passwordSet ? t('password.change') : t('password.set')}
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
            {reauth.recent && <InlineAlert tone="ok">{t('reauth.recent')}</InlineAlert>}
            {showCurrent && (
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
            )}
            {!reauth.recent && reauth.provider && (
              <Box className={classes['alternative']}>
                <p className={classes['note']}>
                  {reauth.passwordSet ? t('reauth.or') : t('reauth.noPassword')}
                </p>
                <ReauthProviderButton />
              </Box>
            )}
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
                disabled={!reauth.recent && !reauth.passwordSet}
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
