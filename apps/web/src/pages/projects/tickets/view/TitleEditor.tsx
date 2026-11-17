// -- Imports bibliothèques --
import { useRef, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { ISSUE_TITLE_MAX } from '@jalon/shared'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/pages/projects/tickets/view/View.module.css'
import type { TitleEditorProps } from '@/pages/projects/tickets/view/view.types'

/**
 * Titre du ticket, modifiable sur place pour qui le peut : un bouton à la place du texte, Entrée enregistre,
 * Échap annule. Un refus laisse le champ ouvert avec la saisie, à enregistrer de nouveau.
 */
export const TitleEditor = ({ context }: TitleEditorProps): ReactElement => {
  const { t } = useTranslation('tickets')
  const { issue, access, editing } = context
  const [draft, setDraft] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  if (!access.edit) {
    return <h1 className={classes['title']}>{issue.title}</h1>
  }

  const close = (): void => {
    setDraft(null)
    window.setTimeout((): void => trigger.current?.focus(), 0)
  }

  const save = async (): Promise<void> => {
    const title: string = (draft ?? '').trim()
    if (title === '' || title === issue.title) {
      close()

      return
    }
    if (await editing.patch({ title })) {
      close()
    }
  }

  if (draft === null) {
    return (
      <h1 className={classes['title']}>
        <button
          ref={trigger}
          type="button"
          className={classes['titleButton']}
          aria-label={t('view.title.edit', { title: issue.title })}
          onClick={(): void => setDraft(issue.title)}
        >
          {issue.title}
        </button>
      </h1>
    )
  }

  return (
    <Box className={classes['titleEdit']}>
      <input
        className={classes['titleInput']}
        aria-label={t('view.title.label')}
        value={draft}
        maxLength={ISSUE_TITLE_MAX}
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setDraft(event.currentTarget.value)
        }
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            event.preventDefault()
            void save()
          } else if (event.key === 'Escape') {
            event.stopPropagation()
            close()
          }
        }}
      />
      <span className={classes['hint']}>{t('view.title.hint')}</span>
    </Box>
  )
}
