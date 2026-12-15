// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SwitchField } from '@/components/ui/atoms/fields/SwitchField'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { useGuestShares } from '@/hooks/guests/useGuestShares'
import { DocumentEditor } from '@/pages/projects/tickets/view/DocumentEditor'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { CommentComposerProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Champ d'ajout d'un commentaire : à l'envoi réussi l'éditeur repart à neuf, sur un refus le texte reste. Un commentaire
 * est interne : l'interrupteur « Visible par les invités » n'apparaît que sur un ticket partagé, pour qui gère les
 * invités, et revient éteint à chaque nouveau commentaire.
 */
export const CommentComposer = ({ context, mutations }: CommentComposerProps): ReactElement => {
  const { t } = useTranslation(['tickets', 'guests'])
  const { project, people, issue } = context
  const [round, setRound] = useState<number>(0)
  const [guestVisible, setGuestVisible] = useState<boolean>(false)
  const shares = useGuestShares({ kind: 'ticket', projectId: project.id, number: issue.number })
  const offerGuests: boolean = shares.data?.canManage === true && shares.data.liveCount > 0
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
            addComment.mutate(
              { body: document, guestVisible: offerGuests && guestVisible },
              {
                onSuccess: (): void => {
                  setRound(round + 1)
                  setGuestVisible(false)
                },
              },
            )
          }
        }}
      />
      {offerGuests && (
        <SwitchField
          key={round}
          label={t('guests:comments.toggle')}
          hint={t('guests:comments.toggleHint')}
          checked={guestVisible}
          onChange={setGuestVisible}
        />
      )}
    </Box>
  )
}
