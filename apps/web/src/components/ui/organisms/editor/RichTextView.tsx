// -- Imports bibliothèques --
import type { ReactElement, ReactNode } from 'react'
import type { BlockNode } from '@jalon/editor'
import { Box } from '@mantine/core'

// -- Imports internes --
import classes from '@/components/ui/organisms/editor/Prose.module.css'
import { renderBlock } from '@/components/ui/organisms/editor/view/BlockNodes'
import type { RichTextViewProps } from '@/components/ui/organisms/types/editor.types'

/**
 * Affiche un document riche. Le document vient du schéma partagé et chaque nœud devient un élément React :
 * aucun HTML brut, les adresses de lien sont revérifiées ici, les mentions s'affichent par leur nom et les
 * références de ticket mènent au lien court.
 */
export const RichTextView = ({ document, label }: RichTextViewProps): ReactElement => {
  return (
    <Box
      className={classes['prose']}
      role={label === undefined ? undefined : 'region'}
      aria-label={label}
    >
      {document.content.map((node: BlockNode, index: number): ReactNode =>
        renderBlock(node, `b${index}`),
      )}
    </Box>
  )
}
