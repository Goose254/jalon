// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { isSafeHref } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import { toHref } from '@/components/ui/organisms/editor/editor.utils'
import type { LinkBarProps } from '@/components/ui/organisms/types/editor.types'

/** Saisie de l'adresse d'un lien sous la barre d'outils : applique, retire ou ferme, au clavier comme à la souris. */
export const LinkBar = ({
  initial,
  canRemove,
  onApply,
  onRemove,
  onClose,
}: LinkBarProps): ReactElement => {
  const { t } = useTranslation()
  const [value, setValue] = useState<string>(initial)
  const [invalid, setInvalid] = useState<boolean>(false)

  const apply = (): void => {
    const href: string = toHref(value)
    if (!isSafeHref(href)) {
      setInvalid(true)

      return
    }
    onApply(href)
  }

  return (
    <Box
      className={classes['linkBar']}
      role="group"
      aria-label={t('ui.editor.link')}
      onKeyDown={(event: KeyboardEvent<HTMLElement>): void => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <Box className={classes['linkField']}>
        <TextField
          size="sm"
          type="url"
          autoFocus
          aria-label={t('ui.editor.linkUrl')}
          placeholder={t('ui.editor.linkHint')}
          value={value}
          error={invalid ? t('ui.editor.linkInvalid') : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>): void => {
            setValue(event.currentTarget.value)
            setInvalid(false)
          }}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
            if (event.key === 'Enter') {
              event.preventDefault()
              apply()
            }
          }}
        />
      </Box>
      <Box className={classes['linkActions']}>
        <PrimaryButton
          size="sm"
          onClick={apply}
        >
          {t('ui.editor.linkApply')}
        </PrimaryButton>
        {canRemove && (
          <DefaultButton
            size="sm"
            onClick={onRemove}
          >
            {t('ui.editor.linkRemove')}
          </DefaultButton>
        )}
        <DefaultButton
          size="sm"
          onClick={onClose}
        >
          {t('ui.editor.linkCancel')}
        </DefaultButton>
      </Box>
    </Box>
  )
}
