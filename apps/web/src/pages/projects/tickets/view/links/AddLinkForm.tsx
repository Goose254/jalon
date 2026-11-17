// -- Imports bibliothèques --
import { useState, type ChangeEvent, type SubmitEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { parseIssueKey } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { AddLinkFormProps } from '@/pages/projects/tickets/view/view.types'
import type { LinkType } from '@/types/issues/related.types'

const TYPES: readonly LinkType[] = ['blocks', 'relates', 'duplicates']

/** Ajout d'un lien : la relation depuis ce ticket et la clé de l'autre (`ABC-12`). */
export const AddLinkForm = ({ mutations }: AddLinkFormProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { addLink } = mutations
  const [type, setType] = useState<LinkType>('relates')
  const [key, setKey] = useState<string>('')
  const [invalid, setInvalid] = useState<boolean>(false)

  const submit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const targetKey: string = key.trim().toUpperCase()
    if (parseIssueKey(targetKey) === null) {
      setInvalid(true)

      return
    }
    addLink.mutate({ type, targetKey }, { onSuccess: (): void => setKey('') })
  }

  return (
    <form
      className={classes['addLink']}
      onSubmit={submit}
      noValidate
    >
      <SectionTitle level={3}>{t('links.add')}</SectionTitle>
      <Box className={classes['addLinkRow']}>
        <SelectField
          label={t('links.type')}
          options={TYPES.map((value: LinkType): { value: string; label: string } => ({
            value,
            label: t(`links.relation.${value}`),
          }))}
          value={type}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setType(event.currentTarget.value as LinkType)
          }
        />
        <TextField
          label={t('links.key')}
          placeholder={t('links.keyPlaceholder')}
          mono
          value={key}
          error={invalid ? t('links.keyInvalid') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setKey(event.currentTarget.value)
            setInvalid(false)
            addLink.reset()
          }}
        />
        <SecondaryButton
          type="submit"
          loading={addLink.isPending}
        >
          {t('links.submit')}
        </SecondaryButton>
      </Box>
      {addLink.isError && <TicketError error={addLink.error} />}
    </form>
  )
}
