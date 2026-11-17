// -- Imports bibliothèques --
import {
  useState,
  type ChangeEvent,
  type SyntheticEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DangerButton } from '@/components/ui/atoms/buttons/DangerButton'
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/pages/projects/settings/fields/Fields.module.css'
import type { OptionRowProps } from '@/pages/projects/settings/fields/fields.types'
import { MoveButtons } from '@/pages/projects/settings/shared/MoveButtons'
import { OPTION_LABEL_MAX, optionLabelSchema } from '@/schemas/fields/fields.schemas'

/** Une option : son libellé et ses actions ; le renommage se fait sur place, Échap l'abandonne sans fermer le panneau. */
export const OptionRow = ({
  option,
  first,
  last,
  renameError,
  onMove,
  onRename,
  onArchive,
  onRestore,
  onDelete,
}: OptionRowProps): ReactElement => {
  const { t } = useTranslation('projectSettings')
  const [editing, setEditing] = useState<boolean>(false)
  const [label, setLabel] = useState<string>(option.label)
  const [missing, setMissing] = useState<boolean>(false)

  const stop = (): void => {
    setEditing(false)
    setLabel(option.label)
    setMissing(false)
  }

  const save = (): void => {
    const parsed = optionLabelSchema.safeParse(label)
    if (!parsed.success) {
      setMissing(true)

      return
    }
    setMissing(false)
    if (parsed.data === option.label) {
      stop()

      return
    }
    onRename(parsed.data, stop)
  }

  const error: string | undefined = missing
    ? t('fields.options.labelMissing')
    : renameError === 'name_taken'
      ? t('errors.name_taken')
      : renameError === 'other'
        ? t('errors.generic')
        : undefined

  if (editing) {
    return (
      <li className={classes['option']}>
        <form
          className={classes['optionEdit']}
          noValidate
          onSubmit={(event: SyntheticEvent<HTMLFormElement>): void => {
            event.preventDefault()
            save()
          }}
        >
          <TextField
            label={t('fields.options.rename', { name: option.label })}
            autoComplete="off"
            maxLength={OPTION_LABEL_MAX}
            data-autofocus
            data-mantine-stop-propagation
            value={label}
            error={error}
            onChange={(event: ChangeEvent<HTMLInputElement>): void =>
              setLabel(event.currentTarget.value)
            }
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
              if (event.key === 'Escape') {
                stop()
              }
            }}
          />
        </form>
        <PrimaryButton
          size="sm"
          onClick={save}
        >
          {t('common.save')}
        </PrimaryButton>
        <DefaultButton
          size="sm"
          onClick={stop}
        >
          {t('common.cancel')}
        </DefaultButton>
      </li>
    )
  }

  return (
    <li className={`${classes['option']} ${option.archived ? classes['optionArchived'] : ''}`}>
      <span className={classes['optionLabel']}>{option.label}</span>
      <Box className={classes['optionActions']}>
        {!option.archived && (
          <MoveButtons
            name={option.label}
            first={first}
            last={last}
            onMove={onMove}
          />
        )}
        {!option.archived && (
          <DefaultButton
            size="sm"
            aria-label={t('fields.options.renameOpen', { name: option.label })}
            onClick={(): void => setEditing(true)}
          >
            {t('fields.options.renameLabel')}
          </DefaultButton>
        )}
        <DefaultButton
          size="sm"
          aria-label={
            option.archived
              ? t('fields.options.restore', { name: option.label })
              : t('fields.options.archive', { name: option.label })
          }
          onClick={option.archived ? onRestore : onArchive}
        >
          {option.archived ? t('fields.restoreLabel') : t('fields.archiveLabel')}
        </DefaultButton>
        <DangerButton
          size="sm"
          aria-label={t('fields.options.delete', { name: option.label })}
          onClick={onDelete}
        >
          {t('common.delete')}
        </DangerButton>
      </Box>
    </li>
  )
}
