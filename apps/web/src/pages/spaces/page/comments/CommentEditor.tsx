// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { emptyDocument } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { DefaultButton } from '@/components/ui/atoms/buttons/DefaultButton'
import { PrimaryButton } from '@/components/ui/atoms/buttons/PrimaryButton'
import { InlineAlert } from '@/components/ui/atoms/feedback/InlineAlert'
import { RichTextEditor } from '@/components/ui/organisms/editor/RichTextEditor'
import { snapshotOf } from '@/components/ui/organisms/editor/editor.utils'
import type { EditorSnapshot } from '@/components/ui/organisms/types/editor.types'
import classes from '@/pages/spaces/page/Page.module.css'
import type { CommentEditorProps } from '@/pages/spaces/page/comments/comments.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'

/** Éditeur de commentaire : le brouillon vit ici, un refus du serveur le laisse intact pour un nouvel essai. */
export const CommentEditor = ({
  initial,
  people,
  label,
  submitLabel,
  pending,
  error,
  autoFocus = false,
  onSubmit,
  onCancel,
}: CommentEditorProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const [snapshot, setSnapshot] = useState<EditorSnapshot>((): EditorSnapshot =>
    snapshotOf(initial ?? emptyDocument()),
  )
  const refused: boolean = snapshot.document === null && !snapshot.empty
  const blocked: boolean = refused || snapshot.empty || snapshot.document === null

  const submit = (): void => {
    if (!pending && !blocked && snapshot.document !== null) {
      onSubmit(snapshot.document)
    }
  }

  return (
    <Box className={classes['commentEditor']}>
      <RichTextEditor
        value={initial}
        label={label}
        placeholder={t('comments.placeholder')}
        members={people}
        autoFocus={autoFocus}
        invalid={refused}
        onChange={setSnapshot}
        onSubmit={submit}
      />
      {refused && <InlineAlert tone="danger">{t('comments.invalid')}</InlineAlert>}
      {error !== null && <SpaceError error={error} />}
      <Box className={classes['editorActions']}>
        <PrimaryButton
          size="sm"
          loading={pending}
          disabled={blocked}
          onClick={submit}
        >
          {submitLabel}
        </PrimaryButton>
        {onCancel !== undefined && (
          <DefaultButton
            size="sm"
            onClick={onCancel}
          >
            {t('comments.cancel')}
          </DefaultButton>
        )}
      </Box>
    </Box>
  )
}
