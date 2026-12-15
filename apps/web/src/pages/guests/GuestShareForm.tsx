// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { GuestCandidateView, GuestShareLevel } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { customBounds, expiryIso } from '@/pages/admin/serviceAccounts/tokenForm.utils'
import classes from '@/pages/guests/GuestShares.module.css'
import { shareErrorKey } from '@/pages/guests/guestErrors.utils'
import type { GuestShareFormProps } from '@/pages/guests/types'

/**
 * Partager l'élément avec un invité du projet ou de l'espace : l'invité, l'accès (une page se lit seulement) et une
 * échéance facultative. Le partage d'un invité qui en a déjà un est mis à jour.
 */
export const GuestShareForm = ({
  target,
  summary,
  mutations,
}: GuestShareFormProps): ReactElement => {
  const { t } = useTranslation('guests')
  const [guestId, setGuestId] = useState<string>('')
  const [level, setLevel] = useState<GuestShareLevel>('read')
  const [expiry, setExpiry] = useState<string>('')
  const bounds = customBounds()
  const { share } = mutations
  const options: SelectOption[] = [
    { value: '', label: t('share.pick'), disabled: true },
    ...summary.candidates.map((candidate: GuestCandidateView): SelectOption => ({
      value: candidate.id,
      label: candidate.displayName,
    })),
  ]

  if (summary.candidates.length === 0) {
    return <p className={classes['muted']}>{t('share.noCandidates')}</p>
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (guestId === '') {
      return
    }
    share.mutate(
      {
        guestId,
        level: target.kind === 'page' ? 'read' : level,
        expiresAt: expiry === '' ? null : expiryIso('custom', expiry),
      },
      {
        onSuccess: (): void => {
          setGuestId('')
          setExpiry('')
        },
      },
    )
  }

  return (
    <form
      noValidate
      className={classes['stack']}
      onSubmit={handleSubmit}
    >
      {share.isError && (
        <InlineAlert tone="danger">{t(`share.errors.${shareErrorKey(share.error)}`)}</InlineAlert>
      )}
      <Box className={classes['form']}>
        <SelectField
          label={t('share.guest')}
          options={options}
          value={guestId}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setGuestId(event.currentTarget.value)
          }
        />
        {target.kind === 'ticket' && (
          <SelectField
            label={t('share.level')}
            options={[
              { value: 'read', label: t('space.level.read') },
              { value: 'comment', label: t('space.level.comment') },
            ]}
            value={level}
            onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
              setLevel(event.currentTarget.value === 'comment' ? 'comment' : 'read')
            }
          />
        )}
        <TextField
          label={t('share.expiry')}
          type="date"
          min={bounds.min}
          max={bounds.max}
          value={expiry}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setExpiry(event.currentTarget.value)
          }
        />
      </Box>
      <p className={classes['muted']}>
        {target.kind === 'page' ? t('share.readOnlyPage') : t('share.expiryHint')}
      </p>
      <Box>
        <PrimaryButton
          type="submit"
          loading={share.isPending}
          disabled={guestId === ''}
        >
          {t('share.add')}
        </PrimaryButton>
      </Box>
    </form>
  )
}
