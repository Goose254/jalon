// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { guestInviteSchema } from '@jalon/shared'
import type { GuestScopeRefInput } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { useGuestAdminMutations } from '@/hooks/guests/useGuestAdmin'
import { scopeOfValue, scopeOptions } from '@/pages/admin/guests/guestScope.utils'
import type { GuestInviteCardProps } from '@/pages/admin/guests/guests.types'
import classes from '@/pages/guests/GuestShares.module.css'
import { scopeErrorKey } from '@/pages/guests/guestErrors.utils'

/**
 * Inviter un invité : son nom, son adresse et, au choix, le projet ou l'espace où l'équipe pourra lui partager des
 * éléments. Le serveur crée le compte invité et envoie l'invitation ; une adresse refusée reçoit toujours le même texte.
 */
export const GuestInviteCard = ({ choices }: GuestInviteCardProps): ReactElement => {
  const { t } = useTranslation('guests')
  const { invite } = useGuestAdminMutations()
  const [displayName, setDisplayName] = useState<string>('')
  const [email, setEmail] = useState<string>('')
  const [scope, setScope] = useState<string>('')
  const [sent, setSent] = useState<boolean>(false)
  const chosen: GuestScopeRefInput | null = scopeOfValue(scope)
  const input = { displayName, email: email.trim(), scopes: chosen === null ? [] : [chosen] }
  const valid: boolean = guestInviteSchema.safeParse(input).success

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setSent(false)
    if (!valid) {
      return
    }
    invite.mutate(
      { ...input, displayName: displayName.trim() },
      {
        onSuccess: (): void => {
          setDisplayName('')
          setEmail('')
          setScope('')
          setSent(true)
        },
      },
    )
  }

  return (
    <Card
      title={t('admin.inviteTitle')}
      description={t('admin.inviteHint')}
    >
      <CardBody>
        <form
          noValidate
          className={classes['stack']}
          onSubmit={handleSubmit}
        >
          {invite.isError && (
            <InlineAlert tone="danger">
              {t(`scope.errors.${scopeErrorKey(invite.error)}`)}
            </InlineAlert>
          )}
          {sent && <InlineAlert tone="ok">{t('admin.invited')}</InlineAlert>}
          <Box className={classes['form']}>
            <TextField
              label={t('admin.name')}
              value={displayName}
              maxLength={100}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                setDisplayName(event.currentTarget.value)
              }
            />
            <TextField
              label={t('admin.email')}
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event: ChangeEvent<HTMLInputElement>): void =>
                setEmail(event.currentTarget.value)
              }
            />
            <SelectField
              label={t('admin.scope')}
              options={[
                { value: '', label: t('admin.noScope') },
                ...scopeOptions(choices, {
                  project: t('admin.kinds.project'),
                  space: t('admin.kinds.space'),
                }),
              ]}
              value={scope}
              onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
                setScope(event.currentTarget.value)
              }
            />
          </Box>
          <Box>
            <PrimaryButton
              type="submit"
              loading={invite.isPending}
              disabled={!valid}
            >
              {t('admin.invite')}
            </PrimaryButton>
          </Box>
        </form>
      </CardBody>
    </Card>
  )
}
