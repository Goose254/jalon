// -- Imports bibliothèques --
import type { MouseEvent, ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { CALLOUT_KINDS } from '@jalon/editor'
import { Menu } from '@mantine/core'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'

// -- Imports internes --
import menuClasses from '@/components/ui/molecules/menus/Menus.module.css'
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import { PAGE_TOOL_PATHS } from '@/components/ui/organisms/editor/page/pageToolbar.constants'
import {
  TABLE_ACTIONS,
  insertTable,
  runTableAction,
  type TableAction,
} from '@/components/ui/organisms/editor/page/tableCommands'
import type { PageToolbarExtrasProps } from '@/components/ui/organisms/types/pageEditor.types'

const keepSelection = (event: MouseEvent<HTMLElement>): void => event.preventDefault()

const glyph = (path: string): ReactElement => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path d={path} />
  </svg>
)

/**
 * Outils propres aux pages, après ceux du texte : tableau (insertion, lignes, colonnes, en-tête), encadré (le
 * genre), image (envoi d'un fichier) et page citée (`[[`). Un outil sans objet sous la sélection est grisé.
 */
export const PageToolbarExtras = ({
  editor,
  onPickImage,
}: PageToolbarExtrasProps): ReactElement => {
  const { t } = useTranslation('spaces')
  const state: { inTable: boolean; callout: string | null } = useEditorState({
    editor,
    selector: ({
      editor: current,
    }: {
      editor: Editor
    }): { inTable: boolean; callout: string | null } => ({
      inTable: current.isActive('table'),
      callout: current.isActive('callout')
        ? String(current.getAttributes('callout')['kind'] ?? 'info')
        : null,
    }),
  })

  return (
    <>
      <span
        className={classes['separator']}
        aria-hidden="true"
      />
      <Menu
        position="bottom-start"
        offset={6}
        transitionProps={{ duration: 0 }}
        classNames={{ dropdown: menuClasses['dropdown'], item: menuClasses['item'] }}
      >
        <Menu.Target>
          <button
            type="button"
            className={classes['tool']}
            aria-label={t('editor.table.menu')}
            title={t('editor.table.menu')}
            onMouseDown={keepSelection}
          >
            {glyph(PAGE_TOOL_PATHS.table)}
          </button>
        </Menu.Target>
        <Menu.Dropdown>
          <Menu.Item onClick={(): void => insertTable(editor)}>
            {t('editor.table.insert')}
          </Menu.Item>
          {TABLE_ACTIONS.map((action: TableAction): ReactElement => (
            <Menu.Item
              key={action}
              disabled={!state.inTable}
              onClick={(): void => void runTableAction(editor, action)}
            >
              {t(`editor.table.${action}`)}
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>
      <Menu
        position="bottom-start"
        offset={6}
        transitionProps={{ duration: 0 }}
        classNames={{ dropdown: menuClasses['dropdown'], item: menuClasses['item'] }}
      >
        <Menu.Target>
          <button
            type="button"
            className={classes['tool']}
            aria-label={t('editor.callout.menu')}
            title={t('editor.callout.menu')}
            aria-pressed={state.callout !== null}
            onMouseDown={keepSelection}
          >
            {glyph(PAGE_TOOL_PATHS.callout)}
          </button>
        </Menu.Target>
        <Menu.Dropdown>
          {CALLOUT_KINDS.map((kind: (typeof CALLOUT_KINDS)[number]): ReactElement => (
            <Menu.Item
              key={kind}
              onClick={(): void => {
                if (state.callout === null) {
                  editor.chain().focus().wrapIn('callout', { kind }).run()
                } else {
                  editor.chain().focus().updateAttributes('callout', { kind }).run()
                }
              }}
            >
              {t(`editor.callout.kind.${kind}`)}
            </Menu.Item>
          ))}
          {state.callout !== null && (
            <Menu.Item onClick={(): void => void editor.chain().focus().lift('callout').run()}>
              {t('editor.callout.remove')}
            </Menu.Item>
          )}
        </Menu.Dropdown>
      </Menu>
      <button
        type="button"
        className={classes['tool']}
        aria-label={t('editor.image.insert')}
        title={t('editor.image.insert')}
        onMouseDown={keepSelection}
        onClick={onPickImage}
      >
        {glyph(PAGE_TOOL_PATHS.image)}
      </button>
      <button
        type="button"
        className={classes['tool']}
        aria-label={t('editor.pageRef.insert')}
        title={t('editor.pageRef.insert')}
        onMouseDown={keepSelection}
        onClick={(): void => void editor.chain().focus().insertContent('[[').run()}
      >
        {glyph(PAGE_TOOL_PATHS.pageRef)}
      </button>
    </>
  )
}
