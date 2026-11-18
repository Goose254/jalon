// -- Imports bibliothèques --
import { useRef, useState, type KeyboardEvent, type MouseEvent, type ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import { Box } from '@mantine/core'
import type { Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Editor.module.css'
import { LinkBar } from '@/components/ui/organisms/editor/LinkBar'
import {
  TOOL_GROUPS,
  TOOL_PATHS,
  type ToolAction,
} from '@/components/ui/organisms/editor/constants/toolbar.constants'
import type { EditorToolbarProps } from '@/components/ui/organisms/types/editor.types'

const LINK_ACTION: ToolAction = {
  id: 'link',
  labelKey: 'link',
  path: TOOL_PATHS['link'],
  isActive: (editor: Editor): boolean => editor.isActive('link'),
  run: (): void => undefined,
}

/**
 * Barre d'outils : boutons à état enfoncé, un seul arrêt de tabulation et les flèches pour passer de
 * l'un à l'autre. Le lien ouvre une saisie d'adresse sous la barre.
 */
export const EditorToolbar = ({ editor, extra }: EditorToolbarProps): ReactElement => {
  const { t } = useTranslation()
  const [current, setCurrent] = useState<number>(0)
  const [linkOpen, setLinkOpen] = useState<boolean>(false)
  const root = useRef<HTMLDivElement>(null)

  // Relit l'état de l'éditeur à chaque transaction : les boutons suivent le curseur.
  const pressed: Record<string, boolean> = useEditorState({
    editor,
    selector: ({ editor: state }: { editor: Editor }): Record<string, boolean> =>
      Object.fromEntries(
        [...TOOL_GROUPS.flat(), LINK_ACTION].map((action: ToolAction): [string, boolean] => [
          action.id,
          action.isActive(state),
        ]),
      ),
  })

  const actions: ToolAction[] = [...TOOL_GROUPS.flat(), LINK_ACTION]

  const focusAt = (index: number): void => {
    const buttons: NodeListOf<HTMLButtonElement> | undefined =
      root.current?.querySelectorAll<HTMLButtonElement>('button[data-tool]')
    const target: number = (index + actions.length) % actions.length
    setCurrent(target)
    buttons?.[target]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      focusAt(current + 1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      focusAt(current - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusAt(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusAt(actions.length - 1)
    }
  }

  const render = (action: ToolAction): ReactElement => {
    const index: number = actions.indexOf(action)
    const label: string = t(`ui.editor.${action.labelKey}`)

    return (
      <button
        key={action.id}
        type="button"
        data-tool={action.id}
        className={classes['tool']}
        aria-label={label}
        title={label}
        aria-pressed={pressed[action.id] === true}
        tabIndex={index === current ? 0 : -1}
        onFocus={(): void => setCurrent(index)}
        // La souris ne doit pas déplacer le focus : la sélection de l'éditeur reste en place.
        onMouseDown={(event: MouseEvent<HTMLButtonElement>): void => event.preventDefault()}
        onClick={(): void => {
          if (action.id === 'link') {
            setLinkOpen((open: boolean): boolean => !open)
          } else {
            action.run(editor)
          }
        }}
      >
        {action.path === undefined ? (
          action.text
        ) : (
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <path d={action.path} />
          </svg>
        )}
      </button>
    )
  }

  return (
    <>
      <Box
        ref={root}
        role="toolbar"
        aria-label={t('ui.editor.toolbar')}
        className={classes['toolbar']}
        onKeyDown={onKeyDown}
      >
        {TOOL_GROUPS.map((group: readonly ToolAction[], index: number): ReactElement => (
          <Box
            key={group[0]?.id ?? index}
            component="span"
            display="contents"
          >
            {index > 0 && (
              <span
                className={classes['separator']}
                aria-hidden="true"
              />
            )}
            {group.map(render)}
          </Box>
        ))}
        <span
          className={classes['separator']}
          aria-hidden="true"
        />
        {render(LINK_ACTION)}
        {extra}
      </Box>
      {linkOpen && (
        <LinkBar
          initial={(editor.getAttributes('link')['href'] as string | undefined) ?? ''}
          canRemove={editor.isActive('link')}
          onApply={(href: string): void => {
            if (editor.isActive('link') || !editor.state.selection.empty) {
              editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
            } else {
              editor
                .chain()
                .focus()
                .insertContent({
                  type: 'text',
                  text: href,
                  marks: [{ type: 'link', attrs: { href } }],
                })
                .run()
            }
            setLinkOpen(false)
          }}
          onRemove={(): void => {
            editor.chain().focus().extendMarkRange('link').unsetLink().run()
            setLinkOpen(false)
          }}
          onClose={(): void => {
            setLinkOpen(false)
            editor.commands.focus()
          }}
        />
      )}
    </>
  )
}
