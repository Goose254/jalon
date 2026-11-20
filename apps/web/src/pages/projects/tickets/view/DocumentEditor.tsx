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
import { useIssueSearch } from '@/hooks/issues/useIssueSearch'
import { usePageRefOptions } from '@/hooks/spaces/usePageRefOptions'
import { TicketError } from '@/pages/projects/tickets/shared/TicketError'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { DocumentEditorProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Éditeur de texte riche avec ses boutons d'envoi et d'annulation. Le brouillon vit ici : un refus du
 * serveur (y compris `stale`) le laisse intact pour un nouvel essai.
 */
export const DocumentEditor = ({
  initial,
  members,
  projectId,
  label,
  placeholder,
  submitLabel,
  pending,
  error,
  allowEmpty,
  autoFocus = false,
  onSubmit,
  onCancel,
}: DocumentEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const searchIssues = useIssueSearch(projectId)
  const pageRef = usePageRefOptions()
  const [snapshot, setSnapshot] = useState<EditorSnapshot>((): EditorSnapshot =>
    snapshotOf(initial ?? emptyDocument()),
  )
  const refused: boolean = snapshot.document === null && !snapshot.empty
  const blocked: boolean = refused || (snapshot.empty && !allowEmpty)

  const submit = (): void => {
    if (pending || blocked) {
      return
    }
    onSubmit(snapshot.empty ? null : snapshot.document)
  }

  return (
    <Box className={classes['documentEditor']}>
      <RichTextEditor
        value={initial}
        label={label}
        placeholder={placeholder}
        members={members}
        searchIssues={searchIssues}
        pageRef={pageRef}
        autoFocus={autoFocus}
        invalid={refused}
        onChange={setSnapshot}
        onSubmit={submit}
      />
      {refused && <InlineAlert tone="danger">{t('description.invalid')}</InlineAlert>}
      {error !== null && <TicketError error={error} />}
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
            {t('view.cancel')}
          </DefaultButton>
        )}
      </Box>
    </Box>
  )
}
