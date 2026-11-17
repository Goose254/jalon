// -- Imports bibliothèques --
import { useState, type ChangeEvent, type SyntheticEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { SidePanel } from '@/components/ui/organisms/overlays/SidePanel'
import { useOptionMutations } from '@/hooks/fields/useFieldMutations'
import { DeleteOptionDialog } from '@/pages/projects/settings/fields/DeleteOptionDialog'
import classes from '@/pages/projects/settings/fields/Fields.module.css'
import { OptionRow } from '@/pages/projects/settings/fields/OptionRow'
import type { OptionsPanelProps } from '@/pages/projects/settings/fields/fields.types'
import { DefinitionError } from '@/pages/projects/settings/shared/DefinitionError'
import sharedClasses from '@/pages/projects/settings/shared/Settings.module.css'
import { definitionErrorKey } from '@/pages/projects/settings/shared/definitionError.utils'
import { neighbourOf, swapIds } from '@/pages/projects/settings/shared/order.utils'
import { useDialogTarget } from '@/pages/projects/settings/shared/useDialogTarget'
import { OPTION_LABEL_MAX, optionLabelSchema } from '@/schemas/fields/fields.schemas'
import type { FieldOption } from '@/types/fields/fields.types'

const byPosition = (a: FieldOption, b: FieldOption): number => a.position - b.position

/** Options d'un champ à choix : ajout, renommage sur place, ordre par boutons, archivage et suppression. */
export const OptionsPanel = ({
  projectId,
  field,
  opened,
  onClose,
}: OptionsPanelProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const { add, rename, order, archive, restore } = useOptionMutations(projectId)
  const removal = useDialogTarget<FieldOption>()
  const [label, setLabel] = useState<string>('')
  const [missing, setMissing] = useState<boolean>(false)
  const all: FieldOption[] = [...(field?.options ?? [])].sort(byPosition)
  const active: FieldOption[] = all.filter((option: FieldOption): boolean => !option.archived)
  const archived: FieldOption[] = all.filter((option: FieldOption): boolean => option.archived)
  const addKey = add.isError ? definitionErrorKey(add.error) : null
  const other: Error | null = order.error ?? archive.error ?? restore.error

  const submit = (): void => {
    const parsed = optionLabelSchema.safeParse(label)
    if (field === null || add.isPending) {
      return
    }
    if (!parsed.success) {
      setMissing(true)

      return
    }
    setMissing(false)
    add.mutate({ fieldId: field.id, label: parsed.data }, { onSuccess: (): void => setLabel('') })
  }

  const move = (option: FieldOption, delta: -1 | 1): void => {
    const neighbour: FieldOption | undefined = neighbourOf(active, option.id, delta)
    if (field !== null && neighbour !== undefined && !order.isPending) {
      order.mutate({
        fieldId: field.id,
        ids: swapIds(
          all.map((candidate: FieldOption): string => candidate.id),
          option.id,
          neighbour.id,
        ),
      })
    }
  }

  const renameError = (option: FieldOption): 'name_taken' | 'other' | null =>
    rename.isError && rename.variables.optionId === option.id
      ? definitionErrorKey(rename.error) === 'name_taken'
        ? 'name_taken'
        : 'other'
      : null

  const row = (option: FieldOption, index: number, list: FieldOption[]): ReactElement => (
    <OptionRow
      key={option.id}
      option={option}
      first={index === 0}
      last={index === list.length - 1}
      renameError={renameError(option)}
      onMove={(delta: -1 | 1): void => move(option, delta)}
      onRename={(next: string, done: () => void): void => {
        if (field !== null) {
          rename.mutate(
            { fieldId: field.id, optionId: option.id, label: next },
            { onSuccess: done },
          )
        }
      }}
      onArchive={(): void => {
        if (field !== null) {
          archive.mutate({ fieldId: field.id, optionId: option.id })
        }
      }}
      onRestore={(): void => {
        if (field !== null) {
          restore.mutate({ fieldId: field.id, optionId: option.id })
        }
      }}
      onDelete={(): void => removal.open(option)}
    />
  )

  return (
    <SidePanel
      opened={opened}
      onClose={onClose}
      title={t('fields.options.title', { name: field?.name ?? '' })}
    >
      <Box className={sharedClasses['form']}>
        <p className={sharedClasses['note']}>{t('fields.options.intro')}</p>
        <form
          className={classes['addRow']}
          noValidate
          onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
            event.preventDefault()
            submit()
          }}
        >
          <TextField
            label={t('fields.options.newLabel')}
            autoComplete="off"
            maxLength={OPTION_LABEL_MAX}
            value={label}
            error={
              missing
                ? t('fields.options.labelMissing')
                : addKey === 'name_taken' || addKey === 'limit_reached'
                  ? t(`errors.${addKey}`)
                  : undefined
            }
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setLabel(event.currentTarget.value)
            }
          />
          <PrimaryButton
            type="submit"
            className={classes['addButton']}
            loading={add.isPending}
          >
            {t('common.add')}
          </PrimaryButton>
        </form>
        {add.isError && addKey !== 'name_taken' && addKey !== 'limit_reached' && (
          <DefinitionError error={add.error} />
        )}
        {other !== null && <DefinitionError error={other} />}
        <SectionTitle level={3}>{t('fields.options.activeTitle')}</SectionTitle>
        {active.length === 0 ? (
          <p className={sharedClasses['note']}>{t('fields.options.none')}</p>
        ) : (
          <ul
            className={classes['options']}
            aria-label={t('fields.options.activeTitle')}
          >
            {active.map(row)}
          </ul>
        )}
        {archived.length > 0 && (
          <>
            <SectionTitle level={3}>{t('fields.options.archivedTitle')}</SectionTitle>
            <ul
              className={classes['options']}
              aria-label={t('fields.options.archivedTitle')}
            >
              {archived.map(row)}
            </ul>
          </>
        )}
      </Box>
      <DeleteOptionDialog
        projectId={projectId}
        fieldId={field?.id ?? ''}
        option={removal.item}
        opened={removal.opened}
        onClose={removal.close}
      />
    </SidePanel>
  )
}
