// -- Imports bibliothèques --
import type { ReactNode } from 'react'
import type { BlockNode, InlineNode, ListItemNode, TaskItemNode } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Prose.module.css'
import { renderInline } from '@/components/ui/organisms/editor/view/InlineNodes'

const inlines = (content: InlineNode[] | undefined, key: string): ReactNode[] =>
  (content ?? []).map((node: InlineNode, index: number): ReactNode =>
    renderInline(node, `${key}-${index}`),
  )

const blocks = (content: BlockNode[], key: string): ReactNode[] =>
  content.map((node: BlockNode, index: number): ReactNode => renderBlock(node, `${key}-${index}`))

const listItem = (item: ListItemNode, key: string): ReactNode => {
  const [first, ...rest] = item.content

  return (
    <li key={key}>
      {inlines(first.content, `${key}-p`)}
      {blocks(rest, `${key}-r`)}
    </li>
  )
}

const taskItem = (item: TaskItemNode, key: string): ReactNode => {
  const [first, ...rest] = item.content
  const checked: boolean = item.attrs?.checked === true

  return (
    <li
      key={key}
      className={classes['task']}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled
        readOnly
        aria-checked={checked}
      />
      <Box>
        <p>{inlines(first.content, `${key}-p`)}</p>
        {blocks(rest, `${key}-r`)}
      </Box>
    </li>
  )
}

/** Rend un bloc du document en éléments React : jamais de HTML brut, seulement des nœuds de texte. */
export const renderBlock = (node: BlockNode, key: string): ReactNode => {
  switch (node.type) {
    case 'paragraph':
      return <p key={key}>{inlines(node.content, key)}</p>
    case 'heading': {
      const level: 1 | 2 | 3 = node.attrs.level
      // Les titres du texte s'emboîtent sous le titre de section de la page.
      const Tag: 'h3' | 'h4' | 'h5' = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5'

      return (
        <Tag
          key={key}
          data-heading={level}
        >
          {inlines(node.content, key)}
        </Tag>
      )
    }
    case 'bulletList':
      return (
        <ul key={key}>
          {node.content.map((item: ListItemNode, index: number): ReactNode =>
            listItem(item, `${key}-${index}`),
          )}
        </ul>
      )
    case 'orderedList':
      return (
        <ol
          key={key}
          start={node.attrs?.start}
        >
          {node.content.map((item: ListItemNode, index: number): ReactNode =>
            listItem(item, `${key}-${index}`),
          )}
        </ol>
      )
    case 'taskList':
      return (
        <ul
          key={key}
          className={classes['taskList']}
        >
          {node.content.map((item: TaskItemNode, index: number): ReactNode =>
            taskItem(item, `${key}-${index}`),
          )}
        </ul>
      )
    case 'blockquote':
      return <blockquote key={key}>{blocks(node.content, key)}</blockquote>
    case 'codeBlock':
      return (
        <pre key={key}>
          <code>
            {(node.content ?? []).map((text: { text: string }): string => text.text).join('')}
          </code>
        </pre>
      )
    case 'horizontalRule':
      return <hr key={key} />
  }
}
