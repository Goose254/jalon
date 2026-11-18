// -- Imports bibliothèques --
import { useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { IMAGE_ALT_MAX_LENGTH } from '@jalon/editor'
import { Box } from '@mantine/core'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'

// -- Imports internes --
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { TextField } from '@/components/ui/atoms/fields/TextField'
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import type { ImageBarProps } from '@/components/ui/organisms/types/pageEditor.types'

/** Champ du texte alternatif : repart de la valeur de l'image à chaque image sélectionnée. */
const AltField = ({ editor, initial }: ImageBarProps & { initial: string }): ReactElement => {
  const { t } = useTranslation('spaces')
  const [value, setValue] = useState<string>(initial)

  const apply = (): void => {
    editor
      .chain()
      .focus()
      .updateAttributes('image', { alt: value.trim() === '' ? null : value.trim() })
      .run()
  }

  return (
    <Box
      className={classes['linkBar']}
      role="group"
      aria-label={t('editor.image.altGroup')}
      onKeyDown={(event: KeyboardEvent<HTMLElement>): void => {
        if (event.key === 'Enter') {
          event.preventDefault()
          apply()
        }
      }}
    >
      <Box className={classes['linkField']}>
        <TextField
          size="sm"
          maxLength={IMAGE_ALT_MAX_LENGTH}
          aria-label={t('editor.image.alt')}
          placeholder={t('editor.image.altHint')}
          value={value}
          onChange={(event: ChangeEvent<HTMLInputElement>): void =>
            setValue(event.currentTarget.value)
          }
        />
      </Box>
      <Box className={classes['linkActions']}>
        <PrimaryButton
          size="sm"
          onClick={apply}
        >
          {t('editor.image.altApply')}
        </PrimaryButton>
      </Box>
    </Box>
  )
}

/** Barre de l'image sélectionnée : son texte alternatif. */
export const ImageBar = ({ editor }: ImageBarProps): ReactElement | null => {
  const state: { active: boolean; alt: string; from: number } = useEditorState({
    editor,
    selector: ({
      editor: current,
    }: {
      editor: Editor
    }): { active: boolean; alt: string; from: number } => ({
      active: current.isActive('image'),
      alt: String(current.getAttributes('image')['alt'] ?? ''),
      from: current.state.selection.from,
    }),
  })

  return state.active ? (
    <AltField
      key={state.from}
      editor={editor}
      initial={state.alt}
    />
  ) : null
}
