// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { composeDisplayName } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { useUpdateProfile } from '@/hooks/account/useProfileMutations'
import classes from '@/pages/account/profile/Profile.module.css'
import type { NamesDraft, NamesProblems, ProfileCardProps } from '@/pages/account/profile/types'
import { namesFormSchema } from '@/schemas/account/profile.schemas'

/** Premier problème d'un champ, ramené à la clé de traduction qui l'explique. */
const problemKey = (code: string | undefined, field: keyof NamesDraft): string =>
  field === 'firstName' && code !== undefined && code.includes('too_small')
    ? 'firstRequired'
    : code?.includes('too_big')
      ? 'tooLong'
      : 'forbidden'

/**
 * Prénom, nom, nom affiché facultatif et intitulé de poste. Le nom affiché est recomposé par le serveur quand le
 * prénom ou le nom change ; l'aperçu montre ce qu'il sera avant l'enregistrement.
 */
export const NamesCard = ({ profile }: ProfileCardProps): ReactElement => {
  const { t } = useTranslation('account')
  const update = useUpdateProfile()
  const [draft, setDraft] = useState<NamesDraft>({
    firstName: profile.firstName,
    lastName: profile.lastName,
    preferredName: profile.preferredName ?? '',
    jobTitle: profile.jobTitle ?? '',
  })
  const [problems, setProblems] = useState<NamesProblems>({})
  const [saved, setSaved] = useState<boolean>(false)

  const change =
    (field: keyof NamesDraft): ((event: ChangeEvent<HTMLInputElement>) => void) =>
    (event: ChangeEvent<HTMLInputElement>): void => {
      setDraft({ ...draft, [field]: event.currentTarget.value })
      setProblems({ ...problems, [field]: undefined })
      setSaved(false)
    }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const parsed = namesFormSchema.safeParse(draft)
    if (!parsed.success) {
      const next: NamesProblems = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof NamesDraft
        next[field] ??= problemKey(issue.code, field)
      }
      setProblems(next)

      return
    }
    update.mutate(
      {
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        preferredName: parsed.data.preferredName,
        jobTitle: parsed.data.jobTitle,
      },
      { onSuccess: (): void => setSaved(true) },
    )
  }

  const problem = (field: keyof NamesDraft): string | null => {
    const key: string | undefined = problems[field]

    return key === undefined ? null : t(`profile.names.problems.${key}` as 'profile.names.saved')
  }
  const shown: string = composeDisplayName(
    draft.firstName.trim(),
    draft.lastName.trim(),
    draft.preferredName.trim() === '' ? null : draft.preferredName,
  )

  return (
    <Card
      title={t('profile.names.title')}
      description={t('profile.names.description')}
    >
      <CardBody>
        <form
          noValidate
          onSubmit={handleSubmit}
        >
          <Box className={classes['fields']}>
            {update.isError && (
              <Box className={classes['wide']}>
                <InlineAlert tone="danger">{t('profile.names.failed')}</InlineAlert>
              </Box>
            )}
            <TextField
              label={t('profile.names.firstName')}
              autoComplete="given-name"
              maxLength={80}
              value={draft.firstName}
              error={problem('firstName')}
              onChange={change('firstName')}
            />
            <TextField
              label={t('profile.names.lastName')}
              autoComplete="family-name"
              maxLength={80}
              value={draft.lastName}
              error={problem('lastName')}
              onChange={change('lastName')}
            />
            <TextField
              label={t('profile.names.preferredName')}
              hint={t('profile.names.preferredHint')}
              maxLength={100}
              value={draft.preferredName}
              error={problem('preferredName')}
              onChange={change('preferredName')}
            />
            <TextField
              label={t('profile.names.jobTitle')}
              hint={t('profile.names.jobTitleHint')}
              autoComplete="organization-title"
              maxLength={80}
              value={draft.jobTitle}
              error={problem('jobTitle')}
              onChange={change('jobTitle')}
            />
            <p
              className={`${classes['shownAs']} ${classes['wide']}`}
              aria-live="polite"
            >
              {t('profile.names.shownAs', { name: shown })}
            </p>
            <Box className={classes['actions']}>
              <PrimaryButton
                type="submit"
                loading={update.isPending}
              >
                {t('profile.names.save')}
              </PrimaryButton>
              <Box
                role="status"
                className={classes['note']}
              >
                {saved && t('profile.names.saved')}
              </Box>
            </Box>
          </Box>
        </form>
      </CardBody>
    </Card>
  )
}
