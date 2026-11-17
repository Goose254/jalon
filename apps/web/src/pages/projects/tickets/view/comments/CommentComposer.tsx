// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { DocumentEditor } from '@/pages/projects/tickets/view/DocumentEditor'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { CommentComposerProps } from '@/pages/projects/tickets/view/view.types'

/** Champ d'ajout d'un commentaire : à l'envoi réussi l'éditeur repart à neuf, sur un refus le texte reste. */
export const CommentComposer = ({ context, mutations }: CommentComposerProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, people } = context
  const [round, setRound] = useState<number>(0)
  const { addComment } = mutations

  return (
    <Box className={classes['composer']}>
      <SectionTitle level={3}>{t('comments.add')}</SectionTitle>
      <DocumentEditor
        key={round}
        initial={null}
        members={people}
        projectId={project.id}
        label={t('comments.add')}
        placeholder={t('comments.placeholder')}
        submitLabel={t('comments.submit')}
        pending={addComment.isPending}
        error={addComment.isError ? addComment.error : null}
        allowEmpty={false}
        onSubmit={(document: Document | null): void => {
          if (document !== null) {
            addComment.mutate(document, { onSuccess: (): void => setRound(round + 1) })
          }
        }}
      />
    </Box>
  )
}
