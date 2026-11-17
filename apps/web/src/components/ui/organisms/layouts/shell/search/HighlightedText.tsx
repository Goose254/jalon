// -- Imports bibliothèques --
import { Fragment, type ReactElement } from 'react'

// -- Imports internes --
import classes from '@/components/ui/organisms/layouts/shell/search/Search.module.css'
import type { HighlightedTextProps } from '@/components/ui/organisms/types/shell.types'
import { highlightSegments, type TextSegment } from '@/utils/highlight.utils'

/** Texte dont les passages trouvés sont enveloppés dans `mark` ; rien venant des données n'est rendu comme balisage. */
export const HighlightedText = ({ text, matches }: HighlightedTextProps): ReactElement => {
  return (
    <>
      {highlightSegments(text, matches).map((segment: TextSegment, index: number): ReactElement => {
        return segment.match ? (
          <mark
            key={index}
            className={classes['mark']}
          >
            {segment.text}
          </mark>
        ) : (
          <Fragment key={index}>{segment.text}</Fragment>
        )
      })}
    </>
  )
}
