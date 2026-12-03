// -- Imports bibliothèques --
import type { ReactElement } from 'react'

// -- Imports internes --
import brand from '@/components/ui/atoms/brand/Brand.module.css'
import { Wordmark } from '@/components/ui/atoms/brand/Wordmark'
import classes from '@/components/ui/atoms/brand/loaders/Loaders.module.css'
import {
  WORDMARK_FONT,
  WORDMARK_INITIAL,
  WORDMARK_REST,
} from '@/components/ui/atoms/constants/brand.constants'
import type { WordmarkLoaderProps } from '@/components/ui/atoms/types/loader.types'
import { useFontReady } from '@/hooks/useFontReady'

/**
 * Logotype en mouvement : le point du j saute et tourne, la règle rayée glisse sous le nom. Pour le premier chargement :
 * il attend sa police, pour ne pas se montrer dans la police de repli puis changer.
 */
export const WordmarkLoader = ({ size = 52 }: WordmarkLoaderProps): ReactElement => {
  const ready: boolean = useFontReady(WORDMARK_FONT, `${WORDMARK_INITIAL}${WORDMARK_REST}`)

  return (
    <span
      className={classes['word']}
      aria-hidden="true"
      data-loader="wordmark"
      data-font-ready={ready ? '' : undefined}
    >
      <Wordmark
        size={size}
        className={brand['hop']}
      />
      <span
        className={classes['slide']}
        aria-hidden="true"
      />
    </span>
  )
}
