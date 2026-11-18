// -- Imports bibliothèques --
import { useState, type ChangeEvent, type ReactElement, type SyntheticEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { TextAreaField } from '@/components/ui/atoms/fields/TextAreaField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { Card } from '@/components/ui/molecules/cards/Card'
import { CardBody } from '@/components/ui/molecules/cards/CardBody'
import { useServiceAccountMutations } from '@/hooks/integrations/useServiceAccounts'
import classes from '@/pages/admin/serviceAccounts/ServiceAccounts.module.css'
import type { AccountCardProps } from '@/pages/admin/serviceAccounts/serviceAccounts.types'
import { IntegrationError } from '@/pages/integrations/IntegrationError'
import { accountNameSchema } from '@/schemas/integrations/integrations.schemas'
import type { ServiceAccountChange } from '@/types/integrations/serviceAccounts.types'

const NAME_MAX: number = 120
const DESCRIPTION_MAX: number = 1000

/** Nom et description du compte : seuls les champs modifiés partent. */
export const AccountInfoCard = ({ account }: AccountCardProps): ReactElement => {
  const { t } = useTranslation('integrations')
  const { update } = useServiceAccountMutations()
  const [name, setName] = useState<string>(account.name)
  const [description, setDescription] = useState<string>(account.description)
  const [missing, setMissing] = useState<boolean>(false)
  const [saved, setSaved] = useState<boolean>(false)

  const change: ServiceAccountChange = {
    ...(name.trim() !== account.name ? { name: name.trim() } : {}),
    ...(description.trim() !== account.description ? { description: description.trim() } : {}),
  }
  const unchanged: boolean = Object.keys(change).length === 0

  const submit = (): void => {
    if (update.isPending || unchanged) {
      return
    }
    if (!accountNameSchema.safeParse(name).success) {
      return setMissing(true)
    }
    setMissing(false)
    setSaved(false)
    update.mutate({ id: account.id, change }, { onSuccess: (): void => setSaved(true) })
  }

  return (
    <Card
      title={t('detail.info.title')}
      description={t('detail.info.description')}
    >
      <CardBody>
        <form
          className={classes['form']}
          noValidate
          autoComplete="off"
          onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
            event.preventDefault()
            submit()
          }}
        >
          <TextField
            label={t('accounts.create.name')}
            maxLength={NAME_MAX}
            value={name}
            error={missing ? t('accounts.create.nameMissing') : undefined}
            onChange={(event: ChangeEvent<HTMLInputElement>): void => {
              setName(event.currentTarget.value)
              setSaved(false)
            }}
          />
          <TextAreaField
            label={t('accounts.create.description')}
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChange={(event: ChangeEvent<HTMLTextAreaElement>): void => {
              setDescription(event.currentTarget.value)
              setSaved(false)
            }}
          />
          {update.isError && <IntegrationError error={update.error} />}
          {saved && unchanged && <InlineAlert tone="ok">{t('detail.info.saved')}</InlineAlert>}
          <Box>
            <PrimaryButton
              type="submit"
              loading={update.isPending}
              disabled={unchanged}
            >
              {t('common.save')}
            </PrimaryButton>
          </Box>
        </form>
      </CardBody>
    </Card>
  )
}
