// -- Imports bibliothèques --
import { useState, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { Document } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import { SecondaryButton } from '@/components/ui/atoms/buttons/SecondaryButton'
import { SectionTitle } from '@/components/ui/atoms/typography/SectionTitle'
import { RichTextView } from '@/components/ui/organisms/editor/RichTextView'
import { DocumentEditor } from '@/pages/projects/tickets/view/DocumentEditor'
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { TicketSectionProps } from '@/pages/projects/tickets/view/view.types'

/** Description : rendue pour la lecture ; « Modifier » ouvre l'éditeur avec enregistrer et annuler. */
export const DescriptionSection = ({ context }: TicketSectionProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { project, issue, access, editing, people } = context
  const [open, setOpen] = useState<boolean>(false)

  return (
    <Box
      component="section"
      aria-labelledby="ticket-description"
      className={classes['section']}
    >
      <Box className={classes['sectionHead']}>
        <SectionTitle
          level={2}
          id="ticket-description"
        >
          {t('description.title')}
        </SectionTitle>
        {access.edit && !open && (
          <SecondaryButton
            size="sm"
            onClick={(): void => setOpen(true)}
          >
            {t('description.edit')}
          </SecondaryButton>
        )}
      </Box>
      {open ? (
        <DocumentEditor
          initial={issue.description}
          members={people}
          projectId={project.id}
          label={t('description.title')}
          placeholder={t('description.placeholder')}
          submitLabel={t('view.save')}
          pending={editing.saving}
          error={null}
          allowEmpty
          autoFocus
          onCancel={(): void => setOpen(false)}
          onSubmit={(document: Document | null): void => {
            void editing.patch({ description: document }).then((saved: boolean): void => {
              if (saved) {
                setOpen(false)
              }
            })
          }}
        />
      ) : issue.description === null ? (
        <p className={classes['empty']}>{t('description.none')}</p>
      ) : (
        <RichTextView
          document={issue.description}
          members={people}
        />
      )}
    </Box>
  )
}
