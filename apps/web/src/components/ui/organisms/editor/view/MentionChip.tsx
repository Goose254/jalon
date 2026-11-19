// -- Imports bibliothèques --
import { useContext, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Prose.module.css'
import { MentionNamesContext } from '@/components/ui/organisms/editor/view/mentionNames'
import type { MentionChipProps } from '@/components/ui/organisms/types/editor.types'

/** Mention : le nom vient du compte, jamais du libellé que l'auteur a écrit ; un compte inconnu reste neutre. */
export const MentionChip = ({ userId }: MentionChipProps): ReactElement => {
  const { t } = useTranslation()
  const names: ReadonlyMap<string, string> = useContext(MentionNamesContext)

  return (
    <span className={classes['mention']}>
      {'@'}
      {names.get(userId) ?? t('ui.editor.mentionUnknown')}
    </span>
  )
}
