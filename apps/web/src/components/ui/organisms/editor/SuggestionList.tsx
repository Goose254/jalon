// -- Imports bibliothèques --
import type { MouseEvent, ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import type {
  SuggestionItem,
  SuggestionListProps,
  SuggestionMenuState,
} from '@/components/ui/organisms/types/editor.types'

/** Marge entre le curseur et la liste, en pixels. */
const GAP_PX: number = 6

/**
 * Liste des personnes ou des tickets proposés après `@` ou `#`. Elle flotte au bord du curseur, hors de
 * l'éditeur pour ne pas être rognée ; la souris ne lui prend pas le focus.
 */
export const SuggestionList = ({ menu, onHover }: SuggestionListProps): ReactElement => {
  const { t } = useTranslation()
  const labels: Record<SuggestionMenuState['kind'], string> = {
    mention: t('ui.editor.mentionList'),
    issueRef: t('ui.editor.issueList'),
    pageRef: t('ui.editor.pageList'),
  }
  const label: string = labels[menu.kind]

  return createPortal(
    <Box
      className={classes['menu']}
      style={{
        top: (menu.rect?.bottom ?? 0) + GAP_PX,
        left: Math.max(8, menu.rect?.left ?? 0),
      }}
    >
      {menu.items.length === 0 ? (
        <p
          className={classes['menuEmpty']}
          role="status"
        >
          {t('ui.editor.noResult')}
        </p>
      ) : (
        <ul
          role="listbox"
          aria-label={label}
          style={{ padding: 0, margin: 0, listStyle: 'none' }}
        >
          {menu.items.map((item: SuggestionItem, index: number): ReactElement => (
            <li
              key={item.id}
              role="option"
              aria-selected={index === menu.selected}
              className={classes['option']}
              onMouseDown={(event: MouseEvent<HTMLLIElement>): void => {
                event.preventDefault()
                menu.choose(item)
              }}
              onMouseEnter={(): void => onHover(index)}
            >
              <span className={classes['optionPrimary']}>{item.primary}</span>
              {item.secondary !== undefined && (
                <span className={classes['optionSecondary']}>{item.secondary}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Box>,
    document.body,
  )
}
