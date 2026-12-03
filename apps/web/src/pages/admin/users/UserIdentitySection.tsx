// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { firstNameSchema, jobTitleSchema, lastNameSchema } from '@jalon/shared'
import { Box } from '@mantine/core'
import { z } from 'zod'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { isConflict } from '@/pages/admin/shared/adminError.utils'
import classes from '@/pages/admin/users/Users.module.css'
import type { UserIdentitySectionProps } from '@/pages/admin/users/users.types'
import type { UserProfileChange } from '@/types/admin/users.types'

const draftSchema = z.object({
  firstName: firstNameSchema,
  lastName: lastNameSchema,
  jobTitle: jobTitleSchema,
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
})

/**
 * Prénom, nom, intitulé et adresse du compte. L'administrateur les corrige ; l'adresse change l'identifiant du compte,
 * dont les sessions et les assistants sont alors fermés. Un compte administrateur ne se modifie qu'avec toutes les clés
 * d'instance : le serveur le vérifie, l'écran le grise avec son explication.
 */
export const UserIdentitySection = ({
  user,
  locked,
  mutations,
  onError,
}: UserIdentitySectionProps): ReactElement => {
  const { t } = useTranslation('admin')
  const [editing, setEditing] = useState<boolean>(false)
  const [invalid, setInvalid] = useState<boolean>(false)
  const [draft, setDraft] = useState<
    Record<'firstName' | 'lastName' | 'jobTitle' | 'email', string>
  >({
    firstName: user.firstName,
    lastName: user.lastName,
    jobTitle: user.jobTitle ?? '',
    email: user.email,
  })
  const { changeProfile } = mutations
  const taken: boolean = changeProfile.isError && isConflict(changeProfile.error)

  const change =
    (field: keyof typeof draft): ((event: ChangeEvent<HTMLInputElement>) => void) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      setDraft({ ...draft, [field]: event.currentTarget.value })
      setInvalid(false)
      changeProfile.reset()
    }

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const parsed = draftSchema.safeParse(draft)
    if (!parsed.success) {
      setInvalid(true)

      return
    }
    const next: UserProfileChange = {
      ...(parsed.data.firstName === user.firstName ? {} : { firstName: parsed.data.firstName }),
      ...(parsed.data.lastName === user.lastName ? {} : { lastName: parsed.data.lastName }),
      ...(parsed.data.jobTitle === (user.jobTitle ?? '') ? {} : { jobTitle: parsed.data.jobTitle }),
      ...(parsed.data.email === user.email ? {} : { email: parsed.data.email }),
    }
    if (Object.keys(next).length === 0) {
      setEditing(false)

      return
    }
    onError(null)
    changeProfile.mutate(next, {
      onSuccess: (): void => setEditing(false),
      onError: (error: Error): void => {
        if (!isConflict(error)) {
          onError(error)
        }
      },
    })
  }

  return (
    <section className={classes['section']}>
      <Box className={classes['sectionHead']}>
        <SectionTitle level={3}>{t('detail.identity.title')}</SectionTitle>
        {!editing && (
          <DefaultButton
            size="sm"
            disabled={locked}
            onClick={(): void => setEditing(true)}
          >
            {t('detail.identity.edit')}
          </DefaultButton>
        )}
      </Box>
      {locked && <p className={classes['hint']}>{t('detail.identity.locked')}</p>}
      {editing ? (
        <form
          noValidate
          className={classes['editForm']}
          onSubmit={submit}
        >
          {(invalid || taken) && (
            <InlineAlert tone="danger">
              {taken ? t('detail.identity.emailTaken') : t('detail.identity.invalid')}
            </InlineAlert>
          )}
          <TextField
            label={t('detail.identity.firstName')}
            maxLength={80}
            value={draft.firstName}
            onChange={change('firstName')}
          />
          <TextField
            label={t('detail.identity.lastName')}
            maxLength={80}
            value={draft.lastName}
            onChange={change('lastName')}
          />
          <TextField
            label={t('detail.identity.jobTitle')}
            maxLength={80}
            value={draft.jobTitle}
            onChange={change('jobTitle')}
          />
          <TextField
            type="email"
            label={t('detail.identity.email')}
            hint={t('detail.identity.emailHint')}
            maxLength={254}
            value={draft.email}
            onChange={change('email')}
          />
          <Box className={classes['editActions']}>
            <PrimaryButton
              type="submit"
              loading={changeProfile.isPending}
            >
              {t('detail.identity.save')}
            </PrimaryButton>
            <DefaultButton
              disabled={changeProfile.isPending}
              onClick={(): void => {
                setEditing(false)
                setInvalid(false)
                changeProfile.reset()
              }}
            >
              {t('detail.identity.cancel')}
            </DefaultButton>
          </Box>
        </form>
      ) : (
        <dl className={classes['facts']}>
          <dt>{t('detail.identity.firstName')}</dt>
          <dd>{user.firstName === '' ? t('detail.identity.empty') : user.firstName}</dd>
          <dt>{t('detail.identity.lastName')}</dt>
          <dd>{user.lastName === '' ? t('detail.identity.empty') : user.lastName}</dd>
          <dt>{t('detail.identity.jobTitle')}</dt>
          <dd>{user.jobTitle ?? t('detail.identity.empty')}</dd>
        </dl>
      )}
    </section>
  )
}
