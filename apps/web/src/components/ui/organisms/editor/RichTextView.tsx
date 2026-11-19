// -- Imports bibliothèques --
import { useMemo, type ReactElement, type ReactNode } from 'react'
import type { BlockNode } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Prose.module.css'
import { renderBlock } from '@/components/ui/organisms/editor/view/BlockNodes'
import { MentionNamesContext } from '@/components/ui/organisms/editor/view/mentionNames'
import type { EditorMember, RichTextViewProps } from '@/components/ui/organisms/types/editor.types'

/**
 * Affiche un document riche. Le document vient du schéma partagé et chaque nœud devient un élément React :
 * aucun HTML brut, les adresses de lien sont revérifiées ici, les mentions s'affichent par leur nom et les
 * références de ticket mènent au lien court.
 */
export const RichTextView = ({ document, members, label }: RichTextViewProps): ReactElement => {
  const names: ReadonlyMap<string, string> = useMemo(
    (): ReadonlyMap<string, string> =>
      new Map(
        (members ?? []).map((member: EditorMember): [string, string] => [
          member.id,
          member.displayName,
        ]),
      ),
    [members],
  )

  return (
    <MentionNamesContext.Provider value={names}>
      <Box
        className={classes['prose']}
        role={label === undefined ? undefined : 'region'}
        aria-label={label}
      >
        {document.content.map((node: BlockNode, index: number): ReactNode =>
          renderBlock(node, `b${index}`),
        )}
      </Box>
    </MentionNamesContext.Provider>
  )
}
