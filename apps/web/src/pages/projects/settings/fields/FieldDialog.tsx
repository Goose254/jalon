// -- Imports bibliothèques --
import { useState, type ChangeEvent, type SyntheticEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { CheckField } from '@/components/ui/atoms/fields/CheckField'
import { SelectField } from '@/components/ui/atoms/fields/SelectField'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import type { SelectOption } from '@/components/ui/atoms/types/select.types'
import { ConfirmDialog } from '@/components/ui/organisms/overlays/ConfirmDialog'
import { useFieldMutations } from '@/hooks/fields/useFieldMutations'
import { FIELD_KIND_KEYS } from '@/pages/projects/settings/fields/fields.constants'
import type { FieldDialogProps } from '@/pages/projects/settings/fields/fields.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import classes from '@/pages/projects/settings/shared/Settings.module.css'
import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import { FIELD_NAME_MAX, fieldNameSchema } from '@/schemas/fields/fields.schemas'
import type { FieldChange, FieldKind } from '@/types/fields/fields.types'
import type { IssueType } from '@/types/workflow/workflow.types'

/** Mêmes éléments, quel que soit l'ordre : vrai quand deux listes d'identifiants désignent les mêmes types. */
const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id: string): boolean => b.includes(id))

/** Ajout d'un champ, ou nom, caractère obligatoire et types visés d'un champ existant ; le genre se choisit une fois. */
export const FieldDialog = ({
  projectId,
  field,
  types,
  opened,
  onClose,
}: FieldDialogProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { create, update } = useFieldMutations(projectId)
  const [name, setName] = useState<string>(field?.name ?? '')
  const [kind, setKind] = useState<FieldKind>(field?.kind ?? 'text')
  const [required, setRequired] = useState<boolean>(field?.required ?? false)
  const [typeIds, setTypeIds] = useState<string[]>(field?.typeIds ?? [])
  const [missing, setMissing] = useState<boolean>(false)
  const mutation = field === null ? create : update
  const key = mutation.isError ? definitionErrorKey(mutation.error) : null

  const close = (): void => {
    setName(field?.name ?? '')
    setKind(field?.kind ?? 'text')
    setRequired(field?.required ?? false)
    setTypeIds(field?.typeIds ?? [])
    setMissing(false)
    create.reset()
    update.reset()
    onClose()
  }

  const submit = (): void => {
    const parsed = fieldNameSchema.safeParse(name)
    if (mutation.isPending) {
      return
    }
    if (!parsed.success) {
      setMissing(true)

      return
    }
    setMissing(false)
    if (field === null) {
      create.mutate({ name: parsed.data, kind, required, typeIds }, { onSuccess: close })

      return
    }
    const change: FieldChange = {
      ...(parsed.data !== field.name ? { name: parsed.data } : {}),
      ...(required !== field.required ? { required } : {}),
      ...(!sameIds(typeIds, field.typeIds) ? { typeIds } : {}),
    }
    if (Object.keys(change).length === 0) {
      close()

      return
    }
    update.mutate({ id: field.id, change }, { onSuccess: close })
  }

  const toggleType = (id: string, checked: boolean): void =>
    setTypeIds((current: string[]): string[] =>
      checked ? [...current, id] : current.filter((other: string): boolean => other !== id),
    )

  const kindOptions: SelectOption[] = (Object.keys(FIELD_KIND_KEYS) as FieldKind[]).map(
    (value: FieldKind): SelectOption => ({ value, label: t(FIELD_KIND_KEYS[value]) }),
  )

  return (
    <ConfirmDialog
      opened={opened}
      title={field === null ? t('fields.dialog.addTitle') : t('fields.dialog.editTitle')}
      confirmLabel={field === null ? t('common.add') : t('common.save')}
      loading={mutation.isPending}
      onConfirm={submit}
      onCancel={close}
    >
      <form
        className={classes['form']}
        noValidate
        onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
          event.preventDefault()
          submit()
        }}
      >
        <TextField
          label={t('fields.dialog.name')}
          autoComplete="off"
          maxLength={FIELD_NAME_MAX}
          data-autofocus
          value={name}
          error={
            missing
              ? t('fields.dialog.nameMissing')
              : key === 'name_taken'
                ? t('errors.name_taken')
                : undefined
          }
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setName(event.currentTarget.value)
          }
        />
        <SelectField
          label={t('fields.dialog.kind')}
          hint={field === null ? t('fields.dialog.kindHintNew') : t('fields.dialog.kindHintFixed')}
          options={kindOptions}
          value={kind}
          disabled={field !== null}
          onChange={(event: ChangeEvent<HTMLSelectElement>): void =>
            setKind(event.currentTarget.value as FieldKind)
          }
        />
        <CheckField
          label={t('fields.dialog.required')}
          hint={t('fields.dialog.requiredHint')}
          checked={required}
          onChange={setRequired}
        />
        <Box
          component="fieldset"
          className={classes['group']}
        >
          <legend className={classes['groupLabel']}>{t('fields.dialog.types')}</legend>
          <p className={classes['groupHint']}>{t('fields.dialog.typesHint')}</p>
          {types === null && (
            <InlineAlert tone="warn">{t('fields.dialog.typesFailed')}</InlineAlert>
          )}
          {types?.map((type: IssueType): ReactElement => (
            <CheckField
              key={type.id}
              label={type.name}
              checked={typeIds.includes(type.id)}
              onChange={(checked: boolean): void => toggleType(type.id, checked)}
            />
          ))}
        </Box>
        {mutation.isError && key !== 'name_taken' && <DefinitionError error={mutation.error} />}
      </form>
    </ConfirmDialog>
  )
}
