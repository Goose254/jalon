// -- Imports bibliothèques --
import { useEffect, useState, type ChangeEvent, type KeyboardEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, type Location, type NavigateFunction } from 'react-router'
import { Box } from '@mantine/core'

// -- Imports internes --
import { TextField } from '@/components/ui/atoms/fields/TextField'
import { usePageMutations } from '@/hooks/spaces/usePageMutations'
import classes from '@/pages/spaces/page/Page.module.css'
import { focusesTitle } from '@/pages/spaces/page/newPage.utils'
import type { PageTitleEditorProps } from '@/pages/spaces/page/page.types'
import { SpaceError } from '@/pages/spaces/shared/SpaceError'

/** Titre maximal d'une page, le même que côté serveur. */
const TITLE_MAX: number = 200

/**
 * Titre de la page : un titre de niveau 1 ; pour qui peut modifier, un clic ouvre le champ, qui s'ouvre de lui-même sur
 * une page qu'on vient de créer. Entrée ou la sortie du champ enregistre, Échap abandonne ; un titre vide ou inchangé
 * n'envoie rien.
 */
export const PageTitleEditor = ({ pageId, title, canEdit }: PageTitleEditorProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const { update } = usePageMutations(pageId)
  const location: Location = useLocation()
  const navigate: NavigateFunction = useNavigate()
  // Une page qu'on vient de créer s'ouvre sur son titre, prêt à être relu ou changé.
  const fresh: boolean = focusesTitle(location.state)
  const [draft, setDraft] = useState<string | null>(fresh && canEdit ? title : null)

  // L'adresse oublie cette indication : un retour en arrière ou un rechargement n'ouvre pas le champ de nouveau.
  useEffect((): void => {
    if (fresh) {
      void navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
    }
    // Seule l'arrivée sur la page compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const finish = (save: boolean): void => {
    const value: string = (draft ?? '').trim()
    setDraft(null)
    if (save && value !== '' && value !== title) {
      update.mutate({ title: value })
    }
  }

  if (draft === null) {
    return (
      <Box className={classes['titleLine']}>
        <h1 className={classes['title']}>
          {canEdit ? (
            <button
              type="button"
              className={classes['titleButton']}
              aria-label={t('page.title.edit', { title })}
              onClick={(): void => {
                update.reset()
                setDraft(title)
              }}
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h1>
        {update.isError && <SpaceError error={update.error} />}
      </Box>
    )
  }

  return (
    <Box className={classes['titleLine']}>
      <TextField
        autoFocus
        aria-label={t('page.title.label')}
        maxLength={TITLE_MAX}
        value={draft}
        onChange={(event: ChangeEvent<HTMLInputElement>): void =>
          setDraft(event.currentTarget.value)
        }
        onBlur={(): void => finish(true)}
        onKeyDown={(event: KeyboardEvent<HTMLInputElement>): void => {
          if (event.key === 'Enter') {
            finish(true)
          } else if (event.key === 'Escape') {
            event.stopPropagation()
            finish(false)
          }
        }}
      />
    </Box>
  )
}
